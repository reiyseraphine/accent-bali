// Ulasan (beri, moderasi, tampil, hapus) dan pesan kontak (kirim, notifikasi, tandai dibaca).
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  Client, E2E, MISSING_UUID, NOT_A_UUID, RUN, newUser, prisma, seedProject,
} from '../helpers.mjs';

const skip = !E2E && 'jalankan lewat npm test';
after(() => prisma?.$disconnect());

const komentar = (n = '') => `Rancangan yang sangat rapi dan nyaman ${n}`.trim();

describe('ulasan', { skip }, () => {
  let admin;
  let project;
  let draf;
  before(async () => {
    admin = (await newUser({ name: 'Admin Ulasan', admin: true, tag: 'admin' })).client;
    project = (await seedProject()).project;
    draf = (await seedProject({ published: false })).project;
  });

  it('tamu tidak bisa memberi ulasan', async () => {
    const r = await new Client().post('/api/reviews', { json: { projectId: project.id, rating: 5, comment: komentar() } });
    assert.equal(r.status, 401);
  });

  it('ulasan baru menunggu moderasi, lalu tampil setelah disetujui', async () => {
    const { client } = await newUser({ name: 'Pengulas Satu' });
    const text = komentar(RUN);
    const r = await client.post('/api/reviews', { json: { projectId: project.id, rating: 4, comment: text } });
    assert.equal(r.status, 201);
    assert.equal(r.data.status, 'PENDING');

    const guest = new Client();
    assert.ok(!(await guest.get(`/portfolio/${project.slug}`)).text.includes(text), 'belum tampil sebelum disetujui');
    assert.ok((await admin.get('/api/reviews?status=PENDING')).data.some((x) => x.id === r.data.id));

    assert.equal((await admin.patch(`/api/reviews/${r.data.id}`, { json: { status: 'APPROVED' } })).status, 200);
    assert.ok((await guest.get(`/portfolio/${project.slug}`)).text.includes(text));
    const api = await guest.get(`/api/projects/${project.slug}`);
    assert.equal(api.data.reviewCount, 1);
    assert.equal(api.data.avgRating, 4);

    assert.equal((await admin.patch(`/api/reviews/${r.data.id}`, { json: { status: 'REJECTED' } })).status, 200);
    assert.ok(!(await guest.get(`/portfolio/${project.slug}`)).text.includes(text));
  });

  it('satu pengguna hanya satu ulasan per proyek', async () => {
    const { client } = await newUser();
    const body = { projectId: project.id, rating: 5, comment: komentar() };
    assert.equal((await client.post('/api/reviews', { json: body })).status, 201);
    assert.equal((await client.post('/api/reviews', { json: body })).status, 409);
  });

  it('data ulasan tidak sah', async () => {
    const { client } = await newUser();
    for (const body of [
      { projectId: project.id, rating: 0, comment: komentar() },
      { projectId: project.id, rating: 6, comment: komentar() },
      { projectId: project.id, rating: 3.5, comment: komentar() },
      { projectId: project.id, rating: 5, comment: 'pendek' },
      { projectId: NOT_A_UUID, rating: 5, comment: komentar() },
    ]) {
      assert.equal((await client.post('/api/reviews', { json: body })).status, 400, JSON.stringify(body));
    }
    assert.equal((await client.post('/api/reviews', { body: 'x', headers: { 'content-type': 'application/json' } })).status, 400);
  });

  it('proyek yang tidak ada atau masih draf tidak bisa diulas', async () => {
    const { client } = await newUser();
    for (const id of [MISSING_UUID, draf.id]) {
      const r = await client.post('/api/reviews', { json: { projectId: id, rating: 5, comment: komentar() } });
      assert.equal(r.status, 404, id);
    }
  });

  it('hapus: milik sendiri boleh, milik orang lain tidak, admin boleh semua', async () => {
    const a = await newUser();
    const b = await newUser();
    const ra = await a.client.post('/api/reviews', { json: { projectId: project.id, rating: 5, comment: komentar() } });
    const rb = await b.client.post('/api/reviews', { json: { projectId: project.id, rating: 3, comment: komentar() } });

    assert.equal((await b.client.delete(`/api/reviews/${ra.data.id}`)).status, 403);
    assert.equal((await a.client.delete(`/api/reviews/${ra.data.id}`)).status, 200);
    assert.equal((await admin.delete(`/api/reviews/${rb.data.id}`)).status, 200);
    assert.equal((await a.client.delete(`/api/reviews/${ra.data.id}`)).status, 404);
    assert.equal((await a.client.delete(`/api/reviews/${NOT_A_UUID}`)).status, 404);
  });

  it('moderasi: status tidak sah dan ulasan tidak ada', async () => {
    assert.equal((await admin.get('/api/reviews?status=BOHONG')).status, 400);
    assert.equal((await admin.patch(`/api/reviews/${MISSING_UUID}`, { json: { status: 'APPROVED' } })).status, 404);
    assert.equal((await admin.patch(`/api/reviews/${NOT_A_UUID}`, { json: { status: 'APPROVED' } })).status, 404);
  });

  it('daftar ulasan untuk admin dibatasi per halaman', async () => {
    const r = await admin.get('/api/reviews?limit=2');
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.data) && r.data.length <= 2);
    const total = Number(r.headers.get('x-total-count'));
    assert.ok(Number.isInteger(total) && total >= r.data.length);
    assert.ok((await admin.get('/api/reviews?limit=1000')).data.length <= 200);
    assert.ok((await admin.get('/api/reviews')).data.length <= 50);

    const page2 = await admin.get('/api/reviews?limit=1&page=2');
    if (total >= 2) assert.notEqual(page2.data[0]?.id, r.data[0]?.id);
  });

  it('halaman moderasi: nomor halaman aneh atau melewati akhir tidak error', async () => {
    assert.equal((await admin.get('/admin/ulasan?status=ALL&hal=abc')).status, 200);
    const far = await admin.get('/admin/ulasan?status=ALL&hal=99999');
    assert.equal(far.status, 302);
    assert.match(far.location, /^\/admin\/ulasan\?status=ALL/);
    assert.equal((await admin.get(far.location)).status, 200);
  });

  it('ulasan pengguna yang dibekukan tersembunyi dari pengunjung', async () => {
    const u = await newUser();
    const text = komentar(`dibekukan ${RUN}`);
    const r = await u.client.post('/api/reviews', { json: { projectId: project.id, rating: 5, comment: text } });
    await admin.patch(`/api/reviews/${r.data.id}`, { json: { status: 'APPROVED' } });
    await admin.patch(`/api/users/${u.id}`, { json: { isBanned: true } });
    assert.ok(!(await new Client().get(`/portfolio/${project.slug}`)).text.includes(text));
  });

  it('halaman aktivitas menampilkan ulasan milik sendiri saja', async () => {
    const a = await newUser();
    const b = await newUser();
    const mine = komentar(`milik a ${RUN}`);
    const theirs = komentar(`milik b ${RUN}`);
    await a.client.post('/api/reviews', { json: { projectId: project.id, rating: 5, comment: mine } });
    await b.client.post('/api/reviews', { json: { projectId: project.id, rating: 5, comment: theirs } });
    const page = await a.client.get('/aktivitas');
    assert.equal(page.status, 200);
    assert.ok(page.text.includes(mine));
    assert.ok(!page.text.includes(theirs));
  });
});

describe('pesan kontak', { skip }, () => {
  const pesan = (subject) => ({
    name: 'Pengguna Uji',
    email: 'pengirim@example.test',
    phone: '0000 0000 00',
    subject,
    message: 'Saya ingin berkonsultasi tentang rancangan rumah.',
  });

  it('tamu tidak bisa mengirim pesan', async () => {
    assert.equal((await new Client().post('/api/contact', { json: pesan('Halo') })).status, 401);
  });

  // Notifikasi email ke admin tidak diuji (keputusan pemilik): yang diuji hanya pesannya tersimpan.
  it('pesan tersimpan dan muncul di aktivitas pengirim', async () => {
    const { client, id } = await newUser();
    const subject = `Konsultasi ${RUN}`;
    const r = await client.post('/api/contact', { json: pesan(subject) });
    assert.equal(r.status, 201);
    assert.equal((await prisma.contactMessage.findUniqueOrThrow({ where: { id: r.data.id } })).authorId, id);
    assert.ok((await client.get('/aktivitas?tab=pesan')).text.includes(subject));
  });

  it('data pesan tidak sah', async () => {
    const { client } = await newUser();
    for (const body of [
      { ...pesan('Halo'), email: 'bukan-email' },
      { ...pesan('Halo'), phone: '12' },
      { ...pesan('Halo'), phone: 'nomor saya' },
      { ...pesan('Halo'), message: 'pendek' },
      { ...pesan('ab') },
    ]) {
      assert.equal((await client.post('/api/contact', { json: body })).status, 400, JSON.stringify(body));
    }
  });

  it('admin menandai dibaca dan belum dibaca', async () => {
    const admin = (await newUser({ admin: true, tag: 'admin' })).client;
    const { client } = await newUser();
    const r = await client.post('/api/contact', { json: pesan(`Tandai ${RUN}`) });
    assert.equal((await admin.patch(`/api/contact/${r.data.id}`)).data.isRead, true);
    assert.equal((await admin.patch(`/api/contact/${r.data.id}`, { json: { isRead: false } })).data.isRead, false);
    assert.equal((await admin.patch(`/api/contact/${MISSING_UUID}`, { json: {} })).status, 404);
    assert.equal((await admin.patch(`/api/contact/${NOT_A_UUID}`, { json: {} })).status, 404);
    assert.ok((await admin.get('/admin/pesan')).text.includes(`Tandai ${RUN}`));
  });

  it('akun yang dibekukan ditolak API', async () => {
    const u = await newUser();
    await prisma.profile.update({ where: { id: u.id }, data: { isBanned: true } });
    assert.equal((await u.client.post('/api/contact', { json: pesan('Halo dunia') })).status, 403);
  });
});
