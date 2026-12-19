
import jwt from 'jsonwebtoken';
import { pool } from '../config/database.js';

export async function authenticateToken(req, res, next) {
  try {
    const token = req.cookies?.codenexa_token;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'برای دسترسی ابتدا وارد حساب کاربری شوید.',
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
      res.clearCookie('codenexa_token', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
      });

      return res.status(401).json({
        success: false,
        message: 'حساب کاربری معتبر نیست.',
      });
    }

    req.user = user;
    return next();
  } catch (error) {
    if (
      error.name === 'JsonWebTokenError' ||
      error.name === 'TokenExpiredError'
    ) {
      return res.status(401).json({
        success: false,
        message: 'نشست کاربری معتبر نیست؛ دوباره وارد شوید.',
      });
    }

    return next(error);
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'ابتدا وارد حساب کاربری شوید.',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'شما اجازه دسترسی به این بخش را ندارید.',
      });
    }

    return next();
  };
}
