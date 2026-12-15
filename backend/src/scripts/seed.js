import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { Bill } from '../models/Bill.js';
import { BillCounter } from '../models/BillCounter.js';
import { Product } from '../models/Product.js';
import { User } from '../models/User.js';
import { createBill } from '../services/billingService.js';
import { CATALOGUE_SEED_PRODUCTS } from './catalogueData.js';
import { seedDemoUsers } from './seedUsers.js';

dotenv.config();

async function seed() {
  const withSampleBills = !process.argv.includes('--products-only');

  await connectDB(process.env.MONGODB_URI);

  await seedDemoUsers();
  const users = await User.find({ username: { $in: ['counter1', 'counter2'] } }).lean();
  const c1 = users.find((u) => u.username === 'counter1');
  const c2 = users.find((u) => u.username === 'counter2');

  const existingProducts = await Product.countDocuments();
  if (existingProducts > 0 && !process.argv.includes('--force')) {
    console.log(
      `Database already has ${existingProducts} products. Pass --force to wipe and reseed.`
    );
    await mongoose.disconnect();
    return;
  }

  if (process.argv.includes('--force')) {
    await Product.deleteMany({});
    await Bill.deleteMany({ docType: 'BILL' });
    await BillCounter.updateOne(
      { _id: 'bill_counter' },
      { $set: { docType: 'COUNTER', seq: 0 } },
      { upsert: true }
    );
  }

  const insertedProducts = await Product.insertMany(CATALOGUE_SEED_PRODUCTS);
  console.log(`Seeded ${insertedProducts.length} hardware products.`);

  if (withSampleBills) {
    const byName = new Map(insertedProducts.map((p) => [p.name, p]));
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    const sampleBills = [
      {
        requestId: 'seed-bill-001',
        customerName: 'Arjun Patel',
        user: c1,
        createdAt: new Date(now - 3 * dayMs),
        payment: { method: 'CASH', amountReceived: 2500 },
        items: [
          { productId: byName.get('OPC 53 Grade Cement (50kg Bag)')._id, quantity: 4 },
          { productId: byName.get('MS Wire Nails 2 inch')._id, quantity: 2.5 },
        ],
      },
      {
        requestId: 'seed-bill-002',
        customerName: 'Vikram Electricals',
        user: c2,
        createdAt: new Date(now - 2 * dayMs),
        payment: {
          method: 'UPI',
          provider: 'Google Pay',
          transactionReference: 'UPI4291084721',
          confirmed: true,
        },
        items: [
          { productId: byName.get('FR Copper Electrical Wire 1.5 sq.mm (Red)')._id, quantity: 25 },
          { productId: byName.get('PVC Electrical Insulation Tape')._id, quantity: 5 },
          { productId: byName.get('Combination Pliers 8 inch (Insulated)')._id, quantity: 1 },
        ],
      },
      {
        requestId: 'seed-bill-003',
        customerName: 'Meera Constructions',
        user: c1,
        createdAt: new Date(now - 1 * dayMs),
        payment: {
          method: 'WALLET',
          provider: 'Paytm Wallet',
          transactionReference: 'PTM88392019',
          confirmed: true,
        },
        items: [
          { productId: byName.get('PVC Pipe 1 inch (Heavy Duty)')._id, quantity: 12 },
          { productId: byName.get('CPVC Elbow 1 inch (90 Degree)')._id, quantity: 6 },
          { productId: byName.get('PTFE Teflon Thread Seal Tape')._id, quantity: 4 },
        ],
      },
      {
        requestId: 'seed-bill-004',
        customerName: 'Walk-in Customer',
        user: c2,
        createdAt: new Date(now - 2 * 60 * 60 * 1000),
        payment: { method: 'CASH', amountReceived: 700 },
        items: [
          { productId: byName.get('Claw Hammer 500g (Fiberglass Handle)')._id, quantity: 1 },
          { productId: byName.get('Paint Brush 3 inch (Pure Bristle)')._id, quantity: 2 },
        ],
      },
    ];

    for (const b of sampleBills) {
      const userObj = b.user
        ? {
            userId: String(b.user._id),
            displayName: b.user.displayName,
            counterId: b.user.counterId,
            counterName: b.user.counterName,
          }
        : null;
      await createBill(
        {
          requestId: b.requestId,
          customerName: b.customerName,
          items: b.items,
          payment: b.payment,
        },
        userObj,
        { createdAtOverride: b.createdAt }
      );
    }
    console.log(`Seeded ${sampleBills.length} sample historical bills.`);
  }

  await mongoose.disconnect();
  console.log('Seeding completed successfully.');
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
