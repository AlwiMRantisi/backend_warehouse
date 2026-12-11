import express from 'express';
import { getRequests, getRequestById, createRequest, signRequest } from '../controllers/request.controller.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';

const router = express.Router();

router.use(authMiddleware);

router.get('/', getRequests);
router.get('/:id', getRequestById);
router.post('/', createRequest);
router.post('/:id/sign', signRequest);

export default router;
