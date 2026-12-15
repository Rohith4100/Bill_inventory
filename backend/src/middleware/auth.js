import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { AppError } from '../utils/errors.js';

export const AUTH_COOKIE_NAME = 'hardwarehub_token';

export function getJwtSecret() {
  if (process.env.JWT_SECRET) {
    return process.env.JWT_SECRET;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable must be configured in production');
  }
  return 'hardwarehub-dev-jwt-secret-change-in-production';
}

export async function requireAuth(req, res, next) {
  try {
    let token = req.cookies?.[AUTH_COOKIE_NAME];

    if (!token && req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.slice(7).trim();
    }

    if (!token) {
      throw new AppError('Authentication required. Please sign in.', 401, 'UNAUTHORIZED');
    }

    let decoded;
    try {
      decoded = jwt.verify(token, getJwtSecret());
    } catch {
      throw new AppError('Session expired or invalid. Please sign in again.', 401, 'SESSION_EXPIRED');
    }

    const user = await User.findById(decoded.userId).lean();
    if (!user || !user.isActive) {
      throw new AppError('User account is inactive or no longer exists.', 401, 'UNAUTHORIZED');
    }

    req.user = {
      userId: String(user._id),
      username: user.username,
      displayName: user.displayName,
      counterId: user.counterId,
      counterName: user.counterName,
      role: user.role,
    };

    next();
  } catch (err) {
    next(err);
  }
}
