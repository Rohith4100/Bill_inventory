import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { Bill } from '../models/Bill.js';
import { BillCounter } from '../models/BillCounter.js';
import { Product } from '../models/Product.js';
import { createBill } from '../services/billingService.js';

dotenv.config();

const SAMPLE_PRODUCTS = [
  // Hammers & Hand Tools
  { name: 'Claw Hammer 500g (Fiberglass Handle)', unit: 'piece', sellingPrice: 340, currentStock: 24 },
  { name: 'Flathead & Phillips Screwdriver Set (6 Pcs)', unit: 'set', sellingPrice: 420, currentStock: 15 },
  { name: 'Adjustable Spanner 10 inch (Chrome Vanadium)', unit: 'piece', sellingPrice: 285, currentStock: 8 }, // low stock
  { name: 'Combination Pliers 8 inch (Insulated)', unit: 'piece', sellingPrice: 210, currentStock: 18 },
  { name: 'Steel Measuring Tape 5 Meter', unit: 'piece', sellingPrice: 175, currentStock: 6 }, // low stock
  { name: 'Hacksaw Frame with 2 Blades', unit: 'piece', sellingPrice: 260, currentStock: 14 },

  // Fasteners: Nails, Nuts, Bolts
  { name: 'MS Wire Nails 2 inch', unit: 'kg', sellingPrice: 115, currentStock: 45.5 },
  { name: 'Concrete Steel Nails 1.5 inch', unit: 'kg', sellingPrice: 160, currentStock: 7.5 }, // low stock
  { name: 'Hex Bolts & Nuts M10 x 50mm (Pack of 50)', unit: 'box', sellingPrice: 380, currentStock: 12 },
  { name: 'Self-Tapping Wood Screws 1.5 inch (Box of 100)', unit: 'box', sellingPrice: 145, currentStock: 0 }, // out of stock

  // Pipes & Plumbing
  { name: 'PVC Pipe 1 inch (Heavy Duty)', unit: 'meter', sellingPrice: 95, currentStock: 60 },
  { name: 'GI Pipe 0.75 inch (Galvanized)', unit: 'feet', sellingPrice: 72, currentStock: 80 },
  { name: 'Brass Bib Cock Water Tap 0.5 inch', unit: 'piece', sellingPrice: 275, currentStock: 5 }, // low stock
  { name: 'PTFE Teflon Thread Seal Tape', unit: 'roll', sellingPrice: 25, currentStock: 50 },
  { name: 'CPVC Elbow 1 inch (90 Degree)', unit: 'piece', sellingPrice: 38, currentStock: 35 },

  // Cement & Construction
  { name: 'OPC 53 Grade Cement (50kg Bag)', unit: 'bag', sellingPrice: 395, currentStock: 30 },
  { name: 'White Cement (1kg Pack)', unit: 'kg', sellingPrice: 48, currentStock: 22 },
  { name: 'Drilling Bit HSS 8mm (Metal & Wood)', unit: 'piece', sellingPrice: 110, currentStock: 0 }, // out of stock
  { name: 'Masonry Concrete Drill Bit 10mm', unit: 'piece', sellingPrice: 140, currentStock: 9 }, // low stock

  // Painting & Adhesives
  { name: 'Paint Brush 3 inch (Pure Bristle)', unit: 'piece', sellingPrice: 95, currentStock: 28 },
  { name: 'Paint Roller 9 inch with Handle', unit: 'piece', sellingPrice: 185, currentStock: 11 },
  { name: 'Epoxy Adhesive Twin Tube (Fevikwik / Araldite 36g)', unit: 'piece', sellingPrice: 130, currentStock: 19 },
  { name: 'PVC Solvent Cement Adhesive 250ml', unit: 'piece', sellingPrice: 155, currentStock: 4 }, // low stock
  { name: 'Wood Primer & Enamel Thinner', unit: 'litre', sellingPrice: 190, currentStock: 16 },

  // Electrical
  { name: 'FR Copper Electrical Wire 1.5 sq.mm (Red)', unit: 'meter', sellingPrice: 28, currentStock: 150 },
  { name: 'PVC Electrical Insulation Tape', unit: 'roll', sellingPrice: 20, currentStock: 65 },
  { name: 'Heavy Duty Extension Spike Guard (4 Socket)', unit: 'piece', sellingPrice: 490, currentStock: 0 }, // out of stock
];

async function seed() {
  const withSampleBills = !process.argv.includes('--products-only');

  await connectDB(process.env.MONGODB_URI);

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

  const insertedProducts = await Product.insertMany(SAMPLE_PRODUCTS);
  console.log(`Seeded ${insertedProducts.length} hardware products.`);

  if (withSampleBills) {
    const byName = new Map(insertedProducts.map((p) => [p.name, p]));
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    const sampleBills = [
      {
        requestId: 'seed-bill-001',
        customerName: 'Arjun Patel',
        createdAt: new Date(now - 3 * dayMs),
        items: [
          { productId: byName.get('OPC 53 Grade Cement (50kg Bag)')._id, quantity: 4 },
          { productId: byName.get('MS Wire Nails 2 inch')._id, quantity: 2.5 },
        ],
      },
      {
        requestId: 'seed-bill-002',
        customerName: 'Vikram Electricals',
        createdAt: new Date(now - 2 * dayMs),
        items: [
          { productId: byName.get('FR Copper Electrical Wire 1.5 sq.mm (Red)')._id, quantity: 25 },
          { productId: byName.get('PVC Electrical Insulation Tape')._id, quantity: 5 },
          { productId: byName.get('Combination Pliers 8 inch (Insulated)')._id, quantity: 1 },
        ],
      },
      {
        requestId: 'seed-bill-003',
        customerName: 'Meera Constructions',
        createdAt: new Date(now - 1 * dayMs),
        items: [
          { productId: byName.get('PVC Pipe 1 inch (Heavy Duty)')._id, quantity: 12 },
          { productId: byName.get('CPVC Elbow 1 inch (90 Degree)')._id, quantity: 6 },
          { productId: byName.get('PTFE Teflon Thread Seal Tape')._id, quantity: 4 },
        ],
      },
      {
        requestId: 'seed-bill-004',
        customerName: 'Walk-in Customer',
        createdAt: new Date(now - 2 * 60 * 60 * 1000),
        items: [
          { productId: byName.get('Claw Hammer 500g (Fiberglass Handle)')._id, quantity: 1 },
          { productId: byName.get('Paint Brush 3 inch (Pure Bristle)')._id, quantity: 2 },
        ],
      },
    ];

    for (const b of sampleBills) {
      await createBill(
        {
          requestId: b.requestId,
          customerName: b.customerName,
          items: b.items,
        },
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
