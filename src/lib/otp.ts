import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import type { OtpPurpose } from '@prisma/client';
import { prisma } from './prisma';
import { escapeHtml, sendMail } from './mailer';

const CODE_TTL_MS = 60 * 60 * 1000; // kode berlaku 1 jam
const RESEND_COOLDOWN_MS = 60 * 1000; // sama dengan hitung mundur di ResendOtp.astro
const MAX_ATTEMPTS = 5; // setelah 5 kali salah, kode hangus dan harus minta baru

function hashCode(email: string, code: string): string {
  // Email ikut di-hash supaya kode yang sama untuk dua email menghasilkan hash berbeda.
  return createHash('sha256').update(`${email}:${code}`).digest('hex');
}

const SUBJECT: Record<OtpPurpose, string> = {
  VERIFY_EMAIL: 'Kode verifikasi Accent Bali',
  RESET_PASSWORD: 'Kode atur ulang kata sandi Accent Bali',
};

const INTRO: Record<OtpPurpose, string> = {
  VERIFY_EMAIL: 'Masukkan kode berikut di halaman verifikasi untuk mengaktifkan akun Anda:',
  RESET_PASSWORD: 'Masukkan kode berikut untuk mengatur kata sandi baru:',
};

export type IssueResult = { ok: true } | { ok: false; reason: 'cooldown' | 'send_failed' };

/**
 * Buat kode 6 digit baru, simpan hash-nya, dan kirim lewat email.
 * Kode lama untuk email + tujuan yang sama otomatis tidak berlaku lagi.
 */
export async function issueOtp(email: string, purpose: OtpPurpose): Promise<IssueResult> {
  const latest = await prisma.otpCode.findFirst({
    where: { email, purpose },
    orderBy: { createdAt: 'desc' },
  });
  if (latest && Date.now() - latest.createdAt.getTime() < RESEND_COOLDOWN_MS) {
    return { ok: false, reason: 'cooldown' };
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await prisma.$transaction([
    prisma.otpCode.updateMany({
      where: { email, purpose, consumedAt: null },
      data: { consumedAt: new Date() },
    }),
    prisma.otpCode.create({
      data: {
        email,
        purpose,
        codeHash: hashCode(email, code),
        expiresAt: new Date(Date.now() + CODE_TTL_MS),
      },
    }),
  ]);

  try {
    await sendMail({
      to: email,
      subject: SUBJECT[purpose],
      html: `
        <h2>${escapeHtml(SUBJECT[purpose])}</h2>
        <p>${escapeHtml(INTRO[purpose])}</p>
        <p style="font-size:28px;letter-spacing:6px"><strong>${code}</strong></p>
        <p>Kode berlaku selama 1 jam. Abaikan email ini bila Anda tidak memintanya.</p>`,
    });
  } catch (err) {
    console.error('Gagal mengirim email kode OTP:', err instanceof Error ? err.message : err);
    return { ok: false, reason: 'send_failed' };
  }
  return { ok: true };
}

/**
 * Cocokkan kode. Berhasil → kode ditandai terpakai dan mengembalikan true.
 * Salah → jumlah percobaan bertambah; kode hangus setelah MAX_ATTEMPTS kali salah.
 */
export async function consumeOtp(email: string, purpose: OtpPurpose, code: string): Promise<boolean> {
  if (!/^[0-9]{6}$/.test(code)) return false;

  const otp = await prisma.otpCode.findFirst({
    where: { email, purpose, consumedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  });
  if (!otp || otp.attempts >= MAX_ATTEMPTS) return false;

  const expected = Buffer.from(otp.codeHash, 'hex');
  const actual = Buffer.from(hashCode(email, code), 'hex');
  if (!timingSafeEqual(expected, actual)) {
    await prisma.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    return false;
  }

  // updateMany dengan syarat consumedAt null: bila dua request datang bersamaan, hanya satu yang menang.
  const { count } = await prisma.otpCode.updateMany({
    where: { id: otp.id, consumedAt: null },
    data: { consumedAt: new Date() },
  });
  return count === 1;
}

/** Pesan untuk pengguna saat kode tidak bisa dikirim. */
export function issueErrorMessage(result: IssueResult): string | null {
  if (result.ok) return null;
  return result.reason === 'cooldown'
    ? 'Kode baru baru saja dikirim. Tunggu 1 menit sebelum meminta lagi.'
    : 'Kode gagal dikirim karena layanan email tidak dapat dihubungi. Coba beberapa saat lagi.';
}
