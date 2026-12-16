import express from 'express';
import {
    getRequests, getRequestById, createRequest, signRequest, scanRequest, updateRequestStatus,
} from '../controllers/request.controller.js';
import { authMiddleware, roleMiddleware } from '../middlewares/auth.middleware.js';

const router = express.Router();

router.use(authMiddleware);

router.get('/', getRequests);
router.get('/:id', getRequestById);
router.post('/', createRequest);
router.post('/:id/sign', signRequest);
router.put('/:id/scan', scanRequest);
router.patch('/:id/status', roleMiddleware(['ADMIN']), updateRequestStatus);

export default router;
