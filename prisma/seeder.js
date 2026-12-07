import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    console.log('--- Mulai proses seeding database ---');

    // 1. Seed User Admin & Mitra beserta Profile
    const adminPassword = await bcrypt.hash('Admin123!', 10);
    let admin = await prisma.user.findUnique({ where: { username: 'admin' } });
    if (!admin) {
        admin = await prisma.user.create({
            data: {
                username: 'admin',
                password: adminPassword,
                role: 'ADMIN',
                isAktif: true,
                profile: {
                    create: {
                        nama: 'Administrator Utama',
                        email: 'admin@arxiva.com',
                        telepon: '081234567890',
                        alamat: 'Jl. Merdeka No. 1, Jakarta',
                        contactPerson: 'Admin Support'
                    }
                }
            }
        });
        console.log('✅ User Admin berhasil dibuat');
    } else {
        console.log('⚡ User Admin sudah ada');
    }

    // 2. Seed User Mitra beserta Profile
    const mitraPassword = await bcrypt.hash('Mitra123!', 10);
    const mitraList = [
        {
            username: 'mitra1',
            profile: {
                nama: 'PT Sinar Jaya Abadi',
                email: 'mitra1@arxiva.com',
                telepon: '081298765432',
                alamat: 'Jl. Sudirman No. 45, Jakarta',
                code: 'MTR-001',
                partnerType: 'Supplier',
                contactPerson: 'Budi Santoso'
            }
        },
        {
            username: 'mitra2',
            profile: {
                nama: 'CV Berkah Mandiri',
                email: 'mitra2@arxiva.com',
                telepon: '081377654321',
                alamat: 'Jl. Gatot Subroto No. 88, Bandung',
                code: 'MTR-002',
                partnerType: 'Distributor',
                contactPerson: 'Siti Aminah'
            }
        },
        {
            username: 'mitra3',
            profile: {
                nama: 'PT Global Teknologi',
                email: 'mitra3@arxiva.com',
                telepon: '081455667788',
                alamat: 'Jl. Ahmad Yani No. 12, Surabaya',
                code: 'MTR-003',
                partnerType: 'Vendor',
                contactPerson: 'Andi Wijaya'
            }
        }
    ];

    for (const data of mitraList) {
        const existing = await prisma.user.findUnique({ where: { username: data.username } });
        if (!existing) {
            await prisma.user.create({
                data: {
                    username: data.username,
                    password: mitraPassword,
                    role: 'MITRA',
                    isAktif: true,
                    profile: { create: data.profile }
                }
            });
            console.log(`✅ User Mitra ${data.username} berhasil dibuat`);
        } else {
            console.log(`⚡ User Mitra ${data.username} sudah ada`);
        }
    }

    console.log('--- Proses seeding database selesai! ---');
}

main()
    .catch(e => {
        console.error('❌ Gagal melakukan seeding:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });