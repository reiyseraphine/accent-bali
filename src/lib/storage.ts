import { Client } from 'minio';

/**
 * Penyimpanan berkas di MinIO (API S3). Dipakai oleh website (src/lib/image.ts) dan oleh
 * seeder (scripts/seed.mjs), jadi konfigurasinya diterima sebagai objek env biasa —
 * tidak bergantung pada `import.meta.env` milik Astro.
 *
 * Nilai bawaan cocok dengan container MinIO di docker-compose.yml (hanya untuk lokal).
 */
type Env = Record<string, string | undefined>;

export function storageConfig(env: Env) {
  return {
    endPoint: env.MINIO_ENDPOINT || 'localhost',
    port: Number(env.MINIO_PORT || 9000),
    useSSL: env.MINIO_USE_SSL === 'true',
    accessKey: env.MINIO_ACCESS_KEY || 'accent',
    secretKey: env.MINIO_SECRET_KEY || 'accent_dev_minio',
    bucket: env.MINIO_BUCKET || 'accent-bali',
  };
}

export type Storage = ReturnType<typeof createStorage>;

export function createStorage(env: Env) {
  const { bucket, ...connection } = storageConfig(env);
  const client = new Client(connection);

  // Bucket dibuat sekali per proses bila belum ada (mis. bucket khusus pengujian).
  let ready: Promise<void> | null = null;
  const ensureBucket = () => {
    ready ??= (async () => {
      if (!(await client.bucketExists(bucket))) await client.makeBucket(bucket);
    })().catch((err) => {
      ready = null;
      throw err;
    });
    return ready;
  };

  return {
    bucket,

    async put(key: string, data: Buffer, contentType: string) {
      await ensureBucket();
      await client.putObject(bucket, key, data, data.length, { 'Content-Type': contentType });
    },

    /** Isi berkas, atau null bila berkas tidak ada. */
    async get(key: string): Promise<Buffer | null> {
      try {
        const stream = await client.getObject(bucket, key);
        const chunks: Buffer[] = [];
        for await (const chunk of stream) chunks.push(chunk as Buffer);
        return Buffer.concat(chunks);
      } catch (err) {
        const code = (err as { code?: string }).code;
        if (code === 'NoSuchKey' || code === 'NotFound' || code === 'NoSuchBucket') return null;
        throw err;
      }
    },

    async remove(key: string) {
      await client.removeObject(bucket, key);
    },
  };
}
