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
    imageUrl: {
      type: String,
      trim: true,
      default: '',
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

const paymentSchema = new mongoose.Schema(
  {
    method: {
      type: String,
      enum: ['CASH', 'UPI', 'WALLET'],
      required: true,
    },
    provider: {
      type: String,
      trim: true,
      default: '',
    },
    amountReceived: {
      type: Number,
      required: true,
      min: 0,
    },
    changeReturned: {
      type: Number,
      default: 0,
      min: 0,
    },
    transactionReference: {
      type: String,
      trim: true,
      default: '',
      maxlength: [100, 'Transaction reference cannot exceed 100 characters'],
    },
    status: {
      type: String,
      enum: ['PAID'],
      default: 'PAID',
    },
    verificationMode: {
      type: String,
      enum: ['COUNTER_CASH', 'MANUAL_CONFIRMATION'],
      default: 'COUNTER_CASH',
    },
    paidAt: {
      type: Date,
      default: Date.now,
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
    counterId: {
      type: String,
      trim: true,
      default: null,
    },
    counterName: {
      type: String,
      trim: true,
      default: null,
    },
    billedBy: {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null,
      },
      displayName: {
        type: String,
        trim: true,
        default: null,
      },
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
    offerPercent: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    offerAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    taxableSubtotal: {
      type: Number,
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
    payment: {
      type: paymentSchema,
      default: null,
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
    returnedBy: {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null,
      },
      displayName: {
        type: String,
        trim: true,
        default: null,
      },
      counterName: {
        type: String,
        trim: true,
        default: null,
      },
    },
    refund: {
      amount: {
        type: Number,
        default: 0,
        min: 0,
      },
      status: {
        type: String,
        enum: ['NOT_APPLICABLE', 'MANUAL_PENDING', 'MANUAL_CONFIRMED'],
        default: 'NOT_APPLICABLE',
      },
      note: {
        type: String,
        trim: true,
        default: '',
      },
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
billSchema.index({ docType: 1, counterId: 1, createdAt: -1 });
billSchema.index({ docType: 1, 'payment.method': 1, createdAt: -1 });

export const Bill = mongoose.models.Bill || mongoose.model('Bill', billSchema);
