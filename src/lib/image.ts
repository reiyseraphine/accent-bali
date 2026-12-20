import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

/**
 * Gambar disimpan di disk lokal (folder UPLOAD_DIR, bawaan ./uploads) dan disajikan oleh
 * src/pages/uploads/[...path].ts di alamat /uploads/<folder>/<id>.webp.
 */
const UPLOAD_ROOT = path.resolve(import.meta.env.UPLOAD_DIR || 'uploads');
const PUBLIC_PREFIX = '/uploads/';

// Hanya bentuk nama berkas yang dibuat sistem sendiri yang diterima — mencegah path traversal.
const STORED_PATH = /^[a-z0-9-]+\/[0-9a-f-]{36}\.webp$/;

/**
 * Optimasi gambar dengan Sharp lalu simpan ke disk.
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

  const relative = `${folder}/${crypto.randomUUID()}.webp`;
  if (!STORED_PATH.test(relative)) throw new Error('Nama folder gambar tidak valid.');

  try {
    await mkdir(path.join(UPLOAD_ROOT, folder), { recursive: true });
    await writeFile(path.join(UPLOAD_ROOT, relative), optimized);
  } catch (err) {
    throw new Error(`Gagal menyimpan gambar: ${err instanceof Error ? err.message : String(err)}`);
  }
  return PUBLIC_PREFIX + relative;
}

/** Hapus gambar dari disk berdasarkan URL publiknya. Berkas yang sudah tidak ada diabaikan. */
export async function deleteImage(publicUrl: string) {
  const relative = publicUrl.startsWith(PUBLIC_PREFIX) ? publicUrl.slice(PUBLIC_PREFIX.length) : '';
  if (!STORED_PATH.test(relative)) return;
  await unlink(path.join(UPLOAD_ROOT, relative)).catch((err: NodeJS.ErrnoException) => {
    if (err.code !== 'ENOENT') throw err;
  });
}

/** Baca berkas gambar untuk disajikan; null bila nama tidak valid atau berkas tidak ada. */
export async function readStoredImage(relative: string): Promise<ArrayBuffer | null> {
  if (!STORED_PATH.test(relative)) return null;
  try {
    const data = await readFile(path.join(UPLOAD_ROOT, relative));
    return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  } catch {
    return null;
  }
}
