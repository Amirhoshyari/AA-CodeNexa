
import { Router } from 'express';
import { z } from 'zod';

import { pool } from '../../config/database.js';

const router = Router();

const contactSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(255),
  subject: z.string().trim().min(3).max(180),
  message: z.string().trim().min(10).max(10000),
});

// Create contact message
router.post('/', async (req, res, next) => {
  try {
    const validation = contactSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: 'اطلاعات پیام معتبر نیست.',
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const { full_name, email, subject, message } = validation.data;

    const result = await pool.query(
      `INSERT INTO contact_messages (
        full_name,
        email,
        subject,
        message
      )
      VALUES ($1, LOWER($2), $3, $4)
      RETURNING
        id,
        full_name,
        email,
        subject,
        is_read,
        created_at`,
      [full_name, email, subject, message],
    );

    return res.status(201).json({
      success: true,
      message: 'پیام شما با موفقیت ارسال شد.',
      data: {
        contact: result.rows[0],
      },
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
