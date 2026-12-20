// Seeder: mengisi database dan MinIO yang baru dibuat oleh ./dev.sh.
//
//   node --env-file=.env scripts/seed.mjs
//
// Sumber data: folder ./temp (ekspor tabel lama, tidak masuk Git). Penyesuaian yang dilakukan:
//   - Semua email diubah ke domain example.test; pengirim pesan yang bukan akun contoh "anonim"
//     diganti identitas fiktif dan nomor teleponnya dihapus (tidak ada data pribadi asli).
//   - Semua akun aktif (email terverifikasi) dengan kata sandi contoh yang sama.
//   - Ditambah satu akun administrator, karena database selalu mulai dari kosong.
//   - Gambar proyek lama tidak tersedia lagi: setiap proyek diberi 3 gambar sementara
//     (placeholder) yang dibuat otomatis dan disimpan ke MinIO.
//   - Ulasan/pesan yang menunjuk akun atau proyek yang tidak ada ikut disesuaikan.
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import pkg from '@prisma/client';
import { hashPassword } from '../src/lib/auth.ts';
import { createStorage } from '../src/lib/storage.ts';

const { PrismaClient } = pkg;
const prisma = new PrismaClient();
const storage = createStorage(process.env);

const TEMP = path.resolve('temp');
const ADMIN = { email: 'admin@example.test', password: 'Admin12345', name: 'Administrator' };
const USER_PASSWORD = 'Pengguna123';
const IMAGES_PER_PROJECT = 3;
const PALETTE = ['#4f5d47', '#8a6d3b', '#6b4f3f', '#3f5560', '#7a5c58', '#55613f', '#5e4b6b'];

const log = (msg) => process.stdout.write(`seed: ${msg}\n`);

async function readRows(name) {
  const file = path.join(TEMP, `${name}_rows.json`);
  if (!existsSync(file)) return [];
  return JSON.parse(await readFile(file, 'utf8'));
}

const date = (v) => (v ? new Date(v) : new Date());

/** Email contoh dari ekspor (anonimN@…) → anonimN@example.test; lainnya → null (diganti fiktif). */
function exampleEmail(email) {
  const m = /^(anonim\d+)@/i.exec(email ?? '');
  return m ? `${m[1].toLowerCase()}@example.test` : null;
}

const escapeXml = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);

/** Gambar sementara 1600×1000 berisi judul proyek, sebagai WebP. */
async function placeholder(title, index, total, color) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000" viewBox="0 0 1600 1000">
      <rect width="1600" height="1000" fill="${color}"/>
      <rect x="60" y="60" width="1480" height="880" fill="none" stroke="#ffffff" stroke-opacity=".35" stroke-width="4"/>
      <text x="800" y="480" text-anchor="middle" font-family="Helvetica, Arial, sans-serif"
            font-size="88" font-weight="300" fill="#ffffff">${escapeXml(title.trim())}</text>
      <text x="800" y="580" text-anchor="middle" font-family="Helvetica, Arial, sans-serif"
            font-size="40" fill="#ffffff" fill-opacity=".75">Gambar sementara · ${index}/${total}</text>
    </svg>`;
  return sharp(Buffer.from(svg)).webp({ quality: 80 }).toBuffer();
}

async function main() {
  if ((await prisma.category.count()) > 0 || (await prisma.profile.count()) > 0) {
    log('database sudah berisi data — seeder dilewati.');
    return;
  }

  const [categories, projects, profiles, reviews, messages] = await Promise.all(
    ['categories', 'projects', 'profiles', 'reviews', 'contact_messages'].map(readRows),
  );
  if (categories.length === 0) log('folder ./temp kosong atau tidak ada — hanya akun administrator yang dibuat.');

  // ── Akun ──
  const [adminHash, userHash] = await Promise.all([hashPassword(ADMIN.password), hashPassword(USER_PASSWORD)]);
  const admin = await prisma.profile.create({
    data: {
      email: ADMIN.email,
      fullName: ADMIN.name,
      passwordHash: adminHash,
      role: 'ADMIN',
      emailVerifiedAt: new Date(),
    },
  });

  const users = profiles
    .map((p) => ({ ...p, email: exampleEmail(p.email) }))
    .filter((p) => p.email);
  await prisma.profile.createMany({
    data: users.map((p) => ({
      id: p.id,
      email: p.email,
      fullName: p.full_name,
      passwordHash: userHash,
      role: p.role === 'ADMIN' ? 'ADMIN' : 'USER',
      isBanned: Boolean(p.is_banned),
      bannedAt: p.banned_at ? date(p.banned_at) : null,
      emailVerifiedAt: date(p.created_at),
      createdAt: date(p.created_at),
      updatedAt: date(p.updated_at),
    })),
  });
  const userIds = new Set(users.map((p) => p.id));
  log(`akun: 1 administrator + ${users.length} pengguna`);

  // ── Kategori & proyek ──
  await prisma.category.createMany({
    data: categories.map((c) => ({ id: c.id, name: c.name.trim(), slug: c.slug, createdAt: date(c.created_at) })),
  });
  const categoryIds = new Set(categories.map((c) => c.id));
  const validProjects = projects.filter((p) => categoryIds.has(p.category_id));
  await prisma.project.createMany({
    data: validProjects.map((p) => ({
      id: p.id,
      title: p.title.trim(),
      slug: p.slug,
      summary: p.summary,
      location: p.location,
      year: p.year,
      clientName: p.client_name,
      isPublished: Boolean(p.is_published),
      categoryId: p.category_id,
      authorId: admin.id,
      createdAt: date(p.created_at),
      updatedAt: date(p.updated_at),
    })),
  });
  log(`kategori: ${categories.length}, proyek: ${validProjects.length}`);

  // ── Gambar sementara di MinIO ──
  let imageCount = 0;
  for (const [i, p] of validProjects.entries()) {
    const color = PALETTE[i % PALETTE.length];
    const urls = [];
    for (let n = 1; n <= IMAGES_PER_PROJECT; n += 1) {
      const key = `projects/${randomUUID()}.webp`;
      await storage.put(key, await placeholder(p.title, n, IMAGES_PER_PROJECT, color), 'image/webp');
      urls.push(`/uploads/${key}`);
    }
    await prisma.projectImage.createMany({
      data: urls.map((url, sortOrder) => ({ projectId: p.id, url, sortOrder, caption: 'Gambar sementara' })),
    });
    await prisma.project.update({ where: { id: p.id }, data: { coverUrl: urls[0] } });
    imageCount += urls.length;
  }
  log(`gambar sementara: ${imageCount} (bucket MinIO "${storage.bucket}")`);

  // ── Ulasan ──
  const projectIds = new Set(validProjects.map((p) => p.id));
  const validReviews = reviews.filter(
    (r) => userIds.has(r.author_id) && projectIds.has(r.project_id) && r.rating >= 1 && r.rating <= 5,
  );
  await prisma.review.createMany({
    data: validReviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      status: r.status,
      projectId: r.project_id,
      authorId: r.author_id,
      createdAt: date(r.created_at),
      updatedAt: date(r.updated_at),
    })),
    skipDuplicates: true,
  });
  log(`ulasan: ${validReviews.length} (dilewati ${reviews.length - validReviews.length} yang akun/proyeknya tidak ada)`);

  // ── Pesan kontak ──
  let anonymized = 0;
  await prisma.contactMessage.createMany({
    data: messages.map((m, i) => {
      const email = exampleEmail(m.email);
      if (!email) anonymized += 1;
      return {
        id: m.id,
        name: email ? m.name : `Pengunjung ${i + 1}`,
        email: email ?? `pengunjung-${i + 1}@example.test`,
        phone: email ? m.phone : null,
        subject: m.subject,
        message: m.message,
        isRead: Boolean(m.is_read),
        authorId: userIds.has(m.author_id) ? m.author_id : null,
        createdAt: date(m.created_at),
      };
    }),
  });
  log(`pesan kontak: ${messages.length} (${anonymized} pengirim diganti identitas fiktif)`);

  log('selesai. Akun untuk mencoba (hanya lokal):');
  log(`  administrator : ${ADMIN.email} / ${ADMIN.password}`);
  if (users.length) log(`  pengguna      : ${users[0].email} (dan anonim lainnya) / ${USER_PASSWORD}`);
}

main()
  .catch((err) => {
    process.stderr.write(`seed: GAGAL — ${err instanceof Error ? err.message : err}\n`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
