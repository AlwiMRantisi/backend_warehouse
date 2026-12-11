import express from 'express';
import { getUsers, createUser, updateUser, deleteUser, getPartners } from '../controllers/user.controller.js';
import { authMiddleware, roleMiddleware } from '../middlewares/auth.middleware.js';

const router = express.Router();

// Semua user yang login (termasuk MITRA)
router.use(authMiddleware);
router.get('/partners', getPartners);

// Sisanya khusus ADMIN
router.use(roleMiddleware(['ADMIN']));

router.get('/', getUsers);
router.post('/', createUser);
router.put('/:id', updateUser);
router.delete('/:id', deleteUser);

export default router;
