import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * "Pengiriman" email tanpa layanan email: tidak ada email yang benar-benar dikirim. Setiap email
 * (kode OTP, notifikasi pesan kontak) dicetak ke terminal tempat website berjalan
 * (`./dev.sh` / `npm run dev`), lengkap dengan isinya — termasuk kode 6 digit.
 *
 * Pengujian otomatis mengisi MAIL_OUTBOX_DIR: email lalu ditulis sebagai berkas JSON di folder itu
 * (supaya pengujian bisa membaca kode OTP) dan tidak dicetak.
 */
type Message = {
  to: string | string[];
  subject: string;
  text: string;
  replyTo?: string;
};

/**
 * Buang karakter kendali (kecuali baris baru dan tab) dari teks yang akan dicetak ke terminal.
 * Isi pesan kontak diketik pengunjung; tanpa ini, urutan escape ANSI di dalamnya bisa mengacak
 * atau memanipulasi terminal pengembang.
 */
function printable(value: string): string {
  return value.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '');
}

async function writeToOutbox(dir: string, message: Message) {
  await mkdir(dir, { recursive: true });
  const name = `${Date.now()}-${crypto.randomUUID()}.json`;
  await writeFile(path.join(dir, name), JSON.stringify(message, null, 2));
}

function printToTerminal(message: Message) {
  const to = [message.to].flat().map(printable).join(', ');
  const lines = [
    '',
    '┌─ EMAIL (tidak dikirim — hanya dicatat di terminal) ──────────────',
    `│ Kepada   : ${to}`,
    ...(message.replyTo ? [`│ Balas ke : ${printable(message.replyTo)}`] : []),
    `│ Subjek   : ${printable(message.subject)}`,
    '│',
    ...printable(message.text).split('\n').map((line) => `│ ${line}`),
    '└───────────────────────────────────────────────────────────────────',
    '',
  ];
  process.stdout.write(lines.join('\n') + '\n');
}

/** Catat satu email. Melempar Error bila pencatatan gagal, supaya pemanggil bisa menanganinya. */
export async function sendMail(message: Message) {
  const outbox = import.meta.env.MAIL_OUTBOX_DIR;
  if (outbox) {
    await writeToOutbox(outbox, message);
    return;
  }
  printToTerminal(message);
}
