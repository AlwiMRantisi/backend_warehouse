import express from 'express';
import { getItems, getItemById, getItemHistory, createItem, updateItem, deleteItem } from '../controllers/item.controller.js';
import { authMiddleware, roleMiddleware } from '../middlewares/auth.middleware.js';

const router = express.Router();

router.get('/', getItems);
router.get('/:id/history', getItemHistory);
router.get('/:id', getItemById);

router.post('/', authMiddleware, createItem);
router.put('/:id', authMiddleware, updateItem);
router.delete('/:id', authMiddleware, roleMiddleware(['ADMIN']), deleteItem);

export default router;
