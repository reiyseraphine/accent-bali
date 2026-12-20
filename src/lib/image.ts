import sharp from 'sharp';
import { supabaseAdmin, BUCKET } from './supabase';

/**
 * Optimasi gambar dengan Sharp lalu unggah ke Supabase Storage.
 * Gambar dikonversi ke WebP agar ukuran kecil dan loading cepat.
 */
export async function uploadOptimizedImage(
  file: File,
  folder = 'projects',
): Promise<string> {
  // Sharp menerima Uint8Array langsung; tidak perlu Buffer milik Node.
  const input = new Uint8Array(await file.arrayBuffer());

  const optimized = await sharp(input)
    .rotate() // hormati orientasi EXIF
    .resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();

  const path = `${folder}/${crypto.randomUUID()}.webp`;

  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(path, optimized, { contentType: 'image/webp', upsert: false });

  if (error) throw new Error(`Gagal mengunggah gambar: ${error.message}`);

  const { data } = supabaseAdmin.storage.from(BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

/** Hapus gambar dari Storage berdasarkan URL publiknya. */
export async function deleteImage(publicUrl: string) {
  const marker = `/${BUCKET}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return;
  const path = publicUrl.slice(idx + marker.length);
  await supabaseAdmin.storage.from(BUCKET).remove([path]);
}
