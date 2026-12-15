import mongoose from 'mongoose';

const billCounterSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: 'bill_counter',
    },
    docType: {
      type: String,
      default: 'COUNTER',
      enum: ['COUNTER'],
      immutable: true,
    },
    seq: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    collection: 'bills',
    versionKey: false,
  }
);

export const BillCounter =
  mongoose.models.BillCounter || mongoose.model('BillCounter', billCounterSchema);
