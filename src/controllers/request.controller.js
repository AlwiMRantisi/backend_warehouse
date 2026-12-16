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

// Tambahkan nama dan id yang dibaca frontend (normalizeRequest)
const serialize = (r) => ({
    ...r,
    requesterName: r.requester?.profile?.nama ?? r.requester?.username ?? null,
    providerName: r.provider?.profile?.nama ?? r.provider?.username ?? null,
    requesterPartnerId: r.requesterId,
});

const splitSn = (v) => String(v ?? '').split(',').map(s => s.trim()).filter(Boolean);

// GET /requests?type=inter-partner
export const getRequests = async (req, res) => {
    try {
        const where = {};
        if (req.query.type === 'inter-partner') where.isInterPartner = true;
        if (req.user.role !== 'ADMIN') {
            where.OR = [{ requesterId: req.user.id }, { providerPartnerId: req.user.id }];
        }
        const data = await prisma.request.findMany({ where, include, orderBy: { requestedAt: 'desc' } });
        res.json(data.map(serialize));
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
        res.json(serialize(data));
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
        res.status(201).json(serialize(created));
    } catch (error) {
        console.error('Error in createRequest:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// POST /requests/:id/sign
export const signRequest = async (req, res) => {
    try {
        const data = await prisma.request.findUnique({ where: { id: req.params.id } });
        if (!data) return res.status(404).json({ message: 'Request not found' });
        if (!isInvolved(data, req.user)) return res.status(403).json({ message: 'Forbidden' });
	if (req.user.role !== 'ADMIN' && data.requesterId !== req.user.id) {
    		return res.status(403).json({ message: 'Hanya penerima yang boleh tanda tangan' });
		}

        const sig = req.user.role === 'ADMIN'
            ? { kpSignedById: req.user.id }
            : { picSignedById: req.user.id };

        await prisma.deliveryDocument.upsert({
            where: { requestId: data.id },
            update: sig,
            create: { requestId: data.id, ...sig },
        });

        const updated = await prisma.request.findUnique({ where: { id: data.id }, include });
        res.json(serialize(updated));
    } catch (error) {
        console.error('Error in signRequest:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// PUT /requests/:id/scan  (juga /peminjaman-mitra/:id/scan)
export const scanRequest = async (req, res) => {
    try {
        const { scanParty, items } = req.body ?? {};
        if (!['provider', 'receiver'].includes(scanParty) || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ message: 'Payload scan tidak valid' });
        }

        const r = await prisma.request.findUnique({
            where: { id: req.params.id },
            include: { requestItems: true, peminjaman: true },
        });
        if (!r || !r.isInterPartner) {
            return res.status(404).json({ message: 'Request antar mitra tidak ditemukan' });
        }

        const isProvider = scanParty === 'provider';
        if (isProvider) {
            if (r.providerPartnerId !== req.user.id) return res.status(403).json({ message: 'Hanya mitra pemberi yang boleh scan' });
            if (r.status !== 'DISETUJUI') return res.status(409).json({ message: 'Status belum menunggu scan pemberi' });
        } else {
            if (r.requesterId !== req.user.id) return res.status(403).json({ message: 'Hanya mitra penerima yang boleh scan' });
            if (r.status !== 'SERAH') return res.status(409).json({ message: 'Status belum menunggu scan penerima' });
        }

        const field = isProvider ? 'donorSerialNumber' : 'receiverSerialNumber';
        const byId = new Map(items.map(i => [String(i.id), i]));
        const perItem = [];
        const all = [];
        for (const ri of r.requestItems) {
            const sns = splitSn(byId.get(String(ri.id))?.[field]);
            if (sns.length !== ri.quantity) {
                return res.status(400).json({ message: `Jumlah serial number harus ${ri.quantity} untuk setiap barang` });
            }
            perItem.push({ ri, sns });
            all.push(...sns);
        }
        if (new Set(all.map(s => s.toLowerCase())).size !== all.length) {
            return res.status(400).json({ message: 'Serial number duplikat' });
        }

        if (isProvider) {
            const stock = await prisma.item.findMany({
                where: { serialNumber: { in: all }, createdById: r.providerPartnerId, status: 'tersedia' },
            });
            const bySn = new Map(stock.map(s => [s.serialNumber.toLowerCase(), s]));
            for (const { ri, sns } of perItem) {
                for (const sn of sns) {
                    const s = bySn.get(sn.toLowerCase());
                    if (!s) return res.status(400).json({ message: `SN ${sn} tidak tersedia di stok pemberi` });
                    if (s.categoryId !== ri.materialCategoryId || s.brandId !== ri.brandId) {
                        return res.status(400).json({ message: `SN ${sn} tidak sesuai kategori/merek` });
                    }
                }
            }
        } else {
            const donor = new Set(
                (r.peminjaman?.donorScan?.items ?? [])
                    .flatMap(i => splitSn(i.donorSerialNumber))
                    .map(s => s.toLowerCase())
            );
            const same = donor.size === all.length && all.every(s => donor.has(s.toLowerCase()));
            if (!same) return res.status(400).json({ message: 'Serial number tidak sama dengan yang diserahkan pemberi' });
        }

        const nextStatus = isProvider ? 'SERAH' : 'SELESAI';
        const scanData = { scanParty, items };
        const patch = isProvider
            ? { donorScan: scanData, donorSerialNumber: all[0] }
            : { receiverScan: scanData };

        await prisma.$transaction([
            prisma.peminjamanMitra.upsert({
                where: { requestId: r.id },
                update: { status: nextStatus, ...patch },
                create: {
                    requestId: r.id,
                    requesterId: r.requesterId,
                    providerPartnerId: r.providerPartnerId,
                    status: nextStatus,
                    ...patch,
                },
            }),
            prisma.request.update({ where: { id: r.id }, data: { status: nextStatus } }),
        ]);

        res.json(serialize(await prisma.request.findUnique({ where: { id: r.id }, include })));
    } catch (error) {
        console.error('Error in scanRequest:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// PATCH /requests/:id/status  (ADMIN, untuk app admin)
const ALLOWED_STATUS = ['MENUNGGU', 'DISETUJUI', 'SIAP', 'SERAH', 'SELESAI', 'DITOLAK', 'DIBATALKAN'];

export const updateRequestStatus = async (req, res) => {
    try {
        const { status, adminRemarks } = req.body ?? {};
        if (!ALLOWED_STATUS.includes(status)) return res.status(400).json({ message: 'Status tidak valid' });
        const exists = await prisma.request.findUnique({ where: { id: req.params.id } });
        if (!exists) return res.status(404).json({ message: 'Request not found' });
        const updated = await prisma.request.update({
            where: { id: req.params.id },
            data: { status, ...(adminRemarks !== undefined && { adminRemarks }) },
            include,
        });
        res.json(serialize(updated));
    } catch (error) {
        console.error('Error in updateRequestStatus:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
