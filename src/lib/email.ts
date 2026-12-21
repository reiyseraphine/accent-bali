import { prisma } from './prisma';
import { sendMail } from './mailer';

type ContactPayload = {
  name: string;
  email: string;
  phone?: string | null;
  subject: string;
  message: string;
};

/**
 * Notifikasi pesan kontak baru untuk administrator. Tidak dikirim sebagai email — dicetak ke
 * terminal website (lihat src/lib/mailer.ts), ditujukan ke email terdaftar setiap admin aktif.
 */
export async function sendContactNotification(data: ContactPayload) {
  const admins = await prisma.profile.findMany({
    where: { role: 'ADMIN', isBanned: false, emailVerifiedAt: { not: null } },
    select: { email: true },
  });

  await sendMail({
    to: admins.length ? admins.map((a) => a.email) : '(belum ada administrator)',
    replyTo: data.email,
    subject: `[Accent Bali] Pesan baru: ${data.subject}`,
    text: [
      'Pesan baru dari formulir kontak website.',
      '',
      `Nama    : ${data.name}`,
      `Email   : ${data.email}`,
      `Telepon : ${data.phone || '-'}`,
      `Subjek  : ${data.subject}`,
      '',
      data.message,
    ].join('\n'),
  });
}
