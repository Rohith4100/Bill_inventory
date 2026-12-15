import mongoose from 'mongoose';
import { Bill } from '../models/Bill.js';
import { BillCounter } from '../models/BillCounter.js';
import { Product } from '../models/Product.js';
import { PAYMENT_METHODS } from '../utils/constants.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../utils/errors.js';
import {
  calculateBillAmounts,
  fromPaise,
  isCountUnit,
  roundToThree,
  roundToTwo,
  toPaise,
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

function validatePaymentInput(payment) {
  if (!payment || typeof payment !== 'object') {
    throw new ValidationError('Payment details are required');
  }

  const { method, provider, amountReceived, transactionReference, confirmed } = payment;

  if (!PAYMENT_METHODS.includes(method)) {
    throw new ValidationError(`Payment method must be one of: ${PAYMENT_METHODS.join(', ')}`);
  }

  if (method === 'CASH') {
    const parsedReceived = Number(amountReceived);
    if (
      amountReceived === '' ||
      amountReceived === null ||
      amountReceived === undefined ||
      !Number.isFinite(parsedReceived) ||
      parsedReceived <= 0
    ) {
      throw new ValidationError('Valid cash amount received is required');
    }
    return {
      method: 'CASH',
      provider: '',
      amountReceived: roundToTwo(parsedReceived),
      transactionReference: '',
      confirmed: true,
    };
  }

  // UPI or WALLET
  if (typeof provider !== 'string' || !provider.trim()) {
    throw new ValidationError(
      `${method === 'UPI' ? 'UPI application' : 'Wallet provider'} is required`
    );
  }
  if (confirmed !== true) {
    throw new ValidationError(
      `Manual payment confirmation is required before completing a ${method} bill`
    );
  }

  return {
    method,
    provider: provider.trim(),
    transactionReference:
      typeof transactionReference === 'string' ? transactionReference.trim() : '',
    confirmed: true,
  };
}

function validateCreateBillInput({ requestId, customerName, items, payment, offerPercent }) {
  if (typeof requestId !== 'string' || !requestId.trim()) {
    throw new ValidationError('requestId is required for idempotent billing');
  }

  if (customerName !== undefined && typeof customerName !== 'string') {
    throw new ValidationError('customerName must be a string');
  }

  let normalizedOfferPercent = 0;
  if (offerPercent !== undefined && offerPercent !== null && offerPercent !== '') {
    const parsedOffer = Number(offerPercent);
    if (!Number.isFinite(parsedOffer) || parsedOffer < 0 || parsedOffer > 100) {
      throw new ValidationError('Offer percentage must be a valid number between 0 and 100');
    }
    normalizedOfferPercent = roundToTwo(parsedOffer);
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

  const normalizedPayment = validatePaymentInput(payment);

  return {
    requestId: requestId.trim(),
    customerName: (customerName || '').trim(),
    items: normalizedItems,
    payment: normalizedPayment,
    offerPercent: normalizedOfferPercent,
  };
}

export async function createBill(payload, user = null, options = {}) {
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

        if (product.isActive === false) {
          throw new ConflictError(
            `${product.name}: This product is no longer available. Please remove it from the bill.`,
            'PRODUCT_INACTIVE',
            {
              productId: String(product._id),
              productName: product.name,
            }
          );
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
            isActive: { $ne: false },
            currentStock: { $gte: reqItem.quantity },
          },
          {
            $inc: { currentStock: -reqItem.quantity },
          },
          { new: true, session }
        ).lean();

        if (!updatedProduct) {
          const latest = await Product.findById(product._id).session(session).lean();
          if (!latest || latest.isActive === false) {
            throw new ConflictError(
              `${product.name}: This product is no longer available. Please remove it from the bill.`,
              'PRODUCT_INACTIVE',
              {
                productId: String(product._id),
                productName: product.name,
              }
            );
          }

          throw new ConflictError(
            `Insufficient stock for "${product.name}": requested ${reqItem.quantity} ${product.unit}, available ${latest.currentStock} ${product.unit}`,
            'INSUFFICIENT_STOCK',
            {
              productId: String(product._id),
              productName: product.name,
              unit: product.unit,
              requestedQuantity: reqItem.quantity,
              availableQuantity: latest.currentStock,
            }
          );
        }

        pricedItems.push({
          productId: product._id,
          productName: product.name,
          imageUrl: product.imageUrl || '',
          unit: product.unit,
          sellingPrice: product.sellingPrice,
          quantity: reqItem.quantity,
        });
      }

      const financials = calculateBillAmounts(pricedItems, input.offerPercent);
      const grandTotalPaise = toPaise(financials.grandTotal);

      // Build authoritative payment record
      let paymentRecord;
      if (input.payment.method === 'CASH') {
        const receivedPaise = toPaise(input.payment.amountReceived);
        if (receivedPaise < grandTotalPaise) {
          throw new ValidationError(
            `Cash received (${fromPaise(receivedPaise).toFixed(2)}) is less than grand total (${financials.grandTotal.toFixed(2)})`
          );
        }
        paymentRecord = {
          method: 'CASH',
          provider: '',
          amountReceived: fromPaise(receivedPaise),
          changeReturned: fromPaise(receivedPaise - grandTotalPaise),
          transactionReference: '',
          status: 'PAID',
          verificationMode: 'COUNTER_CASH',
          paidAt: createdAtOverride || new Date(),
        };
      } else {
        paymentRecord = {
          method: input.payment.method,
          provider: input.payment.provider,
          amountReceived: financials.grandTotal,
          changeReturned: 0,
          transactionReference: input.payment.transactionReference,
          status: 'PAID',
          verificationMode: 'MANUAL_CONFIRMATION',
          paidAt: createdAtOverride || new Date(),
        };
      }

      const counter = await BillCounter.findOneAndUpdate(
        { _id: 'bill_counter' },
        { $inc: { seq: 1 }, $setOnInsert: { docType: 'COUNTER' } },
        { upsert: true, new: true, session }
      ).lean();

      const billNumber = `BILL-${String(counter.seq).padStart(6, '0')}`;

      const billDoc = {
        docType: 'BILL',
        billNumber,
        requestId: input.requestId,
        customerName: input.customerName,
        counterId: user?.counterId || null,
        counterName: user?.counterName || null,
        billedBy: {
          userId: user?.userId || null,
          displayName: user?.displayName || null,
        },
        items: financials.items,
        subtotal: financials.subtotal,
        offerPercent: financials.offerPercent,
        offerAmount: financials.offerAmount,
        taxableSubtotal: financials.taxableSubtotal,
        gstRate: financials.gstRate,
        gstAmount: financials.gstAmount,
        grandTotal: financials.grandTotal,
        payment: paymentRecord,
        status: 'COMPLETED',
        returnedAt: null,
        refund: {
          amount: 0,
          status: 'NOT_APPLICABLE',
          note: '',
        },
        ...(createdAtOverride ? { createdAt: createdAtOverride, updatedAt: createdAtOverride } : {}),
      };

      const [created] = await Bill.create([billDoc], { session });

      return { bill: created.toObject(), idempotent: false };
    });
  } catch (err) {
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

export async function returnBill(billId, user = null, options = {}) {
  if (!mongoose.Types.ObjectId.isValid(billId)) {
    throw new ValidationError('Invalid bill ID');
  }

  const { refundConfirmed = false, refundNote = '' } = options || {};

  return runInTransaction(async (session) => {
    const existing = await Bill.findOne({ _id: billId, docType: 'BILL' })
      .session(session)
      .lean();

    if (!existing) {
      throw new NotFoundError('Bill not found');
    }

    if (existing.status === 'RETURNED') {
      throw new ConflictError('Bill has already been returned', 'ALREADY_RETURNED');
    }

    const paymentMethod = existing.payment?.method;
    const defaultNote =
      paymentMethod === 'CASH'
        ? 'Manual cash refund at counter'
        : paymentMethod
          ? `Manual ${paymentMethod} refund verification required (no automatic gateway refund)`
          : 'Manual refund handling required';

    const updatedBill = await Bill.findOneAndUpdate(
      { _id: billId, docType: 'BILL', status: 'COMPLETED' },
      {
        $set: {
          status: 'RETURNED',
          returnedAt: new Date(),
          returnedBy: {
            userId: user?.userId || null,
            displayName: user?.displayName || null,
            counterName: user?.counterName || null,
          },
          refund: {
            amount: existing.grandTotal,
            status: refundConfirmed ? 'MANUAL_CONFIRMED' : 'MANUAL_PENDING',
            note: (typeof refundNote === 'string' && refundNote.trim()) || defaultNote,
          },
        },
      },
      { new: true, session }
    ).lean();

    if (!updatedBill) {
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
