
import { Router } from 'express';
import { z } from 'zod';

import { pool } from '../../config/database.js';

const router = Router();

const consultationSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(255),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  subject: z.string().trim().min(3).max(180),
  message: z.string().trim().min(10).max(10000),
  preferred_date: z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
}).refine(
  (data) => {
    if (!data.preferred_date) return true;

    const date = new Date(`${data.preferred_date}T00:00:00.000Z`);

    return (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === data.preferred_date
    );
  },
  {
    message: 'تاریخ انتخاب‌شده معتبر نیست.',
    path: ['preferred_date'],
  },
);

// Create consultation request
router.post('/', async (req, res, next) => {
  try {
    const validation = consultationSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: 'اطلاعات درخواست مشاوره معتبر نیست.',
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const {
      full_name,
      email,
      phone,
      subject,
      message,
      preferred_date,
    } = validation.data;

    const result = await pool.query(
      `INSERT INTO consultations (
        full_name,
        email,
        phone,
        subject,
        message,
        preferred_date
      )
      VALUES ($1, LOWER($2), $3, $4, $5, $6)
      RETURNING
        id,
        full_name,
        email,
        subject,
        preferred_date,
        status,
        created_at`,
      [
        full_name,
        email,
        phone || null,
        subject,
        message,
        preferred_date ?? null,
      ],
    );

    return res.status(201).json({
      success: true,
      message: 'درخواست مشاوره با موفقیت ثبت شد.',
      data: {
        consultation: result.rows[0],
      },
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
