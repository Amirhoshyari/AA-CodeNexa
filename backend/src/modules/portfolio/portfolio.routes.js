import { Router } from 'express';
import { pool } from '../../config/database.js';

const router = Router();

// Get all published portfolio projects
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
        category,
        cover_image,
        project_url,
        display_order
      FROM portfolio_projects
      WHERE is_published = TRUE
      ORDER BY display_order ASC, id DESC
    `);

    res.status(200).json({
      success: true,
      data: {
        projects: result.rows,
        total: result.rowCount,
      },
    });
  } catch (error) {
    next(error);
  }
});

// Get published project by slug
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
        category,
        cover_image,
        project_url,
        display_order
       FROM portfolio_projects
       WHERE slug = $1 AND is_published = TRUE
       LIMIT 1`,
      [slug],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'نمونه‌کار موردنظر پیدا نشد.',
      });
    }

    res.status(200).json({
      success: true,
      data: {
        project: result.rows[0],
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
