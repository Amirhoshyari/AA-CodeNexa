import { Router } from 'express';
import { z } from 'zod';

import { pool } from '../../config/database.js';
import {
  authenticateToken,
  requireRole,
} from '../../middleware/auth.middleware.js';

const router = Router();

router.use(authenticateToken, requireRole('admin'));

const settingsSchema = z.object({
  settings: z.record(
    z.string().regex(/^[a-z][a-z0-9_]{1,99}$/),
    z.unknown(),
  ).refine((settings) => Object.keys(settings).length > 0, {
    message: 'At least one setting is required.',
  }),
}).strict();

router.get('/', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT key, value, updated_at
       FROM site_settings
       ORDER BY key ASC`,
    );

    const settings = Object.fromEntries(
      result.rows.map((row) => [row.key, row.value]),
    );

    return res.json({
      success: true,
      data: { settings },
    });
  } catch (error) {
    return next(error);
  }
});

router.put('/', async (req, res, next) => {
  try {
    const validation = settingsSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid settings payload.',
        errors: validation.error.flatten(),
      });
    }

    const entries = Object.entries(validation.data.settings);

    for (const [key, value] of entries) {
      await pool.query(
        `INSERT INTO site_settings (key, value, updated_by)
         VALUES ($1, $2::jsonb, $3)
         ON CONFLICT (key)
         DO UPDATE SET
           value = EXCLUDED.value,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()`,
        [key, JSON.stringify(value), req.user.id],
      );
    }

    return res.json({
      success: true,
      message: 'Settings saved successfully.',
      data: { settings: validation.data.settings },
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
