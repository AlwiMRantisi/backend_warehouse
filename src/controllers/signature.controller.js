import prisma from '../utils/prisma.js';
import { renderMobileSignPage } from '../templates/mobile-sign.template.js';

const SESSION_TTL_MS = 3 * 60 * 1000;
const MAX_SIGNATURE_LENGTH = 2 * 1024 * 1024;
const SIGNATURE_PATTERN = /^data:image\/(png|jpe?g);base64,[A-Za-z0-9+/=\s]+$/i;

const isValidSignature = (value) =>
    typeof value === 'string' &&
    value.length <= MAX_SIGNATURE_LENGTH &&
    SIGNATURE_PATTERN.test(value.trim());

const expireIfNeeded = async (session) => {
    if (session.status === 'PENDING' && new Date(session.expiresAt).getTime() <= Date.now()) {
        await prisma.signatureSession.update({
            where: { id: session.id },
            data: { status: 'EXPIRED' },
        });
        session.status = 'EXPIRED';
    }
    return session;
};

// POST /signature-session
export const createSignatureSession = async (req, res) => {
    try {
        const { userId, requestId } = req.body || {};

        let targetUserId = req.user.id;
        if (typeof userId === 'string' && userId.trim()) {
            if (userId.trim() !== req.user.id && req.user.role !== 'ADMIN') {
                return res.status(403).json({ message: 'Tidak diizinkan membuat sesi untuk pengguna lain' });
            }
            const targetUser = await prisma.user.findUnique({ where: { id: userId.trim() } });
            if (!targetUser) {
                return res.status(404).json({ message: 'User tidak ditemukan' });
            }
            targetUserId = targetUser.id;
        }

        let normalizedRequestId = null;
        if (typeof requestId === 'string' && requestId.trim()) {
            const request = await prisma.request.findUnique({
                where: { id: requestId.trim() },
                select: { id: true, requesterId: true, providerPartnerId: true },
            });
            if (!request) {
                return res.status(404).json({ message: 'Permintaan tidak ditemukan' });
            }
            const involved =
                req.user.role === 'ADMIN' ||
                request.requesterId === req.user.id ||
                request.providerPartnerId === req.user.id;
            if (!involved) {
                return res.status(403).json({ message: 'Forbidden' });
            }
            normalizedRequestId = request.id;
        }

        const signer = await prisma.user.findUnique({
            where: { id: targetUserId },
            select: {
                username: true,
                profile: { select: { picName: true, nama: true } },
            },
        });

        const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
        const session = await prisma.signatureSession.create({
            data: {
                userId: targetUserId,
                requestId: normalizedRequestId,
                status: 'PENDING',
                signerName: signer?.profile?.picName || signer?.profile?.nama || signer?.username || null,
                expiresAt,
            },
        });

        res.status(201).json({
            id: session.id,
            status: session.status,
            expiresAt: session.expiresAt,
            requestId: session.requestId,
        });
    } catch (error) {
        console.error('Error in createSignatureSession:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

const resolveExpiredResponse = (res) =>
    res.status(400).json({ message: 'Session expired' });

// GET /signature-session/:id
export const getSignatureSession = async (req, res) => {
    try {
        const session = await prisma.signatureSession.findUnique({ where: { id: req.params.id } });
        if (!session) {
            return res.status(404).json({ message: 'Sesi tanda tangan tidak ditemukan' });
        }

        await expireIfNeeded(session);
        if (session.status === 'EXPIRED') {
            return resolveExpiredResponse(res);
        }

        res.json({
            id: session.id,
            status: session.status,
            signatureUrl: session.status === 'COMPLETED' ? session.signatureUrl : null,
            signerName: session.signerName,
            expiresAt: session.expiresAt,
            requestId: session.requestId,
        });
    } catch (error) {
        console.error('Error in getSignatureSession:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// GET /signature-session/:id/mobile (public HTML page)
export const getMobileSignPage = async (req, res) => {
    try {
        const html = renderMobileSignPage(req.params.id);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader(
            'Content-Security-Policy',
            "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'",
        );
        res.status(200).send(html);
    } catch (error) {
        console.error('Error in getMobileSignPage:', error);
        res.status(500).send('Terjadi kesalahan pada server');
    }
};

// POST /signature-session/:id
export const submitSignature = async (req, res) => {
    try {
        const session = await prisma.signatureSession.findUnique({ where: { id: req.params.id } });
        if (!session) {
            return res.status(404).json({ message: 'Sesi tanda tangan tidak ditemukan' });
        }

        await expireIfNeeded(session);
        if (session.status === 'EXPIRED') {
            return resolveExpiredResponse(res);
        }
        if (session.status === 'COMPLETED') {
            return res.json({
                success: true,
                status: 'COMPLETED',
                signatureUrl: session.signatureUrl,
                signerName: session.signerName,
                expiresAt: session.expiresAt,
                requestId: session.requestId,
            });
        }

        const { signatureUrl, signerName } = req.body || {};
        if (!isValidSignature(signatureUrl)) {
            return res.status(400).json({ message: 'Format tanda tangan tidak valid' });
        }

        const providedName = typeof signerName === 'string' && signerName.trim() ? signerName.trim().slice(0, 120) : null;
        if (session.requestId && !providedName) {
            return res.status(400).json({ message: 'Nama penerima wajib diisi' });
        }

        const updated = await prisma.signatureSession.update({
            where: { id: session.id },
            data: {
                status: 'COMPLETED',
                signatureUrl: signatureUrl.trim(),
                signerName: providedName || session.signerName || 'Penandatangan',
            },
        });

        res.json({
            success: true,
            status: 'COMPLETED',
            signatureUrl: updated.signatureUrl,
            signerName: updated.signerName,
            expiresAt: updated.expiresAt,
            requestId: updated.requestId,
        });
    } catch (error) {
        console.error('Error in submitSignature:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
