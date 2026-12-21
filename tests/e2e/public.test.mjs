// Halaman publik dan API baca: yang terlihat tamu, penyaring, halaman, dan alamat aneh.
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Client, E2E, RUN, prisma, seedProject } from '../helpers.mjs';

const skip = !E2E && 'jalankan lewat npm test';
after(() => prisma?.$disconnect());

describe('halaman publik', { skip }, () => {
  let terbit;
  let draf;
  before(async () => {
    terbit = await seedProject({ published: true, title: `Villa Terbit ${RUN}` });
    draf = await seedProject({ published: false, title: `Villa Draf ${RUN}` });
  });

  it('semua halaman publik terbuka untuk tamu', async () => {
    const guest = new Client();
    for (const path of ['/', '/portfolio', '/about', '/contact', '/masuk', '/daftar', '/lupa-password']) {
      const r = await guest.get(path);
      assert.equal(r.status, 200, path);
    }
  });

  it('halaman khusus pengguna mengarahkan tamu ke halaman masuk', async () => {
    const guest = new Client();
    for (const path of ['/profil', '/aktivitas', '/admin', '/admin/proyek', '/admin/pengguna']) {
      const r = await guest.get(path);
      assert.equal(r.status, 302, path);
      assert.match(r.location, /^\/masuk/, path);
    }
  });

  it('proyek draf tidak terlihat di daftar, detail, maupun API', async () => {
    const guest = new Client();
    const list = await guest.get(`/portfolio?q=${encodeURIComponent(RUN)}`);
    assert.ok(list.text.includes(terbit.project.title));
    assert.ok(!list.text.includes(draf.project.title));

    const detail = await guest.get(`/portfolio/${draf.project.slug}`);
    assert.equal(detail.status, 302);
    assert.equal(detail.location, '/portfolio');
    assert.equal((await guest.get(`/portfolio/${terbit.project.slug}`)).status, 200);

    const api = await guest.get(`/api/projects?q=${encodeURIComponent(RUN)}`);
    assert.equal(api.status, 200);
    assert.deepEqual(api.data.items.map((p) => p.id), [terbit.project.id]);
    assert.equal((await guest.get(`/api/projects/${draf.project.slug}`)).status, 404);
    assert.equal((await guest.get(`/api/projects/${terbit.project.slug}`)).status, 200);
  });

  it('tamu tidak bisa melihat draf lewat ?all=true', async () => {
    const r = await new Client().get(`/api/projects?all=true&q=${encodeURIComponent(RUN)}`);
    assert.ok(r.data.items.every((p) => p.isPublished));
  });

  it('penyaring kategori bekerja di halaman dan API', async () => {
    const guest = new Client();
    const api = await guest.get(`/api/projects?category=${terbit.category.slug}`);
    assert.deepEqual(api.data.items.map((p) => p.id), [terbit.project.id]);
    const page = await guest.get(`/portfolio?kategori=${terbit.category.slug}`);
    assert.ok(page.text.includes(terbit.project.title));
  });

  it('nomor halaman dan batas yang aneh tidak membuat error', async () => {
    const guest = new Client();
    for (const hal of ['abc', '2.5', '-3', '0', '99999']) {
      const r = await guest.get(`/portfolio?hal=${hal}`);
      assert.equal(r.status, 200, `hal=${hal}`);
    }
    for (const qs of ['page=abc', 'page=1.5', 'limit=-5', 'limit=2.5', 'limit=0', 'limit=1000']) {
      const r = await guest.get(`/api/projects?${qs}`);
      assert.equal(r.status, 200, qs);
      assert.ok(r.data.items.length <= 50, qs);
      assert.ok(r.data.totalPages >= 0, qs);
      assert.ok(Number.isInteger(r.data.page) && r.data.page >= 1, qs);
    }
  });

  it('pagination API membagi hasil', async () => {
    const r = await new Client().get('/api/projects?limit=1&page=1');
    assert.equal(r.data.items.length, 1);
    assert.equal(r.data.totalPages, r.data.total);
  });

  it('proyek yang tidak ada', async () => {
    const guest = new Client();
    assert.equal((await guest.get('/api/projects/tidak-ada-sama-sekali')).status, 404);
    assert.equal((await guest.get('/portfolio/tidak-ada-sama-sekali')).status, 302);
  });

  it('?dari hanya menerima alamat di situs ini', async () => {
    const r = await new Client().get(`/portfolio/${terbit.project.slug}?dari=${encodeURIComponent('//evil.example')}`);
    assert.equal(r.status, 200);
    assert.ok(!r.text.includes('evil.example'));
  });

  it('endpoint API yang tidak ada → 404 JSON', async () => {
    const r = await new Client().get('/api/tidak-ada');
    assert.equal(r.status, 404);
    assert.ok(r.data?.error);
  });

  it('berkas gambar: nama aneh dan path traversal ditolak', async () => {
    const guest = new Client();
    for (const path of [
      '/uploads/projects/00000000-0000-4000-8000-000000000000.webp',
      '/uploads/..%2F..%2Fpackage.json',
      '/uploads/projects/..%2F..%2F.env',
      '/uploads/projects/gambar.png',
    ]) {
      assert.equal((await guest.get(path)).status, 404, path);
    }
  });
});
