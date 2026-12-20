import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkPassword,
  dummyPasswordHash,
  hashPassword,
  isValidEmail,
  normalizeEmail,
  passwordProblems,
  safeRedirectPath,
  verifyPassword,
} from '../../src/lib/auth.ts';

describe('syarat kata sandi', () => {
  it('kata sandi yang memenuhi tiga syarat lolos', () => {
    assert.deepEqual(passwordProblems('RahasiaUji1'), []);
  });

  it('melaporkan setiap syarat yang belum terpenuhi', () => {
    assert.deepEqual(passwordProblems(''), [
      'Minimal 8 karakter',
      'Ada huruf besar dan huruf kecil',
      'Ada minimal satu angka',
    ]);
    assert.deepEqual(passwordProblems('abcdefg1'), ['Ada huruf besar dan huruf kecil']);
    assert.deepEqual(passwordProblems('Abcdefgh'), ['Ada minimal satu angka']);
    assert.deepEqual(passwordProblems('Abcde1'), ['Minimal 8 karakter']);
  });

  it('tepat 8 karakter dianggap cukup', () => {
    assert.equal(checkPassword('Abcdefg1').len, true);
    assert.equal(checkPassword('Abcdef1').len, false);
  });
});

describe('email', () => {
  it('menerima alamat yang wajar dan menolak yang rusak', () => {
    assert.equal(isValidEmail('nama@example.test'), true);
    for (const bad of ['', 'nama', 'nama@', '@example.test', 'nama@example', 'na ma@example.test']) {
      assert.equal(isValidEmail(bad), false, bad);
    }
  });

  it('dinormalkan ke huruf kecil tanpa spasi', () => {
    assert.equal(normalizeEmail('  Nama.Uji@Example.TEST '), 'nama.uji@example.test');
  });
});

describe('hash kata sandi (scrypt)', () => {
  it('hash tidak memuat kata sandi asli dan selalu berbeda (salt acak)', async () => {
    const a = await hashPassword('RahasiaUji1');
    const b = await hashPassword('RahasiaUji1');
    assert.match(a, /^scrypt\$16384\$8\$1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    assert.ok(!a.includes('RahasiaUji1'));
    assert.notEqual(a, b);
  });

  it('cocok hanya untuk kata sandi yang benar', async () => {
    const h = await hashPassword('RahasiaUji1');
    assert.equal(await verifyPassword('RahasiaUji1', h), true);
    assert.equal(await verifyPassword('rahasiauji1', h), false);
    assert.equal(await verifyPassword('', h), false);
  });

  it('hash rusak atau format lain ditolak tanpa error', async () => {
    assert.equal(await verifyPassword('apa saja', ''), false);
    assert.equal(await verifyPassword('apa saja', 'bcrypt$xx'), false);
    assert.equal(await verifyPassword('apa saja', 'scrypt$16384$8$1$$'), false);
  });

  it('hash palsu (untuk email tak terdaftar) tidak cocok dengan apa pun', async () => {
    const h = await dummyPasswordHash();
    assert.equal(await verifyPassword('RahasiaUji1', h), false);
  });
});

describe('alamat tujuan setelah masuk (?next=)', () => {
  it('hanya menerima path di situs ini', () => {
    assert.equal(safeRedirectPath('/aktivitas'), '/aktivitas');
    assert.equal(safeRedirectPath('/portfolio/villa?x=1'), '/portfolio/villa?x=1');
  });

  it('menolak alamat ke situs lain (open redirect)', () => {
    for (const bad of ['//evil.example', '/\\evil.example', 'https://evil.example', 'evil', '', null, '/\t/evil.example']) {
      assert.equal(safeRedirectPath(bad), '/', String(bad));
    }
  });
});
