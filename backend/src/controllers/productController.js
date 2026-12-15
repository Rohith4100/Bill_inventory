import { v2 as cloudinary } from 'cloudinary';
import mongoose from 'mongoose';
import { Product } from '../models/Product.js';
import {
  DEFAULT_PRODUCT_IMAGE,
  PRODUCT_CATEGORIES,
  isValidImageUrl,
} from '../utils/constants.js';
import { AppError, NotFoundError, ValidationError } from '../utils/errors.js';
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
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const query = {};

    if (search) {
      query.name = { $regex: escapeRegex(search), $options: 'i' };
    }

    if (category && category !== 'All Products' && category !== 'all') {
      query.category = category;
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
    const { name, category, imageUrl, unit, sellingPrice, currentStock } = req.body || {};

    if (typeof name !== 'string' || !name.trim()) {
      throw new ValidationError('Product name is required');
    }

    const resolvedCategory = category || 'Hand Tools';
    if (!PRODUCT_CATEGORIES.includes(resolvedCategory)) {
      throw new ValidationError(`Category must be one of: ${PRODUCT_CATEGORIES.join(', ')}`);
    }

    if (!isValidImageUrl(imageUrl)) {
      throw new ValidationError('Image URL must be a valid http(s) URL or /images/ path');
    }

    if (!ALLOWED_UNITS.includes(unit)) {
      throw new ValidationError(`Unit must be one of: ${ALLOWED_UNITS.join(', ')}`);
    }

    const parsedPrice = validateFiniteNonNegative(sellingPrice, 'Selling price');
    const parsedStock = validateFiniteNonNegative(currentStock, 'Initial stock');
    validateStockForUnit(parsedStock, unit, 'Initial stock');

    const product = await Product.create({
      name: name.trim(),
      category: resolvedCategory,
      imageUrl: imageUrl?.trim() || DEFAULT_PRODUCT_IMAGE,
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

    const { name, category, imageUrl, unit, sellingPrice, restockQuantity } = req.body || {};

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

    // Metadata / price / image edit path
    const updateFields = {};
    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim()) {
        throw new ValidationError('Product name cannot be empty');
      }
      updateFields.name = name.trim();
    }

    if (category !== undefined) {
      if (!PRODUCT_CATEGORIES.includes(category)) {
        throw new ValidationError(`Category must be one of: ${PRODUCT_CATEGORIES.join(', ')}`);
      }
      updateFields.category = category;
    }

    if (imageUrl !== undefined) {
      if (!isValidImageUrl(imageUrl)) {
        throw new ValidationError('Image URL must be a valid http(s) URL or /images/ path');
      }
      updateFields.imageUrl = imageUrl.trim() || DEFAULT_PRODUCT_IMAGE;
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

export async function uploadProductImage(req, res, next) {
  try {
    if (!req.file) {
      throw new ValidationError('No image file uploaded');
    }

    const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
    if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
      throw new AppError(
        'Cloud image storage (Cloudinary) is not configured on this server. Please provide an image URL or select a local catalogue image.',
        501,
        'UPLOAD_NOT_CONFIGURED'
      );
    }

    cloudinary.config({
      cloud_name: CLOUDINARY_CLOUD_NAME,
      api_key: CLOUDINARY_API_KEY,
      api_secret: CLOUDINARY_API_SECRET,
    });

    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: 'hardwarehub/products',
          resource_type: 'image',
        },
        (err, uploaded) => {
          if (err) reject(err);
          else resolve(uploaded);
        }
      );
      stream.end(req.file.buffer);
    });

    res.json({
      success: true,
      data: {
        imageUrl: result.secure_url,
        storage: 'cloudinary',
      },
    });
  } catch (err) {
    next(err);
  }
}
