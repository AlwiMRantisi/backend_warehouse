import { randomBytes } from 'node:crypto';
import prisma from '../utils/prisma.js';
import { createSheetForLevel, syncLevelSheet } from '../services/sheet.service.js';

async function getLevelId(lokasiPenyimpanan) {
    if (!lokasiPenyimpanan || lokasiPenyimpanan === "Diluar") {
        let loc = await prisma.location.findUnique({ where: { name: "Diluar" } });
        if (!loc) {
            // Also check for legacy "Keluar" location name
            loc = await prisma.location.findUnique({ where: { name: "Keluar" } });
        }
        if (!loc) {
            const { sheetId, sheetUrl } = await createSheetForLevel("Diluar");
            loc = await prisma.location.create({
                data: {
                    name: "Diluar",
                    type: "KARDUS",
                    isActive: true,
                    levels: {
                        create: { name: "Diluar Level", capacity: 9999, isActive: true, sheetId, sheetUrl }
                    }
                },
                include: { levels: true }
            });
        }
        const lvl = await prisma.level.findFirst({ where: { locationId: loc.id } });
        return lvl.id;
    }

    if (lokasiPenyimpanan.includes(" - ")) {
        const [locName, lvlName] = lokasiPenyimpanan.split(" - ");
        let loc = await prisma.location.findUnique({ where: { name: locName } });
        if (!loc) {
            const { sheetId, sheetUrl } = await createSheetForLevel(`${locName} - ${lvlName}`);
            loc = await prisma.location.create({
                data: {
                    name: locName,
                    type: "RAK",
                    isActive: true,
                    levels: {
                        create: { name: lvlName, capacity: 50, isActive: true, sheetId, sheetUrl }
                    }
                },
                include: { levels: true }
            });
        }
        let lvl = await prisma.level.findFirst({ where: { locationId: loc.id, name: lvlName } });
        if (!lvl) {
            const { sheetId, sheetUrl } = await createSheetForLevel(`${locName} - ${lvlName}`);
            lvl = await prisma.level.create({ data: { name: lvlName, locationId: loc.id, capacity: 50, isActive: true, sheetId, sheetUrl } });
        }
        return lvl.id;
    }

    let loc = await prisma.location.findUnique({ where: { name: lokasiPenyimpanan } });
    if (!loc) {
        const { sheetId, sheetUrl } = await createSheetForLevel(lokasiPenyimpanan);
        loc = await prisma.location.create({
            data: {
                name: lokasiPenyimpanan,
                type: "KARDUS",
                isActive: true,
                levels: {
                    create: { name: "Kardus Level", capacity: 50, isActive: true, sheetId, sheetUrl }
                }
            },
            include: { levels: true }
        });
    }
    const lvl = await prisma.level.findFirst({ where: { locationId: loc.id } });
    return lvl.id;
}

async function resolveUserId(mitra, reqUser) {
    if (!reqUser || !reqUser.id) {
        const error = new Error('Autentikasi diperlukan untuk mencatat atribusi data');
        error.status = 401;
        throw error;
    }

    if (mitra && mitra !== "KP Tasikmalaya" && reqUser.role === "ADMIN") {
        const u = await prisma.user.findFirst({
            where: { OR: [{ username: mitra }, { profile: { nama: mitra } }] }
        });
        if (u) return u.id;
    }

    return reqUser.id;
}

function buildBrandIdentifier(nama) {
    const prefix = String(nama || "BRAND")
        .replace(/[^a-zA-Z0-9]/g, "")
        .substring(0, 4)
        .toUpperCase() || "BRND";

    return `${prefix}-${randomBytes(4).toString('hex').toUpperCase()}`;
}

async function findOrCreateBrand(nama, categoryId) {
    const existing = await prisma.brand.findFirst({ where: { nama } });
    if (existing) return existing;

    for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
            return await prisma.brand.create({
                data: {
                    nama,
                    origin: "Global",
                    identifier: buildBrandIdentifier(nama),
                    categoryId
                }
            });
        } catch (error) {
            if (error.code === 'P2002') {
                const found = await prisma.brand.findFirst({ where: { nama } });
                if (found) return found;
                continue;
            }
            throw error;
        }
    }

    throw new Error('Gagal membuat merek baru setelah beberapa percobaan');
}

async function findOrCreateCategory(nama) {
    let category = await prisma.category.findFirst({ where: { nama } });
    if (!category) {
        category = await prisma.category.create({ data: { nama, deskripsi: "-", safetyStock: 5 } });
    }
    return category;
}

const STATUS_TO_DB = {
    tersedia: 'tersedia',
    tersedia_unit: 'tersedia',
    diluar: 'digunakan',
    digunakan: 'digunakan',
    rusak: 'rusak',
    hilang: 'hilang',
};

const formatItem = (item) => {
    let statusUnit = "Tersedia";
    if (item.status === "digunakan") statusUnit = "Diluar";
    if (item.status === "rusak") statusUnit = "Rusak";
    if (item.status === "hilang") statusUnit = "Hilang";

    let lokasiPenyimpanan = "Kardus";
    if (item.level && item.level.location) {
        if (item.level.location.name === "Keluar" || item.level.location.name === "Diluar") {
            lokasiPenyimpanan = "Diluar";
        } else if (item.level.location.type === "RAK") {
            lokasiPenyimpanan = `${item.level.location.name} - ${item.level.name}`;
        } else {
            lokasiPenyimpanan = item.level.location.name;
        }
    }

    return {
        id: item.id,
        serialNumber: item.serialNumber,
        kategori: item.category ? item.category.nama : "-",
        merek: item.brand ? item.brand.nama : "-",
        status: statusUnit,
        lokasiPenyimpanan,
        tanggalMasuk: item.entryDate ? item.entryDate.toISOString().slice(0, 10) : item.createdAt.toISOString().slice(0, 10),
        tanggalKeluar: item.exitDate ? item.exitDate.toISOString().slice(0, 10) : "",
        mitra: item.createdBy?.role === 'ADMIN' ? "KP Tasikmalaya" : (item.createdBy?.profile?.nama || item.createdBy?.username || "KP Tasikmalaya")
    };
};

// GET /items
export const getItems = async (req, res) => {
    try {
        const { page, limit, search, status, kategori, merek } = req.query;

        const where = {};
        if (search && String(search).trim()) {
            where.serialNumber = { contains: String(search).trim() };
        }
        if (status && String(status).trim()) {
            const dbStatus = STATUS_TO_DB[String(status).trim().toLowerCase()];
            if (dbStatus) where.status = dbStatus;
        }
        if (kategori && String(kategori).trim()) {
            where.category = { nama: { contains: String(kategori).trim() } };
        }
        if (merek && String(merek).trim()) {
            where.brand = { nama: { contains: String(merek).trim() } };
        }

        const include = {
            category: true,
            brand: true,
            level: {
                include: { location: true }
            },
            createdBy: {
                include: { profile: true }
            }
        };

        const hasPagination = page !== undefined || limit !== undefined;
        if (!hasPagination) {
            const items = await prisma.item.findMany({
                where,
                include,
                orderBy: { createdAt: 'desc' }
            });
            const formattedItems = items.map(formatItem);
            return res.json({
                data: formattedItems,
                pagination: {
                    page: 1,
                    limit: formattedItems.length,
                    total: formattedItems.length,
                    totalPages: 1,
                },
            });
        }

        const currentPage = Math.max(parseInt(page, 10) || 1, 1);
        const pageSize = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 200);

        const [total, items] = await Promise.all([
            prisma.item.count({ where }),
            prisma.item.findMany({
                where,
                include,
                orderBy: { createdAt: 'desc' },
                skip: (currentPage - 1) * pageSize,
                take: pageSize,
            }),
        ]);

        res.json({
            data: items.map(formatItem),
            pagination: {
                page: currentPage,
                limit: pageSize,
                total,
                totalPages: Math.max(Math.ceil(total / pageSize), 1),
            },
        });
    } catch (error) {
        console.error('Error in getItems:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// GET /items/:id/history
export const getItemHistory = async (req, res) => {
    try {
        const { id } = req.params;
        const item = await prisma.item.findUnique({
            where: { id },
            include: {
                category: true,
                brand: true,
                level: { include: { location: true } },
                transactions: { orderBy: { createdAt: 'desc' } },
                allocations: {
                    include: { request: true },
                    orderBy: { id: 'desc' },
                },
            },
        });

        if (!item) {
            return res.status(404).json({ message: 'Item not found' });
        }

        const transactionTypeLabel = {
            MASUK: 'Masuk',
            KELUAR: 'Keluar',
            RUSAK: 'Rusak',
            HILANG: 'Hilang',
        };

        const entries = [];

        for (const trx of item.transactions) {
            entries.push({
                ts: new Date(trx.createdAt).getTime(),
                data: {
                    tanggal: trx.createdAt.toISOString(),
                    tipe: transactionTypeLabel[trx.transactionType] || trx.transactionType,
                    nomorSurat: trx.paNumber,
                    asal: trx.origin || '-',
                    tujuan: trx.destination || '-',
                    lokasi: trx.destination || trx.origin || item.level?.location?.name || '-',
                    catatan: `${trx.category} • ${trx.brand}`,
                    kategori: trx.category,
                },
            });
        }

        for (const alloc of item.allocations) {
            if (!alloc.request) continue;
            entries.push({
                ts: new Date(alloc.request.createdAt).getTime(),
                data: {
                    tanggal: alloc.request.createdAt.toISOString(),
                    tipe: 'Permintaan',
                    nomorSurat: alloc.request.requestNumber,
                    asal: '-',
                    tujuan: '-',
                    lokasi: item.level?.location?.name || '-',
                    catatan: alloc.request.status,
                    kategori: alloc.materialCategory,
                    keterangan: alloc.notes || alloc.request.notes || '',
                },
            });
        }

        entries.sort((a, b) => b.ts - a.ts);
        res.json(entries.map((entry) => entry.data));
    } catch (error) {
        console.error('Error in getItemHistory:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// GET /items/:id
export const getItemById = async (req, res) => {
    try {
        const { id } = req.params;
        const item = await prisma.item.findUnique({
            where: { id },
            include: { category: true, brand: true, level: { include: { location: true } }, createdBy: { include: { profile: true } } }
        });

        if (!item) {
            return res.status(404).json({ message: 'Item not found' });
        }

        res.json(item);
    } catch (error) {
        console.error('Error in getItemById:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// POST /items
export const createItem = async (req, res) => {
    try {
        const { id, serialNumber, kategori, merek, status, lokasiPenyimpanan, tanggalMasuk, tanggalKeluar, mitra } = req.body;

        if (!serialNumber || !kategori || !merek) {
            return res.status(400).json({ message: 'Serial number, kategori, dan merek wajib diisi' });
        }

        const existing = await prisma.item.findUnique({ where: { serialNumber } });
        if (existing) {
            return res.status(400).json({ message: 'Serial number sudah terdaftar di sistem' });
        }

        const category = await findOrCreateCategory(kategori);
        const brand = await findOrCreateBrand(merek, category.id);

        const levelId = await getLevelId(lokasiPenyimpanan);
        const createdById = await resolveUserId(mitra, req.user);

        let prismaStatus = "tersedia";
        if (status === "Diluar") prismaStatus = "digunakan";
        if (status === "Rusak") prismaStatus = "rusak";
        if (status === "Hilang") prismaStatus = "hilang";

        const entryDate = tanggalMasuk ? new Date(tanggalMasuk) : new Date();
        const exitDate = tanggalKeluar ? new Date(tanggalKeluar) : null;

        const newItem = await prisma.item.create({
            data: {
                id: id || undefined,
                serialNumber,
                categoryId: category.id,
                brandId: brand.id,
                status: prismaStatus,
                levelId,
                entryDate,
                exitDate,
                createdById
            },
            include: { category: true, brand: true, level: { include: { location: true } } }
        });

        await syncLevelSheet(newItem.levelId);

        res.status(201).json({ message: 'Item created successfully', item: newItem });
    } catch (error) {
        if (error.status === 401) {
            return res.status(401).json({ message: error.message });
        }
        console.error('Error in createItem:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// PUT /items/:id
export const updateItem = async (req, res) => {
    try {
        const { id } = req.params;
        const { serialNumber, kategori, merek, status, lokasiPenyimpanan, tanggalMasuk, tanggalKeluar, mitra } = req.body;

        const item = await prisma.item.findUnique({ where: { id } });
        if (!item) {
            return res.status(404).json({ message: 'Item not found' });
        }

        if (serialNumber && serialNumber !== item.serialNumber) {
            const existing = await prisma.item.findUnique({ where: { serialNumber } });
            if (existing) {
                return res.status(400).json({ message: 'Serial number sudah terdaftar di sistem' });
            }
        }

        let categoryId = item.categoryId;
        if (kategori) {
            const category = await findOrCreateCategory(kategori);
            categoryId = category.id;
        }

        let brandId = item.brandId;
        if (merek) {
            const brand = await findOrCreateBrand(merek, categoryId);
            brandId = brand.id;
        }

        const oldLevelId = item.levelId;
        const levelId = lokasiPenyimpanan ? await getLevelId(lokasiPenyimpanan) : item.levelId;
        const createdById = mitra ? await resolveUserId(mitra, req.user) : item.createdById;

        let prismaStatus = item.status;
        if (status) {
            if (status === "Tersedia") prismaStatus = "tersedia";
            if (status === "Diluar") prismaStatus = "digunakan";
            if (status === "Rusak") prismaStatus = "rusak";
            if (status === "Hilang") prismaStatus = "hilang";
        }

        const entryDate = tanggalMasuk ? new Date(tanggalMasuk) : item.entryDate;
        const exitDate = tanggalKeluar !== undefined ? (tanggalKeluar ? new Date(tanggalKeluar) : null) : item.exitDate;

        const updatedItem = await prisma.item.update({
            where: { id },
            data: {
                serialNumber: serialNumber || item.serialNumber,
                categoryId,
                brandId,
                status: prismaStatus,
                levelId,
                entryDate,
                exitDate,
                createdById
            },
            include: { category: true, brand: true, level: { include: { location: true } } }
        });

        if (oldLevelId !== updatedItem.levelId) {
            await syncLevelSheet(oldLevelId);
        }
        await syncLevelSheet(updatedItem.levelId);

        res.json({ message: 'Item updated successfully', item: updatedItem });
    } catch (error) {
        if (error.status === 401) {
            return res.status(401).json({ message: error.message });
        }
        console.error('Error in updateItem:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// DELETE /items/:id
export const deleteItem = async (req, res) => {
    try {
        const { id } = req.params;
        const item = await prisma.item.findUnique({ where: { id } });
        if (!item) {
            return res.status(404).json({ message: 'Item not found' });
        }

        await prisma.item.delete({ where: { id } });
        await syncLevelSheet(item.levelId);

        res.json({ message: 'Item deleted successfully' });
    } catch (error) {
        console.error('Error in deleteItem:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
