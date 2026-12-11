import prisma from '../utils/prisma.js';

const userSelect = {
    id: true,
    username: true,
    profile: { select: { nama: true, code: true } },
};

const include = {
    requester: { select: userSelect },
    provider: { select: userSelect },
    requestItems: {
        include: {
            category: { select: { id: true, nama: true } },
            brand: { select: { id: true, nama: true } },
        },
    },
    allocations: true,
    deliveryDocument: true,
    peminjaman: true,
};

const pad = (n, len) => String(n).padStart(len, '0');

const makeNumber = async (isInterPartner) => {
    const now = new Date();
    const code = `${now.getFullYear()}${pad(now.getMonth() + 1, 2)}${pad(now.getDate(), 2)}`;
    const count = await prisma.request.count();
    return `${isInterPartner ? 'REQ-IP' : 'REQ'}-${code}-${pad(count + 1, 4)}-${Math.floor(Math.random() * 900 + 100)}`;
};

const isInvolved = (r, user) =>
    user.role === 'ADMIN' || r.requesterId === user.id || r.providerPartnerId === user.id;

// GET /requests?type=inter-partner
export const getRequests = async (req, res) => {
    try {
        const where = {};
        if (req.query.type === 'inter-partner') where.isInterPartner = true;
        if (req.user.role !== 'ADMIN') {
            where.OR = [{ requesterId: req.user.id }, { providerPartnerId: req.user.id }];
        }
        const data = await prisma.request.findMany({ where, include, orderBy: { requestedAt: 'desc' } });
        res.json(data);
    } catch (error) {
        console.error('Error in getRequests:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// GET /requests/:id
export const getRequestById = async (req, res) => {
    try {
        const data = await prisma.request.findUnique({ where: { id: req.params.id }, include });
        if (!data) return res.status(404).json({ message: 'Request not found' });
        if (!isInvolved(data, req.user)) return res.status(403).json({ message: 'Forbidden' });
        res.json(data);
    } catch (error) {
        console.error('Error in getRequestById:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// POST /requests
export const createRequest = async (req, res) => {
    try {
        const { providerPartnerId, notes, items, isInterPartner, requestedDeliveryDate } = req.body;

        if (!Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ message: 'Items wajib diisi' });
        }
        if (isInterPartner && !providerPartnerId) {
            return res.status(400).json({ message: 'Mitra tujuan wajib diisi' });
        }
        if (providerPartnerId && providerPartnerId === req.user.id) {
            return res.status(400).json({ message: 'Tidak bisa meminta ke diri sendiri' });
        }

        for (const it of items) {
            const qty = Number(it.quantity);
            if (!Number.isInteger(qty) || qty < 1) {
                return res.status(400).json({ message: 'Jumlah harus bilangan bulat >= 1' });
            }
            const brand = await prisma.brand.findUnique({ where: { id: Number(it.brandId) } });
            if (!brand || brand.categoryId !== Number(it.materialCategoryId)) {
                return res.status(400).json({ message: 'Kombinasi kategori dan merek tidak valid' });
            }
        }

        if (providerPartnerId) {
            const provider = await prisma.user.findUnique({ where: { id: providerPartnerId } });
            if (!provider || provider.role !== 'MITRA' || !provider.isAktif) {
                return res.status(400).json({ message: 'Mitra tujuan tidak valid' });
            }
        }

        const created = await prisma.request.create({
            data: {
                requestNumber: await makeNumber(!!isInterPartner),
                requesterId: req.user.id, // dari token, bukan dari body
                providerPartnerId: providerPartnerId || null,
                isInterPartner: !!isInterPartner,
                status: 'MENUNGGU',
                notes: notes || null,
                requestedDeliveryDate: requestedDeliveryDate ? new Date(requestedDeliveryDate) : null,
                itemsCount: items.reduce((t, it) => t + Number(it.quantity), 0),
                requestItems: {
                    create: items.map(it => ({
                        materialCategoryId: Number(it.materialCategoryId),
                        brandId: Number(it.brandId),
                        model: it.model || null,
                        quantity: Number(it.quantity),
                        unit: it.unit || 'unit',
                    })),
                },
            },
            include,
        });
        res.status(201).json(created);
    } catch (error) {
        console.error('Error in createRequest:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// POST /requests/:id/sign  (tanda tangan BAST oleh pihak yang terlibat)
export const signRequest = async (req, res) => {
    try {
        const data = await prisma.request.findUnique({ where: { id: req.params.id } });
        if (!data) return res.status(404).json({ message: 'Request not found' });
        if (!isInvolved(data, req.user)) return res.status(403).json({ message: 'Forbidden' });

        const sig = req.user.role === 'ADMIN'
            ? { kpSignedById: req.user.id }
            : { picSignedById: req.user.id };

        await prisma.deliveryDocument.upsert({
            where: { requestId: data.id },
            update: sig,
            create: { requestId: data.id, ...sig },
        });

        const updated = await prisma.request.findUnique({ where: { id: data.id }, include });
        res.json(updated);
    } catch (error) {
        console.error('Error in signRequest:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
