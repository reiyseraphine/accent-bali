import { Hono } from 'hono';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { supabaseFromRequest } from '../lib/supabase';
import { ensureProfile } from '../lib/auth';
import { uploadOptimizedImage, deleteImage } from '../lib/image';
import { sendContactNotification } from '../lib/email';
import { slugify } from '../lib/utils';

type Ctx = {
  Variables: {
    userId: string | null;
    role: 'ADMIN' | 'USER' | null;
    isBanned: boolean;
    resHeaders: Headers;
  };
};

const app = new Hono<Ctx>().basePath('/api');

/* ─────────────────────────  Middleware autentikasi  ───────────────────────── */

app.use('*', async (c, next) => {
  const resHeaders = new Headers();
  c.set('resHeaders', resHeaders);

  const supabase = supabaseFromRequest(c.req.raw, resHeaders);
  const { data } = await supabase.auth.getUser();

  if (data.user) {
    // ensureProfile menjamin akun yang dibuat manual di Supabase tetap punya profil.
    const profile = await ensureProfile(data.user);
    c.set('userId', profile.id);
    c.set('role', profile.role);
    c.set('isBanned', profile.isBanned);
  } else {
    c.set('userId', null);
    c.set('role', null);
    c.set('isBanned', false);
  }

  await next();

  resHeaders.forEach((value, key) => c.res.headers.append(key, value));
});

/** Wajib login, dan akun tidak sedang dibekukan. */
const requireAuth = async (c: any, next: any) => {
  if (!c.get('userId')) return c.json({ error: 'Anda harus masuk terlebih dahulu.' }, 401);
  if (c.get('isBanned'))
    return c.json({ error: 'Akun Anda dibekukan oleh administrator.' }, 403);
  await next();
};

/** Wajib admin. */
const requireAdmin = async (c: any, next: any) => {
  if (c.get('role') !== 'ADMIN')
    return c.json({ error: 'Halaman ini khusus administrator.' }, 403);
  await next();
};

/* ───────────────────────────────  Kategori  ──────────────────────────────── */

app.get('/categories', async (c) => {
  const categories = await prisma.category.findMany({ orderBy: { name: 'asc' } });
  return c.json(categories);
});

app.post('/categories', requireAuth, requireAdmin, async (c) => {
  const body = await c.req.json();
  const parsed = z.object({ name: z.string().min(2) }).safeParse(body);
  if (!parsed.success) return c.json({ error: 'Nama kategori minimal 2 karakter.' }, 400);

  const name = parsed.data.name.trim();
  const slug = slugify(name);

  const bentrok = await prisma.category.findFirst({ where: { OR: [{ name }, { slug }] } });
  if (bentrok) return c.json({ error: 'Kategori dengan nama itu sudah ada.' }, 409);

  const category = await prisma.category.create({ data: { name, slug } });
  return c.json(category, 201);
});

app.delete('/categories/:id', requireAuth, requireAdmin, async (c) => {
  const id = c.req.param('id');
  const count = await prisma.project.count({ where: { categoryId: id } });
  if (count > 0)
    return c.json(
      { error: `Kategori masih dipakai ${count} proyek. Pindahkan dulu proyeknya.` },
      409,
    );

  await prisma.category.delete({ where: { id } });
  return c.json({ ok: true });
});

/* ───────────────────────────────  Proyek  ────────────────────────────────── */

const projectSchema = z.object({
  title: z.string().min(3, 'Judul minimal 3 karakter.'),
  summary: z.string().min(10, 'Deskripsi minimal 10 karakter.'),
  location: z.string().min(2, 'Lokasi wajib diisi.'),
  year: z.coerce.number().int().min(1990).max(2100),
  clientName: z.string().optional().nullable(),
  categoryId: z.string().uuid('Kategori wajib dipilih.'),
  isPublished: z.boolean().default(false),
});

/** Daftar proyek. Tamu hanya melihat yang sudah dipublikasikan. */
app.get('/projects', async (c) => {
  const { category, q, page = '1', limit = '9', all } = c.req.query();
  const isAdmin = c.get('role') === 'ADMIN';
  const take = Math.min(Number(limit) || 9, 50);
  const skip = (Math.max(Number(page) || 1, 1) - 1) * take;

  const where: any = {};
  if (!(isAdmin && all === 'true')) where.isPublished = true;
  if (category) where.category = { slug: category };
  if (q) {
    where.OR = [
      { title: { contains: q, mode: 'insensitive' } },
      { summary: { contains: q, mode: 'insensitive' } },
      { location: { contains: q, mode: 'insensitive' } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.project.findMany({
      where,
      include: {
        category: true,
        images: { orderBy: { sortOrder: 'asc' }, take: 1 },
        _count: { select: { reviews: { where: { status: 'APPROVED' } } } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.project.count({ where }),
  ]);

  return c.json({ items, total, page: Number(page), totalPages: Math.ceil(total / take) });
});

/** Detail satu proyek beserta galeri dan ulasan yang sudah disetujui. */
app.get('/projects/:slug', async (c) => {
  const isAdmin = c.get('role') === 'ADMIN';
  const project = await prisma.project.findUnique({
    where: { slug: c.req.param('slug') },
    include: {
      category: true,
      images: { orderBy: { sortOrder: 'asc' } },
      reviews: {
        // Ulasan milik akun yang dibekukan ikut tersembunyi dari pengunjung,
        // dan muncul kembali begitu akunnya diaktifkan lagi.
        where: isAdmin ? {} : { status: 'APPROVED', author: { isBanned: false } },
        include: { author: { select: { fullName: true } } },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!project) return c.json({ error: 'Proyek tidak ditemukan.' }, 404);
  if (!project.isPublished && !isAdmin) return c.json({ error: 'Proyek tidak ditemukan.' }, 404);

  const approved = project.reviews.filter((r) => r.status === 'APPROVED');
  const avgRating = approved.length
    ? approved.reduce((sum, r) => sum + r.rating, 0) / approved.length
    : null;

  return c.json({ ...project, avgRating, reviewCount: approved.length });
});

app.post('/projects', requireAuth, requireAdmin, async (c) => {
  const parsed = projectSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.issues[0].message }, 400);

  const d = parsed.data;
  let slug = slugify(d.title);
  if (await prisma.project.findUnique({ where: { slug } }))
    slug = `${slug}-${Date.now().toString(36)}`;

  const project = await prisma.project.create({
    data: { ...d, slug, authorId: c.get('userId') },
  });
  return c.json(project, 201);
});

app.put('/projects/:id', requireAuth, requireAdmin, async (c) => {
  const parsed = projectSchema.partial().safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.issues[0].message }, 400);

  const id = c.req.param('id');
  const d = parsed.data;

  // Slug hanya diperbarui bila judul berubah, dan dijaga tetap unik.
  let slug: string | undefined;
  if (d.title) {
    const calon = slugify(d.title);
    const dipakai = await prisma.project.findUnique({ where: { slug: calon } });
    slug = !dipakai || dipakai.id === id ? calon : `${calon}-${Date.now().toString(36)}`;
  }

  const project = await prisma.project.update({
    where: { id },
    data: { ...d, ...(slug ? { slug } : {}) },
  });
  return c.json(project);
});

// Catatan: penghapusan proyek sengaja tidak disediakan.
// Proyek yang tidak ingin tampil cukup diubah statusnya menjadi draf.

/* ─────────────────────────  Gambar proyek (upload)  ──────────────────────── */

app.post('/projects/:id/images', requireAuth, requireAdmin, async (c) => {
  const projectId = c.req.param('id');
  const form = await c.req.formData();
  const files = form.getAll('images').filter((f): f is File => f instanceof File);

  if (files.length === 0) return c.json({ error: 'Tidak ada berkas gambar yang dipilih.' }, 400);

  const last = await prisma.projectImage.findFirst({
    where: { projectId },
    orderBy: { sortOrder: 'desc' },
  });
  let order = (last?.sortOrder ?? -1) + 1;

  const created = [];
  for (const file of files) {
    if (!file.type.startsWith('image/')) continue;
    const url = await uploadOptimizedImage(file);
    created.push(await prisma.projectImage.create({ data: { projectId, url, sortOrder: order++ } }));
  }

  if (created.length === 0)
    return c.json({ error: 'Berkas yang dipilih bukan gambar.' }, 400);

  // Gambar pertama otomatis jadi sampul jika belum ada.
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (project && !project.coverUrl && created[0]) {
    await prisma.project.update({
      where: { id: projectId },
      data: { coverUrl: created[0].url },
    });
  }

  return c.json(created, 201);
});

/** Menetapkan salah satu gambar galeri sebagai sampul proyek. */
app.patch('/projects/:id/cover', requireAuth, requireAdmin, async (c) => {
  const projectId = c.req.param('id');
  const parsed = z.object({ imageId: z.string().uuid() }).safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: 'Gambar tidak valid.' }, 400);

  const image = await prisma.projectImage.findUnique({ where: { id: parsed.data.imageId } });
  if (!image || image.projectId !== projectId)
    return c.json({ error: 'Gambar tidak ditemukan pada proyek ini.' }, 404);

  const project = await prisma.project.update({
    where: { id: projectId },
    data: { coverUrl: image.url },
  });
  return c.json(project);
});

/** Menyimpan urutan gambar galeri hasil susunan admin. */
app.patch('/projects/:id/images/order', requireAuth, requireAdmin, async (c) => {
  const projectId = c.req.param('id');
  const parsed = z
    .object({ ids: z.array(z.string().uuid()).min(1) })
    .safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: 'Urutan gambar tidak valid.' }, 400);

  const milik = await prisma.projectImage.findMany({
    where: { projectId },
    select: { id: true },
  });
  const sah = new Set(milik.map((i) => i.id));
  if (parsed.data.ids.some((id) => !sah.has(id)))
    return c.json({ error: 'Ada gambar yang bukan milik proyek ini.' }, 400);

  await prisma.$transaction(
    parsed.data.ids.map((id, urutan) =>
      prisma.projectImage.update({ where: { id }, data: { sortOrder: urutan } }),
    ),
  );

  return c.json({ ok: true });
});

app.delete('/images/:id', requireAuth, requireAdmin, async (c) => {
  const image = await prisma.projectImage.findUnique({ where: { id: c.req.param('id') } });
  if (!image) return c.json({ error: 'Gambar tidak ditemukan.' }, 404);

  await deleteImage(image.url).catch(() => {});
  await prisma.projectImage.delete({ where: { id: image.id } });

  const project = await prisma.project.findUnique({ where: { id: image.projectId } });
  if (project?.coverUrl === image.url) {
    const next = await prisma.projectImage.findFirst({
      where: { projectId: image.projectId },
      orderBy: { sortOrder: 'asc' },
    });
    await prisma.project.update({
      where: { id: image.projectId },
      data: { coverUrl: next?.url ?? null },
    });
  }

  return c.json({ ok: true });
});

/* ───────────────────────────────  Ulasan  ────────────────────────────────── */

app.post('/reviews', requireAuth, async (c) => {
  const parsed = z
    .object({
      projectId: z.string().uuid(),
      rating: z.coerce.number().int().min(1).max(5),
      comment: z.string().min(10, 'Ulasan minimal 10 karakter.'),
    })
    .safeParse(await c.req.json());

  if (!parsed.success) return c.json({ error: parsed.error.issues[0].message }, 400);

  const authorId = c.get('userId')!;
  const existing = await prisma.review.findUnique({
    where: { projectId_authorId: { projectId: parsed.data.projectId, authorId } },
  });
  if (existing) return c.json({ error: 'Anda sudah pernah mengulas proyek ini.' }, 409);

  const review = await prisma.review.create({
    data: { ...parsed.data, authorId, status: 'PENDING' },
  });
  return c.json(review, 201);
});

/** Daftar ulasan untuk moderasi admin. */
app.get('/reviews', requireAuth, requireAdmin, async (c) => {
  const status = c.req.query('status');
  const reviews = await prisma.review.findMany({
    where: status ? { status: status as any } : {},
    include: {
      author: { select: { fullName: true, email: true } },
      project: { select: { title: true, slug: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  return c.json(reviews);
});

app.patch('/reviews/:id', requireAuth, requireAdmin, async (c) => {
  const parsed = z
    .object({ status: z.enum(['PENDING', 'APPROVED', 'REJECTED']) })
    .safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: 'Status tidak valid.' }, 400);

  const review = await prisma.review.update({
    where: { id: c.req.param('id') },
    data: { status: parsed.data.status },
  });
  return c.json(review);
});

/** Admin boleh menghapus ulasan siapa pun; pengguna hanya ulasannya sendiri. */
app.delete('/reviews/:id', requireAuth, async (c) => {
  const review = await prisma.review.findUnique({ where: { id: c.req.param('id') } });
  if (!review) return c.json({ error: 'Ulasan tidak ditemukan.' }, 404);

  const boleh = c.get('role') === 'ADMIN' || review.authorId === c.get('userId');
  if (!boleh) return c.json({ error: 'Anda hanya dapat menghapus ulasan sendiri.' }, 403);

  await prisma.review.delete({ where: { id: review.id } });
  return c.json({ ok: true });
});

/* ───────────────────────────────  Kontak  ────────────────────────────────── */

app.post('/contact', requireAuth, async (c) => {
  const parsed = z
    .object({
      name: z.string().min(2, 'Nama wajib diisi.'),
      email: z.string().email('Format email tidak valid.'),
      phone: z
        .string()
        .min(8, 'Nomor telepon minimal 8 digit.')
        .regex(/^[0-9+()\s-]+$/, 'Nomor telepon hanya boleh berisi angka.'),
      subject: z.string().min(3, 'Subjek wajib diisi.'),
      message: z.string().min(10, 'Pesan minimal 10 karakter.'),
    })
    .safeParse(await c.req.json());

  if (!parsed.success) return c.json({ error: parsed.error.issues[0].message }, 400);

  const saved = await prisma.contactMessage.create({
    data: { ...parsed.data, authorId: c.get('userId') },
  });

  try {
    await sendContactNotification(parsed.data);
  } catch (err) {
    // Pesan tetap tersimpan meski email notifikasi gagal terkirim.
    console.error('Resend gagal mengirim email:', err);
  }

  return c.json({ ok: true, id: saved.id }, 201);
});

app.patch('/contact/:id', requireAuth, requireAdmin, async (c) => {
  // Tanpa isi permintaan (cara lama) berarti "tandai sudah dibaca".
  // Kirim { "isRead": false } untuk mengembalikan pesan ke daftar belum dibaca.
  const body = await c.req.json().catch(() => ({}));
  const parsed = z.object({ isRead: z.boolean().default(true) }).safeParse(body);
  if (!parsed.success) return c.json({ error: 'Data tidak valid.' }, 400);

  const message = await prisma.contactMessage.update({
    where: { id: c.req.param('id') },
    data: { isRead: parsed.data.isRead },
  });
  return c.json(message);
});

/* ──────────────────────────────  Pengguna  ───────────────────────────────── */

app.patch('/users/:id', requireAuth, requireAdmin, async (c) => {
  const parsed = z
    .object({
      role: z.enum(['ADMIN', 'USER']).optional(),
      isBanned: z.boolean().optional(),
    })
    .refine((v) => v.role !== undefined || v.isBanned !== undefined, {
      message: 'Tidak ada perubahan yang dikirim.',
    })
    .safeParse(await c.req.json());

  if (!parsed.success) return c.json({ error: parsed.error.issues[0].message }, 400);

  const id = c.req.param('id');
  if (id === c.get('userId'))
    return c.json({ error: 'Anda tidak dapat mengubah akun sendiri.' }, 400);

  const target = await prisma.profile.findUnique({ where: { id } });
  if (!target) return c.json({ error: 'Pengguna tidak ditemukan.' }, 404);
  if (target.role === 'ADMIN' && parsed.data.isBanned)
    return c.json({ error: 'Akun administrator tidak dapat dibekukan.' }, 400);

  const user = await prisma.profile.update({
    where: { id },
    data: {
      ...(parsed.data.role ? { role: parsed.data.role } : {}),
      ...(parsed.data.isBanned !== undefined
        ? { isBanned: parsed.data.isBanned, bannedAt: parsed.data.isBanned ? new Date() : null }
        : {}),
    },
  });
  return c.json(user);
});

/* ───────────────────────────  Penanganan error  ──────────────────────────── */

app.onError((err, c) => {
  console.error('[API]', err);
  return c.json({ error: 'Terjadi kesalahan di server. Coba lagi beberapa saat.' }, 500);
});

app.notFound((c) => c.json({ error: 'Endpoint tidak ditemukan.' }, 404));

export default app;
