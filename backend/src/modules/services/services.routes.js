import { Router } from 'express';
import { pool } from '../../config/database.js';

const router = Router();

// Get all active services
router.get('/', async (req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT
        id,
        title_fa,
        title_en,
        slug,
        description_fa,
        description_en,
        display_order
      FROM services
      WHERE is_active = TRUE
      ORDER BY display_order ASC, id ASC
    `);

    res.status(200).json({
      success: true,
      data: {
        services: result.rows,
        total: result.rowCount,
      },
    });
  } catch (error) {
    next(error);
  }
});

// Get service by slug
router.get('/:slug', async (req, res, next) => {
  try {
    const { slug } = req.params;

    const result = await pool.query(
      `SELECT
        id,
        title_fa,
        title_en,
        slug,
        description_fa,
        description_en,
        display_order
       FROM services
       WHERE slug = $1 AND is_active = TRUE
       LIMIT 1`,
      [slug],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'خدمت موردنظر پیدا نشد.',
      });
    }

    res.status(200).json({
      success: true,
      data: {
        service: result.rows[0],
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;