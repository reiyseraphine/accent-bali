/**
 * Pembatas percobaan masuk: setelah terlalu banyak kata sandi salah untuk satu email dalam
 * jangka waktu tertentu, email itu dikunci sementara — kata sandi yang benar pun ditolak
 * sampai waktunya habis. Ini memperlambat penebakan kata sandi.
 *
 * Email yang tidak terdaftar diperlakukan sama, supaya penguncian tidak membocorkan apakah
 * sebuah email terdaftar.
 *
 * Disimpan di memori proses: cukup untuk satu server; hitungan kembali nol bila server
 * dinyalakan ulang.
 */
type Entry = { failures: number[]; lockedUntil: number };

type Options = {
  maxFailures: number;
  windowMs: number;
  lockMs: number;
  now?: () => number;
};

const PRUNE_EVERY = 100;

export class LoginThrottle {
  private entries = new Map<string, Entry>();
  private writes = 0;
  private readonly now: () => number;
  private readonly opts: Options;

  constructor(opts: Options) {
    this.opts = opts;
    this.now = opts.now ?? Date.now;
  }

  /** Sisa waktu terkunci dalam milidetik; 0 berarti boleh mencoba masuk. */
  lockedFor(key: string): number {
    const entry = this.entries.get(key);
    if (!entry) return 0;
    const left = entry.lockedUntil - this.now();
    if (left > 0) return left;
    if (entry.lockedUntil > 0) this.entries.delete(key); // kunci sudah habis: mulai dari nol
    return 0;
  }

  /** Catat satu percobaan gagal; kunci bila batas tercapai dalam jangka waktu. */
  recordFailure(key: string): void {
    const now = this.now();
    this.maybePrune(now);
    if (this.lockedFor(key) > 0) return;

    const entry = this.entries.get(key) ?? { failures: [], lockedUntil: 0 };
    entry.failures = entry.failures.filter((t) => now - t < this.opts.windowMs);
    entry.failures.push(now);
    if (entry.failures.length >= this.opts.maxFailures) {
      entry.lockedUntil = now + this.opts.lockMs;
      entry.failures = [];
    }
    this.entries.set(key, entry);
  }

  /** Hapus hitungan, mis. setelah berhasil masuk. */
  reset(key: string): void {
    this.entries.delete(key);
  }

  get size(): number {
    return this.entries.size;
  }

  private maybePrune(now: number) {
    this.writes += 1;
    if (this.writes % PRUNE_EVERY !== 0 && this.entries.size < PRUNE_EVERY) return;
    for (const [key, entry] of this.entries) {
      const lastFailure = entry.failures.at(-1) ?? 0;
      const expired = entry.lockedUntil <= now && now - lastFailure >= this.opts.windowMs;
      if (expired) this.entries.delete(key);
    }
  }
}

/** Aturan yang dipakai halaman masuk: 5 kali salah dalam 15 menit → terkunci 15 menit. */
export const loginThrottle = new LoginThrottle({
  maxFailures: 5,
  windowMs: 15 * 60 * 1000,
  lockMs: 15 * 60 * 1000,
});

/** Pesan untuk pengguna, dibulatkan ke atas dalam menit. */
export function lockoutMessage(ms: number): string {
  const menit = Math.max(1, Math.ceil(ms / 60000));
  return `Terlalu banyak percobaan masuk yang gagal. Coba lagi dalam ${menit} menit, atau gunakan Lupa kata sandi.`;
}
