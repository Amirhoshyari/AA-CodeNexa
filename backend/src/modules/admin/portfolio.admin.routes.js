
import { Router } from 'express';
import { z } from 'zod';

import { pool } from '../../config/database.js';
import {
  authenticateToken,
  requireRole,
} from '../../middleware/auth.middleware.js';

const router = Router();

router.use(authenticateToken, requireRole('admin'));

const idSchema = z.coerce.number().int().positive();

// Schema used when creating a project.
// display_order defaults to zero only during creation.
const projectSchema = z.object({
  title_fa: z.string().trim().min(2).max(180),
  title_en: z.string().trim().min(2).max(180),
  slug: z.string().trim().min(2).max(180)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description_fa: z.string().trim().max(10000).nullable().optional(),
  description_en: z.string().trim().max(10000).nullable().optional(),
  category: z.string().trim().max(100).nullable().optional(),
  cover_image: z.string().trim().max(2000).nullable().optional(),
  project_url: z.string().trim().max(2000).nullable().optional(),
  display_order: z.number().int().min(0).default(0),
});

// Separate schema for updates.
// No field has a default value, so an empty object stays empty.
const updateSchema = z.object({
  title_fa: z.string().trim().min(2).max(180).optional(),
  title_en: z.string().trim().min(2).max(180).optional(),
  slug: z.string().trim().min(2).max(180)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .optional(),
  description_fa: z.string().trim().max(10000).nullable().optional(),
  description_en: z.string().trim().max(10000).nullable().optional(),
  category: z.string().trim().max(100).nullable().optional(),
  cover_image: z.string().trim().max(2000).nullable().optional(),
  project_url: z.string().trim().max(2000).nullable().optional(),
  display_order: z.number().int().min(0).optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  { message: 'حداقل یک فیلد برای ویرایش لازم است.' },
);

// List all portfolio projects
router.get('/', async (req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT *
      FROM portfolio_projects
      ORDER BY display_order ASC, id DESC
    `);

    return res.json({
      success: true,
      data: { projects: result.rows },
    });
  } catch (error) {
    return next(error);
  }
});

// Create project
router.post('/', async (req, res, next) => {
  try {
    const validation = projectSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: 'اطلاعات نمونه‌کار معتبر نیست.',
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const data = validation.data;

    const result = await pool.query(
      `INSERT INTO portfolio_projects (
        title_fa, title_en, slug,
        description_fa, description_en,
        category, cover_image, project_url, display_order
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *`,
      [
        data.title_fa,
        data.title_en,
        data.slug,
        data.description_fa ?? null,
        data.description_en ?? null,
        data.category ?? null,
        data.cover_image ?? null,
        data.project_url ?? null,
        data.display_order,
      ],
    );

    return res.status(201).json({
      success: true,
      message: 'نمونه‌کار با موفقیت ایجاد شد.',
      data: { project: result.rows[0] },
    });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({
        success: false,
        message: 'این آدرس انگلیسی قبلاً ثبت شده است.',
      });
    }

    return next(error);
  }
});

// Update project
router.patch('/:id', async (req, res, next) => {
  try {
    const id = idSchema.safeParse(req.params.id);
    const validation = updateSchema.safeParse(req.body);

    if (!id.success || !validation.success) {
      return res.status(400).json({
        success: false,
        message: 'شناسه یا اطلاعات ویرایش معتبر نیست.',
      });
    }

    const data = validation.data;
    const fields = Object.keys(data);
    const values = fields.map((field) => data[field]);

    const assignments = fields.map(
      (field, index) => `${field} = $${index + 1}`,
    );

    values.push(id.data);

    const result = await pool.query(
      `UPDATE portfolio_projects
       SET ${assignments.join(', ')}
       WHERE id = $${values.length}
       RETURNING *`,
      values,
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'نمونه‌کار پیدا نشد.',
      });
    }

    return res.json({
      success: true,
      message: 'نمونه‌کار ویرایش شد.',
      data: { project: result.rows[0] },
    });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({
        success: false,
        message: 'این آدرس انگلیسی قبلاً ثبت شده است.',
      });
    }

    return next(error);
  }
});

// Publish or unpublish project
router.patch('/:id/publish', async (req, res, next) => {
  try {
    const id = idSchema.safeParse(req.params.id);
    const published = z.boolean().safeParse(req.body.is_published);

    if (!id.success || !published.success) {
      return res.status(400).json({
        success: false,
        message: 'شناسه یا وضعیت انتشار معتبر نیست.',
      });
    }

    const result = await pool.query(
      `UPDATE portfolio_projects
       SET is_published = $1
       WHERE id = $2
       RETURNING id, title_fa, is_published, updated_at`,
      [published.data, id.data],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'نمونه‌کار پیدا نشد.',
      });
    }

    return res.json({
      success: true,
      message: published.data
        ? 'نمونه‌کار منتشر شد.'
        : 'نمونه‌کار از انتشار خارج شد.',
      data: { project: result.rows[0] },
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
