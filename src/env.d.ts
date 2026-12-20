/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly DATABASE_URL: string;
  /** Hanya untuk pengujian: email ditulis ke folder ini, tidak dicetak ke terminal. */
  readonly MAIL_OUTBOX_DIR?: string;
  /** Penyimpanan gambar (MinIO/S3). Bawaan: MinIO lokal dari docker-compose.yml. */
  readonly MINIO_ENDPOINT?: string;
  readonly MINIO_PORT?: string;
  readonly MINIO_USE_SSL?: string;
  readonly MINIO_ACCESS_KEY?: string;
  readonly MINIO_SECRET_KEY?: string;
  readonly MINIO_BUCKET?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare namespace App {
  interface Locals {
    userId: string | null;
    role: 'ADMIN' | 'USER' | null;
    fullName: string | null;
    email: string | null;
    isBanned: boolean;
  }
}
