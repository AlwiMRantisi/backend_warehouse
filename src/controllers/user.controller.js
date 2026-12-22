import bcrypt from 'bcrypt';
import prisma from '../utils/prisma.js';

// GET /users
export const getUsers = async (req, res) => {
    try {
        const users = await prisma.user.findMany({
            select: {
                id: true,
                username: true,
                role: true,
                isAktif: true,
                createdAt: true,
                updatedAt: true,
                profile: true
            }
        });
        res.json(users);
    } catch (error) {
        console.error('Error in getUsers:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// POST /users
export const createUser = async (req, res) => {
    try {
        const { username, password, role, isActive, isAktif, name, nama, email, phone, telepon, address, alamat, code, partnerType, contactPerson } = req.body;

        if (!username || !password) {
            return res.status(400).json({ message: 'Username and password are required' });
        }

        const existingUser = await prisma.user.findUnique({
            where: { username }
        });

        if (existingUser) {
            return res.status(400).json({ message: 'Username already exists' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const activeStatus = isActive !== undefined ? isActive : (isAktif !== undefined ? isAktif : true);

        const newUser = await prisma.user.create({
            data: {
                username,
                password: hashedPassword,
                role: role || 'MITRA',
                isAktif: activeStatus,
                profile: {
                    create: {
                        nama: name || nama || username,
                        email: email || '-',
                        telepon: phone || telepon || '-',
                        alamat: address || alamat || '-',
                        code: code || '-',
                        partnerType: partnerType || 'Supplier',
                        contactPerson: contactPerson || '-'
                    }
                }
            },
            select: {
                id: true,
                username: true,
                role: true,
                isAktif: true,
                createdAt: true,
                profile: true
            }
        });

        res.status(201).json({
            message: 'User created successfully',
            user: newUser
        });
    } catch (error) {
        console.error('Error in createUser:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

const MAX_SIGNATURE_LENGTH = 2 * 1024 * 1024;
const SIGNATURE_PATTERN = /^data:image\/(png|jpe?g);base64,[A-Za-z0-9+/=\s]+$/i;

const normalizeSignature = (value) => {
    if (value === null || value === '') return null;
    if (typeof value !== 'string') return undefined;
    const trimmed = value.trim();
    if (trimmed.length > MAX_SIGNATURE_LENGTH) return undefined;
    if (!SIGNATURE_PATTERN.test(trimmed)) return undefined;
    return trimmed;
};

// PUT /users/:id
export const updateUser = async (req, res) => {
    try {
        const { id } = req.params;
        const isAdmin = req.user.role === 'ADMIN';

        if (!isAdmin && req.user.id !== id) {
            return res.status(403).json({ message: 'Forbidden. Anda hanya dapat mengubah akun sendiri.' });
        }

        const body = req.body || {};
        if (!isAdmin) {
            const forbiddenFields = ['role', 'isAktif', 'isActive'];
            if (forbiddenFields.some((field) => body[field] !== undefined)) {
                return res.status(403).json({ message: 'Forbidden. Field tersebut hanya dapat diubah oleh admin.' });
            }
        }

        const {
            username, password, role, isActive, isAktif,
            name, nama, email, phone, telepon, address, alamat,
            code, partnerType, contactPerson, picName, picSignatureUrl
        } = body;

        const user = await prisma.user.findUnique({ where: { id }, include: { profile: true } });
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        if (username !== undefined && (typeof username !== 'string' || !username.trim())) {
            return res.status(400).json({ message: 'Username tidak valid' });
        }

        let normalizedSignature;
        if (picSignatureUrl !== undefined) {
            normalizedSignature = normalizeSignature(picSignatureUrl);
            if (normalizedSignature === undefined) {
                return res.status(400).json({ message: 'Format tanda tangan tidak valid' });
            }
        }

        const updateData = {};
        if (username && username.trim() !== user.username) updateData.username = username.trim();
        if (isAdmin) {
            if (role) updateData.role = role;
            if (isActive !== undefined) updateData.isAktif = isActive;
            else if (isAktif !== undefined) updateData.isAktif = isAktif;
        }

        if (password) {
            if (typeof password !== 'string' || password.length < 6) {
                return res.status(400).json({ message: 'Kata sandi minimal 6 karakter' });
            }
            updateData.password = await bcrypt.hash(password, 10);
        }

        const profileData = {};
        if (picName !== undefined) {
            profileData.picName = typeof picName === 'string' && picName.trim() ? picName.trim() : null;
        }
        if (picSignatureUrl !== undefined) {
            profileData.picSignatureUrl = normalizedSignature;
        }

        if (isAdmin) {
            if (name !== undefined || nama !== undefined) profileData.nama = name || nama;
            if (email !== undefined) profileData.email = email;
            if (phone !== undefined || telepon !== undefined) profileData.telepon = phone || telepon;
            if (address !== undefined || alamat !== undefined) profileData.alamat = address || alamat;
            if (code !== undefined) profileData.code = code;
            if (partnerType !== undefined) profileData.partnerType = partnerType;
            if (contactPerson !== undefined) profileData.contactPerson = contactPerson;
        }

        if (Object.keys(profileData).length > 0) {
            if (user.profile) {
                updateData.profile = {
                    update: profileData
                };
            } else {
                updateData.profile = {
                    create: {
                        nama: profileData.nama || username || user.username || '-',
                        email: profileData.email || '-',
                        telepon: profileData.telepon || '-',
                        alamat: profileData.alamat || '-',
                        code: profileData.code || '-',
                        partnerType: profileData.partnerType || 'Supplier',
                        contactPerson: profileData.contactPerson || '-',
                        picName: profileData.picName ?? null,
                        picSignatureUrl: profileData.picSignatureUrl ?? null,
                    }
                };
            }
        }

        const updatedUser = await prisma.user.update({
            where: { id },
            data: updateData,
            select: {
                id: true,
                username: true,
                role: true,
                isAktif: true,
                updatedAt: true,
                profile: true
            }
        });

        res.json({
            message: 'User updated successfully',
            user: updatedUser
        });
    } catch (error) {
        console.error('Error in updateUser:', error);
        if (error.code === 'P2002') {
            return res.status(400).json({ message: 'Username already exists' });
        }
        res.status(500).json({ message: 'Internal server error' });
    }
};

export const getPartners = async (req, res) => {
    try {
        const partners = await prisma.user.findMany({
            where: { role: 'MITRA', isAktif: true, id: { not: req.user.id } },
            select: {
                id: true,
                username: true,
                profile: {
                    select: {
                        nama: true,
                        code: true,
                        partnerType: true,
                        contactPerson: true,
                        picName: true,
                        email: true,
                        telepon: true,
                        alamat: true,
                    },
                },
            },
        });
        res.json(partners);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// DELETE /users/:id
export const deleteUser = async (req, res) => {
    try {
        const { id } = req.params;

        if (req.user && id === req.user.id) {
            return res.status(403).json({ message: 'Cannot delete your own account' });
        }

        const user = await prisma.user.findUnique({ where: { id }, include: { profile: true } });
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        if (user.profile) {
            await prisma.userProfile.delete({ where: { userId: id } });
        }

        await prisma.user.delete({
            where: { id }
        });

        res.json({ message: 'User deleted successfully' });
    } catch (error) {
        console.error('Error in deleteUser:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
