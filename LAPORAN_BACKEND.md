# Laporan Teknis Proyek Backend "Arxiva"

**Tanggal penyusunan:** 25 Oktober 2026
**Objek:** `arxiva-backend` v1.0.0 (`D:\bek end\arxiva-backend-development`)
**Metode:** Pembacaan menyeluruh kode sumber, skema database, migrasi, konfigurasi deployment, dan dokumentasi request yang tersedia.
**Status repositori:** Bukan repositori Git pada environment ini; laporan disusun dari snapshot kode yang ada.

---

## 1. Ringkasan Eksekutif

Arxiva Backend adalah REST API berbasis **Node.js + Express 5 + Prisma ORM** dengan database **MySQL/MariaDB**, berfungsi sebagai sistem manajemen inventaris perangkat/barang untuk kebutuhan organisasi (terlihat dari domain: kategori, merek, lokasi penyimpanan berupa kardus/rak, level rak, transaksi keluar-masuk, serta mitra).

Fitur paling menonjol adalah **integrasi Google Workspace**: setiap lokasi/level penyimpanan otomatis dibuatkan **Google Spreadsheet** melalui Google Drive & Sheets API, lalu isi sheet disinkronkan setiap kali data item berubah. Integrasi ini menggunakan OAuth 2.0 satu akun Google sistem yang dihubungkan oleh Admin.

Secara fungsional, aplikasi sudah mencakup kebutuhan inti (autentikasi, manajemen pengguna, kategori, merek, lokasi, item, transaksi). Namun dari sisi **keamanan, konsistensi data, dan kesiapan produksi** terdapat sejumlah temuan signifikan, terutama:

1. **Endpoint tulis untuk `items` dan `transactions` tidak dilindungi autentikasi** sama sekali.
2. **Transaksi tidak mengubah status item**, sehingga riwayat transaksi dan kondisi stok dapat berbeda.
3. **Kredensial database hardcoded** di `docker-compose.yml`, dan JWT memiliki *fallback secret*.
4. **Pipeline deployment tidak benar-benar memakai image hasil build** dan berpotensi gagal karena `.env` tidak ada di dalam image.
5. **Tidak ada pengujian otomatis, validasi input terpusat, rate limiting, maupun dokumentasi API formal.**

Kesimpulan: proyek berada pada tahap **fungsional/prototipe lanjutan**, layak demo, tetapi **belum layak produksi** tanpa perbaikan pada item-item prioritas di Bagian 11.

---

## 2. Profil Proyek

| Atribut | Nilai |
|---|---|
| Nama paket | `arxiva-backend` |
| Versi | 1.0.0 |
| Deskripsi | "Backend for arxiva" |
| Bahasa | JavaScript (ES Modules, `"type": "module"`) |
| Runtime | Node.js 22 (Docker image `node:22-alpine`) |
| Framework HTTP | Express `^5.2.1` |
| ORM | Prisma `^6.19.3` (`@prisma/client`) |
| Database | MySQL / MariaDB 11 |
| Autentikasi | JWT (`jsonwebtoken`), password hashing `bcrypt` |
| Integrasi eksternal | Google Drive API v3, Google Sheets API v4 (`googleapis`) |
| Entry point | `app.js` |
| Port default | `3001` (lokal), `3000` (Docker) |
| Manajemen env | `dotenv` + `--env-file=.env` |
| Deployment | Docker Compose (Caddy, MariaDB, backend) + GitHub Actions ke GHCR |

### Dependensi

**Produksi:** `@prisma/client`, `bcrypt`, `cors`, `dotenv`, `express`, `googleapis`, `jsonwebtoken`, `prisma`.
**Development:** `nodemon` (tidak dipakai oleh skrip yang ada; skrip `dev` memakai `node --watch`).

---

## 3. Arsitektur dan Struktur Kode

Pola yang digunakan adalah **layered architecture sederhana** (route → controller → Prisma), tanpa service layer untuk domain dan tanpa repository layer.

```
arxiva-backend-development/
├── app.js                       # bootstrap Express, CORS, registrasi route
├── package.json
├── prisma.config.ts             # konfigurasi Prisma CLI (schema, migrations, datasource)
├── docker-compose.yml           # Caddy + MariaDB + backend
├── Dockerfile
├── backend.rest                 # koleksi request manual (bukan dokumentasi formal)
├── .github/workflows/deploy.yml # build image -> GHCR -> deploy via SSH
├── prisma/
│   ├── schema.prisma            # 8 model + 6 enum
│   ├── seeder.js                # seed admin default
│   └── migrations/              # 18 migrasi SQL
└── src/
    ├── controllers/             # auth, user, category, brand, location, item, transaction
    ├── routes/                  # 7 file route
    ├── middlewares/             # authMiddleware, roleMiddleware
    ├── services/                # google.js (OAuth client), sheet.service.js (Drive/Sheets)
    └── utils/                   # prisma.js (singleton), jwt.js
```

**Alur request:** `app.js` → `src/routes/*.routes.js` → middleware (jika ada) → `src/controllers/*.controller.js` → `src/utils/prisma.js` → MySQL. Untuk operasi yang menyentuh spreadsheet, controller memanggil `src/services/sheet.service.js` → `src/services/google.js` → Google API.

**Tidak ada:** global error handler, 404 handler, validation middleware, logger terstruktur, test suite, dokumentasi OpenAPI, dan folder `config`.

---

## 4. Model Data

Sumber: `prisma/schema.prisma`. Database menggunakan provider `mysql`.

### 4.1 Entitas

| Model | Primary Key | Field penting | Relasi |
|---|---|---|---|
| `User` | `id` UUID | `username` (unik), `password` (bcrypt), `role`, `isAktif`, `googleConnected`, `googleEmail`, `googleAccessToken`, `googleRefreshToken` | 1–1 `UserProfile`; 1–N `Item`, `Transaction`, `Notification` |
| `UserProfile` | `id` UUID | `userId` (unik), `email`, `nama`, `telepon`, `alamat`, `code`, `partnerType`, `contactPerson` | N–1 `User` (cascade) |
| `Category` | `id` autoincrement | `nama`, `deskripsi`, `safetyStock` | 1–N `Brand`, `Item` |
| `Brand` | `id` autoincrement | `nama` (unik), `origin`, `identifier` (unik), `categoryId` | N–1 `Category`; 1–N `Item`, `Level` (sebagai `brandRule`) |
| `Location` | `id` UUID | `name` (unik), `type` (`KARDUS`/`RAK`), `isActive` | 1–N `Level` |
| `Level` | `id` UUID | `locationId`, `name`, `capacity`, `isActive`, `brandRuleId`, `sheetId`, `sheetUrl` | N–1 `Location`, `Brand`; 1–N `Item`; unik `(locationId, name)` |
| `Item` | `id` UUID | `serialNumber` (unik), `categoryId`, `brandId`, `levelId`, `createdById`, `status`, `entryDate`, `exitDate` | N–1 `User`, `Category`, `Brand`, `Level`; 1–N `Transaction` |
| `Transaction` | `id` UUID | `transactionType`, `itemId`, `userId`, `serialNumber`, `brand`, `category`, `paNumber`, `origin`, `destination` | N–1 `Item`, `User` |

### 4.2 Enum

| Enum | Nilai |
|---|---|
| `Role` | `ADMIN`, `MITRA` |
| `Status` (item) | `tersedia`, `digunakan`, `rusak`, `hilang` |
| `TransactionCategory` | `MASUK`, `KELUAR`, `RUSAK`, `HILANG` |
| `LocationType` | `KARDUS`, `RAK` |
| `NotificationType` | `SYSTEM`, `REQUEST`, `STOCK_IN`, `STOCK_OUT`, `STOCK_LOW` |
| `ReferenceType` | `ITEM`, `TRANSACTION`, `LOCATION`, `USER` |

### 4.3 Catatan desain data

- **Denormalisasi transaksi** (`serialNumber`, `brand`, `category` disalin ke `Transaction`) ditujukan untuk menyimpan histori saat item berubah. Namun pengisian `category` saat ini **selalu "Unknown"** karena relasi tidak di-`include` (lihat 10.2).
- **Model `Notification` beserta enum terkait belum digunakan** oleh kode mana pun (tidak ada controller/route notifikasi). Ini fitur yang direncanakan tetapi belum diimplementasikan.
- **`Level.sheetId`/`sheetUrl`** mengikat entitas database ke resource Google Drive eksternal; tidak ada mekanisme rekonsiliasi bila sheet dihapus manual.
- Item tidak memiliki kolom `paNumber` (hanya transaksi), sementara `paNumber` wajib di transaksi.
- `Location` memiliki `isActive` dan `Level` memiliki `isActive`, tetapi status ini **tidak difilter** pada sebagian besar query (mis. `getItems` tetap menampilkan item pada level nonaktif).
- Index yang tersedia: `Notification(userId)`, `Notification(userId,isRead)`, `Notification(createdAt)`, `Item(createdById)`, `Item(createdAt)`, `Transaction(userId)`, `Transaction(createdAt)`. **Tidak ada index** pada `Item(categoryId/brandId/levelId/status)` dan `Transaction(itemId)`.

### 4.4 Migrasi

Terdapat **18 file migrasi** (23 Jun – 28 Jun 2026). Terdapat jejak iterasi yang kurang rapi:

- Dua migrasi bernama sama: `20260624041740_add_safety_in_category` dan `20260624041933_add_safety_in_category`.
- Dua migrasi `add_panumber` berurutan (`...092459` dan `...092542`).
- `add_location_owner` lalu `remove_owner_from_location` — kolom dibuat lalu dihapus.
- Migrasi `init` (`20260624014554`) muncul setelah migrasi tabel individual, mengindikasikan pernah ada proses reset/squash.

Tidak ada masalah fungsional selama migrasi dijalankan berurutan, tetapi riwayat ini menyulitkan audit dan `prisma migrate reset` pada environment baru.

---

## 5. Endpoint API

Total **39 endpoint** pada 7 modul. Kolom "Akses" menunjukkan proteksi yang benar-benar terpasang di kode.

### 5.1 Auth (`/auth`)

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| POST | `/auth/login` | Publik | Login username/password, mengembalikan JWT + data user |
| GET | `/auth/me` | Login | Data user dari token |
| POST | `/auth/google/exchange` | ADMIN | Menukar authorization code OAuth Google menjadi token |
| GET | `/auth/google/status` | Login | Status akun Google yang terhubung (global) |
| DELETE | `/auth/google/disconnect` | ADMIN | Memutus koneksi Google seluruh sistem |
| GET | `/auth/google/folder-id` | Login | Membaca `ROOT_FOLDER_ID` |
| PUT | `/auth/google/folder-id` | ADMIN | Mengubah `ROOT_FOLDER_ID` (in-memory + tulis `.env`) |

### 5.2 Users (`/users`) — seluruhnya ADMIN

| Method | Path | Fungsi |
|---|---|---|
| GET | `/users` | Daftar user + profile |
| POST | `/users` | Buat user + profile (password di-hash) |
| PUT | `/users/:id` | Ubah user/profile (password opsional) |
| DELETE | `/users/:id` | Hapus user (tidak boleh menghapus diri sendiri) |

### 5.3 Categories (`/categories`)

| Method | Path | Akses |
|---|---|---|
| GET | `/categories`, `/categories/:id` | Publik |
| POST | `/categories` | ADMIN |
| PUT | `/categories/:id` | ADMIN |
| DELETE | `/categories/:id` | ADMIN |

### 5.4 Brands (`/brands`)

| Method | Path | Akses |
|---|---|---|
| GET | `/brands`, `/brands/:id` | Publik |
| POST | `/brands` | ADMIN |
| PUT | `/brands/:id` | ADMIN |
| DELETE | `/brands/:id` | ADMIN |

### 5.5 Locations (`/locations`)

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| GET | `/locations` | Publik | Daftar lokasi + level + jumlah item terpakai |
| POST | `/locations` | Login | Buat kardus (1 level implisit) atau rak (banyak level) + sheet |
| PUT | `/locations/:id` | Login | Ubah nama/kapasitas/brand rule + rename sheet |
| PATCH | `/locations/:id/toggle` | Login | Aktif/nonaktif lokasi |
| DELETE | `/locations/:id` | Login | Hapus lokasi + sheet terkait |
| POST | `/locations/:id/levels` | Login | Tambah level + sheet |
| PUT | `/locations/:id/levels/:levelId` | Login | Ubah level + rename sheet |
| PATCH | `/locations/:id/levels/:levelId/toggle` | Login | Aktif/nonaktif level |
| DELETE | `/locations/:id/levels/:levelId` | Login | Hapus level + sheet |

### 5.6 Items (`/items`)

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| GET | `/items` | Publik | Seluruh item, diformat untuk UI (kategori, merek, status, lokasi, mitra) |
| GET | `/items/:id` | Publik | Detail item (raw Prisma object) |
| POST | `/items` | **Tanpa auth** | Buat item; auto-create kategori, merek, lokasi/level, dan sheet |
| PUT | `/items/:id` | **Tanpa auth** | Ubah item; auto-create entitas terkait; sinkron sheet lama & baru |
| DELETE | `/items/:id` | **Tanpa auth** | Hapus item + sinkron sheet |

### 5.7 Transactions (`/transactions`)

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| GET | `/transactions` | Publik | Riwayat transaksi terformat (tanggal, nomor PA, kategori, mitra) |
| GET | `/transactions/:id` | Publik | Detail transaksi (raw) |
| POST | `/transactions` | **Tanpa auth** | Catat transaksi MASUK/KELUAR/RUSAK/HILANG |
| DELETE | `/transactions/:id` | **Tanpa auth** | Hapus transaksi |

---

## 6. Alur Bisnis Utama

### 6.1 Login dan otorisasi

1. `POST /auth/login` mencari user berdasarkan `username`, memverifikasi `bcrypt.compare`, lalu menandatangani JWT `{id, username, role}` dengan masa berlaku **1 hari** (`src/utils/jwt.js`).
2. `authMiddleware` membaca header `Authorization` **apa adanya** (tanpa prefix `Bearer`), memverifikasi JWT, lalu memuat ulang user dari database dan memastikan `isAktif = true`.
3. `roleMiddleware(['ADMIN'])` membatasi endpoint tertentu. Role `MITRA` tidak dapat mengelola user/category/brand, tetapi **dapat** mengelola lokasi (cukup login).
4. Tidak ada refresh token, logout server-side, atau pencabutan token selain menonaktifkan user.

### 6.2 Pencatatan item (inbound)

1. `POST /items` menerima field berbahasa Indonesia: `serialNumber`, `kategori`, `merek`, `status`, `lokasiPenyimpanan`, `tanggalMasuk`, `tanggalKeluar`, `mitra`.
2. Kategori dan merek **dibuat otomatis bila belum ada** (merek diberi `origin: "Global"` dan `identifier` acak).
3. `getLevelId()` menafsirkan `lokasiPenyimpanan` secara bebas:
   - kosong / `"Diluar"` → lokasi khusus "Diluar" (atau legacy "Keluar");
   - mengandung `" - "` → dipisah menjadi `lokasi - level`;
   - selain itu → lokasi kardus.
   Jika lokasi/level belum ada, **dibuat otomatis** berikut Google Sheet-nya.
4. Status UI dipetakan ke enum: `Tersedia→tersedia`, `Diluar→digunakan`, `Rusak→rusak`, `Hilang→hilang`.
5. Item disimpan, lalu `syncLevelSheet()` dipanggil untuk menulis ulang isi sheet level tersebut.

### 6.3 Pengelolaan lokasi/rak

1. `POST /locations` tipe `Kardus` membuat satu level implisit "Kardus Level"; tipe `Rak` membuat level sesuai payload.
2. Setiap level membuat spreadsheet baru di folder Drive (`ROOT_FOLDER_ID`) dengan header `Serial Number, Kategori, Merek, Status, Tanggal Masuk, Tanggal Keluar`.
3. Rename lokasi/level akan me-rename file Google Sheet.
4. Hapus lokasi/level akan menghapus file Google Sheet terlebih dahulu.

### 6.4 Transaksi

1. `POST /transactions` mewajibkan `sn`, `nomor`, `kategori`.
2. Item dicari berdasarkan `serialNumber`. **Bila tidak ditemukan, sistem memakai item pertama di database** sebagai relasi — berisiko menautkan transaksi ke barang yang salah.
3. Tipe transaksi dipetakan dari kategori UI.
4. `createdAt` dapat dimundurkan/diatur dari field `tanggal`; untuk tanggal `YYYY-MM-DD` sistem menggabungkannya dengan jam saat ini.
5. Transaksi disimpan dan sheet level item disinkronkan.

---

## 7. Integrasi Google Workspace

### 7.1 Mekanisme OAuth

- `src/services/google.js` membuat satu instance `OAuth2Client` global dengan `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`.
- Hanya **satu akun Google aktif untuk seluruh sistem**: saat admin menghubungkan akun, semua user lain di-`googleConnected = false` dan tokennya dihapus.
- Token disimpan **plaintext** pada kolom `User.googleAccessToken` dan `User.googleRefreshToken` (`@db.Text`).
- `getUserOAuthClient()` mengambil admin aktif, lalu `setCredentials({ refresh_token, access_token })` pada instance global.

### 7.2 Sinkronisasi spreadsheet

- `createSheetForLevel(name)` membuat spreadsheet via Drive API di folder root, menulis header.
- `syncLevelSheet(levelId)` mengambil semua item pada level, memetakan status (`digunakan→Keluar`, `rusak→Rusak`), menghapus isi `A2:G`, lalu menulis ulang.
- `updateSheetName()` dan `deleteSheet()` mengelola nama/penghapusan file.
- **Semua kegagalan Google API ditelan** (`try/catch` hanya `console.error`), sehingga operasi database tetap dianggap sukses meskipun sheet gagal dibuat/disinkronkan.

### 7.3 Konfigurasi

| Variabel | Kegunaan |
|---|---|
| `DATABASE_URL` | Koneksi MySQL |
| `PORT`, `HOST` | Alamat server |
| `JWT_SECRET` | Kunci tanda tangan JWT |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | OAuth Google |
| `ROOT_FOLDER_ID` | Folder Drive tujuan pembuatan spreadsheet |

`ROOT_FOLDER_ID` dapat diubah runtime melalui API, lalu ditulis ke `.env` dengan penundaan 500 ms agar respons terkirim sebelum `node --watch` restart.

---

## 8. Deployment dan Operasional

### 8.1 Docker

- `Dockerfile` berbasis `node:22-alpine`, `npm install --omit=dev`, menyalin `prisma`, `src`, `app.js`, menjalankan `prisma generate`, lalu `CMD ["sh","-c","npx prisma migrate deploy && node prisma/seeder.js && npm start"]`.
- `docker-compose.yml` menjalankan tiga service: `caddy` (80/443), `mariadb:11`, dan `backend`.
- Kredensial database **hardcoded** di compose (`MYSQL_ROOT_PASSWORD`, `MYSQL_USER`, `MYSQL_PASSWORD`) dan `DATABASE_URL` ditulis eksplisit.
- `backend` hanya `depends_on: mariadb` tanpa healthcheck/`condition: service_healthy`.
- `Caddyfile` di-*bind mount* tetapi **tidak ada di repositori**.

### 8.2 CI/CD

`.github/workflows/deploy.yml` (trigger push ke `main`):
1. Checkout, login GHCR, buildx, build & push image `ghcr.io/<repo>:latest`.
2. SSH ke server: `cd /home/arxiva-backend`, `docker compose pull`, `docker compose run --rm backend npx prisma migrate deploy`, `docker compose up -d`, `docker image prune -f`.

### 8.3 Seeder

`prisma/seeder.js` membuat satu akun `admin` / `Admin123!` beserta profile. Idempoten untuk pembuatan, tetapi **dijalankan setiap container start** (di `CMD`) dan tidak ada seeding kategori/lokasi contoh.

### 8.4 Dokumentasi

`backend.rest` adalah koleksi request manual (VS Code REST Client) berisi contoh login, user, category, brand, location. **Tidak ada Swagger/OpenAPI, README, atau `.env.example`.** File ini juga memuat JWT asli yang pernah dipakai (sebaiknya dihapus).

---

## 9. Metrik Kode

| Komponen | Jumlah baris (perkiraan) |
|---|---|
| Controller | ±1.379 |
| Route | ±111 |
| Middleware | 27 |
| Service (Google/Sheet) | 157 |
| Utils | 15 |
| `app.js` | 33–40 |
| `schema.prisma` | ±180–232 |
| Migrasi SQL | ±300 |
| Seeder | 40 |
| Workflow deploy | 35 |
| **Total (tanpa lockfile)** | **±2.276** |

- **39 endpoint**, **7 modul**, **8 model**, **6 enum**, **18 migrasi**.
- Satu-satunya dependensi pengujian: tidak ada. `npm test` masih `exit 1`.
- Tidak ada ESLint/Prettier/TypeScript.

---

## 10. Temuan dan Risiko

Severity: **Kritis** (harus diperbaiki sebelum produksi), **Tinggi**, **Sedang**, **Rendah**.

### 10.1 Keamanan

| # | Severity | Temuan | Lokasi |
|---|---|---|---|
| S1 | **Kritis** | Endpoint `POST/PUT/DELETE /items` tidak memakai `authMiddleware`; siapa pun dapat mengubah/menghapus inventaris. | `src/routes/item.routes.js:9-11` |
| S2 | **Kritis** | Endpoint `POST/DELETE /transactions` juga tanpa autentikasi. | `src/routes/transaction.routes.js:9-10` |
| S3 | **Kritis** | Bila `JWT_SECRET` tidak diset, dipakai `'fallback_secret'`, sehingga token dapat dipalsukan. | `src/utils/jwt.js:3` |
| S4 | **Kritis** | Kredensial MariaDB root & user hardcoded dan ter-commit. | `docker-compose.yml:17-20` |
| S5 | **Tinggi** | `getUserId()` membuat user `admin_default` dengan password plaintext `"password"` bila database kosong. | `src/controllers/item.controller.js:83-86`, `transaction.controller.js:20-22` |
| S6 | **Tinggi** | Google access/refresh token disimpan plaintext di database. | `prisma/schema.prisma:63-64` |
| S7 | **Tinggi** | CORS `origin: "*"` untuk semua endpoint, termasuk operasi tulis. | `app.js:19-23` |
| S8 | **Sedang** | Token JWT dikirim di body JSON (bukan cookie HttpOnly), berlaku 1 hari, tanpa refresh/revocation. | `src/controllers/auth.controller.js:32-40` |
| S9 | **Sedang** | Header `Authorization` tidak mendukung format standar `Bearer <token>`. | `src/middlewares/auth.middleware.js:5` |
| S10 | **Sedang** | `.env` ditulis ulang saat runtime dari request API; rawan race condition dan menyentuh file rahasia. | `src/controllers/auth.controller.js:192-210` |
| S11 | **Sedang** | `backend.rest` memuat token JWT nyata yang pernah aktif. | `backend.rest` |
| S12 | **Rendah** | `GET /auth/google/folder-id` dapat diakses semua user login; `exchangeGoogleCode` menerima `userId` tetapi tidak memakainya. | `src/controllers/auth.controller.js:69-73,161-170` |

### 10.2 Konsistensi data dan logika bisnis

| # | Severity | Temuan | Lokasi |
|---|---|---|---|
| B1 | **Kritis** | `createTransaction` **tidak mengubah status/exitDate item**, sehingga transaksi KELUAR/RUSAK/HILANG tidak tercermin pada item maupun sheet. | `src/controllers/transaction.controller.js:118-137` |
| B2 | **Tinggi** | Bila SN tidak ditemukan, transaksi ditautkan ke **item pertama** di database (silent data corruption). | `src/controllers/transaction.controller.js:96-103` |
| B3 | **Tinggi** | `brand`/`category` transaksi diambil dari relasi yang tidak di-`include`, sehingga `category` selalu `"Unknown"`. | `src/controllers/transaction.controller.js:124-125` |
| B4 | **Tinggi** | `deleteTransaction` tidak menyinkronkan sheet dan tidak mengembalikan status item. | `src/controllers/transaction.controller.js:139-158` |
| B5 | **Tinggi** | Sinkronisasi Google Sheet bersifat *best-effort*; kegagalan hanya di-log, DB dan sheet dapat berbeda tanpa peringatan. | `src/services/sheet.service.js` |
| B6 | **Tinggi** | Operasi multi-langkah (buat lokasi + buat sheet, item + sheet, hapus lokasi + hapus sheet) tidak memakai transaksi/compensation, sehingga bisa terjadi partial state. | `location.controller.js`, `item.controller.js` |
| B7 | **Sedang** | `getBrandRuleId` mengembalikan `null` bila brand tidak ditemukan, sehingga aturan brand hilang tanpa error. | `src/controllers/location.controller.js:4-8` |
| B8 | **Sedang** | `updateCategory`/`updateBrand` memakai cek truthy; nilai `0` (mis. `safetyStock`) tidak bisa diset. | `category.controller.js:70-72`, `brand.controller.js:117-120` |
| B9 | **Sedang** | Pembuatan brand otomatis memakai `identifier` acak tanpa retry; tabrakan unik menghasilkan 500. | `item.controller.js:188,264` |
| B10 | **Sedang** | Status `hilang` tidak dipetakan pada `syncLevelSheet` (ditampilkan sebagai "Masuk"). | `src/services/sheet.service.js:65-68` |
| B11 | **Sedang** | `updateItem` dapat mengubah `createdBy` (mitra) dan menimpa atribusi historis. | `item.controller.js:274` |
| B12 | **Rendah** | ID transaksi legacy berformat `TRX-...` diparsing untuk menebak tanggal; workaround rapuh dan bergantung zona waktu server. | `transaction.controller.js:35-48` |
| B13 | **Rendah** | Nama/konsep bisnis hardcoded: `"Diluar"`, `"Keluar"`, `"KP Tasikmalaya"`, `"Kardus Level"`. | `item.controller.js`, `transaction.controller.js` |

### 10.3 Kualitas kode dan API

| # | Severity | Temuan | Lokasi |
|---|---|---|---|
| Q1 | **Tinggi** | Tidak ada validasi input terpusat (tipe, panjang, enum, format UUID/tanggal); input langsung ke Prisma. | semua controller |
| Q2 | **Tinggi** | Tidak ada pengujian otomatis; `npm test` gagal. | `package.json:10` |
| Q3 | **Sedang** | Tidak ada global error handler/404 handler; setiap controller menduplikasi `try/catch` dan log. | `app.js` |
| Q4 | **Sedang** | Format respons tidak konsisten (array langsung vs `{message, data}`), penamaan campur Indonesia/Inggris. | seluruh controller |
| Q5 | **Sedang** | Tidak ada pagination/filter/search pada daftar item, transaksi, user; `getLocations` memuat seluruh item hanya untuk menghitung kapasitas. | `getItems`, `getTransactions`, `getLocations` |
| Q6 | **Sedang** | `parseInt(id)` tanpa validasi; ID nonnumerik memicu error Prisma → 500 (bukan 400). | `category.controller.js`, `brand.controller.js` |
| Q7 | **Sedang** | Modul `Notification` (schema + index + enum) belum diimplementasikan. | `schema.prisma:120-141` |
| Q8 | **Rendah** | `roleMiddleware` diimpor tetapi tidak dipakai pada route item/transaksi; `authMiddleware` diimpor tanpa dipakai pada beberapa route. | `item.routes.js`, `transaction.routes.js` |
| Q9 | **Rendah** | Rename spreadsheet dilakukan tanpa menunggu kegagalan; error tertelan. | `location.controller.js:168-180` |
| Q10 | **Rendah** | Tidak ada README, `.env.example`, atau dokumentasi API. | root |

### 10.4 Deployment

| # | Severity | Temuan | Lokasi |
|---|---|---|---|
| D1 | **Kritis** | `npm start` menjalankan `node --env-file=.env app.js`, tetapi `.env` **tidak disalin ke image** (hanya `env_file` saat runtime). Node akan gagal start karena file tidak ditemukan. | `package.json:12`, `Dockerfile` |
| D2 | **Tinggi** | Image yang di-push ke GHCR tidak direferensikan `docker-compose.yml` (compose memakai `build: .`), jadi `docker compose pull` tidak mengambil image baru. | `deploy.yml`, `docker-compose.yml` |
| D3 | **Tinggi** | Workflow tidak melakukan `git pull` di server, sehingga `docker compose up --build` pun akan memakai source lama. | `deploy.yml` |
| D4 | **Tinggi** | `Caddyfile` tidak ada di repositori, padahal di-bind mount oleh service `caddy`. | `docker-compose.yml:11` |
| D5 | **Sedang** | Migrasi dijalankan dua kali (di `CMD` dan di workflow); idempotent tetapi memperlambat start. | `Dockerfile`, `deploy.yml` |
| D6 | **Sedang** | Seeder dijalankan di setiap start container; tidak ada pemisahan seed produksi. | `Dockerfile` |
| D7 | **Sedang** | Tidak ada healthcheck, batas resource, logging driver, backup DB, atau monitoring. | `docker-compose.yml` |
| D8 | **Rendah** | Tidak ada CI untuk lint/test, hanya deploy. | `.github/workflows/deploy.yml` |

---

## 11. Rekomendasi Perbaikan (Berdasarkan Prioritas)

### P0 — Wajib sebelum produksi

1. **Pasang autentikasi & otorisasi pada semua endpoint tulis** `items` dan `transactions`; gunakan `roleMiddleware` sesuai kebijakan (ADMIN/MITRA). Hapus fallback `getUserId` yang mengatribusikan aksi anonim ke admin.
2. **Sinkronkan status item dengan transaksi** dalam satu `prisma.$transaction`: `KELUAR → digunakan + exitDate`, `RUSAK → rusak`, `HILANG → hilang`, `MASUK → tersedia`; tolak transaksi bila SN tidak cocok (jangan fallback ke item pertama).
3. **Hilangkan `fallback_secret` JWT**; gagalkan startup bila `JWT_SECRET` tidak ada. Pertimbangkan `Bearer` token, rotasi, dan refresh token.
4. **Pindahkan seluruh kredensial ke secret/env** (`DATABASE_URL`, password DB, OAuth) dan hapus nilai hardcoded dari `docker-compose.yml`.
5. **Perbaiki Docker start**: gunakan `node app.js` tanpa `--env-file` di container (env sudah di-inject), atau gunakan `--env-file-if-exists`. Verifikasi image benar-benar bisa start.
6. **Selaraskan pipeline deploy**: tambahkan `image: ghcr.io/<repo>:latest` pada service backend, lakukan `git pull` dan/atau `docker compose pull` yang benar, hapus duplikasi migrate, dan sediakan `Caddyfile` (atau kelola Caddy di luar repo).
7. **Hapus/ganti token JWT nyata** di `backend.rest` dan pastikan `.env` tidak pernah ter-commit.

### P1 — Sangat disarankan

8. Tambahkan **validasi input** (mis. Zod/Joi) + validasi enum, UUID, tanggal, dan panjang field.
9. Tambahkan **global error handler**, handler 404, dan logger terstruktur (pino/winston) dengan request ID.
10. Terapkan **rate limiting** pada login dan endpoint tulis, `helmet`, serta CORS berbasis whitelist.
11. **Bungkus operasi multi-langkah** dengan transaksi DB dan idempotensi untuk Google Sheet; sediakan mekanisme retry/queue (mis. job queue) untuk sinkronisasi sheet dan status error yang terlihat di UI.
12. Perbaiki bug data: `include` kategori/merek pada transaksi, dukungan `hilang` di sheet, `0` value pada update, dan retry identifier unik.
13. Tambahkan **pagination, filter, dan sorting** pada endpoint daftar; hindari memuat seluruh item untuk menghitung kapasitas.
14. Simpan token Google dengan **enkripsi at-rest**, perbarui access token setelah refresh, dan hindari instance OAuth global yang mutable (buat client per request).
15. Tambahkan **unit/integration test** minimal untuk auth, item, transaksi, dan mapping sheet; siapkan `npm test` yang valid.

### P2 — Peningkatan kualitas

16. Implementasikan modul **Notification** atau hapus model/eum yang tidak dipakai.
17. Standarkan format respons API dan penamaan field (pilih Indonesia atau Inggris secara konsisten).
18. Pisahkan **service layer** dari controller; hilangkan duplikasi `getUserId`, mapping status, dan try/catch.
19. Tambahkan **soft delete** dan konsistenkan penggunaan `isActive` pada query.
20. Tambahkan **OpenAPI/Swagger**, `README`, `.env.example`, dan dokumentasi alur OAuth.
21. Rapikan riwayat migrasi (squash baseline) dan tambahkan index pada kolom filter utama (`Item.status`, `Item.levelId`, `Item.brandId`, `Item.categoryId`, `Transaction.itemId`).
22. Tambahkan healthcheck, backup otomatis MariaDB, dan observability (metrics + alert).
23. Pertimbangkan **studi kelayakan** untuk mengganti `googleapis` global + tulis `.env` runtime dengan konfigurasi yang tersimpan di database/admin panel.

---

## 12. Checklist Kesiapan Produksi

| Aspek | Status | Catatan |
|---|---|---|
| Autentikasi | ⚠️ Sebagian | Item & transaksi tulis terbuka |
| Otorisasi role | ⚠️ Sebagian | MITRA dapat mengelola lokasi |
| Validasi input | ❌ | Tidak ada |
| Konsistensi transaksi | ❌ | Status item tidak berubah |
| Penanganan error | ⚠️ Minimal | Tidak ada handler global |
| Logging/monitoring | ❌ | Hanya `console` |
| Pengujian | ❌ | Tidak ada |
| Dokumentasi API | ❌ | Hanya `backend.rest` |
| Manajemen secret | ❌ | Hardcoded + fallback |
| Containerisasi | ⚠️ | Berpotensi gagal start (`.env`) |
| CI/CD | ⚠️ | Build image tidak terpakai |
| Backup database | ❌ | Tidak ada |
| Skalabilitas list API | ⚠️ | Tanpa pagination |

Legenda: ✅ siap, ⚠️ sebagian/berisiko, ❌ belum.

---

## 13. Kesimpulan

Arxiva Backend memiliki fondasi yang jelas dan sudah menutup alur inti manajemen inventaris, termasuk nilai tambah berupa sinkronisasi otomatis ke Google Spreadsheet per lokasi/level. Struktur kode mudah dipahami karena masih kecil (±2.276 baris) dan mengikuti pola route–controller–ORM yang konsisten.

Namun, terdapat **enam masalah kritis** yang harus diselesaikan sebelum dipakai di lingkungan nyata: endpoint tulis tanpa autentikasi, transaksi yang tidak mengubah status item, JWT fallback secret, kredensial hardcoded, kegagalan start Docker akibat `.env`, serta pipeline deploy yang tidak memakai image yang dibangun. Setelah P0 dan P1 dikerjakan, proyek ini dapat naik dari tahap prototipe menjadi backend yang stabil, aman, dan siap operasional.

---

*Laporan ini disusun otomatis berdasarkan pembacaan kode sumber. Nomor baris dapat bergeser bila file diubah setelah tanggal penyusunan.*
