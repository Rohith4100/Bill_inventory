import mongoose from 'mongoose';
import { Bill } from '../models/Bill.js';
import { BillCounter } from '../models/BillCounter.js';
import { Product } from '../models/Product.js';
import { User } from '../models/User.js';

const cached = globalThis.__mongooseCache || {
  conn: null,
  promise: null,
  initialized: false,
};
globalThis.__mongooseCache = cached;

function resolveDbName(uri) {
  try {
    const parsed = new URL(uri);
    const pathname = parsed.pathname.replace(/^\/+/, '');
    return pathname || process.env.MONGODB_DB_NAME || 'hardwarehub';
  } catch {
    return process.env.MONGODB_DB_NAME || 'hardwarehub';
  }
}

export async function initializeDatabase() {
  if (cached.initialized) return;

  await Promise.all([
    Product.createIndexes(),
    Bill.createIndexes(),
    User.createIndexes(),
  ]);

  await BillCounter.updateOne(
    { _id: 'bill_counter' },
    { $setOnInsert: { docType: 'COUNTER', seq: 0 } },
    { upsert: true }
  );

  cached.initialized = true;
}

export async function connectDB(uri = process.env.MONGODB_URI) {
  if (cached.conn && mongoose.connection.readyState === 1) {
    if (!cached.initialized) {
      await initializeDatabase();
    }
    return cached.conn;
  }

  if (!uri) {
    throw new Error('MONGODB_URI environment variable is not defined');
  }

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(uri, {
        dbName: resolveDbName(uri),
        bufferCommands: false,
        maxPoolSize: 10,
      })
      .then((mongooseInstance) => mongooseInstance);
  }

  try {
    cached.conn = await cached.promise;
    await initializeDatabase();
    return cached.conn;
  } catch (error) {
    cached.promise = null;
    cached.conn = null;
    cached.initialized = false;
    throw error;
  }
}

export function resetDbCache() {
  cached.conn = null;
  cached.promise = null;
  cached.initialized = false;
}
