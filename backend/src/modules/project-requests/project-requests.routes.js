
import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../config/database.js';

const router = Router();

const requestSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(255),
  phone: z.string().trim().min(8).max(30),
  project_title: z.string().trim().min(3).max(180),
  service_id: z.number().int().positive().optional().nullable(),
  description: z.string().trim().min(10).max(10000),
  budget_min: z.number().nonnegative().optional().nullable(),
  budget_max: z.number().nonnegative().optional().nullable(),
  preferred_deadline: z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
}).refine(
  (data) =>
    data.budget_min == null ||
    data.budget_max == null ||
    data.budget_max >= data.budget_min,
  {
    message: 'حداکثر بودجه نمی‌تواند کمتر از حداقل بودجه باشد.',
    path: ['budget_max'],
  },
);

router.post('/', async (req, res, next) => {
  try {
    const validation = requestSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: 'اطلاعات درخواست معتبر نیست.',
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const {
      full_name,
      email,
      phone,
      project_title,
      service_id,
      description,
      budget_min,
      budget_max,
      preferred_deadline,
    } = validation.data;

    if (service_id != null) {
      const service = await pool.query(
        `SELECT id FROM services
         WHERE id = $1 AND is_active = TRUE
         LIMIT 1`,
        [service_id],
      );

      if (service.rowCount === 0) {
        return res.status(400).json({
          success: false,
          message: 'خدمت انتخاب‌شده معتبر نیست.',
        });
      }
    }

    const result = await pool.query(
      `INSERT INTO project_requests (
        full_name,
        email,
        phone,
        project_title,
        service_id,
        description,
        budget_min,
        budget_max,
        preferred_deadline
      )
      VALUES ($1, LOWER($2), $3, $4, $5, $6, $7, $8, $9)
      RETURNING
        id,
        full_name,
        email,
        phone,
        project_title,
        service_id,
        description,
        budget_min,
        budget_max,
        preferred_deadline,
        status,
        created_at`,
      [
        full_name,
        email,
        phone,
        project_title,
        service_id ?? null,
        description,
        budget_min ?? null,
        budget_max ?? null,
        preferred_deadline ?? null,
      ],
    );

    return res.status(201).json({
      success: true,
      message: 'درخواست پروژه با موفقیت ثبت شد.',
      data: {
        request: result.rows[0],
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
