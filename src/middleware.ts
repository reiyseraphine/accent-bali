import { defineMiddleware } from 'astro:middleware';
import { supabaseServer } from './lib/supabase';
import { ensureProfile } from './lib/auth';

/** Halaman yang tetap boleh dibuka meski akun sedang dibekukan. */
const ALLOWED_WHEN_BANNED = ['/akun-dibekukan', '/keluar'];

/**
 * Menyisipkan data pengguna ke Astro.locals di setiap request, memastikan
 * profilnya ada, lalu menjaga akses halaman:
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

  // Berkas statis dan endpoint API tidak perlu pemeriksaan sesi di sini.
  if (path.startsWith('/api/') || path.startsWith('/_')) return next();

  const supabase = supabaseServer(context.cookies);
  const { data } = await supabase.auth.getUser();

  if (data.user) {
    const profile = await ensureProfile(data.user);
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
