import { defineMiddleware } from 'astro:middleware';
import { profileForToken, SESSION_COOKIE } from './lib/session';

/** Halaman yang tetap boleh dibuka meski akun sedang dibekukan. */
const ALLOWED_WHEN_BANNED = ['/akun-dibekukan', '/keluar'];

/**
 * Menyisipkan data pengguna dari cookie sesi ke Astro.locals di setiap request,
 * lalu menjaga akses halaman:
 *   - /admin hanya untuk administrator
 *   - halaman khusus pengguna tidak dibuka administrator
 *   - akun yang dibekukan diarahkan ke halaman pemberitahuan
 */
export const onRequest = defineMiddleware(async (context, next) => {
  const path = context.url.pathname;

  context.locals.userId = null;
  context.locals.role = null;
  context.locals.fullName = null;
  context.locals.email = null;
  context.locals.isBanned = false;

  // Berkas statis, gambar unggahan, dan endpoint API tidak perlu pemeriksaan sesi di sini
  // (API memeriksa sesinya sendiri di src/api/index.ts).
  if (path.startsWith('/api/') || path.startsWith('/_') || path.startsWith('/uploads/')) return next();

  const profile = await profileForToken(context.cookies.get(SESSION_COOKIE)?.value);

  if (profile) {
    context.locals.userId = profile.id;
    context.locals.role = profile.role;
    context.locals.fullName = profile.fullName;
    context.locals.email = profile.email;
    context.locals.isBanned = profile.isBanned;
  }

  if (context.locals.isBanned && !ALLOWED_WHEN_BANNED.includes(path)) {
    return context.redirect('/akun-dibekukan');
  }

  if (path.startsWith('/admin') && context.locals.role !== 'ADMIN') {
    return context.redirect('/masuk?next=' + encodeURIComponent(path));
  }

  // Administrator memakai dashboard, bukan halaman akun pengguna biasa.
  if (context.locals.role === 'ADMIN' && (path === '/profil' || path === '/aktivitas')) {
    return context.redirect('/admin');
  }

  return next();
});
