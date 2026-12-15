import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { initializeDatabase, resetDbCache } from '../src/config/db.js';
import { Bill } from '../src/models/Bill.js';
import { BillCounter } from '../src/models/BillCounter.js';
import { Product } from '../src/models/Product.js';

let replSet;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  const uri = replSet.getUri();
  process.env.MONGODB_URI = uri;
  await mongoose.connect(uri);
  await initializeDatabase();
});

beforeEach(async () => {
  await Product.deleteMany({});
  await Bill.deleteMany({ docType: 'BILL' });
  await BillCounter.updateOne(
    { _id: 'bill_counter' },
    { $set: { docType: 'COUNTER', seq: 0 } },
    { upsert: true }
  );
});

afterAll(async () => {
  resetDbCache();
  await mongoose.disconnect();
  if (replSet) {
    await replSet.stop();
  }
});

describe('HardwareHub Backend Integration Tests', () => {
  it('creates a valid product and lists it', async () => {
    const res = await request(app).post('/api/products').send({
      name: 'Claw Hammer 500g',
      unit: 'piece',
      sellingPrice: 320,
      currentStock: 25,
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.name).toBe('Claw Hammer 500g');
    expect(res.body.data.sellingPrice).toBe(320);
    expect(res.body.data.currentStock).toBe(25);

    const listRes = await request(app).get('/api/products');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.summary.totalProducts).toBe(1);
    expect(listRes.body.summary.inStock).toBe(1);
  });

  it('rejects negative price and negative stock on product creation', async () => {
    const negPrice = await request(app).post('/api/products').send({
      name: 'Invalid Price Item',
      unit: 'piece',
      sellingPrice: -50,
      currentStock: 10,
    });
    expect(negPrice.status).toBe(400);
    expect(negPrice.body.success).toBe(false);

    const negStock = await request(app).post('/api/products').send({
      name: 'Invalid Stock Item',
      unit: 'kg',
      sellingPrice: 100,
      currentStock: -2.5,
    });
    expect(negStock.status).toBe(400);
    expect(negStock.body.success).toBe(false);
  });

  it('creates a multi-item bill with sequential numbering and accurate GST calculation', async () => {
    const p1 = await Product.create({
      name: 'PVC Pipe 1 inch',
      unit: 'meter',
      sellingPrice: 85.5,
      currentStock: 40,
    });
    const p2 = await Product.create({
      name: 'Wire Nails 2 inch',
      unit: 'kg',
      sellingPrice: 120,
      currentStock: 15,
    });

    const billRes = await request(app)
      .post('/api/bills')
      .send({
        requestId: 'req-multi-1',
        customerName: 'Ramesh Kumar',
        items: [
          { productId: p1._id, quantity: 2.5 },
          { productId: p2._id, quantity: 1.5 },
        ],
      });

    expect(billRes.status).toBe(201);
    const bill = billRes.body.data;
    expect(bill.billNumber).toBe('BILL-000001');
    // 2.5 * 85.5 = 213.75; 1.5 * 120 = 180.00 -> subtotal = 393.75
    expect(bill.subtotal).toBe(393.75);
    // 18% of 393.75 = 70.875 -> rounded to 70.88
    expect(bill.gstAmount).toBe(70.88);
    expect(bill.grandTotal).toBe(464.63);
    expect(bill.status).toBe('COMPLETED');

    const updatedP1 = await Product.findById(p1._id).lean();
    const updatedP2 = await Product.findById(p2._id).lean();
    expect(updatedP1.currentStock).toBe(37.5);
    expect(updatedP2.currentStock).toBe(13.5);
  });

  it('rolls back entire transaction when one bill item has insufficient stock and preserves bill counter', async () => {
    const p1 = await Product.create({
      name: 'Screwdriver Set',
      unit: 'set',
      sellingPrice: 450,
      currentStock: 10,
    });
    const p2 = await Product.create({
      name: 'Measuring Tape 5m',
      unit: 'piece',
      sellingPrice: 180,
      currentStock: 2,
    });

    const failRes = await request(app)
      .post('/api/bills')
      .send({
        requestId: 'req-rollback-1',
        items: [
          { productId: p1._id, quantity: 3 },
          { productId: p2._id, quantity: 5 }, // exceeds stock of 2
        ],
      });

    expect(failRes.status).toBe(409);
    expect(failRes.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect(failRes.body.error.details.requestedQuantity).toBe(5);
    expect(failRes.body.error.details.availableQuantity).toBe(2);

    // Neither product stock should have changed
    const afterP1 = await Product.findById(p1._id).lean();
    const afterP2 = await Product.findById(p2._id).lean();
    expect(afterP1.currentStock).toBe(10);
    expect(afterP2.currentStock).toBe(2);

    // Next successful bill must still get BILL-000001 (failed bill did not consume number)
    const okRes = await request(app)
      .post('/api/bills')
      .send({
        requestId: 'req-after-rollback',
        items: [{ productId: p1._id, quantity: 1 }],
      });

    expect(okRes.status).toBe(201);
    expect(okRes.body.data.billNumber).toBe('BILL-000001');
  });

  it('handles concurrent billing against limited stock without negative stock', async () => {
    const cement = await Product.create({
      name: 'Portland Cement 50kg',
      unit: 'bag',
      sellingPrice: 390,
      currentStock: 5,
    });

    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/bills')
        .send({
          requestId: 'req-concurrent-1',
          items: [{ productId: cement._id, quantity: 4 }],
        }),
      request(app)
        .post('/api/bills')
        .send({
          requestId: 'req-concurrent-2',
          items: [{ productId: cement._id, quantity: 4 }],
        }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const updatedCement = await Product.findById(cement._id).lean();
    expect(updatedCement.currentStock).toBe(1);
  });

  it('preserves historical selling price when product price is updated later', async () => {
    const drill = await Product.create({
      name: 'HSS Drill Bit 8mm',
      unit: 'piece',
      sellingPrice: 100,
      currentStock: 20,
    });

    const billRes = await request(app)
      .post('/api/bills')
      .send({
        requestId: 'req-hist-1',
        items: [{ productId: drill._id, quantity: 2 }],
      });

    expect(billRes.status).toBe(201);
    const billId = billRes.body.data._id;

    // Update product price to 150
    const patchRes = await request(app)
      .patch(`/api/products/${drill._id}`)
      .send({ sellingPrice: 150 });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.sellingPrice).toBe(150);

    // Historical bill must still show 100
    const fetchedBill = await request(app).get(`/api/bills/${billId}`);
    expect(fetchedBill.status).toBe(200);
    expect(fetchedBill.body.data.items[0].sellingPrice).toBe(100);
    expect(fetchedBill.body.data.subtotal).toBe(200);
  });

  it('prevents duplicate bill creation for the same requestId (idempotency)', async () => {
    const brush = await Product.create({
      name: 'Paint Brush 3 inch',
      unit: 'piece',
      sellingPrice: 90,
      currentStock: 12,
    });

    const payload = {
      requestId: 'req-idempotent-123',
      customerName: 'Suresh',
      items: [{ productId: brush._id, quantity: 2 }],
    };

    const first = await request(app).post('/api/bills').send(payload);
    const second = await request(app).post('/api/bills').send(payload);

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.idempotent).toBe(true);
    expect(second.body.data.billNumber).toBe(first.body.data.billNumber);

    const updatedBrush = await Product.findById(brush._id).lean();
    expect(updatedBrush.currentStock).toBe(10);

    const billsList = await request(app).get('/api/bills');
    expect(billsList.body.data).toHaveLength(1);
  });

  it('atomically restocks a product', async () => {
    const tap = await Product.create({
      name: 'Brass Water Tap',
      unit: 'piece',
      sellingPrice: 260,
      currentStock: 4,
    });

    const restockRes = await request(app)
      .patch(`/api/products/${tap._id}`)
      .send({ restockQuantity: 15 });

    expect(restockRes.status).toBe(200);
    expect(restockRes.body.data.currentStock).toBe(19);
  });

  it('returns a completed bill, restores stock, prevents duplicate returns, and updates reports', async () => {
    const spanner = await Product.create({
      name: 'Adjustable Spanner 10 inch',
      unit: 'piece',
      sellingPrice: 250,
      currentStock: 10,
    });
    const wire = await Product.create({
      name: 'Copper Electrical Wire 1.5mm',
      unit: 'meter',
      sellingPrice: 30,
      currentStock: 50,
    });

    // Bill 1: completed and kept
    await request(app)
      .post('/api/bills')
      .send({
        requestId: 'req-keep-1',
        items: [{ productId: wire._id, quantity: 10 }],
      });

    // Bill 2: completed then returned
    const bill2Res = await request(app)
      .post('/api/bills')
      .send({
        requestId: 'req-return-1',
        items: [{ productId: spanner._id, quantity: 4 }],
      });

    const bill2Id = bill2Res.body.data._id;
    expect((await Product.findById(spanner._id).lean()).currentStock).toBe(6);

    // Return Bill 2
    const returnRes = await request(app).patch(`/api/bills/${bill2Id}/return`);
    expect(returnRes.status).toBe(200);
    expect(returnRes.body.data.status).toBe('RETURNED');
    expect(returnRes.body.data.returnedAt).toBeTruthy();

    // Stock restored
    expect((await Product.findById(spanner._id).lean()).currentStock).toBe(10);

    // Duplicate return prevented
    const dupReturnRes = await request(app).patch(`/api/bills/${bill2Id}/return`);
    expect(dupReturnRes.status).toBe(409);
    expect(dupReturnRes.body.error.code).toBe('ALREADY_RETURNED');
    expect((await Product.findById(spanner._id).lean()).currentStock).toBe(10);

    // Reports exclude returned bill from active sales and best sellers
    const reportRes = await request(app).get('/api/reports');
    expect(reportRes.status).toBe(200);
    const { summary, salesOverview, bestSellers } = reportRes.body.data;

    // Only Bill 1 (10 * 30 = 300 + 18% GST 54 = 354) should be in active sales
    expect(summary.todaySales).toBe(354);
    expect(summary.billsToday).toBe(1);
    expect(summary.returnedBills).toBe(1);
    expect(salesOverview.completedBills).toBe(1);
    expect(salesOverview.returnedBills).toBe(1);
    expect(salesOverview.totalSales).toBe(354);
    expect(bestSellers).toHaveLength(1);
    expect(bestSellers[0].productName).toBe('Copper Electrical Wire 1.5mm');
  });
});
