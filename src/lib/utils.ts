/**
 * Ubah judul menjadi slug URL: "Villa Uluwatu 2023" -> "villa-uluwatu-2023".
 * Judul tanpa huruf/angka sama sekali memakai `fallback`, supaya slug tidak pernah kosong.
 */
export function slugify(text: string, fallback = 'tanpa-judul'): string {
  const slug = text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback;
}

/** Memuat setidaknya satu huruf atau angka (bukan hanya simbol/spasi). */
export function hasAlphanumeric(text: string): boolean {
  return /[\p{L}\p{N}]/u.test(text);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True bila teks berbentuk UUID. Kolom id di database bertipe uuid; teks lain membuat Prisma error. */
export function isUuid(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID.test(value);
}

/** Bilangan bulat positif dari query string; selain itu (kosong, huruf, pecahan, ≤0) memakai `fallback`. */
export function positiveInt(value: string | null | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 ? n : fallback;
}

export function formatDate(date: Date | string): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(date));
}
