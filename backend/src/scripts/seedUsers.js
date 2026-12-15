import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { User } from '../models/User.js';

dotenv.config();

export function getDemoUsersConfig() {
  return [
    {
      username: 'counter1',
      password: process.env.DEMO_COUNTER1_PASSWORD || 'Counter1@123',
      displayName: 'Counter 1 Employee',
      counterId: 'CTR-001',
      counterName: 'Counter 1',
      role: 'CASHIER',
      isActive: true,
    },
    {
      username: 'counter2',
      password: process.env.DEMO_COUNTER2_PASSWORD || 'Counter2@123',
      displayName: 'Counter 2 Employee',
      counterId: 'CTR-002',
      counterName: 'Counter 2',
      role: 'CASHIER',
      isActive: true,
    },
  ];
}

/**
 * Safely seeds demo counter users without overwriting existing user passwords.
 */
export async function seedDemoUsers() {
  const demoUsers = getDemoUsersConfig();
  let createdCount = 0;

  for (const u of demoUsers) {
    const existing = await User.findOne({ username: u.username }).lean();
    if (existing) {
      continue;
    }
    const passwordHash = await bcrypt.hash(u.password, 10);
    await User.create({
      username: u.username,
      passwordHash,
      displayName: u.displayName,
      counterId: u.counterId,
      counterName: u.counterName,
      role: u.role,
      isActive: u.isActive,
    });
    createdCount += 1;
  }

  return createdCount;
}

if (process.argv[1] && process.argv[1].endsWith('seedUsers.js')) {
  connectDB(process.env.MONGODB_URI)
    .then(async () => {
      const count = await seedDemoUsers();
      console.log(`User seed complete. Created ${count} new demo counter account(s).`);
      await mongoose.disconnect();
    })
    .catch((err) => {
      console.error('User seed failed:', err);
      process.exit(1);
    });
}
