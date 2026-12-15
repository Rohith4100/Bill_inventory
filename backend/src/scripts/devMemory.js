import { MongoMemoryReplSet } from 'mongodb-memory-server';
import app from '../app.js';
import { connectDB } from '../config/db.js';
import { Product } from '../models/Product.js';
import { User } from '../models/User.js';
import { createBill } from '../services/billingService.js';
import { CATALOGUE_SEED_PRODUCTS } from './catalogueData.js';
import { seedDemoUsers } from './seedUsers.js';

const PORT = process.env.PORT || 5000;

async function startWithMemoryDb() {
  console.log('Starting in-memory MongoDB Replica Set for local preview...');
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  const uri = replSet.getUri();
  process.env.MONGODB_URI = uri;

  await connectDB(uri);

  await seedDemoUsers();
  const users = await User.find({ username: { $in: ['counter1', 'counter2'] } }).lean();
  const c1 = users.find((u) => u.username === 'counter1');
  const c2 = users.find((u) => u.username === 'counter2');

  const inserted = await Product.insertMany(CATALOGUE_SEED_PRODUCTS);
  const byName = new Map(inserted.map((p) => [p.name, p]));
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
    const userObj = {
      userId: String(b.user._id),
      displayName: b.user.displayName,
      counterId: b.user.counterId,
      counterName: b.user.counterName,
    };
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

  console.log(
    `Seeded ${inserted.length} products, 2 demo counter accounts, and ${sampleBills.length} sample bills.`
  );

  app.listen(PORT, () => {
    console.log(`HardwareHub backend running at http://localhost:${PORT}`);
  });
}

startWithMemoryDb().catch((err) => {
  console.error('Failed to start local dev server:', err);
  process.exit(1);
});
