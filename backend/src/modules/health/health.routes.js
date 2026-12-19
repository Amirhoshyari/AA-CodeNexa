
import { Router } from 'express';
import { verifyDatabase } from '../../config/database.js';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const database = await verifyDatabase();

    res.status(200).json({
      success: true,
      message: 'CodeNexa API is running.',
      database: 'connected',
      data: database,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
