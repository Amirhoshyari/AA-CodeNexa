
import { Router } from 'express';
import { verifyDatabase } from '../../config/database.js';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    // Verify database connectivity without exposing internal metadata.
    await verifyDatabase();

    return res.status(200).json({
      success: true,
      message: 'CodeNexa API is running.',
      database: 'connected',
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
