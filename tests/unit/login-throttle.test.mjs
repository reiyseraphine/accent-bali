import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { LoginThrottle } from '../../src/lib/login-throttle.ts';

const MENIT = 60 * 1000;

function setup() {
  let now = 1_000_000;
  const t = new LoginThrottle({ maxFailures: 5, windowMs: 15 * MENIT, lockMs: 15 * MENIT, now: () => now });
  return { t, maju: (ms) => { now += ms; } };
}

describe('pembatas percobaan masuk', () => {
  it('belum terkunci sebelum 5 kali gagal', () => {
    const { t } = setup();
    for (let i = 0; i < 4; i += 1) t.recordFailure('a@example.test');
    assert.equal(t.lockedFor('a@example.test'), 0);
  });

  it('terkunci 15 menit setelah 5 kali gagal', () => {
    const { t, maju } = setup();
    for (let i = 0; i < 5; i += 1) t.recordFailure('a@example.test');
    assert.equal(t.lockedFor('a@example.test'), 15 * MENIT);
    maju(10 * MENIT);
    assert.equal(t.lockedFor('a@example.test'), 5 * MENIT);
    maju(5 * MENIT);
    assert.equal(t.lockedFor('a@example.test'), 0, 'terbuka lagi setelah waktunya habis');
  });

  it('setelah kunci habis, hitungan mulai dari nol', () => {
    const { t, maju } = setup();
    for (let i = 0; i < 5; i += 1) t.recordFailure('a@example.test');
    maju(15 * MENIT);
    t.recordFailure('a@example.test');
    assert.equal(t.lockedFor('a@example.test'), 0);
  });

  it('kegagalan yang lebih lama dari 15 menit tidak dihitung', () => {
    const { t, maju } = setup();
    for (let i = 0; i < 4; i += 1) t.recordFailure('a@example.test');
    maju(16 * MENIT);
    t.recordFailure('a@example.test');
    assert.equal(t.lockedFor('a@example.test'), 0);
  });

  it('berhasil masuk menghapus hitungan', () => {
    const { t } = setup();
    for (let i = 0; i < 4; i += 1) t.recordFailure('a@example.test');
    t.reset('a@example.test');
    t.recordFailure('a@example.test');
    assert.equal(t.lockedFor('a@example.test'), 0);
  });

  it('setiap email dihitung terpisah', () => {
    const { t } = setup();
    for (let i = 0; i < 5; i += 1) t.recordFailure('a@example.test');
    assert.ok(t.lockedFor('a@example.test') > 0);
    assert.equal(t.lockedFor('b@example.test'), 0);
  });

  it('isi yang kedaluwarsa dibersihkan sehingga memori tidak tumbuh terus', () => {
    const { t, maju } = setup();
    for (let i = 0; i < 100; i += 1) t.recordFailure(`u${i}@example.test`);
    maju(31 * MENIT);
    t.recordFailure('baru@example.test');
    assert.equal(t.size, 1);
  });
});
