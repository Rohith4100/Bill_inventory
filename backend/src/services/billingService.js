import mongoose from 'mongoose';
import { Bill } from '../models/Bill.js';
import { BillCounter } from '../models/BillCounter.js';
import { Product } from '../models/Product.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../utils/errors.js';
import {
  calculateBillAmounts,
  isCountUnit,
  roundToThree,
  roundToTwo,
} from '../utils/money.js';

const MAX_TX_RETRIES = 5;

function isTransientTransactionError(err) {
  if (!err) return false;
  if (typeof err.hasErrorLabel === 'function') {
    if (
      err.hasErrorLabel('TransientTransactionError') ||
      err.hasErrorLabel('UnknownTransactionCommitResult')
    ) {
      return true;
    }
  }
  const labels = err.errorLabels || [];
  if (
    labels.includes('TransientTransactionError') ||
    labels.includes('UnknownTransactionCommitResult')
  ) {
    return true;
  }
  return err.code === 112 || err.codeName === 'WriteConflict';
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runInTransaction(workFn) {
  let lastError;

  for (let attempt = 1; attempt <= MAX_TX_RETRIES; attempt += 1) {
    const session = await mongoose.startSession();
    try {
      session.startTransaction({
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' },
      });

      const result = await workFn(session);

      await session.commitTransaction();
      return result;
    } catch (err) {
      await session.abortTransaction().catch(() => {});
      lastError = err;

      if (isTransientTransactionError(err) && attempt < MAX_TX_RETRIES) {
        const delayMs = 25 * attempt + Math.floor(Math.random() * 35);
        await sleep(delayMs);
        continue;
      }
      throw err;
    } finally {
      await session.endSession();
    }
  }

  throw lastError;
}

function validateCreateBillInput({ requestId, customerName, items }) {
  if (typeof requestId !== 'string' || !requestId.trim()) {
    throw new ValidationError('requestId is required for idempotent billing');
  }

  if (customerName !== undefined && typeof customerName !== 'string') {
    throw new ValidationError('customerName must be a string');
  }

  if (!Array.isArray(items) || items.length === 0) {
    throw new ValidationError('Bill must contain at least one item');
  }

  const seenProductIds = new Set();
  const normalizedItems = items.map((item, idx) => {
    if (!item || typeof item !== 'object') {
      throw new ValidationError(`Invalid item at index ${idx}`);
    }

    const { productId, quantity, expectedPrice } = item;

    if (!productId || !mongoose.Types.ObjectId.isValid(String(productId))) {
      throw new ValidationError(`Invalid productId at item index ${idx}`);
    }

    const idStr = String(productId);
    if (seenProductIds.has(idStr)) {
      throw new ValidationError('Duplicate product references are not allowed in a bill');
    }
    seenProductIds.add(idStr);

    const parsedQty = Number(quantity);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      throw new ValidationError(`Quantity must be a positive number at item index ${idx}`);
    }

    const normalizedQty = roundToThree(parsedQty);
    if (normalizedQty <= 0) {
      throw new ValidationError(`Quantity must be greater than zero at item index ${idx}`);
    }

    let parsedExpectedPrice;
    if (expectedPrice !== undefined && expectedPrice !== null) {
      parsedExpectedPrice = Number(expectedPrice);
      if (!Number.isFinite(parsedExpectedPrice) || parsedExpectedPrice < 0) {
        throw new ValidationError(`Invalid expectedPrice at item index ${idx}`);
      }
    }

    return {
      productId: idStr,
      quantity: normalizedQty,
      expectedPrice: parsedExpectedPrice,
    };
  });

  return {
    requestId: requestId.trim(),
    customerName: (customerName || '').trim(),
    items: normalizedItems,
  };
}

export async function createBill(payload, options = {}) {
  const input = validateCreateBillInput(payload || {});
  const { createdAtOverride } = options;

  // Fast idempotency check before starting a transaction
  const existingBill = await Bill.findOne({
    docType: 'BILL',
    requestId: input.requestId,
  }).lean();

  if (existingBill) {
    return { bill: existingBill, idempotent: true };
  }

  try {
    return await runInTransaction(async (session) => {
      const existingInTx = await Bill.findOne({
        docType: 'BILL',
        requestId: input.requestId,
      })
        .session(session)
        .lean();

      if (existingInTx) {
        return { bill: existingInTx, idempotent: true };
      }

      const productIds = input.items.map((item) => item.productId);
      const products = await Product.find({ _id: { $in: productIds } })
        .session(session)
        .lean();

      const productMap = new Map(products.map((p) => [String(p._id), p]));

      const pricedItems = [];

      for (const reqItem of input.items) {
        const product = productMap.get(reqItem.productId);
        if (!product) {
          throw new NotFoundError(`Product not found: ${reqItem.productId}`);
        }

        if (isCountUnit(product.unit) && !Number.isInteger(reqItem.quantity)) {
          throw new ValidationError(
            `Quantity for "${product.name}" (${product.unit}) must be a whole number`
          );
        }

        if (
          reqItem.expectedPrice !== undefined &&
          roundToTwo(reqItem.expectedPrice) !== roundToTwo(product.sellingPrice)
        ) {
          throw new ConflictError(
            `Price changed for "${product.name}". Please review the updated price before saving.`,
            'PRICE_CHANGED',
            {
              productId: String(product._id),
              productName: product.name,
              unit: product.unit,
              previousPrice: roundToTwo(reqItem.expectedPrice),
              currentPrice: roundToTwo(product.sellingPrice),
              availableStock: product.currentStock,
            }
          );
        }

        const updatedProduct = await Product.findOneAndUpdate(
          {
            _id: product._id,
            currentStock: { $gte: reqItem.quantity },
          },
          {
            $inc: { currentStock: -reqItem.quantity },
          },
          { new: true, session }
        ).lean();

        if (!updatedProduct) {
          throw new ConflictError(
            `Insufficient stock for "${product.name}": requested ${reqItem.quantity} ${product.unit}, available ${product.currentStock} ${product.unit}`,
            'INSUFFICIENT_STOCK',
            {
              productId: String(product._id),
              productName: product.name,
              unit: product.unit,
              requestedQuantity: reqItem.quantity,
              availableQuantity: product.currentStock,
            }
          );
        }

        pricedItems.push({
          productId: product._id,
          productName: product.name,
          unit: product.unit,
          sellingPrice: product.sellingPrice,
          quantity: reqItem.quantity,
        });
      }

      const counter = await BillCounter.findOneAndUpdate(
        { _id: 'bill_counter' },
        { $inc: { seq: 1 }, $setOnInsert: { docType: 'COUNTER' } },
        { upsert: true, new: true, session }
      ).lean();

      const billNumber = `BILL-${String(counter.seq).padStart(6, '0')}`;
      const financials = calculateBillAmounts(pricedItems);

      const billDoc = {
        docType: 'BILL',
        billNumber,
        requestId: input.requestId,
        customerName: input.customerName,
        items: financials.items,
        subtotal: financials.subtotal,
        gstRate: financials.gstRate,
        gstAmount: financials.gstAmount,
        grandTotal: financials.grandTotal,
        status: 'COMPLETED',
        returnedAt: null,
        ...(createdAtOverride ? { createdAt: createdAtOverride, updatedAt: createdAtOverride } : {}),
      };

      const [created] = await Bill.create([billDoc], { session });

      return { bill: created.toObject(), idempotent: false };
    });
  } catch (err) {
    // Handle race condition where two identical requestIds arrive simultaneously
    if (err?.code === 11000 && err?.keyPattern?.requestId) {
      const existing = await Bill.findOne({
        docType: 'BILL',
        requestId: input.requestId,
      }).lean();
      if (existing) {
        return { bill: existing, idempotent: true };
      }
    }
    throw err;
  }
}

export async function returnBill(billId) {
  if (!mongoose.Types.ObjectId.isValid(billId)) {
    throw new ValidationError('Invalid bill ID');
  }

  return runInTransaction(async (session) => {
    const updatedBill = await Bill.findOneAndUpdate(
      { _id: billId, docType: 'BILL', status: 'COMPLETED' },
      { $set: { status: 'RETURNED', returnedAt: new Date() } },
      { new: true, session }
    ).lean();

    if (!updatedBill) {
      const existing = await Bill.findOne({ _id: billId, docType: 'BILL' })
        .session(session)
        .lean();

      if (!existing) {
        throw new NotFoundError('Bill not found');
      }

      throw new ConflictError('Bill has already been returned', 'ALREADY_RETURNED');
    }

    for (const item of updatedBill.items) {
      await Product.updateOne(
        { _id: item.productId },
        { $inc: { currentStock: item.quantity } },
        { session }
      );
    }

    return updatedBill;
  });
}
