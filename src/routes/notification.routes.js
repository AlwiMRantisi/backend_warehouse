import express from 'express';
import { authMiddleware } from '../middlewares/auth.middleware.js';
import {
    getNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    createNotification,
} from '../controllers/notification.controller.js';

const router = express.Router();

router.use(authMiddleware);

router.get('/', getNotifications);
router.patch('/read-all', markAllNotificationsRead);
router.patch('/:id/read', markNotificationRead);
router.post('/', createNotification);

export default router;
