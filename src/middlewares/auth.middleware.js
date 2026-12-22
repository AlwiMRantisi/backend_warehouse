import { verifyToken } from '../utils/jwt.js';
import prisma from '../utils/prisma.js';

function extractToken(headerValue) {
    if (!headerValue) return null;

    const value = String(headerValue).trim();
    const bearerMatch = value.match(/^Bearer\s+(.+)$/i);

    return bearerMatch ? bearerMatch[1].trim() : value;
}

export const authMiddleware = async (req, res, next) => {
    const token = extractToken(req.headers.authorization);
     if (!token) {
        return res.status(401).json({ message: 'Unauthorized. No token provided.' });
    }

    // Terima "Bearer <token>" maupun token polos

    try {
        const decoded = verifyToken(token);

        const user = await prisma.user.findUnique({
            where: { id: decoded.id },
            select: {
                id: true,
                username: true,
                role: true,
                isAktif: true,
                googleConnected: true,
                googleEmail: true,
                createdAt: true,
                updatedAt: true,
                profile: true,
            },
        });

        if (!user || !user.isAktif) {
            return res.status(401).json({ message: 'Unauthorized. Invalid user.' });
        }

        req.user = user;
        next();
    } catch (error) {
        return res.status(401).json({ message: 'Unauthorized. Invalid or expired token.' });
    }
};

export const roleMiddleware = (roles) => {
    return (req, res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return res.status(403).json({ message: 'Forbidden. Insufficient permissions.' });
        }
        next();
    };
};
