import express from 'express';
import { authMiddleware } from '../middlewares/auth.middleware.js';
import {
    createSignatureSession,
    getSignatureSession,
    getMobileSignPage,
    submitSignature,
} from '../controllers/signature.controller.js';

const router = express.Router();

router.post('/', authMiddleware, createSignatureSession);
router.get('/:id/mobile', getMobileSignPage);
router.get('/:id', getSignatureSession);
router.post('/:id', submitSignature);

export default router;
