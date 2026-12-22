import prisma from '../utils/prisma.js';

const ALLOWED_TYPES = ['SYSTEM', 'REQUEST', 'STOCK_IN', 'STOCK_OUT', 'STOCK_LOW'];
const ALLOWED_REFERENCE_TYPES = ['ITEM', 'TRANSACTION', 'LOCATION', 'USER'];
const MAX_TEXT_LENGTH = 191;

const normalizeType = (value) => {
    if (typeof value !== 'string') return 'SYSTEM';
    const upper = value.trim().toUpperCase();
    if (ALLOWED_TYPES.includes(upper)) return upper;
    if (upper === 'WARNING' || upper === 'STOCK_LOW') return 'STOCK_LOW';
    if (upper === 'STOCK_IN') return 'STOCK_IN';
    if (upper === 'STOCK_OUT') return 'STOCK_OUT';
    if (upper === 'REQUEST') return 'REQUEST';
    return 'SYSTEM';
};

const normalizeReferenceType = (value) => {
    if (typeof value !== 'string') return null;
    const upper = value.trim().toUpperCase();
    return ALLOWED_REFERENCE_TYPES.includes(upper) ? upper : null;
};

const clampText = (value) => {
    const text = typeof value === 'string' ? value.trim() : '';
    return text.length > MAX_TEXT_LENGTH ? text.slice(0, MAX_TEXT_LENGTH) : text;
};

// GET /notifications
export const getNotifications = async (req, res) => {
    try {
        const notifications = await prisma.notification.findMany({
            where: { userId: req.user.id },
            orderBy: { createdAt: 'desc' },
        });
        res.json({ success: true, data: notifications });
    } catch (error) {
        console.error('Error in getNotifications:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

// PATCH /notifications/:id/read
export const markNotificationRead = async (req, res) => {
    try {
        const result = await prisma.notification.updateMany({
            where: { id: req.params.id, userId: req.user.id },
            data: { isRead: true },
        });
        if (result.count === 0) {
            return res.status(404).json({ success: false, message: 'Notifikasi tidak ditemukan' });
        }
        res.json({ success: true });
    } catch (error) {
        console.error('Error in markNotificationRead:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

// PATCH /notifications/read-all
export const markAllNotificationsRead = async (req, res) => {
    try {
        await prisma.notification.updateMany({
            where: { userId: req.user.id, isRead: false },
            data: { isRead: true },
        });
        res.json({ success: true });
    } catch (error) {
        console.error('Error in markAllNotificationsRead:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

// POST /notifications
export const createNotification = async (req, res) => {
    try {
        const { userId, title, message, type, referenceId, referenceType } = req.body || {};

        const safeTitle = clampText(title);
        const safeMessage = clampText(message);
        if (!safeTitle || !safeMessage) {
            return res.status(400).json({ success: false, message: 'Title dan message wajib diisi' });
        }

        const targetUserId = typeof userId === 'string' && userId.trim() ? userId.trim() : req.user.id;
        if (targetUserId !== req.user.id) {
            const targetUser = await prisma.user.findUnique({ where: { id: targetUserId } });
            if (!targetUser) {
                return res.status(400).json({ success: false, message: 'User penerima tidak ditemukan' });
            }
        }

        const created = await prisma.notification.create({
            data: {
                userId: targetUserId,
                title: safeTitle,
                message: safeMessage,
                type: normalizeType(type),
                referenceId: referenceId ? String(referenceId).slice(0, MAX_TEXT_LENGTH) : null,
                referenceType: normalizeReferenceType(referenceType),
            },
        });

        res.status(201).json({ success: true, data: created });
    } catch (error) {
        console.error('Error in createNotification:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};
