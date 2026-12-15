import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AUTH_COOKIE_NAME, getJwtSecret } from '../middleware/auth.js';
import { User } from '../models/User.js';
import { AppError, ValidationError } from '../utils/errors.js';

function getCookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
    maxAge: 12 * 60 * 60 * 1000, // 12 hours
  };
}

function toPublicUser(user) {
  return {
    userId: String(user._id),
    username: user.username,
    displayName: user.displayName,
    counterId: user.counterId,
    counterName: user.counterName,
    role: user.role,
  };
}

export async function login(req, res, next) {
  try {
    const { username, password } = req.body || {};

    if (typeof username !== 'string' || !username.trim() || typeof password !== 'string' || !password) {
      throw new ValidationError('Username and password are required');
    }

    const user = await User.findOne({ username: username.trim().toLowerCase() })
      .select('+passwordHash')
      .lean();

    if (!user || !user.passwordHash) {
      throw new AppError('Invalid username or password', 401, 'INVALID_CREDENTIALS');
    }

    if (!user.isActive) {
      throw new AppError('This account is disabled. Contact the shop manager.', 403, 'ACCOUNT_DISABLED');
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      throw new AppError('Invalid username or password', 401, 'INVALID_CREDENTIALS');
    }

    const publicUser = toPublicUser(user);
    const token = jwt.sign(publicUser, getJwtSecret(), { expiresIn: '12h' });

    res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions());

    res.json({
      success: true,
      data: {
        user: publicUser,
        token,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req, res) {
  res.json({
    success: true,
    data: {
      user: req.user,
    },
  });
}

export async function logout(req, res) {
  const opts = getCookieOptions();
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: opts.httpOnly,
    secure: opts.secure,
    sameSite: opts.sameSite,
    path: opts.path,
  });
  res.json({
    success: true,
    message: 'Signed out successfully',
  });
}
