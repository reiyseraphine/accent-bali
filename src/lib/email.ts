import { prisma } from './prisma';
import { escapeHtml, sendMail } from './mailer';

type ContactPayload = {
  name: string;
  email: string;
  phone?: string | null;
  subject: string;
  message: string;
};

/**
 * Kirim notifikasi pesan kontak baru ke email terdaftar setiap administrator aktif.
 * Membalas email notifikasi langsung tertuju ke pengirim pesan (Reply-To).
 */
export async function sendContactNotification(data: ContactPayload) {
  const admins = await prisma.profile.findMany({
    where: { role: 'ADMIN', isBanned: false, emailVerifiedAt: { not: null } },
    select: { email: true },
  });
  if (admins.length === 0) throw new Error('Belum ada akun administrator untuk menerima notifikasi.');

  const html = `
    <div style="font-family:system-ui,sans-serif;line-height:1.6;color:#14140F">
      <h2 style="margin:0 0 16px">Pesan baru dari website</h2>
      <table cellpadding="6" style="border-collapse:collapse">
        <tr><td><strong>Nama</strong></td><td>${escapeHtml(data.name)}</td></tr>
        <tr><td><strong>Email</strong></td><td>${escapeHtml(data.email)}</td></tr>
        <tr><td><strong>Telepon</strong></td><td>${escapeHtml(data.phone ?? '-')}</td></tr>
        <tr><td><strong>Subjek</strong></td><td>${escapeHtml(data.subject)}</td></tr>
      </table>
      <p style="margin-top:16px;white-space:pre-wrap">${escapeHtml(data.message)}</p>
    </div>`;

  // Satu email per admin: alamat yang ditolak (mis. akun contoh @example.test) tidak
  // menggagalkan notifikasi untuk admin lain.
  const results = await Promise.allSettled(
    admins.map((a) =>
      sendMail({ to: a.email, replyTo: data.email, subject: `[Accent Bali] ${data.subject}`, html }),
    ),
  );
  const failed = results.filter((r) => r.status === 'rejected').length;
  if (failed === admins.length) {
    throw new Error(`Notifikasi gagal dikirim ke semua administrator (${failed}).`);
  }
}
