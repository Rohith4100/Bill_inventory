import mongoose from 'mongoose';

const billItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    productName: {
      type: String,
      required: true,
      trim: true,
    },
    unit: {
      type: String,
      required: true,
    },
    sellingPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    quantity: {
      type: Number,
      required: true,
      min: [0.001, 'Quantity must be positive'],
    },
    lineTotal: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const billSchema = new mongoose.Schema(
  {
    docType: {
      type: String,
      default: 'BILL',
      enum: ['BILL'],
      immutable: true,
    },
    billNumber: {
      type: String,
      required: true,
      trim: true,
    },
    requestId: {
      type: String,
      required: true,
      trim: true,
    },
    customerName: {
      type: String,
      trim: true,
      default: '',
      maxlength: [120, 'Customer name cannot exceed 120 characters'],
    },
    items: {
      type: [billItemSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'Bill must contain at least one item',
      },
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
    gstRate: {
      type: Number,
      required: true,
      default: 18,
    },
    gstAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    grandTotal: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ['COMPLETED', 'RETURNED'],
      default: 'COMPLETED',
    },
    returnedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'bills',
  }
);

billSchema.index(
  { billNumber: 1 },
  { unique: true, partialFilterExpression: { docType: 'BILL' } }
);
billSchema.index(
  { requestId: 1 },
  { unique: true, partialFilterExpression: { docType: 'BILL' } }
);
billSchema.index({ docType: 1, createdAt: -1 });
billSchema.index({ docType: 1, status: 1, createdAt: -1 });

export const Bill = mongoose.models.Bill || mongoose.model('Bill', billSchema);
