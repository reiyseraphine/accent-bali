import type { APIRoute } from 'astro';
import { readStoredImage } from '../../lib/image';

export const prerender = false;

/** Menyajikan gambar proyek yang tersimpan di disk lokal (lihat src/lib/image.ts). */
export const GET: APIRoute = async ({ params }) => {
  const file = await readStoredImage(params.path ?? '');
  if (!file) return new Response('Gambar tidak ditemukan.', { status: 404 });

  return new Response(file, {
    headers: {
      'content-type': 'image/webp',
      // Nama berkas berupa UUID dan tidak pernah ditimpa, jadi aman di-cache lama.
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
    },
  });
};
