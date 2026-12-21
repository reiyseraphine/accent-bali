// Seeder: mengisi database dan MinIO yang baru dibuat oleh ./dev.sh dengan data yang terasa
// seperti website sungguhan yang sudah lama berjalan.
//
//   node --env-file=.env scripts/seed.mjs
//
// Isi (selalu sama setiap dijalankan — angka acak memakai seed tetap):
//   - Data dasar dari ./temp (ekspor tabel lama, tidak masuk Git): 4 kategori, 7 proyek asli,
//     akun contoh "anonim", ulasan, dan pesan. Semua email diubah ke domain example.test dan
//     pengirim yang bukan akun contoh diganti identitas fiktif (tidak ada data pribadi asli).
//   - Data sintetis tambahan (scripts/seed-fixtures.mjs) sampai total 120 proyek, setiap proyek
//     tepat 100 ulasan dari 100 akun berbeda, ±400 akun tambahan, dan 200 pesan kontak tambahan.
//   - Gambar proyek: URL foto berlisensi terbuka dari Wikimedia Commons (scripts/seed-images.json,
//     sesuai kategori; tidak disalin ke MinIO), 4–8 foto per proyek dengan keterangan pemotret.
//     Unggahan admin lewat website tetap disimpan di MinIO.
//   - Akun administrator admin@example.test / Admin12345 (database selalu mulai kosong).
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import pkg from '@prisma/client';
import { hashPassword } from '../src/lib/auth.ts';
import { createStorage } from '../src/lib/storage.ts';
import {
  createRandom, generateMessage, generateProjects, generateReview, generateUsers,
} from './seed-fixtures.mjs';

const { PrismaClient } = pkg;
const prisma = new PrismaClient();
const storage = createStorage(process.env);
const rand = createRandom();

const TEMP = path.resolve('temp');
const SEED_IMAGES = path.resolve('scripts/seed-images.json');
const ADMIN = { email: 'admin@example.test', password: 'Admin12345', name: 'Administrator' };
const USER_PASSWORD = 'Pengguna123';
const TARGET_PROJECTS = 120;
const REVIEWS_PER_PROJECT = 100;
const EXTRA_USERS = 400;
const EXTRA_MESSAGES = 200;
const GALLERY_MIN = 3;
const GALLERY_MAX = 7;
const UPLOAD_CONCURRENCY = 16;
const SINCE = new Date('2023-01-01T00:00:00Z');
const NOW = new Date();
const DEFAULT_CATEGORIES = ['Rumah', 'Villa', 'Komersial', 'Interior'];
const PALETTE = ['#4f5d47', '#8a6d3b', '#6b4f3f', '#3f5560', '#7a5c58', '#55613f', '#5e4b6b', '#3d5a4f'];

const started = Date.now();
const log = (msg) => process.stdout.write(`seed: ${msg}\n`);

async function readRows(name) {
  const file = path.join(TEMP, `${name}_rows.json`);
  if (!existsSync(file)) return [];
  return JSON.parse(await readFile(file, 'utf8'));
}

const date = (v) => (v ? new Date(v) : new Date());
const after = (start) => rand.date(start > NOW ? NOW : start, NOW);

/** Email contoh dari ekspor (anonimN@…) → anonimN@example.test; lainnya → null (diganti fiktif). */
function exampleEmail(email) {
  const m = /^(anonim\d+)@/i.exec(email ?? '');
  return m ? `${m[1].toLowerCase()}@example.test` : null;
}

const escapeXml = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);

function placeholderSvg(color, title, subtitle) {
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000" viewBox="0 0 1600 1000">
      <rect width="1600" height="1000" fill="${color}"/>
      <rect x="60" y="60" width="1480" height="880" fill="none" stroke="#ffffff" stroke-opacity=".35" stroke-width="4"/>
      <text x="800" y="480" text-anchor="middle" font-family="Helvetica, Arial, sans-serif"
            font-size="80" font-weight="300" fill="#ffffff">${escapeXml(title)}</text>
      <text x="800" y="580" text-anchor="middle" font-family="Helvetica, Arial, sans-serif"
            font-size="40" fill="#ffffff" fill-opacity=".75">${escapeXml(subtitle)}</text>
    </svg>`;
}

const render = (svg) => sharp(Buffer.from(svg)).webp({ quality: 78 }).toBuffer();

/** Jalankan `fn` untuk setiap item dengan paling banyak `limit` sekaligus. */
async function inPool(items, limit, fn) {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      await fn(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

/** createMany dalam potongan, supaya satu perintah SQL tidak terlalu besar. */
async function createInChunks(model, rows, size = 1000) {
  for (let i = 0; i < rows.length; i += size) {
    await model.createMany({ data: rows.slice(i, i + size), skipDuplicates: true });
  }
}

async function main() {
  if ((await prisma.category.count()) > 0 || (await prisma.profile.count()) > 0) {
    log('database sudah berisi data — seeder dilewati.');
    return;
  }

  const [tempCategories, tempProjects, tempProfiles, tempReviews, tempMessages] = await Promise.all(
    ['categories', 'projects', 'profiles', 'reviews', 'contact_messages'].map(readRows),
  );
  if (tempCategories.length === 0) log('folder ./temp kosong atau tidak ada — semua data dibuat sintetis.');

  // ── Akun ───────────────────────────────────────────────────────────────────
  const [adminHash, userHash] = await Promise.all([hashPassword(ADMIN.password), hashPassword(USER_PASSWORD)]);
  const admin = await prisma.profile.create({
    data: { email: ADMIN.email, fullName: ADMIN.name, passwordHash: adminHash, role: 'ADMIN', emailVerifiedAt: SINCE, createdAt: SINCE },
  });

  const baseUsers = tempProfiles
    .map((p) => ({ ...p, email: exampleEmail(p.email) }))
    .filter((p) => p.email)
    .map((p) => ({
      id: p.id,
      email: p.email,
      fullName: p.full_name,
      isBanned: Boolean(p.is_banned),
      bannedAt: p.banned_at ? date(p.banned_at) : null,
      createdAt: date(p.created_at),
      updatedAt: date(p.updated_at),
    }));
  const extraUsers = generateUsers(rand, EXTRA_USERS, { from: SINCE, to: NOW }).map((u) => {
    const banned = rand.next() < 0.02;
    return { id: randomUUID(), ...u, isBanned: banned, bannedAt: banned ? after(u.createdAt) : null, updatedAt: u.createdAt };
  });
  const users = [...baseUsers, ...extraUsers];
  await createInChunks(
    prisma.profile,
    users.map((u) => ({ ...u, passwordHash: userHash, role: 'USER', emailVerifiedAt: u.createdAt })),
  );
  const userById = new Map(users.map((u) => [u.id, u]));
  log(`akun: 1 administrator + ${users.length} pengguna (${users.filter((u) => u.isBanned).length} dibekukan)`);

  // ── Kategori ───────────────────────────────────────────────────────────────
  const categories = tempCategories.length
    ? tempCategories.map((c) => ({ id: c.id, name: c.name.trim(), slug: c.slug, createdAt: date(c.created_at) }))
    : DEFAULT_CATEGORIES.map((name) => ({ id: randomUUID(), name, slug: name.toLowerCase(), createdAt: SINCE }));
  await prisma.category.createMany({ data: categories });

  // ── Proyek: asli dari temp + sintetis sampai TARGET_PROJECTS ────────────────
  const categoryIds = new Set(categories.map((c) => c.id));
  const baseProjects = tempProjects
    .filter((p) => categoryIds.has(p.category_id))
    .map((p) => ({
      id: p.id,
      title: p.title.trim(),
      slug: p.slug,
      summary: p.summary,
      location: p.location,
      year: p.year,
      clientName: p.client_name,
      isPublished: Boolean(p.is_published),
      categoryId: p.category_id,
      createdAt: date(p.created_at),
      updatedAt: date(p.updated_at),
    }));
  const extraProjects = generateProjects(rand, Math.max(0, TARGET_PROJECTS - baseProjects.length), categories, {
    from: SINCE,
    to: NOW,
    takenSlugs: baseProjects.map((p) => p.slug),
  }).map((p) => ({ id: randomUUID(), ...p, updatedAt: p.createdAt }));
  const projects = [...baseProjects, ...extraProjects];
  await createInChunks(prisma.project, projects.map((p) => ({ ...p, authorId: admin.id })));
  log(`kategori: ${categories.length}, proyek: ${projects.length} (${projects.filter((p) => !p.isPublished).length} draf)`);

  // ── Gambar proyek ──────────────────────────────────────────────────────────
  // Data seeder memakai URL foto berlisensi terbuka dari Wikimedia Commons (scripts/seed-images.json),
  // tidak disalin ke MinIO. Gambar yang diunggah admin lewat website tetap disimpan di MinIO.
  // Kategori tanpa foto di daftar itu memakai gambar sementara buatan sendiri di MinIO.
  const photos = existsSync(SEED_IMAGES) ? JSON.parse(await readFile(SEED_IMAGES, 'utf8')) : [];
  const photosOf = (category) => photos.filter((ph) => ph.category === category);
  const caption = (ph) => `Foto: ${ph.creator} · ${ph.license} · Wikimedia Commons`;
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));

  const imageRows = [];
  const covers = new Map();
  const placeholders = []; // { key, title, color } untuk kategori tanpa foto
  for (const [i, p] of projects.entries()) {
    const category = categoryName.get(p.categoryId);
    const own = photosOf(category);
    const count = rand.int(GALLERY_MIN, GALLERY_MAX);
    if (own.length > 0) {
      // Rumah & villa juga menampilkan foto interior; proyek lain memakai foto kategorinya sendiri.
      const extra = category === 'Rumah' || category === 'Villa' ? photosOf('Interior') : [];
      const cover = rand.pick(own);
      const rest = [...own.filter((ph) => ph !== cover), ...extra];
      const chosen = [cover, ...rand.sample(rest, Math.min(count, rest.length))];
      chosen.forEach((ph, sortOrder) =>
        imageRows.push({ projectId: p.id, url: ph.url, sortOrder, caption: caption(ph) }),
      );
      covers.set(p.id, cover.url);
    } else {
      for (let n = 0; n <= count; n += 1) {
        const key = `projects/${randomUUID()}.webp`;
        placeholders.push({ key, title: n === 0 ? p.title : `Foto galeri ${n}`, color: PALETTE[(i + n) % PALETTE.length] });
        imageRows.push({ projectId: p.id, url: `/uploads/${key}`, sortOrder: n, caption: 'Gambar sementara' });
        if (n === 0) covers.set(p.id, `/uploads/${key}`);
      }
    }
  }
  await inPool(placeholders, UPLOAD_CONCURRENCY, async (ph) => {
    await storage.put(ph.key, await render(placeholderSvg(ph.color, ph.title, 'Gambar sementara')), 'image/webp');
  });
  await createInChunks(prisma.projectImage, imageRows);
  await Promise.all(
    [...covers].map(([id, coverUrl]) => prisma.project.update({ where: { id }, data: { coverUrl } })),
  );
  const external = imageRows.length - placeholders.length;
  log(`gambar proyek: ${imageRows.length} (${external} foto Wikimedia Commons dari ${photos.length} pilihan, ` +
    `${placeholders.length} gambar sementara di MinIO)`);

  // ── Ulasan: tepat REVIEWS_PER_PROJECT per proyek, dari akun berbeda ─────────
  const projectById = new Map(projects.map((p) => [p.id, p]));
  const reviews = tempReviews
    .filter((r) => userById.has(r.author_id) && projectById.has(r.project_id) && r.rating >= 1 && r.rating <= 5)
    .map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      status: r.status,
      projectId: r.project_id,
      authorId: r.author_id,
      createdAt: date(r.created_at),
      updatedAt: date(r.updated_at),
    }));
  const userIds = users.map((u) => u.id);
  for (const p of projects) {
    const existing = reviews.filter((r) => r.projectId === p.id);
    const reviewed = new Set(existing.map((r) => r.authorId));
    const needed = Math.max(0, REVIEWS_PER_PROJECT - existing.length);
    const authors = rand.sample(userIds.filter((id) => !reviewed.has(id)), needed);
    for (const authorId of authors) {
      const createdAt = after(p.createdAt > userById.get(authorId).createdAt ? p.createdAt : userById.get(authorId).createdAt);
      reviews.push({ id: randomUUID(), ...generateReview(rand), projectId: p.id, authorId, createdAt, updatedAt: createdAt });
    }
  }
  await createInChunks(prisma.review, reviews);
  const byStatus = (s) => reviews.filter((r) => r.status === s).length;
  log(`ulasan: ${reviews.length} (${byStatus('APPROVED')} disetujui, ${byStatus('PENDING')} menunggu, ${byStatus('REJECTED')} ditolak)`);

  // ── Pesan kontak ───────────────────────────────────────────────────────────
  let anonymized = 0;
  const messages = tempMessages.map((m, i) => {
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
      authorId: userById.has(m.author_id) ? m.author_id : null,
      createdAt: date(m.created_at),
    };
  });
  const projectTitles = projects.filter((p) => p.isPublished).map((p) => p.title);
  const activeUsers = users.filter((u) => !u.isBanned);
  for (let i = 0; i < EXTRA_MESSAGES; i += 1) {
    const author = rand.pick(activeUsers);
    const createdAt = after(author.createdAt);
    messages.push({
      id: randomUUID(),
      name: author.fullName,
      email: author.email,
      phone: null,
      ...generateMessage(rand, { projectTitles }),
      // Pesan lama kebanyakan sudah dibaca; yang baru sebagian besar belum.
      isRead: NOW.getTime() - createdAt.getTime() > 1000 * 60 * 60 * 24 * 30 ? rand.next() < 0.9 : rand.next() < 0.3,
      authorId: author.id,
      createdAt,
    });
  }
  await createInChunks(prisma.contactMessage, messages);
  log(`pesan kontak: ${messages.length} (${messages.filter((m) => !m.isRead).length} belum dibaca; ${anonymized} pengirim diganti identitas fiktif)`);

  log(`selesai dalam ${((Date.now() - started) / 1000).toFixed(1)} detik. Akun untuk mencoba (hanya lokal):`);
  log(`  administrator : ${ADMIN.email} / ${ADMIN.password}`);
  log(`  pengguna      : email akun mana pun di tabel profiles (mis. ${users[0]?.email}) / ${USER_PASSWORD}`);
}

main()
  .catch((err) => {
    process.stderr.write(`seed: GAGAL — ${err instanceof Error ? err.message : err}\n`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
