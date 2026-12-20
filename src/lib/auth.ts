import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

/**
 * Tiga syarat kata sandi. Dipakai bersama oleh server (validasi) dan browser
 * (daftar centang yang berubah langsung saat pengguna mengetik), supaya
 * aturannya tidak pernah berbeda antara keduanya.
 */
export const PASSWORD_RULES = [
  { key: 'len', label: 'Minimal 8 karakter' },
  { key: 'case', label: 'Ada huruf besar dan huruf kecil' },
  { key: 'num', label: 'Ada minimal satu angka' },
] as const;

export function checkPassword(password: string) {
  return {
    len: password.length >= 8,
    case: /[a-z]/.test(password) && /[A-Z]/.test(password),
    num: /[0-9]/.test(password),
  };
}

/** Daftar syarat yang belum terpenuhi. Array kosong berarti kata sandi lolos. */
export function passwordProblems(password: string): string[] {
  const result = checkPassword(password);
  return PASSWORD_RULES.filter((r) => !result[r.key]).map((r) => r.label);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

/** Email disimpan dan dicari selalu dalam huruf kecil tanpa spasi. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/* ─────────────────────────────  Hash kata sandi  ───────────────────────────── */

// scrypt bawaan Node: lambat secara sengaja agar tebakan kata sandi mahal.
const SCRYPT = { N: 16384, r: 8, p: 1, keyLen: 64, saltLen: 16 } as const;

function scryptAsync(password: string, salt: Buffer, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password, salt, SCRYPT.keyLen, options, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

/** Format tersimpan: scrypt$N$r$p$salt(base64)$hash(base64). */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SCRYPT.saltLen);
  const key = await scryptAsync(password, salt, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, n, r, p, saltB64, keyB64] = stored.split('$');
  if (scheme !== 'scrypt' || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, 'base64');
  const actual = await scryptAsync(password, Buffer.from(saltB64, 'base64'), {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/**
 * Hash palsu untuk email yang tidak terdaftar: verifikasi tetap dijalankan agar
 * lama respons tidak membocorkan apakah sebuah email terdaftar atau tidak.
 */
let dummyHash: Promise<string> | null = null;
export function dummyPasswordHash(): Promise<string> {
  dummyHash ??= hashPassword(randomBytes(16).toString('hex'));
  return dummyHash;
}

/**
 * Alamat tujuan setelah masuk (`?next=`) atau tombol kembali (`?dari=`) hanya boleh berupa path
 * di situs ini. `//situs-lain`, `/\situs-lain` dan alamat lengkap ditolak (open redirect).
 */
export function safeRedirectPath(value: string | null | undefined, fallback = '/'): string {
  if (!value || !value.startsWith('/')) return fallback;
  // Browser mengabaikan tab/baris baru dan menganggap "\" sama dengan "/".
  const cleaned = value.replace(/[\t\n\r]/g, '');
  if (cleaned.startsWith('//') || cleaned.startsWith('/\\')) return fallback;
  return value;
}
