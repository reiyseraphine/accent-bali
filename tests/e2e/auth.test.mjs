// Akun: daftar, verifikasi email, masuk, keluar, lupa & ganti kata sandi, akun dibekukan.
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Client, E2E, PASSWORD, fakeEmail, latestCode, newUser, prisma } from '../helpers.mjs';

const skip = !E2E && 'jalankan lewat npm test';
after(() => prisma?.$disconnect());

describe('daftar dan verifikasi email', { skip }, () => {
  it('akun baru belum aktif sampai kode verifikasi dimasukkan', async () => {
    const email = fakeEmail('daftar');
    const c = new Client();
    const r = await c.post('/daftar', { form: { fullName: 'Pengguna Uji', email, password: PASSWORD, confirm: PASSWORD } });
    assert.equal(r.status, 302);
    assert.match(r.location, /^\/verifikasi\?.*baru=1/);
    assert.equal(c.loggedIn, false);

    const row = await prisma.profile.findUniqueOrThrow({ where: { email } });
    assert.equal(row.emailVerifiedAt, null);
    assert.ok(!row.passwordHash.includes(PASSWORD), 'kata sandi tidak boleh tersimpan apa adanya');

    const login = await c.post('/masuk', { form: { email, password: PASSWORD } });
    assert.equal(login.status, 302);
    assert.match(login.location, /^\/verifikasi\?.*belum=1/);
    assert.equal(c.loggedIn, false);

    const code = await latestCode(email, 'verifikasi');
    const v = await c.post(`/verifikasi?email=${encodeURIComponent(email)}`, { form: { action: 'verifikasi', token: code } });
    assert.equal(v.status, 302);
    assert.equal(v.location, '/');
    assert.equal(c.loggedIn, true);
  });

  it('kode salah, kode bekas, dan kode setelah 5 kali salah ditolak', async () => {
    const email = fakeEmail('kode');
    const c = new Client();
    await c.post('/daftar', { form: { fullName: 'Pengguna Uji', email, password: PASSWORD, confirm: PASSWORD } });
    const code = await latestCode(email, 'verifikasi');
    const wrong = code === '000000' ? '111111' : '000000';
    const url = `/verifikasi?email=${encodeURIComponent(email)}`;

    for (let i = 0; i < 5; i += 1) {
      const r = await c.post(url, { form: { action: 'verifikasi', token: wrong } });
      assert.equal(r.status, 200);
      assert.equal(c.loggedIn, false);
    }
    const locked = await c.post(url, { form: { action: 'verifikasi', token: code } });
    assert.equal(locked.status, 200, 'kode yang benar pun ditolak setelah 5 kali salah');
    assert.equal(c.loggedIn, false);
  });

  it('kirim ulang kode dibatasi satu kali per menit', async () => {
    const email = fakeEmail('jeda');
    const c = new Client();
    await c.post('/daftar', { form: { fullName: 'Pengguna Uji', email, password: PASSWORD, confirm: PASSWORD } });
    const r = await c.post(`/verifikasi?email=${encodeURIComponent(email)}`, { form: { action: 'kirim_ulang' } });
    assert.match(r.text, /Tunggu 1 menit/);
  });

  it('email yang sudah aktif tidak bisa didaftarkan lagi', async () => {
    const { email } = await newUser();
    const r = await new Client().post('/daftar', {
      form: { fullName: 'Orang Lain', email: email.toUpperCase(), password: PASSWORD, confirm: PASSWORD },
    });
    assert.equal(r.status, 200);
    assert.match(r.text, /sudah terdaftar/);
  });

  it('isian yang salah ditolak tanpa mengosongkan isian lain', async () => {
    const email = fakeEmail('isian');
    const r = await new Client().post('/daftar', {
      form: { fullName: 'Pengguna Uji', email, password: 'pendek', confirm: 'lain' },
    });
    assert.equal(r.status, 200);
    assert.match(r.text, /Kata sandi kurang/);
    assert.match(r.text, /belum cocok/);
    assert.ok(r.text.includes(email), 'email yang sudah diketik tetap ada');
    assert.equal(await prisma.profile.count({ where: { email } }), 0);
  });
});

describe('masuk dan keluar', { skip }, () => {
  it('kata sandi salah dan email tak terdaftar mendapat pesan yang sama', async () => {
    const { email } = await newUser();
    const a = await new Client().post('/masuk', { form: { email, password: 'SalahSekali9' } });
    const b = await new Client().post('/masuk', { form: { email: fakeEmail('tidakada'), password: PASSWORD } });
    for (const r of [a, b]) {
      assert.equal(r.status, 200);
      assert.match(r.text, /Email atau kata sandi salah/);
    }
    assert.ok(a.text.includes(email), 'email tetap terisi setelah gagal');
  });

  it('email tidak peka huruf besar/kecil dan ?next dihormati', async () => {
    const { email } = await newUser();
    const c = new Client();
    const r = await c.post('/masuk?next=/aktivitas', { form: { email: email.toUpperCase(), password: PASSWORD } });
    assert.equal(r.status, 302);
    assert.equal(r.location, '/aktivitas');
  });

  it('?next tidak bisa membawa pengguna ke situs lain', async () => {
    const { email } = await newUser();
    for (const next of ['//evil.example', '/\\evil.example', 'https://evil.example']) {
      const r = await new Client().post(`/masuk?next=${encodeURIComponent(next)}`, { form: { email, password: PASSWORD } });
      assert.equal(r.status, 302);
      assert.equal(r.location, '/', `next=${next}`);
    }
  });

  it('keluar menghapus sesi di browser dan di database', async () => {
    const { client, id } = await newUser();
    assert.equal(await prisma.session.count({ where: { profileId: id } }), 1);
    const r = await client.get('/keluar');
    assert.equal(r.status, 302);
    assert.equal(client.loggedIn, false);
    assert.equal(await prisma.session.count({ where: { profileId: id } }), 0);
    const p = await client.get('/profil');
    assert.equal(p.status, 302);
    assert.match(p.location, /^\/masuk/);
  });

  it('token sesi palsu diperlakukan sebagai tamu', async () => {
    const c = new Client();
    c.cookies.set('ab_session', 'token-palsu');
    const r = await c.get('/profil');
    assert.equal(r.status, 302);
    assert.match(r.location, /^\/masuk/);
  });

  it('sesi kedaluwarsa tidak berlaku lagi', async () => {
    const { client, id } = await newUser();
    await prisma.session.updateMany({ where: { profileId: id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const r = await client.get('/profil');
    assert.equal(r.status, 302);
    assert.equal(await prisma.session.count({ where: { profileId: id } }), 0);
  });
});

describe('kunci sementara setelah salah kata sandi berulang kali', { skip }, () => {
  const salah = (c, email) => c.post('/masuk', { form: { email, password: 'SalahSekali9' } });

  it('5 kali salah → kata sandi yang benar pun ditolak sementara', async () => {
    const { email } = await newUser();
    const c = new Client();
    for (let i = 0; i < 4; i += 1) assert.match((await salah(c, email)).text, /Email atau kata sandi salah/);
    assert.match((await salah(c, email)).text, /Terlalu banyak percobaan masuk/);

    const benar = await c.post('/masuk', { form: { email, password: PASSWORD } });
    assert.equal(benar.status, 200);
    assert.match(benar.text, /Coba lagi dalam 15 menit/);
    assert.equal(c.loggedIn, false);
  });

  it('kunci berlaku per email: akun lain tetap bisa masuk', async () => {
    const a = await newUser();
    const b = await newUser();
    for (let i = 0; i < 5; i += 1) await salah(new Client(), a.email);
    const r = await new Client().post('/masuk', { form: { email: b.email, password: PASSWORD } });
    assert.equal(r.status, 302);
  });

  it('email tak terdaftar dikunci dengan cara yang sama (tidak membocorkan email)', async () => {
    const email = fakeEmail('tidakada');
    for (let i = 0; i < 4; i += 1) await salah(new Client(), email);
    assert.match((await salah(new Client(), email)).text, /Terlalu banyak percobaan masuk/);
  });

  it('huruf besar/kecil email tidak bisa dipakai untuk mengakali kunci', async () => {
    const { email } = await newUser();
    for (let i = 0; i < 5; i += 1) await salah(new Client(), i % 2 ? email.toUpperCase() : email);
    const r = await new Client().post('/masuk', { form: { email: email.toUpperCase(), password: PASSWORD } });
    assert.match(r.text, /Terlalu banyak percobaan masuk/);
  });

  it('atur ulang kata sandi lewat email membuka kunci', async () => {
    const { email } = await newUser();
    for (let i = 0; i < 5; i += 1) await salah(new Client(), email);
    const c = new Client();
    await c.post('/lupa-password', { form: { action: 'kirim', email } });
    const code = await latestCode(email, 'atur ulang');
    const baru = 'KataBaru22';
    await c.post('/lupa-password', { form: { action: 'reset', email, token: code, newPassword: baru, confirmPassword: baru } });
    const r = await new Client().post('/masuk', { form: { email, password: baru } });
    assert.equal(r.status, 302);
  });
});

describe('lupa kata sandi', { skip }, () => {
  it('kode dari email mengganti kata sandi dan menutup semua sesi lama', async () => {
    const { client: lama, email } = await newUser();
    const c = new Client();
    const r1 = await c.post('/lupa-password', { form: { action: 'kirim', email } });
    assert.equal(r1.status, 200);
    assert.match(r1.text, /name="token"/);
    const code = await latestCode(email, 'atur ulang');

    const baru = 'KataBaru22';
    const r2 = await c.post('/lupa-password', {
      form: { action: 'reset', email, token: code, newPassword: baru, confirmPassword: baru },
    });
    assert.equal(r2.status, 302);
    assert.equal(r2.location, '/masuk?ok=reset');

    assert.equal((await lama.get('/profil')).status, 302, 'sesi lama sudah tidak berlaku');
    assert.match((await new Client().post('/masuk', { form: { email, password: PASSWORD } })).text, /Email atau kata sandi salah/);
    assert.equal((await new Client().post('/masuk', { form: { email, password: baru } })).status, 302);
  });

  it('kode salah mempertahankan kata sandi baru yang sudah diketik', async () => {
    const { email } = await newUser();
    const c = new Client();
    await c.post('/lupa-password', { form: { action: 'kirim', email } });
    const r = await c.post('/lupa-password', {
      form: { action: 'reset', email, token: '000000', newPassword: 'KataBaru22', confirmPassword: 'KataBaru22' },
    });
    assert.equal(r.status, 200);
    assert.match(r.text, /value="KataBaru22"/);
  });

  it('email tak terdaftar ditolak', async () => {
    const r = await new Client().post('/lupa-password', { form: { action: 'kirim', email: fakeEmail('hilang') } });
    assert.equal(r.status, 200);
    assert.match(r.text, /tidak terdaftar/);
  });
});

describe('profil', { skip }, () => {
  it('ganti nama', async () => {
    const { client, id } = await newUser();
    const r = await client.post('/profil', { form: { action: 'profil', fullName: 'Nama Baru Uji' } });
    assert.equal(r.status, 302);
    assert.equal((await prisma.profile.findUniqueOrThrow({ where: { id } })).fullName, 'Nama Baru Uji');
  });

  it('ganti kata sandi dengan kode: perangkat lain keluar, perangkat ini tetap masuk', async () => {
    const { client, email } = await newUser();
    const lain = new Client();
    await lain.post('/masuk', { form: { email, password: PASSWORD } });

    await client.post('/profil', { form: { action: 'kirim_otp' } });
    const code = await latestCode(email, 'atur ulang');
    const r = await client.post('/profil', {
      form: { action: 'ganti_password', token: code, newPassword: 'KataBaru22', confirmPassword: 'KataBaru22' },
    });
    assert.equal(r.status, 302);
    assert.equal(r.location, '/profil?ok=2');
    assert.equal((await client.get('/profil')).status, 200);
    assert.equal((await lain.get('/profil')).status, 302);
  });
});

describe('akun dibekukan', { skip }, () => {
  it('tidak bisa masuk dan sesi yang sedang berjalan dialihkan', async () => {
    const { client, email, id } = await newUser();
    await prisma.profile.update({ where: { id }, data: { isBanned: true, bannedAt: new Date() } });

    const r = await client.get('/');
    assert.equal(r.status, 302);
    assert.equal(r.location, '/akun-dibekukan');
    assert.equal((await client.get('/akun-dibekukan')).status, 200);

    const login = await new Client().post('/masuk', { form: { email, password: PASSWORD } });
    assert.equal(login.status, 302);
    assert.equal(login.location, '/akun-dibekukan');
  });
});
