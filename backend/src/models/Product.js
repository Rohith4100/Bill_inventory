import mongoose from 'mongoose';
import { ALLOWED_UNITS, roundToTwo, roundToThree } from '../utils/money.js';

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
      minlength: [1, 'Product name cannot be empty'],
      maxlength: [150, 'Product name cannot exceed 150 characters'],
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
  },
  {
    timestamps: true,
    collection: 'products',
  }
);

productSchema.index({ name: 1 });
productSchema.index({ currentStock: 1 });

export const Product = mongoose.models.Product || mongoose.model('Product', productSchema);
