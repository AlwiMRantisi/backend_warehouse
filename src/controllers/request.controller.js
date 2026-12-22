import prisma from '../utils/prisma.js';
import { buildBastPdf } from '../services/bast.service.js';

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
        const data = await prisma.request.findUnique({
            where: { id: req.params.id },
            include: { peminjaman: true },
        });
        if (!data) return res.status(404).json({ message: 'Request not found' });
        if (!isInvolved(data, req.user)) return res.status(403).json({ message: 'Forbidden' });

        const isAdmin = req.user.role === 'ADMIN';
        if (!isAdmin && data.requesterId !== req.user.id) {
            return res.status(403).json({ message: 'Hanya penerima yang boleh tanda tangan' });
        }

        const sig = isAdmin
            ? { kpSignedById: req.user.id }
            : { picSignedById: req.user.id };

        if (!isAdmin && data.status !== 'SIAP') {
            return res.status(409).json({ message: 'Permintaan belum siap untuk ditandatangani' });
        }

        if (isAdmin) {
            await prisma.deliveryDocument.upsert({
                where: { requestId: data.id },
                update: sig,
                create: { requestId: data.id, ...sig },
            });
        } else {
            const operations = [
                prisma.deliveryDocument.upsert({
                    where: { requestId: data.id },
                    update: sig,
                    create: { requestId: data.id, ...sig },
                }),
                prisma.request.update({
                    where: { id: data.id },
                    data: { status: 'SELESAI' },
                }),
            ];
            if (data.peminjaman) {
                operations.push(
                    prisma.peminjamanMitra.update({
                        where: { requestId: data.id },
                        data: { status: 'SELESAI' },
                    })
                );
            }
            await prisma.$transaction(operations);
        }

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

        const nextStatus = isProvider ? 'SERAH' : 'SIAP';
        const scanData = { scanParty, items };
        const patch = isProvider
            ? { donorScan: scanData, donorSerialNumber: all[0] }
            : { receiverScan: scanData };

        if (isProvider) {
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
        } else {
            const items = await prisma.item.findMany({
                where: { serialNumber: { in: all } },
                include: { category: true, brand: true },
            });
            const bySn = new Map(items.map(item => [item.serialNumber.toLowerCase(), item]));
            for (const sn of all) {
                const item = bySn.get(sn.toLowerCase());
                if (!item) {
                    return res.status(400).json({ message: `SN ${sn} tidak ditemukan di inventaris` });
                }
                if (item.createdById !== r.providerPartnerId) {
                    return res.status(400).json({ message: `SN ${sn} bukan milik mitra pemberi` });
                }
            }

            const [providerUser, requesterUser] = await Promise.all([
                prisma.user.findUnique({
                    where: { id: r.providerPartnerId },
                    select: { username: true, profile: { select: { nama: true } } },
                }),
                prisma.user.findUnique({
                    where: { id: r.requesterId },
                    select: { username: true, profile: { select: { nama: true } } },
                }),
            ]);
            const providerName = providerUser?.profile?.nama || providerUser?.username || 'Mitra Pemberi';
            const requesterName = requesterUser?.profile?.nama || requesterUser?.username || 'Mitra Penerima';

            await prisma.$transaction(async (tx) => {
                for (const sn of all) {
                    const item = bySn.get(sn.toLowerCase());
                    await tx.item.update({
                        where: { id: item.id },
                        data: {
                            createdById: r.requesterId,
                            status: 'tersedia',
                            exitDate: null,
                        },
                    });
                    await tx.transaction.createMany({
                        data: [
                            {
                                transactionType: 'KELUAR',
                                itemId: item.id,
                                userId: r.providerPartnerId,
                                serialNumber: item.serialNumber,
                                brand: item.brand?.nama || 'Unknown',
                                category: item.category?.nama || 'Unknown',
                                paNumber: r.requestNumber,
                                origin: providerName,
                                destination: requesterName,
                            },
                            {
                                transactionType: 'MASUK',
                                itemId: item.id,
                                userId: r.requesterId,
                                serialNumber: item.serialNumber,
                                brand: item.brand?.nama || 'Unknown',
                                category: item.category?.nama || 'Unknown',
                                paNumber: r.requestNumber,
                                origin: providerName,
                                destination: requesterName,
                            },
                        ],
                    });
                }

                await tx.peminjamanMitra.upsert({
                    where: { requestId: r.id },
                    update: { status: nextStatus, ...patch },
                    create: {
                        requestId: r.id,
                        requesterId: r.requesterId,
                        providerPartnerId: r.providerPartnerId,
                        status: nextStatus,
                        ...patch,
                    },
                });
                await tx.request.update({ where: { id: r.id }, data: { status: nextStatus } });
            });
        }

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

        const autoKpSigned = ['DISETUJUI', 'SIAP'].includes(status);
        const operations = [
            prisma.request.update({
                where: { id: req.params.id },
                data: { status, ...(adminRemarks !== undefined && { adminRemarks }) },
            }),
            prisma.peminjamanMitra.updateMany({
                where: { requestId: req.params.id },
                data: { status },
            }),
        ];
        if (autoKpSigned) {
            operations.push(
                prisma.deliveryDocument.upsert({
                    where: { requestId: req.params.id },
                    update: { kpSignedById: req.user.id },
                    create: { requestId: req.params.id, kpSignedById: req.user.id },
                })
            );
        }

        await prisma.$transaction(operations);
        const updated = await prisma.request.findUnique({ where: { id: req.params.id }, include });
        res.json(serialize(updated));
    } catch (error) {
        console.error('Error in updateRequestStatus:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

const pdfInclude = {
    requester: {
        select: {
            id: true,
            username: true,
            profile: { select: { nama: true, picName: true, picSignatureUrl: true } },
        },
    },
    provider: {
        select: {
            id: true,
            username: true,
            profile: { select: { nama: true, picName: true, picSignatureUrl: true } },
        },
    },
    requestItems: {
        include: {
            category: { select: { nama: true } },
            brand: { select: { nama: true } },
        },
    },
    allocations: true,
    deliveryDocument: true,
    peminjaman: true,
};

const buildPdfResponse = (modeResolver) => async (req, res) => {
    try {
        const data = await prisma.request.findUnique({
            where: { id: req.params.id },
            include: pdfInclude,
        });
        if (!data) return res.status(404).json({ message: 'Request not found' });
        if (!isInvolved(data, req.user)) return res.status(403).json({ message: 'Forbidden' });

        const mode = typeof modeResolver === 'function' ? modeResolver(data) : modeResolver;
        const buffer = await buildBastPdf(data, mode);
        const safeNumber = String(data.requestNumber || data.id).replace(/[^a-zA-Z0-9._-]/g, '_');
        const suffix = mode === 'signed' ? 'signed' : 'draft';

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="BAST-${safeNumber}-${suffix}.pdf"`);
        res.setHeader('Content-Length', buffer.length);
        res.status(200).send(buffer);
    } catch (error) {
        console.error('Error in buildPdfResponse:', error);
        if (!res.headersSent) {
            res.status(500).json({ message: 'Gagal membuat dokumen PDF' });
        }
    }
};

// GET /requests/:id/pdf-draft
export const getRequestPdfDraft = buildPdfResponse('draft');

// GET /requests/:id/pdf-signed
export const getRequestPdfSigned = buildPdfResponse('signed');

// GET /requests/:id/bast-pdf
export const getRequestBastPdf = buildPdfResponse((data) =>
    data.status === 'SELESAI' ? 'signed' : 'draft'
);
