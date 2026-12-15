import { Router } from 'express';
import { getMe, login, logout } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/login', login);
router.get('/me', requireAuth, getMe);
router.post('/logout', logout);

export default router;
