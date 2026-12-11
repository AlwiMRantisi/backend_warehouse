import "dotenv/config";
import bcrypt from "bcrypt";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date();

const hasModel = (name) => Boolean(prisma[name]);
const pad = (value, size = 4) => String(value).padStart(size, "0");
const dateCode = (date) =>
  `${date.getFullYear()}${pad(date.getMonth() + 1, 2)}${pad(date.getDate(), 2)}`;
const daysAgo = (days, hour = 9, minute = 0) => {
  const date = new Date(NOW.getTime() - days * DAY);
  date.setHours(hour, minute, 0, 0);
  return date;
};
const addDays = (date, days) => new Date(date.getTime() + days * DAY);

const CATEGORIES = [
  { nama: "ONT", deskripsi: "Modem/ONT GPON", safetyStock: 20 },
  { nama: "Router", deskripsi: "Router WiFi / CPE", safetyStock: 10 },
  { nama: "ODP", deskripsi: "Optical Distribution Point", safetyStock: 5 },
  { nama: "OLT", deskripsi: "Optical Line Terminal", safetyStock: 2 },
  { nama: "Kabel", deskripsi: "Kabel fiber / drop core", safetyStock: 50 },
  { nama: "Adaptor", deskripsi: "Adaptor / power supply", safetyStock: 15 },
  { nama: "Splitter", deskripsi: "Splitter optik", safetyStock: 10 },
  { nama: "Aksesoris", deskripsi: "Patch cord, pigtail, konektor", safetyStock: 30 },
];

const BRANDS = [
  { nama: "Huawei", identifier: "HWI", origin: "China", category: "ONT" },
  { nama: "ZTE", identifier: "ZTE", origin: "China", category: "ONT" },
  { nama: "FiberHome", identifier: "FHM", origin: "China", category: "ONT" },
  { nama: "Nokia", identifier: "NOK", origin: "Finland", category: "ONT" },
  { nama: "TP-Link", identifier: "TPL", origin: "China", category: "Router" },
  { nama: "Mikrotik", identifier: "MTK", origin: "Latvia", category: "Router" },
  { nama: "CommScope", identifier: "CSC", origin: "USA", category: "ODP" },
  { nama: "Raisecom", identifier: "RCS", origin: "China", category: "OLT" },
  { nama: "Fujikura", identifier: "FJK", origin: "Japan", category: "Kabel" },
  { nama: "Hikari", identifier: "HKR", origin: "Indonesia", category: "Kabel" },
  { nama: "Aten", identifier: "ATN", origin: "Taiwan", category: "Adaptor" },
  { nama: "Pacifik", identifier: "PCF", origin: "Indonesia", category: "Adaptor" },
  { nama: "Sumitomo", identifier: "SMT", origin: "Japan", category: "Splitter" },
  { nama: "Generic", identifier: "GEN", origin: "Indonesia", category: "Aksesoris" },
];

const LOCATIONS = [
  {
    name: "Diluar",
    type: "KARDUS",
    levels: [{ name: "Diluar Level", capacity: 9999, brandRule: null }],
  },
  {
    name: "Rak A",
    type: "RAK",
    levels: [
      { name: "Level 1", capacity: 50, brandRule: "Huawei" },
      { name: "Level 2", capacity: 50, brandRule: null },
      { name: "Level 3", capacity: 50, brandRule: "ZTE" },
    ],
  },
  {
    name: "Rak B",
    type: "RAK",
    levels: [
      { name: "Level 1", capacity: 80, brandRule: "FiberHome" },
      { name: "Level 2", capacity: 80, brandRule: null },
      { name: "Level 3", capacity: 80, brandRule: "Nokia" },
    ],
  },
  {
    name: "Rak C",
    type: "RAK",
    levels: [
      { name: "Level 1", capacity: 60, brandRule: "Mikrotik" },
      { name: "Level 2", capacity: 60, brandRule: null },
    ],
  },
  {
    name: "Kardus K-01",
    type: "KARDUS",
    levels: [{ name: "Kardus Level", capacity: 50, brandRule: "Huawei" }],
  },
  {
    name: "Kardus K-02",
    type: "KARDUS",
    levels: [{ name: "Kardus Level", capacity: 30, brandRule: "ZTE" }],
  },
  {
    name: "Kardus K-03",
    type: "KARDUS",
    levels: [{ name: "Kardus Level", capacity: 20, brandRule: null }],
  },
];

const USERS = [
  {
    username: "admin",
    password: "Admin123!",
    role: "ADMIN",
    profile: {
      nama: "Administrator Utama",
      email: "admin@arxiva.com",
      telepon: "081234567890",
      alamat: "Jl. Merdeka No. 1, Jakarta",
      code: "ADM-001",
      partnerType: "KANTOR PUSAT",
      contactPerson: "Admin Support",
    },
  },
  {
    username: "mitra_satu",
    password: "Mitra123!",
    role: "MITRA",
    profile: {
      nama: "PT Mitra Satu",
      email: "mitra1@example.com",
      telepon: "081200000001",
      alamat: "Jl. Sudirman No. 10, Jakarta",
      code: "MTR-001",
      partnerType: "AKTIVASI",
      contactPerson: "Budi",
    },
  },
  {
    username: "mitra_dua",
    password: "Mitra123!",
    role: "MITRA",
    profile: {
      nama: "PT Mitra Dua",
      email: "mitra2@example.com",
      telepon: "081200000002",
      alamat: "Jl. Gatot Subroto No. 20, Bandung",
      code: "MTR-002",
      partnerType: "GANGGUAN",
      contactPerson: "Sari",
    },
  },
  {
    username: "mitra_tiga",
    password: "Mitra123!",
    role: "MITRA",
    profile: {
      nama: "PT Mitra Tiga",
      email: "mitra3@example.com",
      telepon: "081200000003",
      alamat: "Jl. Ahmad Yani No. 30, Tasikmalaya",
      code: "MTR-003",
      partnerType: "AKTIVASI",
      contactPerson: "Rudi",
    },
  },
  {
    username: "mitra_empat",
    password: "Mitra123!",
    role: "MITRA",
    profile: {
      nama: "CV Mitra Empat",
      email: "mitra4@example.com",
      telepon: "081200000004",
      alamat: "Jl. Cihampelas No. 40, Bandung",
      code: "MTR-004",
      partnerType: "GANGGUAN",
      contactPerson: "Dewi",
    },
  },
];

const OWNER_PLAN = [
  { username: "admin", count: 12 },
  { username: "mitra_satu", count: 22 },
  { username: "mitra_dua", count: 18 },
  { username: "mitra_tiga", count: 16 },
  { username: "mitra_empat", count: 12 },
];

const STATUS_PATTERN = [
  "tersedia",
  "tersedia",
  "tersedia",
  "tersedia",
  "digunakan",
  "tersedia",
  "rusak",
  "tersedia",
  "tersedia",
  "hilang",
];

async function seedCategories() {
  const byName = new Map();
  for (const category of CATEGORIES) {
    const existing = await prisma.category.findFirst({ where: { nama: category.nama } });
    const row = existing
      ? await prisma.category.update({ where: { id: existing.id }, data: category })
      : await prisma.category.create({ data: category });
    byName.set(category.nama, row);
    console.log(`  kategori : ${category.nama} (safety stock ${category.safetyStock})`);
  }
  return byName;
}

async function seedBrands(categories) {
  const byName = new Map();
  const byCategory = new Map();
  for (const brand of BRANDS) {
    const categoryId = categories.get(brand.category).id;
    const row = await prisma.brand.upsert({
      where: { nama: brand.nama },
      update: { identifier: brand.identifier, origin: brand.origin, categoryId },
      create: {
        nama: brand.nama,
        identifier: brand.identifier,
        origin: brand.origin,
        categoryId,
      },
    });
    byName.set(brand.nama, row);
    const list = byCategory.get(brand.category) ?? [];
    list.push(row);
    byCategory.set(brand.category, list);
    console.log(`  merek    : ${brand.nama} (${brand.identifier})`);
  }
  return { byName, byCategory };
}

async function seedLocations(brands) {
  const byName = new Map();
  const levels = [];
  for (const location of LOCATIONS) {
    const row = await prisma.location.upsert({
      where: { name: location.name },
      update: { type: location.type, isActive: true },
      create: { name: location.name, type: location.type, isActive: true },
    });
    byName.set(location.name, row);

    for (const level of location.levels) {
      const brandRuleId = level.brandRule ? brands.byName.get(level.brandRule)?.id ?? null : null;
      const levelRow = await prisma.level.upsert({
        where: { locationId_name: { locationId: row.id, name: level.name } },
        update: { capacity: level.capacity, brandRuleId, isActive: true },
        create: {
          locationId: row.id,
          name: level.name,
          capacity: level.capacity,
          brandRuleId,
          isActive: true,
        },
      });
      levels.push({
        ...levelRow,
        locationName: location.name,
        brandRuleName: level.brandRule,
      });
      console.log(`  level    : ${location.name} / ${level.name} (kapasitas ${level.capacity})`);
    }
  }

  const outsideLocation = byName.get("Diluar");
  const outsideLevel = levels.find((level) => level.locationName === "Diluar");
  const stockLevels = levels.filter((level) => level.locationName !== "Diluar");
  return { byName, levels, stockLevels, outsideLocation, outsideLevel };
}

async function seedUsers() {
  const byUsername = new Map();
  for (const definition of USERS) {
    const existing = await prisma.user.findUnique({ where: { username: definition.username } });
    if (!existing) {
      const password = await bcrypt.hash(definition.password, 10);
      await prisma.user.create({
        data: {
          username: definition.username,
          password,
          role: definition.role,
          isAktif: true,
          profile: { create: definition.profile },
        },
      });
    } else {
      await prisma.user.update({
        where: { id: existing.id },
        data: { role: definition.role, isAktif: true },
      });
      await prisma.userProfile.upsert({
        where: { userId: existing.id },
        update: definition.profile,
        create: { userId: existing.id, ...definition.profile },
      });
    }

    const full = await prisma.user.findUnique({
      where: { username: definition.username },
      include: { profile: true },
    });
    byUsername.set(definition.username, full);
    console.log(`  pengguna : ${definition.username} (${definition.role})`);
  }

  const list = USERS.map((definition) => byUsername.get(definition.username));
  const admin = byUsername.get("admin");
  const mitras = list.filter((user) => user.role === "MITRA");
  return { byUsername, list, admin, mitras };
}

async function seedItems({ categories, brands, locations, users }) {
  const items = [];
  let sequence = 0;

  for (let ownerIndex = 0; ownerIndex < OWNER_PLAN.length; ownerIndex += 1) {
    const plan = OWNER_PLAN[ownerIndex];
    const owner = users.byUsername.get(plan.username);
    if (!owner) continue;

    for (let index = 0; index < plan.count; index += 1) {
      sequence += 1;
      const categoryDefinition = CATEGORIES[(ownerIndex * 3 + index) % CATEGORIES.length];
      const category = categories.get(categoryDefinition.nama);
      const brandList = brands.byCategory.get(categoryDefinition.nama) ?? [];
      const brand = brandList[(ownerIndex + index) % brandList.length] ?? brands.byName.get("Generic");
      const status = STATUS_PATTERN[(ownerIndex * 2 + index) % STATUS_PATTERN.length];

      let level = locations.stockLevels[(ownerIndex + index) % locations.stockLevels.length];
      if (status === "digunakan") {
        level = locations.outsideLevel;
      } else {
        const matching = locations.stockLevels.filter(
          (candidate) => !candidate.brandRuleName || candidate.brandRuleName === brand.nama,
        );
        if (matching.length > 0) {
          level = matching[(ownerIndex + index) % matching.length];
        }
      }

      const serialNumber = `${brand.identifier}-2026-${pad(sequence, 5)}`;
      const entryDate = daysAgo(150 - (sequence % 140), 8, 0);
      const rawExit = addDays(entryDate, 3 + (sequence % 12));
      const exitDate =
        status === "tersedia" ? null : new Date(Math.min(rawExit.getTime(), NOW.getTime()));

      const row = await prisma.item.upsert({
        where: { serialNumber },
        update: {
          categoryId: category.id,
          brandId: brand.id,
          status,
          levelId: level.id,
          entryDate,
          exitDate,
          createdById: owner.id,
        },
        create: {
          serialNumber,
          categoryId: category.id,
          brandId: brand.id,
          status,
          levelId: level.id,
          entryDate,
          exitDate,
          createdById: owner.id,
        },
      });

      items.push({
        row,
        owner,
        category,
        categoryName: category.nama,
        brand,
        brandName: brand.nama,
        status,
        level,
        serialNumber,
        entryDate,
      });
    }
    console.log(`  inventaris: ${owner.profile?.nama ?? owner.username} â†’ ${plan.count} unit`);
  }

  return items;
}

async function seedTransactions(items) {
  let index = 0;
  for (const item of items) {
    index += 1;
    const typeByStatus = {
      tersedia: "MASUK",
      digunakan: "KELUAR",
      rusak: "RUSAK",
      hilang: "HILANG",
    };
    const type = typeByStatus[item.status] ?? "MASUK";
    const createdAt = daysAgo(index % 32, 8 + (index % 9), (index * 11) % 60);
    const levelLabel =
      item.level.locationName === "Diluar"
        ? "Diluar"
        : item.level.locationName === "Rak A" ||
            item.level.locationName === "Rak B" ||
            item.level.locationName === "Rak C"
          ? `${item.level.locationName} - ${item.level.name}`
          : item.level.locationName;

    const origin = type === "MASUK" ? "Supplier" : levelLabel;
    const destination =
      type === "MASUK"
        ? levelLabel
        : type === "KELUAR"
          ? "Dipinjamkan ke Mitra"
          : type === "RUSAK"
            ? "Gudang Rusak"
            : "Tidak diketahui";

    await prisma.transaction.upsert({
      where: { id: `TRX-${item.serialNumber}-${type}` },
      update: {
        transactionType: type,
        itemId: item.row.id,
        userId: item.owner.id,
        serialNumber: item.serialNumber,
        brand: item.brandName,
        category: item.categoryName,
        paNumber: `PA-${dateCode(createdAt)}-${pad(index, 4)}`,
        origin,
        destination,
        createdAt,
      },
      create: {
        id: `TRX-${item.serialNumber}-${type}`,
        transactionType: type,
        itemId: item.row.id,
        userId: item.owner.id,
        serialNumber: item.serialNumber,
        brand: item.brandName,
        category: item.categoryName,
        paNumber: `PA-${dateCode(createdAt)}-${pad(index, 4)}`,
        origin,
        destination,
        createdAt,
      },
    });
  }
  console.log(`  transaksi: ${items.length} mutasi`);
}

const buildRequestItems = (categories, brands, offset, count) => {
  const items = [];
  for (let k = 0; k < count; k += 1) {
    const categoryDefinition = CATEGORIES[(offset + k) % CATEGORIES.length];
    const category = categories.get(categoryDefinition.nama);
    const brandList = brands.byCategory.get(categoryDefinition.nama) ?? [];
    const brand = brandList[(offset + k) % brandList.length] ?? brands.byName.get("Generic");
    items.push({
      materialCategoryId: category.id,
      brandId: brand.id,
      model: null,
      quantity: 1 + ((offset + k) % 5),
      unit: "unit",
      categoryName: category.nama,
      brandName: brand.nama,
    });
  }
  return items;
};

const buildAllocations = (requestItems, items, offset, requestedAt) => {
  return requestItems.map((requestItem, index) => {
    const item = items[(offset + index) % items.length];
    return {
      itemId: item?.row?.id ?? null,
      materialNumber: `MAT-${dateCode(requestedAt)}-${pad(offset + index + 1, 4)}`,
      materialCategory: requestItem.categoryName,
      brand: requestItem.brandName,
      materialName: `${requestItem.categoryName} ${requestItem.brandName}`,
      serialNumber: item?.serialNumber ?? null,
      quantity: requestItem.quantity,
      unit: requestItem.unit,
      notes: "Dialokasikan dari stok gudang",
    };
  });
};

const stripItemMeta = (requestItems) =>
  requestItems.map(({ categoryName, brandName, ...rest }) => rest);

async function ensureRequest(data, requestItems, allocations, deliveryDocument) {
  const existing = await prisma.request.findUnique({ where: { requestNumber: data.requestNumber } });
  if (existing) {
    await prisma.request.update({
      where: { id: existing.id },
      data: {
        status: data.status,
        adminRemarks: data.adminRemarks,
        itemsCount: data.itemsCount,
      },
    });
    if (deliveryDocument && hasModel("deliveryDocument")) {
      await prisma.deliveryDocument.upsert({
        where: { requestId: existing.id },
        update: deliveryDocument,
        create: { requestId: existing.id, ...deliveryDocument },
      });
    }
    return existing;
  }

  const nested = { requestItems: { create: stripItemMeta(requestItems) } };
  if (allocations.length > 0) {
    nested.allocations = { create: allocations };
  }
  if (deliveryDocument) {
    nested.deliveryDocument = { create: deliveryDocument };
  }

  return prisma.request.create({
    data: {
      ...data,
      ...nested,
    },
  });
}

async function ensurePeminjaman(payload) {
  if (!hasModel("peminjamanMitra")) return;
  const existing = await prisma.peminjamanMitra.findFirst({
    where: { requestId: payload.requestId },
  });
  if (existing) {
    await prisma.peminjamanMitra.update({ where: { id: existing.id }, data: payload });
    return;
  }
  await prisma.peminjamanMitra.create({ data: payload });
}

async function seedRequests({ categories, brands, users, items }) {
  if (!hasModel("request")) {
    console.log("  permintaan: dilewati (model Request belum ada di schema)");
    return;
  }

  const admin = users.admin;
  const mitras = users.mitras;
  const statuses = ["MENUNGGU", "SIAP", "SELESAI", "DITOLAK", "DIBATALKAN"];
  let sequence = 0;

  for (let mitraIndex = 0; mitraIndex < mitras.length; mitraIndex += 1) {
    const requester = mitras[mitraIndex];
    for (let index = 0; index < 3; index += 1) {
      sequence += 1;
      const status = statuses[(mitraIndex * 3 + index) % statuses.length];
      const requestedAt = daysAgo(26 - mitraIndex * 2 - index * 3, 8 + ((mitraIndex + index) % 9), (index * 13) % 60);
      const requestNumber = `REQ-${dateCode(requestedAt)}-${pad(sequence, 4)}`;
      const requestItems = buildRequestItems(categories, brands, mitraIndex + index, 1 + ((mitraIndex + index) % 3));
      const itemsCount = requestItems.reduce((total, item) => total + item.quantity, 0);
      const allocations =
        status === "SIAP" || status === "SELESAI"
          ? buildAllocations(requestItems, items, sequence, requestedAt)
          : [];

      const adminRemarks = {
        MENUNGGU: "Menunggu verifikasi admin.",
        SIAP: "Barang sudah disiapkan di gudang.",
        SELESAI: "Sudah diserahterimakan dan ditandatangani.",
        DITOLAK: "Stok tidak tersedia, silakan ajukan ulang.",
        DIBATALKAN: "Dibatalkan oleh mitra.",
      }[status];

      const deliveryDocument =
        status === "SIAP"
          ? {
              kpSignedById: admin.id,
              picSignedById: null,
              filePath: null,
              finalFilePath: null,
              driveFileId: null,
              driveViewUrl: null,
            }
          : status === "SELESAI"
            ? {
                kpSignedById: admin.id,
                picSignedById: requester.id,
                filePath: `/bast/${requestNumber}.pdf`,
                finalFilePath: `/bast/final/${requestNumber}.pdf`,
                driveFileId: null,
                driveViewUrl: null,
              }
            : null;

      await ensureRequest(
        {
          requestNumber,
          requesterId: requester.id,
          providerPartnerId: null,
          isInterPartner: false,
          status,
          notes: `Permintaan material untuk kebutuhan operasional ${requester.profile?.nama ?? requester.username}.`,
          adminRemarks,
          requestedAt,
          requestedDeliveryDate: status === "SIAP" || status === "SELESAI" ? addDays(requestedAt, 3) : null,
          itemsCount,
        },
        requestItems,
        allocations,
        deliveryDocument,
      );
      console.log(`  permintaan: ${requestNumber} (${status})`);
    }
  }

  const interStatuses = ["MENUNGGU", "DISETUJUI", "SERAH", "SELESAI", "DITOLAK"];
  for (let index = 0; index < 5; index += 1) {
    sequence += 1;
    const requester = mitras[index % mitras.length];
    const provider = mitras[(index + 1) % mitras.length];
    const status = interStatuses[index % interStatuses.length];
    const requestedAt = daysAgo(6 + index * 2, 10 + (index % 6), (index * 17) % 60);
    const requestNumber = `REQ-IP-${dateCode(requestedAt)}-${pad(sequence, 4)}`;
    const requestItems = buildRequestItems(categories, brands, index + 4, 1 + (index % 3));
    const itemsCount = requestItems.reduce((total, item) => total + item.quantity, 0);
    const allocations =
      status === "SERAH" || status === "SELESAI"
        ? buildAllocations(requestItems, items, sequence + 10, requestedAt)
        : [];
    const deliveryDocument =
      status === "SERAH"
        ? {
            kpSignedById: admin.id,
            picSignedById: provider.id,
            filePath: null,
            finalFilePath: null,
            driveFileId: null,
            driveViewUrl: null,
          }
        : status === "SELESAI"
          ? {
              kpSignedById: admin.id,
              picSignedById: provider.id,
              filePath: `/bast/${requestNumber}.pdf`,
              finalFilePath: `/bast/final/${requestNumber}.pdf`,
              driveFileId: null,
              driveViewUrl: null,
            }
          : null;

    const request = await ensureRequest(
      {
        requestNumber,
        requesterId: requester.id,
        providerPartnerId: provider.id,
        isInterPartner: true,
        status,
        notes: `Peminjaman antar mitra: ${requester.profile?.nama ?? requester.username} meminta material dari ${provider.profile?.nama ?? provider.username}.`,
        adminRemarks: status === "DITOLAK" ? "Pemberi menolak karena stok tidak mencukupi." : "Permintaan antar mitra.",
        requestedAt,
        requestedDeliveryDate: status === "SERAH" || status === "SELESAI" ? addDays(requestedAt, 2) : null,
        itemsCount,
      },
      requestItems,
      allocations,
      deliveryDocument,
    );

    const donorSerial = allocations[0]?.serialNumber ?? `${provider.profile?.code ?? "MTR"}-2026-IP${pad(index + 1, 3)}`;
    const scanItems = requestItems.map((item, itemIndex) => ({
      id: String(itemIndex + 1),
      donorSerialNumber: status === "SERAH" || status === "SELESAI" ? `${donorSerial}-${itemIndex + 1}` : null,
      receiverSerialNumber: status === "SELESAI" ? `${donorSerial}-${itemIndex + 1}` : null,
    }));

    await ensurePeminjaman({
      requestId: request.id,
      requesterId: requester.id,
      providerPartnerId: provider.id,
      status,
      donorSerialNumber: status === "SERAH" || status === "SELESAI" ? donorSerial : null,
      donorScan: status === "SERAH" || status === "SELESAI" ? { scanParty: "provider", items: scanItems } : null,
      receiverScan: status === "SELESAI" ? { scanParty: "receiver", items: scanItems } : null,
    });
    console.log(`  antar mitra: ${requestNumber} (${status})`);
  }
}

async function seedNotifications(users) {
  if (!hasModel("notification")) return;
  const templates = [
    {
      title: "Selamat datang di TASLIM",
      message: "Akun mitra Anda sudah aktif. Mulai kelola inventaris dan permintaan material.",
      type: "SYSTEM",
      days: 1,
      isRead: false,
    },
    {
      title: "Permintaan material diperbarui",
      message: "Status permintaan material Anda telah diperbarui oleh admin.",
      type: "REQUEST",
      days: 2,
      isRead: false,
    },
    {
      title: "Barang masuk tercatat",
      message: "Scan barang masuk terbaru sudah tersimpan ke inventaris.",
      type: "STOCK_IN",
      days: 5,
      isRead: true,
    },
    {
      title: "Stok kategori menipis",
      message: "Beberapa kategori berada di bawah safety stock. Segera ajukan permintaan.",
      type: "STOCK_LOW",
      days: 3,
      isRead: false,
    },
  ];

  for (const user of users.list) {
    for (let index = 0; index < templates.length; index += 1) {
      const template = templates[index];
      const id = `NOTIF-${user.username}-${index + 1}`;
      await prisma.notification.upsert({
        where: { id },
        update: {
          userId: user.id,
          title: template.title,
          message: template.message,
          type: template.type,
          isRead: template.isRead,
          referenceId: null,
          referenceType: null,
        },
        create: {
          id,
          userId: user.id,
          title: template.title,
          message: template.message,
          type: template.type,
          isRead: template.isRead,
          referenceId: null,
          referenceType: null,
        },
      });
    }
    console.log(`  notifikasi: ${user.profile?.nama ?? user.username} â†’ ${templates.length}`);
  }
}

async function seedSignatureSessions(users) {
  if (!hasModel("signatureSession")) return;
  const mitras = users.mitras;
  const sessions = [
    { id: "SIG-DEMO-PENDING", status: "PENDING", days: 1, signatureUrl: null },
    { id: "SIG-DEMO-COMPLETED", status: "COMPLETED", days: -1, signatureUrl: null },
    { id: "SIG-DEMO-EXPIRED", status: "EXPIRED", days: -3, signatureUrl: null },
  ];

  for (let index = 0; index < sessions.length; index += 1) {
    const session = sessions[index];
    const user = mitras[index % mitras.length];
    const expiresAt = daysAgo(session.days);
    await prisma.signatureSession.upsert({
      where: { id: session.id },
      update: {
        userId: user.id,
        status: session.status,
        signatureUrl: session.signatureUrl,
        signerName: user.profile?.nama ?? user.username,
        expiresAt,
      },
      create: {
        id: session.id,
        userId: user.id,
        status: session.status,
        signatureUrl: session.signatureUrl,
        signerName: user.profile?.nama ?? user.username,
        expiresAt,
      },
    });
  }
  console.log(`  tanda tangan: ${sessions.length} sesi`);
}

async function printSummary() {
  const summary = {
    kategori: await prisma.category.count(),
    merek: await prisma.brand.count(),
    lokasi: await prisma.location.count(),
    level: await prisma.level.count(),
    pengguna: await prisma.user.count(),
    item: await prisma.item.count(),
    transaksi: await prisma.transaction.count(),
    notifikasi: await prisma.notification.count(),
  };
  if (hasModel("request")) summary.request = await prisma.request.count();
  if (hasModel("peminjamanMitra")) summary.peminjaman = await prisma.peminjamanMitra.count();
  if (hasModel("signatureSession")) summary.signatureSession = await prisma.signatureSession.count();
  console.log("--- Selesai. Isi database:", JSON.stringify(summary), "---");
}

async function main() {
  console.log("--- Mulai seeding database TASLIM ---");
  const categories = await seedCategories();
  const brands = await seedBrands(categories);
  const locations = await seedLocations(brands);
  const users = await seedUsers();
  const items = await seedItems({ categories, brands, locations, users });
  await seedTransactions(items);
  await seedRequests({ categories, brands, users, items });
  await seedNotifications(users);
  await seedSignatureSessions(users);
  await printSummary();
}

main()
  .catch((error) => {
    console.error("âŒ Gagal melakukan seeding:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
