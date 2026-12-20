/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly DATABASE_URL: string;
  /** Kunci API Resend untuk mengirim email (kode OTP, notifikasi pesan kontak). */
  readonly RESEND_API_KEY?: string;
  /** Pengirim email. Bawaan: Accent Bali <onboarding@resend.dev> */
  readonly MAIL_FROM?: string;
  /** Hanya untuk pengujian: email ditulis ke folder ini, tidak dikirim. */
  readonly MAIL_OUTBOX_DIR?: string;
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
