import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, 'Username is required'],
      unique: true,
      trim: true,
      lowercase: true,
      minlength: [3, 'Username must be at least 3 characters'],
      maxlength: [50, 'Username cannot exceed 50 characters'],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    displayName: {
      type: String,
      required: [true, 'Display name is required'],
      trim: true,
      maxlength: [100, 'Display name cannot exceed 100 characters'],
    },
    counterId: {
      type: String,
      required: [true, 'Counter ID is required'],
      trim: true,
    },
    counterName: {
      type: String,
      required: [true, 'Counter name is required'],
      trim: true,
    },
    role: {
      type: String,
      enum: ['CASHIER', 'MANAGER', 'ADMIN'],
      default: 'CASHIER',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    collection: 'users',
  }
);

userSchema.index({ counterId: 1 });

export const User = mongoose.models.User || mongoose.model('User', userSchema);
