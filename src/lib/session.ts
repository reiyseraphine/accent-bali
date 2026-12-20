import { createHash, randomBytes } from 'node:crypto';
import type { AstroCookies } from 'astro';
import { prisma } from './prisma';

/** Nama cookie sesi. Isinya token acak; database hanya menyimpan hash-nya. */
export const SESSION_COOKIE = 'ab_session';

const SESSION_DAYS = 7;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;
// Sesi diperpanjang otomatis bila sisa umurnya tinggal kurang dari ini.
const RENEW_WHEN_LEFT_MS = SESSION_MS / 2;

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function cookieOptions(expires: Date) {
  return {
    path: '/',
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: import.meta.env.PROD,
    expires,
  };
}

/** Buat sesi baru untuk pengguna dan pasang cookie-nya. */
export async function createSession(cookies: AstroCookies, profileId: string) {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_MS);
  await prisma.session.create({ data: { id: hashToken(token), profileId, expiresAt } });
  cookies.set(SESSION_COOKIE, token, cookieOptions(expiresAt));
}

/**
 * Profil milik token sesi, atau null bila token tidak ada, salah, atau kedaluwarsa.
 * Sesi yang kedaluwarsa langsung dihapus.
 */
export async function profileForToken(token: string | undefined | null) {
  if (!token) return null;
  const id = hashToken(token);
  const session = await prisma.session.findUnique({ where: { id }, include: { profile: true } });
  if (!session) return null;

  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.delete({ where: { id } }).catch(() => {});
    return null;
  }

  if (session.expiresAt.getTime() - Date.now() < RENEW_WHEN_LEFT_MS) {
    await prisma.session.update({
      where: { id },
      data: { expiresAt: new Date(Date.now() + SESSION_MS) },
    });
  }

  return session.profile;
}

/** Baca token sesi dari header Cookie (untuk Hono, yang memakai Request standar). */
export function tokenFromRequest(request: Request): string | null {
  const header = request.headers.get('cookie') ?? '';
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === SESSION_COOKIE) return decodeURIComponent(rest.join('='));
  }
  return null;
}

/** Keluar: hapus sesi ini dari database dan cookie-nya dari browser. */
export async function destroySession(cookies: AstroCookies) {
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (token) await prisma.session.deleteMany({ where: { id: hashToken(token) } });
  cookies.delete(SESSION_COOKIE, { path: '/' });
}

/**
 * Hapus semua sesi milik pengguna, kecuali sesi yang sedang dipakai (bila diberikan).
 * Dipakai setelah kata sandi diganti, supaya perangkat lain harus masuk ulang.
 */
export async function revokeSessions(profileId: string, keepCookies?: AstroCookies) {
  const keepToken = keepCookies?.get(SESSION_COOKIE)?.value;
  await prisma.session.deleteMany({
    where: { profileId, ...(keepToken ? { NOT: { id: hashToken(keepToken) } } : {}) },
  });
}
