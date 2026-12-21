// Dashboard admin: hak akses, kategori, proyek, gambar, pengguna, dan penanganan data tidak valid.
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  Client, E2E, MISSING_UUID, NOT_A_UUID, PNG, RUN, imageForm, newUser, prisma, seedProject,
} from '../helpers.mjs';

const skip = !E2E && 'jalankan lewat npm test';
after(() => prisma?.$disconnect());

/** True bila gambar di alamat /uploads/... benar-benar tersimpan (disajikan dari MinIO). */
const stored = async (url) => (await fetch(process.env.BASE_URL + url)).status === 200;

describe('hak akses admin', { skip }, () => {
  it('tamu 401 dan pengguna biasa 403 di semua endpoint admin', async () => {
    const { client: user } = await newUser();
    const guest = new Client();
    const calls = [
      ['post', '/api/categories', { json: { name: 'Coba' } }],
      ['delete', `/api/categories/${MISSING_UUID}`],
      ['post', '/api/projects', { json: {} }],
      ['put', `/api/projects/${MISSING_UUID}`, { json: {} }],
      ['patch', `/api/projects/${MISSING_UUID}/cover`, { json: {} }],
      ['delete', `/api/images/${MISSING_UUID}`],
      ['get', '/api/reviews'],
      ['patch', `/api/reviews/${MISSING_UUID}`, { json: { status: 'APPROVED' } }],
      ['patch', `/api/contact/${MISSING_UUID}`, { json: {} }],
      ['patch', `/api/users/${MISSING_UUID}`, { json: { isBanned: true } }],
    ];
    for (const [m, url, opts] of calls) {
      assert.equal((await guest[m](url, opts)).status, 401, `tamu ${m} ${url}`);
      assert.equal((await user[m](url, opts)).status, 403, `user ${m} ${url}`);
    }
  });

  it('pengguna biasa tidak bisa membuka dashboard', async () => {
    const { client } = await newUser();
    const r = await client.get('/admin');
    assert.equal(r.status, 302);
    assert.match(r.location, /^\/masuk/);
  });
});

describe('dashboard admin', { skip }, () => {
  let admin;
  let adminId;
  let seeded;
  let user;
  before(async () => {
    ({ client: admin, id: adminId } = await newUser({ name: 'Admin Uji', admin: true, tag: 'admin' }));
    seeded = await seedProject();
    user = await newUser({ name: 'Pengguna Dikelola' });
  });

  it('setiap halaman dashboard terbuka', async () => {
    for (const p of [
      '/admin', '/admin/proyek', '/admin/proyek/baru', `/admin/proyek/${seeded.project.id}`,
      '/admin/ulasan', '/admin/pesan', '/admin/pengguna', `/admin/pengguna/${user.id}`,
      '/admin/profil',
    ]) {
      assert.equal((await admin.get(p)).status, 200, p);
    }
  });

  it('tidak ada halaman pengelolaan kategori (kategori dari data awal)', async () => {
    assert.equal((await admin.get('/admin/kategori')).status, 404);
    assert.ok(!(await admin.get('/admin')).text.includes('href="/admin/kategori"'));
  });

  it('id rusak atau tidak ada di alamat halaman dialihkan, bukan error', async () => {
    for (const [p, back] of [
      [`/admin/proyek/${NOT_A_UUID}`, '/admin/proyek'],
      [`/admin/proyek/${MISSING_UUID}`, '/admin/proyek'],
      [`/admin/pengguna/${NOT_A_UUID}`, '/admin/pengguna'],
      [`/admin/pengguna/${MISSING_UUID}`, '/admin/pengguna'],
    ]) {
      const r = await admin.get(p);
      assert.equal(r.status, 302, p);
      assert.equal(r.location, back, p);
    }
  });

  it('?dari ke situs lain diabaikan', async () => {
    const r = await admin.get(`/admin/proyek/${seeded.project.id}?dari=${encodeURIComponent('//evil.example')}`);
    assert.equal(r.status, 200);
    assert.ok(!r.text.includes('evil.example'));
  });

  describe('kategori', () => {
    it('tambah, tolak duplikat, tolak nama tidak sah', async () => {
      const name = `Villa Kategori ${RUN}`;
      const r = await admin.post('/api/categories', { json: { name: `  ${name}  ` } });
      assert.equal(r.status, 201);
      assert.equal(r.data.name, name);
      assert.match(r.data.slug, /^villa-kategori-/);

      assert.equal((await admin.post('/api/categories', { json: { name } })).status, 409);
      for (const bad of ['a', ' a ', '!!', '', 123]) {
        const res = await admin.post('/api/categories', { json: { name: bad } });
        assert.equal(res.status, 400, JSON.stringify(bad));
      }
    });

    it('hapus: kosong boleh, masih dipakai ditolak, id aneh 404', async () => {
      const kosong = await admin.post('/api/categories', { json: { name: `Kosong ${RUN}` } });
      assert.equal((await admin.delete(`/api/categories/${kosong.data.id}`)).status, 200);
      assert.equal((await admin.delete(`/api/categories/${seeded.category.id}`)).status, 409);
      assert.equal((await admin.delete(`/api/categories/${NOT_A_UUID}`)).status, 404);
      assert.equal((await admin.delete(`/api/categories/${MISSING_UUID}`)).status, 404);
    });
  });

  describe('proyek', () => {
    const base = () => ({
      title: `Rumah Pantai ${RUN}`,
      summary: 'Rumah tinggal dua lantai di tepi pantai.',
      location: 'Sanur',
      year: 2023,
      categoryId: seeded.category.id,
    });

    it('buat, judul sama mendapat slug unik, ubah, terbitkan', async () => {
      const a = await admin.post('/api/projects', { json: base() });
      assert.equal(a.status, 201);
      assert.equal(a.data.isPublished, false);
      const b = await admin.post('/api/projects', { json: base() });
      assert.equal(b.status, 201);
      assert.notEqual(a.data.slug, b.data.slug);

      const u = await admin.put(`/api/projects/${a.data.id}`, { json: { title: `Rumah Pantai Baru ${RUN}`, isPublished: true } });
      assert.equal(u.status, 200);
      assert.match(u.data.slug, /^rumah-pantai-baru-/);
      assert.equal((await new Client().get(`/portfolio/${u.data.slug}`)).status, 200);
    });

    it('judul tanpa huruf/angka tetap mendapat slug yang bisa dibuka', async () => {
      const r = await admin.post('/api/projects', { json: { ...base(), title: '!!! ???', isPublished: true } });
      assert.equal(r.status, 201);
      assert.match(r.data.slug, /^[a-z0-9-]+$/);
      assert.equal((await new Client().get(`/portfolio/${r.data.slug}`)).status, 200);
    });

    it('data tidak sah → 400 dengan pesan, bukan 500', async () => {
      const cases = [
        { ...base(), title: 'ab' },
        { ...base(), year: 1800 },
        { ...base(), categoryId: NOT_A_UUID },
        { ...base(), categoryId: MISSING_UUID },
      ];
      for (const body of cases) {
        const r = await admin.post('/api/projects', { json: body });
        assert.equal(r.status, 400, JSON.stringify(body));
        assert.ok(r.data.error);
      }
      const raw = await admin.post('/api/projects', { body: '{bukan json', headers: { 'content-type': 'application/json' } });
      assert.equal(raw.status, 400);
      assert.equal((await admin.put(`/api/projects/${seeded.project.id}`, { json: { categoryId: MISSING_UUID } })).status, 400);
    });

    it('ubah proyek yang tidak ada → 404', async () => {
      assert.equal((await admin.put(`/api/projects/${MISSING_UUID}`, { json: { title: 'Judul Baru' } })).status, 404);
      assert.equal((await admin.put(`/api/projects/${NOT_A_UUID}`, { json: { title: 'Judul Baru' } })).status, 404);
    });

    it('tidak ada endpoint hapus proyek', async () => {
      const r = await admin.delete(`/api/projects/${seeded.project.id}`);
      assert.equal(r.status, 404);
      assert.ok(await prisma.project.findUnique({ where: { id: seeded.project.id } }));
    });
  });

  describe('gambar', () => {
    it('unggah, sampul otomatis, ganti sampul, urutkan, hapus', async () => {
      const { project } = await seedProject();
      const up = await admin.post(`/api/projects/${project.id}/images`, {
        body: imageForm([
          { data: PNG, type: 'image/png', name: 'a.png' },
          { data: PNG, type: 'image/png', name: 'b.png' },
        ]),
      });
      assert.equal(up.status, 201);
      const [a, b] = up.data.created;
      assert.ok(await stored(a.url));
      assert.equal((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).coverUrl, a.url);

      const served = await fetch(process.env.BASE_URL + a.url);
      assert.equal(served.status, 200);
      assert.equal(served.headers.get('content-type'), 'image/webp');

      assert.equal((await admin.patch(`/api/projects/${project.id}/cover`, { json: { imageId: b.id } })).status, 200);
      assert.equal((await admin.patch(`/api/projects/${project.id}/images/order`, { json: { ids: [b.id, a.id] } })).status, 200);
      assert.equal((await prisma.projectImage.findUniqueOrThrow({ where: { id: b.id } })).sortOrder, 0);

      assert.equal((await admin.delete(`/api/images/${b.id}`)).status, 200);
      assert.ok(!(await stored(b.url)), 'berkas ikut terhapus dari MinIO');
      assert.equal((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).coverUrl, a.url, 'sampul pindah ke gambar berikutnya');
    });

    it('berkas bukan gambar atau gambar rusak ditolak, yang sah tetap tersimpan', async () => {
      const { project } = await seedProject();
      const none = await admin.post(`/api/projects/${project.id}/images`, {
        body: imageForm([{ data: Buffer.from('teks biasa'), type: 'text/plain', name: 'a.txt' }]),
      });
      assert.equal(none.status, 400);

      const broken = await admin.post(`/api/projects/${project.id}/images`, {
        body: imageForm([{ data: Buffer.from('bukan png'), type: 'image/png', name: 'rusak.png' }]),
      });
      assert.equal(broken.status, 400);

      const mixed = await admin.post(`/api/projects/${project.id}/images`, {
        body: imageForm([
          { data: Buffer.from('bukan png'), type: 'image/png', name: 'rusak.png' },
          { data: PNG, type: 'image/png', name: 'sah.png' },
        ]),
      });
      assert.equal(mixed.status, 201);
      assert.equal(mixed.data.created.length, 1);
      assert.deepEqual(mixed.data.skipped, ['rusak.png']);
    });

    it('berkas terlalu besar ditolak', async () => {
      const { project } = await seedProject();
      const big = Buffer.alloc(11 * 1024 * 1024, 0);
      const r = await admin.post(`/api/projects/${project.id}/images`, {
        body: imageForm([{ data: big, type: 'image/png', name: 'besar.png' }]),
      });
      assert.equal(r.status, 400);
      assert.match(r.data.error, /10 MB/);
    });

    it('proyek tidak ada, id aneh, atau gambar milik proyek lain', async () => {
      const r = await admin.post(`/api/projects/${MISSING_UUID}/images`, {
        body: imageForm([{ data: PNG, type: 'image/png', name: 'a.png' }]),
      });
      assert.equal(r.status, 404);
      assert.equal((await admin.delete(`/api/images/${NOT_A_UUID}`)).status, 404);
      assert.equal((await admin.patch(`/api/projects/${seeded.project.id}/cover`, { json: { imageId: MISSING_UUID } })).status, 404);
      assert.equal((await admin.patch(`/api/projects/${seeded.project.id}/images/order`, { json: { ids: [MISSING_UUID] } })).status, 400);
      const notMultipart = await admin.post(`/api/projects/${seeded.project.id}/images`, { json: {} });
      assert.equal(notMultipart.status, 400);
    });
  });

  describe('pengguna', () => {
    it('bekukan dan aktifkan kembali', async () => {
      const target = await newUser();
      const ban = await admin.patch(`/api/users/${target.id}`, { json: { isBanned: true } });
      assert.equal(ban.status, 200);
      assert.equal((await target.client.get('/')).location, '/akun-dibekukan');
      assert.equal((await admin.patch(`/api/users/${target.id}`, { json: { isBanned: false } })).status, 200);
      assert.equal((await target.client.get('/')).status, 200);
    });

    it('akun yang dibekukan tidak bisa dijadikan admin', async () => {
      const target = await newUser();
      await admin.patch(`/api/users/${target.id}`, { json: { isBanned: true } });
      const r = await admin.patch(`/api/users/${target.id}`, { json: { role: 'ADMIN' } });
      assert.equal(r.status, 400);
      assert.equal((await prisma.profile.findUniqueOrThrow({ where: { id: target.id } })).role, 'USER');
      const both = await admin.patch(`/api/users/${user.id}`, { json: { role: 'ADMIN', isBanned: true } });
      assert.equal(both.status, 400);
    });

    it('naik/turun peran; admin tidak bisa dibekukan; akun sendiri tidak bisa diubah', async () => {
      const target = await newUser();
      assert.equal((await admin.patch(`/api/users/${target.id}`, { json: { role: 'ADMIN' } })).status, 200);
      assert.equal((await admin.patch(`/api/users/${target.id}`, { json: { isBanned: true } })).status, 400);
      assert.equal((await admin.patch(`/api/users/${target.id}`, { json: { role: 'USER' } })).status, 200);

      assert.equal((await admin.patch(`/api/users/${adminId}`, { json: { role: 'USER' } })).status, 400);
    });

    it('daftar pengguna per halaman; nomor halaman melewati akhir dialihkan', async () => {
      assert.equal((await admin.get('/admin/pengguna?hal=1')).status, 200);
      assert.equal((await admin.get('/admin/pengguna?hal=abc')).status, 200);
      const far = await admin.get('/admin/pengguna?hal=99999');
      assert.equal(far.status, 302);
      assert.match(far.location, /^\/admin\/pengguna/);
    });

    it('data tidak sah', async () => {
      assert.equal((await admin.patch(`/api/users/${user.id}`, { json: {} })).status, 400);
      assert.equal((await admin.patch(`/api/users/${user.id}`, { json: { role: 'RAJA' } })).status, 400);
      assert.equal((await admin.patch(`/api/users/${MISSING_UUID}`, { json: { isBanned: true } })).status, 404);
      assert.equal((await admin.patch(`/api/users/${NOT_A_UUID}`, { json: { isBanned: true } })).status, 404);
    });
  });
});
