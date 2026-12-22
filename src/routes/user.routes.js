import express from 'express';
import { getUsers, createUser, updateUser, deleteUser, getPartners } from '../controllers/user.controller.js';
import { authMiddleware, roleMiddleware } from '../middlewares/auth.middleware.js';

const router = express.Router();

// Semua user yang login (termasuk MITRA)
router.use(authMiddleware);
router.get('/partners', getPartners);

// MITRA boleh update akun sendiri (whitelist field di controller)
router.put('/:id', updateUser);

// Sisanya khusus ADMIN
router.use(roleMiddleware(['ADMIN']));

router.get('/', getUsers);
router.post('/', createUser);
router.delete('/:id', deleteUser);

export default router;
