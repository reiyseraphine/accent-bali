import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Resend } from 'resend';

/**
 * Pengiriman email lewat Resend (https://resend.com).
 *
 * - Kunci API dibaca dari RESEND_API_KEY di .env — tidak pernah ditulis di kode.
 * - Bila MAIL_OUTBOX_DIR diisi (dipakai pengujian otomatis), email TIDAK dikirim; setiap email
 *   disimpan sebagai berkas JSON di folder itu. Fungsi pengirim tetap terpanggil seperti biasa.
 */
type Message = {
  to: string | string[];
  subject: string;
  html: string;
  replyTo?: string;
};

let client: Resend | null = null;

function resend(): Resend {
  const apiKey = import.meta.env.RESEND_API_KEY;
  if (!apiKey) throw new Error('RESEND_API_KEY belum diisi di .env.');
  client ??= new Resend(apiKey);
  return client;
}

export function mailFrom(): string {
  return import.meta.env.MAIL_FROM || 'Accent Bali <onboarding@resend.dev>';
}

async function writeToOutbox(dir: string, message: Message & { from: string }) {
  await mkdir(dir, { recursive: true });
  const name = `${Date.now()}-${crypto.randomUUID()}.json`;
  await writeFile(path.join(dir, name), JSON.stringify(message, null, 2));
}

/** Kirim satu email. Melempar Error bila gagal, supaya pemanggil bisa memberi tahu pengguna. */
export async function sendMail(message: Message) {
  const full = { from: mailFrom(), ...message };

  const outbox = import.meta.env.MAIL_OUTBOX_DIR;
  if (outbox) {
    await writeToOutbox(outbox, full);
    return;
  }

  // Resend tidak melempar error untuk penolakan API; hasilnya { data, error }.
  const { error } = await resend().emails.send(full);
  if (error) throw new Error(`Resend menolak email (${error.name}): ${error.message}`);
}

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
}
