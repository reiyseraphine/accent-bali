import type { APIRoute } from 'astro';
import { destroySession } from '../lib/session';

export const prerender = false;

/** Keluar: hapus sesi di database dan cookie di browser, lalu kembali ke beranda. */
const keluar: APIRoute = async ({ cookies, redirect }) => {
  await destroySession(cookies);
  return redirect('/');
};

export const POST = keluar;
export const GET = keluar;
