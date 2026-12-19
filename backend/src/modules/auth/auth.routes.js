
import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';

import { pool } from '../../config/database.js';

const router = Router();

const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'تعداد درخواست‌های ثبت‌نام بیش از حد مجاز است. بعداً دوباره تلاش کنید.',
  },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'تلاش‌های ورود بیش از حد مجاز است. ۱۵ دقیقه دیگر دوباره تلاش کنید.',
  },
});

const registerSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(128),
});

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  path: '/',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

const clearCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  path: '/',
};

function createToken(user) {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is not configured.');
  }

  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
    },
    process.env.JWT_SECRET,
    { expiresIn: '7d' },
  );
}

// Register
router.post('/register', registerLimiter, async (req, res, next) => {
  try {
    const validation = registerSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: 'اطلاعات ثبت‌نام معتبر نیست.',
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const { full_name, email, password } = validation.data;

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await pool.query(
      `INSERT INTO users (full_name, email, password_hash)
       VALUES ($1, LOWER($2), $3)
       RETURNING id, full_name, email, role, created_at`,
      [full_name, email, passwordHash],
    );

    const user = result.rows[0];
    const token = createToken(user);

    res.cookie('codenexa_token', token, cookieOptions);

    return res.status(201).json({
      success: true,
      message: 'ثبت‌نام با موفقیت انجام شد.',
      data: { user },
    });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({
        success: false,
        message: 'این ایمیل قبلاً ثبت شده است.',
      });
    }

    return next(error);
  }
});

// Login
router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const validation = loginSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: 'ایمیل یا رمز عبور معتبر نیست.',
      });
    }

    const { email, password } = validation.data;

    const result = await pool.query(
      `SELECT id, full_name, email, password_hash, role, is_active
       FROM users
       WHERE LOWER(email) = LOWER($1)
       LIMIT 1`,
      [email],
    );

    const user = result.rows[0];

    if (
      !user ||
      !user.is_active ||
      !(await bcrypt.compare(password, user.password_hash))
    ) {
      return res.status(401).json({
        success: false,
        message: 'ایمیل یا رمز عبور اشتباه است.',
      });
    }

    const token = createToken(user);

    res.cookie('codenexa_token', token, cookieOptions);

    return res.status(200).json({
      success: true,
      message: 'ورود با موفقیت انجام شد.',
      data: {
        user: {
          id: user.id,
          full_name: user.full_name,
          email: user.email,
          role: user.role,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
});

// Current user
router.get('/me', async (req, res, next) => {
  try {
    const token = req.cookies?.codenexa_token;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'ابتدا وارد حساب کاربری شوید.',
      });
    }

    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET is not configured.');
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const result = await pool.query(
      `SELECT id, full_name, email, role, is_active
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [decoded.sub],
    );

    const user = result.rows[0];

    if (!user || !user.is_active) {
      res.clearCookie('codenexa_token', clearCookieOptions);

      return res.status(401).json({
        success: false,
        message: 'حساب کاربری معتبر نیست.',
      });
    }

    return res.status(200).json({
      success: true,
      data: { user },
    });
  } catch (error) {
    if (
      error.name === 'JsonWebTokenError' ||
      error.name === 'TokenExpiredError'
    ) {
      res.clearCookie('codenexa_token', clearCookieOptions);

      return res.status(401).json({
        success: false,
        message: 'نشست کاربری معتبر نیست.',
      });
    }

    return next(error);
  }
});

// Logout
router.post('/logout', (req, res) => {
  res.clearCookie('codenexa_token', clearCookieOptions);

  return res.status(200).json({
    success: true,
    message: 'با موفقیت از حساب خارج شدید.',
  });
});

export default router;
