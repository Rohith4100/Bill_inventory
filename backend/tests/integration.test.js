import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { initializeDatabase, resetDbCache } from '../src/config/db.js';
import { Bill } from '../src/models/Bill.js';
import { BillCounter } from '../src/models/BillCounter.js';
import { Product } from '../src/models/Product.js';
import { User } from '../src/models/User.js';
import { seedDemoUsers } from '../src/scripts/seedUsers.js';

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
  await User.deleteMany({});
  await BillCounter.updateOne(
    { _id: 'bill_counter' },
    { $set: { docType: 'COUNTER', seq: 0 } },
    { upsert: true }
  );
  await seedDemoUsers();
});

afterAll(async () => {
  resetDbCache();
  await mongoose.disconnect();
  if (replSet) {
    await replSet.stop();
  }
});

async function loginAs(username, password) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ username, password });
  expect(res.status).toBe(200);
  return { agent, user: res.body.data.user, token: res.body.data.token };
}

describe('HardwareHub Auth, Billing, Payments & Reporting Integration Tests', () => {
  it('blocks unauthorized API access and supports Counter 1 & Counter 2 login, session, and logout', async () => {
    const unauthProducts = await request(app).get('/api/products');
    expect(unauthProducts.status).toBe(401);

    const badLogin = await request(app)
      .post('/api/auth/login')
      .send({ username: 'counter1', password: 'WrongPassword' });
    expect(badLogin.status).toBe(401);

    const { agent: c1Agent, user: c1, token: c1Token } = await loginAs(
      'counter1',
      'Counter1@123'
    );
    expect(c1.counterId).toBe('CTR-001');
    expect(c1.counterName).toBe('Counter 1');

    const meRes = await c1Agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.username).toBe('counter1');

    const bearerMeRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${c1Token}`);
    expect(bearerMeRes.status).toBe(200);
    expect(bearerMeRes.body.data.user.username).toBe('counter1');

    const { agent: c2Agent, user: c2 } = await loginAs('counter2', 'Counter2@123');
    expect(c2.counterId).toBe('CTR-002');
    expect(c2.counterName).toBe('Counter 2');

    const logoutRes = await c2Agent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);

    const afterLogoutMe = await c2Agent.get('/api/auth/me');
    expect(afterLogoutMe.status).toBe(401);
  });

  it('creates products with category & imageUrl, filters by category, and validates imageUrl/negative values', async () => {
    const { agent } = await loginAs('counter1', 'Counter1@123');

    const res = await agent.post('/api/products').send({
      name: 'Claw Hammer 500g',
      category: 'Hand Tools',
      imageUrl: '/images/products/claw-hammer.jpg',
      unit: 'piece',
      sellingPrice: 320,
      currentStock: 25,
    });
    expect(res.status).toBe(201);
    expect(res.body.data.category).toBe('Hand Tools');
    expect(res.body.data.imageUrl).toBe('/images/products/claw-hammer.jpg');

    await agent.post('/api/products').send({
      name: 'PVC Pipe 1 inch',
      category: 'Plumbing',
      imageUrl: '/images/products/pvc-pipe.jpg',
      unit: 'meter',
      sellingPrice: 95,
      currentStock: 50,
    });

    const filtered = await agent.get('/api/products').query({ category: 'Plumbing' });
    expect(filtered.status).toBe(200);
    expect(filtered.body.data).toHaveLength(1);
    expect(filtered.body.data[0].name).toBe('PVC Pipe 1 inch');

    const badImg = await agent.post('/api/products').send({
      name: 'Bad Image Item',
      category: 'Hand Tools',
      imageUrl: 'javascript:alert(1)',
      unit: 'piece',
      sellingPrice: 100,
      currentStock: 10,
    });
    expect(badImg.status).toBe(400);

    const negPrice = await agent.post('/api/products').send({
      name: 'Invalid Price',
      unit: 'piece',
      sellingPrice: -50,
      currentStock: 10,
    });
    expect(negPrice.status).toBe(400);
  });

  it('validates Cash (exact, excess, insufficient), UPI, and Wallet payments with counter attribution', async () => {
    const { agent: c1Agent } = await loginAs('counter1', 'Counter1@123');
    const { agent: c2Agent } = await loginAs('counter2', 'Counter2@123');

    const p1 = await Product.create({
      name: 'Hammer',
      category: 'Hand Tools',
      unit: 'piece',
      sellingPrice: 100,
      currentStock: 20,
    });

    // 1 item = 100 + 18% GST = 118.00
    // Insufficient cash
    const insuffCash = await c1Agent.post('/api/bills').send({
      requestId: 'req-cash-low',
      items: [{ productId: p1._id, quantity: 1 }],
      payment: { method: 'CASH', amountReceived: 100 },
    });
    expect(insuffCash.status).toBe(400);

    // Exact cash
    const exactCash = await c1Agent.post('/api/bills').send({
      requestId: 'req-cash-exact',
      items: [{ productId: p1._id, quantity: 1 }],
      payment: { method: 'CASH', amountReceived: 118 },
    });
    expect(exactCash.status).toBe(201);
    expect(exactCash.body.data.payment.changeReturned).toBe(0);
    expect(exactCash.body.data.counterId).toBe('CTR-001');
    expect(exactCash.body.data.billedBy.displayName).toBe('Counter 1 Employee');

    // Excess cash
    const excessCash = await c2Agent.post('/api/bills').send({
      requestId: 'req-cash-excess',
      items: [{ productId: p1._id, quantity: 1 }],
      payment: { method: 'CASH', amountReceived: 200 },
    });
    expect(excessCash.status).toBe(201);
    expect(excessCash.body.data.payment.changeReturned).toBe(82);
    expect(excessCash.body.data.counterId).toBe('CTR-002');

    // UPI without confirmation fails
    const unconfirmedUpi = await c1Agent.post('/api/bills').send({
      requestId: 'req-upi-unconf',
      items: [{ productId: p1._id, quantity: 1 }],
      payment: { method: 'UPI', provider: 'PhonePe', confirmed: false },
    });
    expect(unconfirmedUpi.status).toBe(400);

    // UPI with manual confirmation
    const validUpi = await c1Agent.post('/api/bills').send({
      requestId: 'req-upi-ok',
      items: [{ productId: p1._id, quantity: 1 }],
      payment: {
        method: 'UPI',
        provider: 'Google Pay',
        transactionReference: 'UTR998877',
        confirmed: true,
      },
    });
    expect(validUpi.status).toBe(201);
    expect(validUpi.body.data.payment.method).toBe('UPI');
    expect(validUpi.body.data.payment.verificationMode).toBe('MANUAL_CONFIRMATION');

    // Wallet with manual confirmation
    const validWallet = await c2Agent.post('/api/bills').send({
      requestId: 'req-wallet-ok',
      items: [{ productId: p1._id, quantity: 1 }],
      payment: {
        method: 'WALLET',
        provider: 'Paytm Wallet',
        transactionReference: 'PTM112233',
        confirmed: true,
      },
    });
    expect(validWallet.status).toBe(201);
    expect(validWallet.body.data.payment.method).toBe('WALLET');
  });

  it('handles concurrent billing from both counters without negative stock and rolls back on failure', async () => {
    const { agent: c1Agent } = await loginAs('counter1', 'Counter1@123');
    const { agent: c2Agent } = await loginAs('counter2', 'Counter2@123');

    const cement = await Product.create({
      name: 'Cement Bag 50kg',
      category: 'Construction',
      unit: 'bag',
      sellingPrice: 400,
      currentStock: 5,
    });

    // 4 bags * 400 = 1600 + 18% GST (288) = 1888
    const [r1, r2] = await Promise.all([
      c1Agent.post('/api/bills').send({
        requestId: 'req-conc-c1',
        items: [{ productId: cement._id, quantity: 4 }],
        payment: { method: 'CASH', amountReceived: 2000 },
      }),
      c2Agent.post('/api/bills').send({
        requestId: 'req-conc-c2',
        items: [{ productId: cement._id, quantity: 4 }],
        payment: { method: 'CASH', amountReceived: 2000 },
      }),
    ]);

    expect([r1.status, r2.status].sort()).toEqual([201, 409]);
    const updatedCement = await Product.findById(cement._id).lean();
    expect(updatedCement.currentStock).toBe(1);
  });

  it('preserves historical prices, deduplicates requestId, returns bills with manual refund status, and aggregates reports', async () => {
    const { agent: c1Agent } = await loginAs('counter1', 'Counter1@123');
    const { agent: c2Agent } = await loginAs('counter2', 'Counter2@123');

    const drill = await Product.create({
      name: 'HSS Drill Bit 8mm',
      category: 'Power Tools',
      unit: 'piece',
      sellingPrice: 100,
      currentStock: 20,
    });

    // Idempotent duplicate request
    const payload = {
      requestId: 'req-idem-1',
      items: [{ productId: drill._id, quantity: 2 }],
      payment: { method: 'CASH', amountReceived: 250 },
    };
    const b1 = await c1Agent.post('/api/bills').send(payload);
    const b1Dup = await c1Agent.post('/api/bills').send(payload);
    expect(b1.status).toBe(201);
    expect(b1Dup.status).toBe(200);
    expect(b1Dup.body.idempotent).toBe(true);
    expect(b1.body.data.billNumber).toBe('BILL-000001');

    // Update product price -> historical bill unchanged
    await c1Agent.patch(`/api/products/${drill._id}`).send({ sellingPrice: 150 });
    const fetchedB1 = await c1Agent.get(`/api/bills/${b1.body.data._id}`);
    expect(fetchedB1.body.data.items[0].sellingPrice).toBe(100);

    // Create a UPI bill on Counter 2 and then return it
    const b2 = await c2Agent.post('/api/bills').send({
      requestId: 'req-upi-ret',
      items: [{ productId: drill._id, quantity: 2 }],
      payment: { method: 'UPI', provider: 'PhonePe', confirmed: true },
    });
    expect(b2.status).toBe(201);
    expect(b2.body.data.billNumber).toBe('BILL-000002');

    const retRes = await c2Agent
      .patch(`/api/bills/${b2.body.data._id}/return`)
      .send({ refundConfirmed: true });
    expect(retRes.status).toBe(200);
    expect(retRes.body.data.status).toBe('RETURNED');
    expect(retRes.body.data.refund.status).toBe('MANUAL_CONFIRMED');
    expect(retRes.body.data.refund.amount).toBe(b2.body.data.grandTotal);
    expect(retRes.body.data.returnedBy.counterName).toBe('Counter 2');

    // Duplicate return blocked
    const dupRet = await c2Agent.patch(`/api/bills/${b2.body.data._id}/return`);
    expect(dupRet.status).toBe(409);

    // Reports check (only BILL-000001 active = 236.00)
    const repRes = await c1Agent.get('/api/reports').query({ period: 'today' });
    expect(repRes.status).toBe(200);
    const { salesOverview } = repRes.body.data;
    expect(salesOverview.totalSales).toBe(236);
    expect(salesOverview.completedBills).toBe(1);
    expect(salesOverview.returnedBills).toBe(1);
    expect(salesOverview.paymentBreakdown).toEqual([
      { method: 'CASH', totalSales: 236, transactionCount: 1 },
    ]);
    expect(salesOverview.counterPerformance).toEqual([
      {
        counterId: 'CTR-001',
        counterName: 'Counter 1',
        totalSales: 236,
        billCount: 1,
        averageBillValue: 236,
      },
    ]);
  });

  it('prevents duplicate active products, soft deletes, restores, blocks billing deleted products, and preserves historical returns', async () => {
    const { agent: c1Agent, user: c1 } = await loginAs('counter1', 'Counter1@123');
    const { agent: c2Agent } = await loginAs('counter2', 'Counter2@123');

    const created = await c1Agent.post('/api/products').send({
      name: '  Claw   Hammer 500g ',
      description: 'Forged steel head',
      category: 'Hand Tools',
      unit: 'piece',
      sellingPrice: 300,
      currentStock: 10,
    });
    expect(created.status).toBe(201);
    const productId = created.body.data._id;

    // Duplicate normalized name + category + unit rejected
    const dup = await c2Agent.post('/api/products').send({
      name: 'claw hammer 500g',
      category: 'Hand Tools',
      unit: 'piece',
      sellingPrice: 350,
      currentStock: 5,
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('DUPLICATE_PRODUCT');

    // Create a bill before deletion
    const billRes = await c1Agent.post('/api/bills').send({
      requestId: 'req-before-del',
      items: [{ productId, quantity: 2 }],
      payment: { method: 'CASH', amountReceived: 1000 },
    });
    expect(billRes.status).toBe(201);
    const billId = billRes.body.data._id;

    // Soft delete on Counter 1
    const delRes = await c1Agent.delete(`/api/products/${productId}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.isActive).toBe(false);
    expect(delRes.body.data.deletedAt).toBeTruthy();
    expect(delRes.body.data.deletedBy._id).toBe(c1.userId);

    // Excluded from active list & summary, included in status=deleted
    const activeList = await c2Agent.get('/api/products');
    expect(activeList.body.data).toHaveLength(0);
    expect(activeList.body.summary.totalProducts).toBe(0);
    expect(activeList.body.summary.deletedProducts).toBe(1);

    const deletedList = await c2Agent.get('/api/products').query({ status: 'deleted' });
    expect(deletedList.body.data).toHaveLength(1);
    expect(deletedList.body.data[0].deletedBy.displayName).toBe('Counter 1 Employee');

    // Counter 2 attempting to bill deleted product gets 409 PRODUCT_INACTIVE without consuming bill number
    const blockedBill = await c2Agent.post('/api/bills').send({
      requestId: 'req-blocked-del',
      items: [{ productId, quantity: 1 }],
      payment: { method: 'CASH', amountReceived: 500 },
    });
    expect(blockedBill.status).toBe(409);
    expect(blockedBill.body.error.code).toBe('PRODUCT_INACTIVE');
    expect(blockedBill.body.error.message).toContain(
      'This product is no longer available. Please remove it from the bill.'
    );

    // Return historical bill containing deleted product -> restores stock without reactivating product
    const retRes = await c2Agent
      .patch(`/api/bills/${billId}/return`)
      .send({ refundConfirmed: true });
    expect(retRes.status).toBe(200);
    const retained = await Product.findById(productId).lean();
    expect(retained.currentStock).toBe(10);
    expect(retained.isActive).toBe(false);

    // Restore deleted product
    const restRes = await c2Agent.patch(`/api/products/${productId}/restore`);
    expect(restRes.status).toBe(200);
    expect(restRes.body.data.isActive).toBe(true);
    expect(restRes.body.data.deletedAt).toBeNull();
    expect(restRes.body.data.currentStock).toBe(10);
  });

  it('applies optional bill offer percentage before GST and rejects invalid offer percentages', async () => {
    const { agent } = await loginAs('counter1', 'Counter1@123');

    const p = await Product.create({
      name: 'Electric Drill',
      category: 'Power Tools',
      unit: 'piece',
      sellingPrice: 1000,
      currentStock: 10,
    });

    // Invalid offer > 100
    const badOffer = await agent.post('/api/bills').send({
      requestId: 'req-offer-bad',
      offerPercent: 120,
      items: [{ productId: p._id, quantity: 1 }],
      payment: { method: 'CASH', amountReceived: 1200 },
    });
    expect(badOffer.status).toBe(400);

    // 10% offer on 1000 -> taxableSubtotal = 900 -> 18% GST = 162 -> grandTotal = 1062
    const goodOffer = await agent.post('/api/bills').send({
      requestId: 'req-offer-good',
      offerPercent: 10,
      items: [{ productId: p._id, quantity: 1 }],
      payment: { method: 'CASH', amountReceived: 1100 },
    });
    expect(goodOffer.status).toBe(201);
    expect(goodOffer.body.data.subtotal).toBe(1000);
    expect(goodOffer.body.data.offerPercent).toBe(10);
    expect(goodOffer.body.data.offerAmount).toBe(100);
    expect(goodOffer.body.data.taxableSubtotal).toBe(900);
    expect(goodOffer.body.data.gstAmount).toBe(162);
    expect(goodOffer.body.data.grandTotal).toBe(1062);
    expect(goodOffer.body.data.payment.changeReturned).toBe(38);
  });
});
