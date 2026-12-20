import nodemailer, { type Transporter } from 'nodemailer';

/**
 * Pengiriman email lewat SMTP.
 *
 * Saat pengembangan, SMTP mengarah ke Mailpit (container di docker-compose.yml):
 * semua email "tertangkap" dan bisa dibaca di http://localhost:8025, tidak ada yang
 * benar-benar terkirim ke internet. Untuk server sungguhan, cukup ganti SMTP_* di .env.
 */
let transporter: Transporter | null = null;

function smtp(): Transporter {
  if (transporter) return transporter;
  const user = import.meta.env.SMTP_USER;
  transporter = nodemailer.createTransport({
    host: import.meta.env.SMTP_HOST || 'localhost',
    port: Number(import.meta.env.SMTP_PORT || 1025),
    secure: import.meta.env.SMTP_SECURE === 'true',
    auth: user ? { user, pass: import.meta.env.SMTP_PASS } : undefined,
  });
  return transporter;
}

export function mailFrom(): string {
  return import.meta.env.MAIL_FROM || 'Accent Bali <no-reply@example.test>';
}

export async function sendMail(message: {
  to: string;
  subject: string;
  html: string;
  replyTo?: string;
}) {
  await smtp().sendMail({ from: mailFrom(), ...message });
}

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
}
