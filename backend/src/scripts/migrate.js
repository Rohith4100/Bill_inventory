import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { Product } from '../models/Product.js';
import { DEFAULT_PRODUCT_IMAGE } from '../utils/constants.js';
import { buildNormalizedProductKey } from '../utils/money.js';
import { CATALOGUE_SEED_PRODUCTS } from './catalogueData.js';
import { seedDemoUsers } from './seedUsers.js';

dotenv.config();

/**
 * Safe migration script for existing MongoDB databases:
 * - Preserves all existing product stock, prices, and images.
 * - Sets isActive: true only where missing, plus deletedAt: null, deletedBy: null, description, normalizedKey.
 * - Populates missing category and imageUrl on existing products.
 * - Seeds demo counter users only if they do not already exist.
 */
async function migrate() {
  await connectDB(process.env.MONGODB_URI);

  const catalogueMap = new Map(
    CATALOGUE_SEED_PRODUCTS.map((p) => [p.name.toLowerCase(), p])
  );

  const existingProducts = await Product.find({}).lean();
  let updatedProducts = 0;

  for (const prod of existingProducts) {
    const matched = catalogueMap.get(prod.name.toLowerCase());
    const updates = {};

    const resolvedCategory = prod.category || matched?.category || 'Hand Tools';
    if (!prod.category) {
      updates.category = resolvedCategory;
    }
    if (!prod.imageUrl) {
      updates.imageUrl = matched?.imageUrl || DEFAULT_PRODUCT_IMAGE;
    }
    if (prod.isActive === undefined) {
      updates.isActive = true;
    }
    if (prod.deletedAt === undefined) {
      updates.deletedAt = null;
    }
    if (prod.deletedBy === undefined) {
      updates.deletedBy = null;
    }
    if (prod.description === undefined) {
      updates.description = '';
    }
    const expectedKey = buildNormalizedProductKey(prod.name, resolvedCategory, prod.unit);
    if (prod.normalizedKey !== expectedKey) {
      updates.normalizedKey = expectedKey;
    }

    if (Object.keys(updates).length > 0) {
      await Product.updateOne({ _id: prod._id }, { $set: updates });
      updatedProducts += 1;
    }
  }

  const createdUsers = await seedDemoUsers();

  console.log(
    `Migration complete: updated ${updatedProducts} product(s), created ${createdUsers} demo user(s).`
  );
  await mongoose.disconnect();
}

migrate().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
