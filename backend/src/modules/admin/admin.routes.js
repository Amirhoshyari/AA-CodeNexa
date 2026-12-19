
import { Router } from 'express';
import { z } from 'zod';

import { pool } from '../../config/database.js';
import {
  authenticateToken,
  requireRole,
} from '../../middleware/auth.middleware.js';

const router = Router();

router.use(authenticateToken, requireRole('admin'));

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const idSchema = z.coerce.number().int().positive();

const projectStatuses = [
  'pending',
  'reviewing',
  'accepted',
  'rejected',
  'completed',
  'cancelled',
];

const consultationStatuses = [
  'pending',
  'scheduled',
  'completed',
  'cancelled',
];

const serviceSchema = z.object({
  title_fa: z.string().trim().min(2).max(180),
  title_en: z.string().trim().min(2).max(180),
  slug: z.string().trim().min(2).max(180)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description_fa: z.string().trim().max(5000).nullable().optional(),
  description_en: z.string().trim().max(5000).nullable().optional(),
  display_order: z.number().int().min(0).default(0),
});

const serviceUpdateSchema = z.object({
  title_fa: z.string().trim().min(2).max(180).optional(),
  title_en: z.string().trim().min(2).max(180).optional(),
  slug: z.string().trim().min(2).max(180)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
  description_fa: z.string().trim().max(5000).nullable().optional(),
  description_en: z.string().trim().max(5000).nullable().optional(),
  display_order: z.number().int().min(0).optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  { message: 'حداقل یک فیلد برای ویرایش لازم است.' },
);

// Dashboard statistics
router.get('/dashboard', async (req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM users)::int AS users,
        (SELECT COUNT(*) FROM project_requests)::int AS project_requests,
        (SELECT COUNT(*) FROM consultations)::int AS consultations,
        (SELECT COUNT(*) FROM contact_messages WHERE is_read = FALSE)::int
          AS unread_messages
    `);

    res.json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
});

// List project requests
router.get('/project-requests', async (req, res, next) => {
  try {
    const validation = paginationSchema.safeParse(req.query);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: 'پارامترهای صفحه‌بندی معتبر نیستند.',
      });
    }

    const { page, limit } = validation.data;
    const offset = (page - 1) * limit;

    const [items, count] = await Promise.all([
      pool.query(
        `SELECT id, full_name, email, phone, project_title,
                service_id, description, budget_min, budget_max,
                preferred_deadline, status, created_at
         FROM project_requests
         ORDER BY created_at DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset],
      ),
      pool.query('SELECT COUNT(*)::int AS total FROM project_requests'),
    ]);

    res.json({
      success: true,
      data: {
        requests: items.rows,
        pagination: {
          page,
          limit,
          total: count.rows[0].total,
        },
      },
    });
  } catch (error) {
    next(error);
  }
});

// Update project request status
router.patch('/project-requests/:id/status', async (req, res, next) => {
  try {
    const id = idSchema.safeParse(req.params.id);
    const status = z.enum(projectStatuses).safeParse(req.body.status);

    if (!id.success || !status.success) {
      return res.status(400).json({
        success: false,
        message: 'شناسه یا وضعیت درخواست معتبر نیست.',
      });
    }

    const result = await pool.query(
      `UPDATE project_requests
       SET status = $1
       WHERE id = $2
       RETURNING id, project_title, status, updated_at`,
      [status.data, id.data],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'درخواست پروژه پیدا نشد.',
      });
    }

    res.json({
      success: true,
      message: 'وضعیت درخواست به‌روزرسانی شد.',
      data: { request: result.rows[0] },
    });
  } catch (error) {
    next(error);
  }
});

// List consultations
router.get('/consultations', async (req, res, next) => {
  try {
    const validation = paginationSchema.safeParse(req.query);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: 'پارامترهای صفحه‌بندی معتبر نیستند.',
      });
    }

    const { page, limit } = validation.data;
    const offset = (page - 1) * limit;

    const [items, count] = await Promise.all([
      pool.query(
        `SELECT id, full_name, email, phone, subject,
                message, preferred_date, status, created_at
         FROM consultations
         ORDER BY created_at DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset],
      ),
      pool.query('SELECT COUNT(*)::int AS total FROM consultations'),
    ]);

    res.json({
      success: true,
      data: {
        consultations: items.rows,
        pagination: {
          page,
          limit,
          total: count.rows[0].total,
        },
      },
    });
  } catch (error) {
    next(error);
  }
});

// Update consultation status
router.patch('/consultations/:id/status', async (req, res, next) => {
  try {
    const id = idSchema.safeParse(req.params.id);
    const status = z.enum(consultationStatuses).safeParse(req.body.status);

    if (!id.success || !status.success) {
      return res.status(400).json({
        success: false,
        message: 'شناسه یا وضعیت مشاوره معتبر نیست.',
      });
    }

    const result = await pool.query(
      `UPDATE consultations
       SET status = $1
       WHERE id = $2
       RETURNING id, subject, status, updated_at`,
      [status.data, id.data],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'درخواست مشاوره پیدا نشد.',
      });
    }

    res.json({
      success: true,
      message: 'وضعیت مشاوره به‌روزرسانی شد.',
      data: { consultation: result.rows[0] },
    });
  } catch (error) {
    next(error);
  }
});

// List contact messages
router.get('/contacts', async (req, res, next) => {
  try {
    const validation = paginationSchema.safeParse(req.query);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: 'پارامترهای صفحه‌بندی معتبر نیستند.',
      });
    }

    const { page, limit } = validation.data;
    const offset = (page - 1) * limit;

    const [items, count] = await Promise.all([
      pool.query(
        `SELECT id, full_name, email, subject, message,
                is_read, created_at
         FROM contact_messages
         ORDER BY created_at DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset],
      ),
      pool.query('SELECT COUNT(*)::int AS total FROM contact_messages'),
    ]);

    res.json({
      success: true,
      data: {
        messages: items.rows,
        pagination: {
          page,
          limit,
          total: count.rows[0].total,
        },
      },
    });
  } catch (error) {
    next(error);
  }
});

// Mark contact message as read
router.patch('/contacts/:id/read', async (req, res, next) => {
  try {
    const id = idSchema.safeParse(req.params.id);

    if (!id.success) {
      return res.status(400).json({
        success: false,
        message: 'شناسه پیام معتبر نیست.',
      });
    }

    const result = await pool.query(
      `UPDATE contact_messages
       SET is_read = TRUE
       WHERE id = $1
       RETURNING id, is_read`,
      [id.data],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'پیام پیدا نشد.',
      });
    }

    res.json({
      success: true,
      message: 'پیام به‌عنوان خوانده‌شده علامت‌گذاری شد.',
      data: { contact: result.rows[0] },
    });
  } catch (error) {
    next(error);
  }
});

// ===============================
// SERVICE MANAGEMENT
// ===============================

// List all services
router.get('/services', async (req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT id, title_fa, title_en, slug,
             description_fa, description_en,
             is_active, display_order, created_at, updated_at
      FROM services
      ORDER BY display_order ASC, id DESC
    `);

    res.json({
      success: true,
      data: { services: result.rows },
    });
  } catch (error) {
    next(error);
  }
});

// Create service
router.post('/services', async (req, res, next) => {
  try {
    const validation = serviceSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: 'اطلاعات خدمت معتبر نیست.',
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const data = validation.data;

    const result = await pool.query(
      `INSERT INTO services (
        title_fa, title_en, slug,
        description_fa, description_en, display_order
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *`,
      [
        data.title_fa,
        data.title_en,
        data.slug,
        data.description_fa ?? null,
        data.description_en ?? null,
        data.display_order,
      ],
    );

    res.status(201).json({
      success: true,
      message: 'خدمت جدید با موفقیت ایجاد شد.',
      data: { service: result.rows[0] },
    });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({
        success: false,
        message: 'این آدرس انگلیسی قبلاً ثبت شده است.',
      });
    }

    next(error);
  }
});

// Update service information
router.patch('/services/:id', async (req, res, next) => {
  try {
    const id = idSchema.safeParse(req.params.id);
    const validation = serviceUpdateSchema.safeParse(req.body);

    if (!id.success || !validation.success) {
      return res.status(400).json({
        success: false,
        message: 'شناسه یا اطلاعات ویرایش معتبر نیست.',
      });
    }

    const data = validation.data;
    const allowedFields = [
      'title_fa',
      'title_en',
      'slug',
      'description_fa',
      'description_en',
      'display_order',
    ];

    const fields = Object.keys(data).filter((key) =>
      allowedFields.includes(key)
    );

    const values = fields.map((key) => data[key]);

    const assignments = fields.map(
      (field, index) => `${field} = $${index + 1}`
    );

    values.push(id.data);

    const result = await pool.query(
      `UPDATE services
       SET ${assignments.join(', ')}
       WHERE id = $${values.length}
       RETURNING *`,
      values,
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'خدمت پیدا نشد.',
      });
    }

    res.json({
      success: true,
      message: 'خدمت با موفقیت ویرایش شد.',
      data: { service: result.rows[0] },
    });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({
        success: false,
        message: 'این آدرس انگلیسی قبلاً ثبت شده است.',
      });
    }

    next(error);
  }
});

// Activate or deactivate service
router.patch('/services/:id/status', async (req, res, next) => {
  try {
    const id = idSchema.safeParse(req.params.id);
    const status = z.boolean().safeParse(req.body.is_active);

    if (!id.success || !status.success) {
      return res.status(400).json({
        success: false,
        message: 'شناسه یا وضعیت خدمت معتبر نیست.',
      });
    }

    const result = await pool.query(
      `UPDATE services
       SET is_active = $1
       WHERE id = $2
       RETURNING id, title_fa, is_active, updated_at`,
      [status.data, id.data],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'خدمت پیدا نشد.',
      });
    }

    res.json({
      success: true,
      message: status.data
        ? 'خدمت فعال شد.'
        : 'خدمت غیرفعال شد.',
      data: { service: result.rows[0] },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
