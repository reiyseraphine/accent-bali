// Alat bantu end-to-end: klien HTTP dengan cookie, pembaca kode OTP, dan pembuat akun uji.
// Semua data uji palsu (domain example.test) dan hanya masuk ke database uji.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import pkg from '@prisma/client';

const { PrismaClient } = pkg;

export const BASE = process.env.BASE_URL;
// Server uji menulis email ke folder ini alih-alih mengirimnya lewat Resend (lihat src/lib/mailer.ts).
export const OUTBOX = process.env.MAIL_OUTBOX_DIR;
// Setiap berkas uji berjalan di prosesnya sendiri: pid membuat penanda unik antarberkas.
export const RUN = `${process.env.RUN_ID ?? Date.now().toString(36)}${process.pid.toString(36)}`;
export const E2E = Boolean(BASE);

if (E2E && !/_test(\?|$)/.test(new URL(process.env.DATABASE_URL ?? 'postgresql://x/none').pathname + '?')) {
  throw new Error('Pengujian end-to-end hanya boleh memakai database *_test. Jalankan lewat: npm test');
}

export const prisma = E2E ? new PrismaClient() : null;

let counter = 0;
/** Alamat email uji yang unik untuk setiap pemanggilan. */
export function fakeEmail(tag = 'uji') {
  counter += 1;
  return `${tag}-${RUN}-${counter}@example.test`;
}

export const PASSWORD = 'RahasiaUji1';

/** Klien HTTP sederhana yang menyimpan cookie seperti browser. */
export class Client {
  cookies = new Map();

  header() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  }

  absorb(res) {
    for (const sc of res.headers.getSetCookie()) {
      const [pair, ...attrs] = sc.split(';');
      const eq = pair.indexOf('=');
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1);
      const expired = attrs.some((a) => /max-age=0|expires=thu, 01 jan 1970/i.test(a.trim()));
      if (expired || value === '') this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }

  get loggedIn() {
    return this.cookies.has('ab_session');
  }

  async request(method, path, { form, json, body, headers = {} } = {}) {
    const h = { cookie: this.header(), origin: BASE, ...headers };
    let payload = body;
    if (form) {
      payload = new URLSearchParams(form);
      h['content-type'] = 'application/x-www-form-urlencoded';
    }
    if (json !== undefined) {
      payload = JSON.stringify(json);
      h['content-type'] = 'application/json';
    }
    const res = await fetch(BASE + path, { method, headers: h, body: payload, redirect: 'manual' });
    this.absorb(res);
    const text = await res.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      /* bukan JSON: halaman HTML */
    }
    return { status: res.status, location: res.headers.get('location') ?? '', text, data, headers: res.headers };
  }

  get(path) { return this.request('GET', path); }
  post(path, opts) { return this.request('POST', path, opts); }
  put(path, opts) { return this.request('PUT', path, opts); }
  patch(path, opts) { return this.request('PATCH', path, opts); }
  delete(path, opts) { return this.request('DELETE', path, opts); }
}

/**
 * Email terbaru di folder outbox untuk alamat `to` (opsional: subjek mengandung `subject`).
 * Hanya dipakai untuk mengambil kode OTP; isi dan pengiriman email tidak diuji.
 */
async function latestOutboxMail(to, subject) {
  assert.ok(OUTBOX, 'MAIL_OUTBOX_DIR kosong — jalankan lewat: npm test');
  const names = (await readdir(OUTBOX)).filter((n) => n.endsWith('.json')).sort().reverse();
  for (const name of names) {
    const mail = JSON.parse(await readFile(path.join(OUTBOX, name), 'utf8'));
    const recipients = [mail.to].flat();
    if (recipients.includes(to) && (!subject || mail.subject.includes(subject))) return mail;
  }
  return null;
}

/** Kode OTP 6 digit dari email terbaru untuk `to`. */
export async function latestCode(to, subject) {
  const mail = await latestOutboxMail(to, subject);
  assert.ok(mail, `tidak ada email untuk ${to}`);
  const m = mail.html.match(/<strong>(\d{6})<\/strong>/);
  assert.ok(m, 'email tidak berisi kode 6 digit');
  return m[1];
}

/** Daftar + verifikasi akun baru lewat halaman website. Mengembalikan klien yang sudah masuk. */
export async function newUser({ name = 'Pengguna Uji', admin = false, tag = 'uji' } = {}) {
  const email = fakeEmail(tag);
  const client = new Client();
  const r = await client.post('/daftar', { form: { fullName: name, email, password: PASSWORD, confirm: PASSWORD } });
  assert.equal(r.status, 302, `daftar gagal: ${r.status}`);
  const code = await latestCode(email, 'verifikasi');
  const v = await client.post(`/verifikasi?email=${encodeURIComponent(email)}`, { form: { action: 'verifikasi', token: code } });
  assert.equal(v.status, 302, `verifikasi gagal: ${v.status}`);
  const profile = await prisma.profile.findUniqueOrThrow({ where: { email } });
  if (admin) await prisma.profile.update({ where: { id: profile.id }, data: { role: 'ADMIN' } });
  return { client, email, id: profile.id, name };
}

/** Kategori + proyek siap pakai, dibuat langsung di database uji. */
export async function seedProject({ published = true, title } = {}) {
  const tag = `${RUN}-${(counter += 1)}`;
  const category = await prisma.category.create({ data: { name: `Kategori ${tag}`, slug: `kategori-${tag}` } });
  const project = await prisma.project.create({
    data: {
      title: title ?? `Proyek Uji ${tag}`,
      slug: `proyek-uji-${tag}`,
      summary: 'Ringkasan proyek untuk pengujian otomatis.',
      location: 'Denpasar',
      year: 2024,
      isPublished: published,
      categoryId: category.id,
    },
  });
  return { category, project };
}

/** PNG 2x2 yang sah, untuk uji unggah gambar. */
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVQI12P8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==',
  'base64',
);

export function imageForm(files) {
  const fd = new FormData();
  for (const f of files) fd.append('images', new Blob([f.data], { type: f.type }), f.name);
  return fd;
}

export const NOT_A_UUID = 'bukan-uuid';
export const MISSING_UUID = '00000000-0000-4000-8000-000000000000';
