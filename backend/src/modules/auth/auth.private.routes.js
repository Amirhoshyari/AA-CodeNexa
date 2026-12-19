import { Router } from 'express';
import { authenticateToken } from '../../middleware/auth.middleware.js';

const router = Router();

// Get authenticated user profile
router.get('/profile', authenticateToken, (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      user: req.user,
    },
  });
});

export default router;
