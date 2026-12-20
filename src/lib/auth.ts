import type { User } from '@supabase/supabase-js';
import { prisma } from './prisma';

/**
 * Tiga syarat kata sandi. Dipakai bersama oleh server (validasi) dan browser
 * (daftar centang yang berubah langsung saat pengguna mengetik), supaya
 * aturannya tidak pernah berbeda antara keduanya.
 */
export const PASSWORD_RULES = [
  { key: 'len', label: 'Minimal 8 karakter' },
  { key: 'case', label: 'Ada huruf besar dan huruf kecil' },
  { key: 'num', label: 'Ada minimal satu angka' },
] as const;

export function checkPassword(password: string) {
  return {
    len: password.length >= 8,
    case: /[a-z]/.test(password) && /[A-Z]/.test(password),
    num: /[0-9]/.test(password),
  };
}

/** Daftar syarat yang belum terpenuhi. Array kosong berarti kata sandi lolos. */
export function passwordProblems(password: string): string[] {
  const result = checkPassword(password);
  return PASSWORD_RULES.filter((r) => !result[r.key]).map((r) => r.label);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

/**
 * Memastikan setiap akun Supabase punya baris di tabel `profiles`.
 *
 * Fungsi inilah yang membuat sistem tidak lagi error ketika akun ditambahkan
 * manual lewat dashboard Supabase: begitu akun tersebut dipakai, profilnya
 * dibuat di sini. Aman dipanggil berulang kali.
 */
export async function ensureProfile(user: User) {
  const email = (user.email ?? `${user.id}@tanpa-email.local`).toLowerCase();
  const fullName =
    (user.user_metadata?.full_name as string | undefined)?.trim() || email.split('@')[0];

  const existing = await prisma.profile.findUnique({ where: { id: user.id } });
  if (existing) {
    if (existing.email === email) return existing;
    // Email diganti dari dashboard Supabase — samakan dengan data auth.
    return prisma.profile.update({ where: { id: user.id }, data: { email } });
  }

  try {
    return await prisma.profile.create({ data: { id: user.id, email, fullName } });
  } catch {
    // Sisa profil lama dengan email sama (akun auth-nya sudah dihapus).
    // Dibersihkan supaya akun baru dengan email yang sama tetap bisa dipakai.
    await prisma.profile.deleteMany({ where: { email, NOT: { id: user.id } } });
    return prisma.profile.create({ data: { id: user.id, email, fullName } });
  }
}
