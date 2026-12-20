/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly DATABASE_URL: string;
  /** SMTP untuk email OTP dan notifikasi. Bawaan: Mailpit lokal (localhost:1025). */
  readonly SMTP_HOST?: string;
  readonly SMTP_PORT?: string;
  readonly SMTP_SECURE?: string;
  readonly SMTP_USER?: string;
  readonly SMTP_PASS?: string;
  readonly MAIL_FROM?: string;
  readonly CONTACT_TO_EMAIL?: string;
  /** Folder penyimpanan gambar unggahan. Bawaan: ./uploads */
  readonly UPLOAD_DIR?: string;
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
