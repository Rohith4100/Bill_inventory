import mongoose from 'mongoose';
import { DEFAULT_PRODUCT_IMAGE, PRODUCT_CATEGORIES } from '../utils/constants.js';
import {
  ALLOWED_UNITS,
  buildNormalizedProductKey,
  roundToThree,
  roundToTwo,
} from '../utils/money.js';

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
      minlength: [1, 'Product name cannot be empty'],
      maxlength: [150, 'Product name cannot exceed 150 characters'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: {
        values: PRODUCT_CATEGORIES,
        message: `Category must be one of: ${PRODUCT_CATEGORIES.join(', ')}`,
      },
      default: 'Hand Tools',
    },
    imageUrl: {
      type: String,
      trim: true,
      default: DEFAULT_PRODUCT_IMAGE,
    },
    unit: {
      type: String,
      required: [true, 'Unit is required'],
      enum: {
        values: ALLOWED_UNITS,
        message: `Unit must be one of: ${ALLOWED_UNITS.join(', ')}`,
      },
    },
    sellingPrice: {
      type: Number,
      required: [true, 'Selling price is required'],
      min: [0, 'Selling price cannot be negative'],
      set: (v) => roundToTwo(v),
    },
    currentStock: {
      type: Number,
      required: [true, 'Current stock is required'],
      min: [0, 'Stock cannot be negative'],
      set: (v) => roundToThree(v),
    },
    normalizedKey: {
      type: String,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'products',
  }
);

productSchema.pre('save', function setNormalizedKey(next) {
  this.normalizedKey = buildNormalizedProductKey(this.name, this.category, this.unit);
  next();
});

productSchema.index({ name: 1 });
productSchema.index({ category: 1 });
productSchema.index({ isActive: 1, currentStock: 1 });
productSchema.index(
  { normalizedKey: 1 },
  {
    unique: true,
    partialFilterExpression: { isActive: true, normalizedKey: { $type: 'string' } },
  }
);

export const Product = mongoose.models.Product || mongoose.model('Product', productSchema);
