import mongoose from 'mongoose';
import { Product } from '../models/Product.js';
import { NotFoundError, ValidationError } from '../utils/errors.js';
import {
  ALLOWED_UNITS,
  isCountUnit,
  roundToThree,
  roundToTwo,
} from '../utils/money.js';

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function validateFiniteNonNegative(value, fieldName) {
  const num = Number(value);
  if (value === '' || value === null || value === undefined || !Number.isFinite(num) || num < 0) {
    throw new ValidationError(`${fieldName} must be a valid non-negative number`);
  }
  return num;
}

function validateStockForUnit(stock, unit, fieldName = 'Stock') {
  if (isCountUnit(unit) && !Number.isInteger(stock)) {
    throw new ValidationError(`${fieldName} must be a whole number for unit "${unit}"`);
  }
}

export async function listProducts(req, res, next) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const stockFilter = req.query.stockStatus || req.query.filter || 'all';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const query = {};

    if (search) {
      query.name = { $regex: escapeRegex(search), $options: 'i' };
    }

    if (stockFilter === 'in_stock') {
      query.currentStock = { $gte: 10 };
    } else if (stockFilter === 'low_stock') {
      query.currentStock = { $gt: 0, $lt: 10 };
    } else if (stockFilter === 'out_of_stock') {
      query.currentStock = 0;
    }

    const [products, total, summaryAgg] = await Promise.all([
      Product.find(query).sort({ name: 1, _id: 1 }).skip(skip).limit(limit).lean(),
      Product.countDocuments(query),
      Product.aggregate([
        {
          $group: {
            _id: null,
            totalProducts: { $sum: 1 },
            inStock: {
              $sum: { $cond: [{ $gte: ['$currentStock', 10] }, 1, 0] },
            },
            lowStock: {
              $sum: {
                $cond: [
                  { $and: [{ $gt: ['$currentStock', 0] }, { $lt: ['$currentStock', 10] }] },
                  1,
                  0,
                ],
              },
            },
            outOfStock: {
              $sum: { $cond: [{ $eq: ['$currentStock', 0] }, 1, 0] },
            },
          },
        },
      ]),
    ]);

    const summary = summaryAgg[0] || {
      totalProducts: 0,
      inStock: 0,
      lowStock: 0,
      outOfStock: 0,
    };
    delete summary._id;

    res.json({
      success: true,
      data: products,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      summary,
    });
  } catch (err) {
    next(err);
  }
}

export async function createProduct(req, res, next) {
  try {
    const { name, unit, sellingPrice, currentStock } = req.body || {};

    if (typeof name !== 'string' || !name.trim()) {
      throw new ValidationError('Product name is required');
    }
    if (!ALLOWED_UNITS.includes(unit)) {
      throw new ValidationError(`Unit must be one of: ${ALLOWED_UNITS.join(', ')}`);
    }

    const parsedPrice = validateFiniteNonNegative(sellingPrice, 'Selling price');
    const parsedStock = validateFiniteNonNegative(currentStock, 'Initial stock');
    validateStockForUnit(parsedStock, unit, 'Initial stock');

    const product = await Product.create({
      name: name.trim(),
      unit,
      sellingPrice: roundToTwo(parsedPrice),
      currentStock: roundToThree(parsedStock),
    });

    res.status(201).json({
      success: true,
      data: product,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateProduct(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid product ID');
    }

    const { name, unit, sellingPrice, restockQuantity } = req.body || {};

    // Atomic restock path
    if (restockQuantity !== undefined && restockQuantity !== null) {
      const qty = Number(restockQuantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new ValidationError('Restock quantity must be a positive number');
      }

      const existing = await Product.findById(id).lean();
      if (!existing) {
        throw new NotFoundError('Product not found');
      }

      validateStockForUnit(qty, existing.unit, 'Restock quantity');

      const updated = await Product.findByIdAndUpdate(
        id,
        { $inc: { currentStock: roundToThree(qty) } },
        { new: true, runValidators: true }
      ).lean();

      return res.json({
        success: true,
        data: updated,
      });
    }

    // Metadata / price edit path
    const updateFields = {};
    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim()) {
        throw new ValidationError('Product name cannot be empty');
      }
      updateFields.name = name.trim();
    }

    if (sellingPrice !== undefined) {
      const parsedPrice = validateFiniteNonNegative(sellingPrice, 'Selling price');
      updateFields.sellingPrice = roundToTwo(parsedPrice);
    }

    if (unit !== undefined) {
      if (!ALLOWED_UNITS.includes(unit)) {
        throw new ValidationError(`Unit must be one of: ${ALLOWED_UNITS.join(', ')}`);
      }
      updateFields.unit = unit;
    }

    if (Object.keys(updateFields).length === 0) {
      throw new ValidationError('No valid fields provided for update');
    }

    const updated = await Product.findByIdAndUpdate(
      id,
      { $set: updateFields },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      throw new NotFoundError('Product not found');
    }

    res.json({
      success: true,
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}
