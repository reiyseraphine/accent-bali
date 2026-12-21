import sharp from 'sharp';
import { createStorage } from './storage';

/**
 * Gambar proyek disimpan di MinIO (lihat src/lib/storage.ts) dengan kunci
 * `<folder>/<uuid>.webp`, dan disajikan oleh src/pages/uploads/[...path].ts di alamat
 * /uploads/<folder>/<uuid>.webp — jadi browser tidak pernah berbicara langsung dengan MinIO.
 */
const storage = createStorage(import.meta.env);
const PUBLIC_PREFIX = '/uploads/';

// Hanya bentuk nama berkas yang dibuat sistem sendiri yang diterima — mencegah path traversal.
const STORED_KEY = /^[a-z0-9-]+\/[0-9a-f-]{36}\.webp$/;

/**
 * Optimasi gambar dengan Sharp lalu simpan ke MinIO.
 * Gambar dikonversi ke WebP agar ukuran kecil dan loading cepat.
 */
export async function uploadOptimizedImage(file: File, folder = 'projects'): Promise<string> {
  // Sharp menerima Uint8Array langsung; tidak perlu Buffer milik Node.
  const input = new Uint8Array(await file.arrayBuffer());

  const optimized = await sharp(input)
    .rotate() // hormati orientasi EXIF
    .resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();

  const key = `${folder}/${crypto.randomUUID()}.webp`;
  if (!STORED_KEY.test(key)) throw new Error('Nama folder gambar tidak valid.');

  try {
    await storage.put(key, optimized, 'image/webp');
  } catch (err) {
    throw new Error(`Gagal menyimpan gambar: ${err instanceof Error ? err.message : String(err)}`);
  }
  return PUBLIC_PREFIX + key;
}

/** Hapus gambar dari MinIO berdasarkan URL publiknya. Berkas yang sudah tidak ada diabaikan. */
export async function deleteImage(publicUrl: string) {
  const key = publicUrl.startsWith(PUBLIC_PREFIX) ? publicUrl.slice(PUBLIC_PREFIX.length) : '';
  if (!STORED_KEY.test(key)) return;
  await storage.remove(key);
}

/** Baca berkas gambar untuk disajikan; null bila nama tidak valid atau berkas tidak ada. */
export async function readStoredImage(key: string): Promise<ArrayBuffer | null> {
  if (!STORED_KEY.test(key)) return null;
  const data = await storage.get(key);
  if (!data) return null;
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
}
