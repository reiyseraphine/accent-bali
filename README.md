# Sistem Informasi Manajemen Portofolio — Accent Bali Architecture

Tugas Akhir S1 Sistem Informasi, ITB STIKOM Bali.
Putu Merry Suryaputri (220030386).

> **Baru pertama kali memasang?** Ikuti [SETUP.md](./SETUP.md) — panduan lengkap dari nol untuk MacBook Air M1.
> Penjelasan arsitektur sistem ada di [ARCHITECTURE.md](./ARCHITECTURE.md).

## Teknologi

| Lapisan | Teknologi |
|---|---|
| Frontend | Astro 5 (server-first rendering) |
| Backend API | Hono 4 |
| ORM | Prisma 6 |
| Database | PostgreSQL 16 lokal di Docker (`docker-compose.yml`, `./dev.sh`) |
| Autentikasi | Buatan sendiri: kata sandi di-hash scrypt, sesi di PostgreSQL (cookie HttpOnly), kode OTP 6 digit lewat email, kunci 15 menit setelah 5 kali salah kata sandi |
| Penyimpanan berkas | MinIO (penyimpanan S3) di Docker untuk gambar yang diunggah; data seeder memakai URL foto Wikimedia Commons |
| Optimasi gambar | Sharp (konversi ke WebP) |
| Email | Tidak dikirim — kode OTP dan notifikasi dicetak di terminal website |
| Validasi | Zod |

## Struktur folder

```
accent-bali/
├── docker-compose.yml       Container PostgreSQL + MinIO lokal
├── dev.sh                   Nyalakan database + website dalam satu perintah (lihat "Perintah")
├── ARCHITECTURE.md          Penjelasan arsitektur sistem
├── .env.example             Templat konfigurasi (disalin ke .env)
├── scripts/seed.mjs         Seeder: data dari temp/ + data sintetis (120 proyek, 12.000 ulasan)
├── scripts/seed-images.json Daftar foto contoh (URL Wikimedia Commons + pemotret + lisensi) untuk seeder
├── scripts/seed-fixtures.mjs Pembuat data sintetis (kosakata, generator acak ber-seed)
├── temp/                    Data sumber seeder (ekspor tabel; tidak masuk Git)
├── tests/                   Pengujian otomatis (lihat "Pengujian")
├── prisma/
│   └── schema.prisma        Struktur database — dasar ERD di laporan
├── src/
│   ├── api/index.ts         Seluruh endpoint REST API (Hono)
│   ├── lib/
│   │   ├── prisma.ts        Koneksi database
│   │   ├── auth.ts          Syarat kata sandi + hash kata sandi (scrypt)
│   │   ├── session.ts       Sesi login (cookie + tabel sessions)
│   │   ├── login-throttle.ts Kunci sementara setelah salah kata sandi berulang kali
│   │   ├── otp.ts           Kode OTP 6 digit (buat, kirim, cocokkan)
│   │   ├── mailer.ts        "Email" dicetak ke terminal (tidak dikirim)
│   │   ├── storage.ts       Klien MinIO (simpan, baca, hapus berkas)
│   │   ├── image.ts         Sharp → WebP → simpan di MinIO
│   │   ├── email.ts         Notifikasi pesan kontak
│   │   └── utils.ts         Slug dan format tanggal
│   ├── middleware.ts        Penjaga akses + data sesi + penanganan akun dibekukan
│   ├── layouts/             MainLayout (publik), AdminLayout (dashboard)
│   ├── components/
│   │   ├── ProjectCard / ProjectForm / Stars
│   │   ├── PasswordField    Isian kata sandi + 3 syarat langsung
│   │   ├── OtpBoxes         Kotak kode 6 digit
│   │   ├── ResendOtp        Kirim ulang kode dengan jeda 1 menit
│   │   ├── Popup            Pemberitahuan pop-up (mis. kode salah)
│   │   └── FormGuard        Pemeriksa formulir di sisi browser
│   ├── styles/global.css    Design system
│   └── pages/
│       ├── index.astro          Beranda
│       ├── portfolio/           Daftar & detail proyek
│       ├── about.astro          Tentang
│       ├── contact.astro        Kontak + FAQ
│       ├── masuk / daftar / verifikasi / lupa-password / keluar
│       ├── profil.astro         Data diri & ganti kata sandi
│       ├── aktivitas.astro      Ulasan & pesan milik pengguna sendiri
│       ├── akun-dibekukan.astro Pemberitahuan akun yang di-banned
│       ├── api/[...path].ts     Penerus request ke Hono
│       ├── uploads/[...path].ts Menyajikan gambar dari MinIO
│       └── admin/               Dashboard administrator
└── .env                     Konfigurasi rahasia (tidak masuk Git)
```

> Database sengaja tidak memiliki data bawaan. Seluruh kategori, proyek, dan akun
> adalah data yang Anda masukkan sendiri lewat dashboard.

## Peran pengguna

| Peran | Hak akses |
|---|---|
| Guest | Melihat portofolio yang sudah dipublikasikan |
| Registered User | + memberi penilaian & ulasan, mengirim pesan kontak, mengelola ulasan sendiri di `/aktivitas` |
| Admin | + tambah/ubah proyek, moderasi ulasan, kelola kategori, pesan, serta membekukan (banned) pengguna |

Proyek **tidak dapat dihapus**. Untuk menyembunyikannya dari pengunjung, ubah
statusnya menjadi draf.

## Daftar endpoint API

Semua di bawah prefiks `/api`.

### Kategori
| Metode | Endpoint | Akses |
|---|---|---|
| GET | `/categories` | Publik |
| POST | `/categories` | Admin |
| DELETE | `/categories/:id` | Admin |

### Proyek
| Metode | Endpoint | Akses |
|---|---|---|
| GET | `/projects` | Publik — mendukung `?category=`, `?q=`, `?page=`, `?limit=` |
| GET | `/projects/:slug` | Publik |
| POST | `/projects` | Admin |
| PUT | `/projects/:id` | Admin |

### Gambar
| Metode | Endpoint | Akses |
|---|---|---|
| POST | `/projects/:id/images` | Admin — multipart, field `images` |
| DELETE | `/images/:id` | Admin |

Berkas gambar disimpan di MinIO dan disajikan website di `/uploads/projects/<id>.webp` (di luar prefiks `/api`, publik).

### Ulasan
| Metode | Endpoint | Akses |
|---|---|---|
| POST | `/reviews` | Pengguna terdaftar |
| GET | `/reviews` | Admin — `?status=PENDING\|APPROVED\|REJECTED`, `?page=`, `?limit=` (bawaan 50, maks. 200); jumlah total di header `X-Total-Count` |
| PATCH | `/reviews/:id` | Admin |
| DELETE | `/reviews/:id` | Admin, atau pemilik ulasan itu sendiri |

### Kontak
| Metode | Endpoint | Akses |
|---|---|---|
| POST | `/contact` | Pengguna terdaftar |
| PATCH | `/contact/:id` | Admin |

### Pengguna
| Metode | Endpoint | Akses |
|---|---|---|
| PATCH | `/users/:id` | Admin — ubah `role` dan/atau `isBanned` |

## Perintah

```bash
./dev.sh           # database + MinIO baru → seeder → website (localhost:4321)
                   # Ctrl+C mematikan semuanya DAN menghapus isi database & MinIO
./dev.sh db        # sama, tanpa website (layanan tetap berjalan; ./dev.sh down menghapusnya)
npm run dev        # jalankan website saja (database harus sudah menyala)
npm test           # seluruh pengujian otomatis (unit + end-to-end, butuh Docker)
npm run test:unit  # hanya unit test, tanpa Docker
npm run build      # build produksi
npm run preview    # jalankan hasil build
npm run db:push    # terapkan schema.prisma ke database
npm run db:studio  # lihat & edit isi database di browser
npm run db:generate # buat ulang Prisma Client setelah schema berubah
```

> Setelah mengubah `schema.prisma`, matikan lalu jalankan `./dev.sh` lagi — tabel disamakan dan
> Prisma Client dibuat ulang otomatis.

> **Data selalu mulai dari awal.** Setiap `./dev.sh` dinyalakan, database dan MinIO dibuat baru
> lalu diisi seeder dari folder `temp/`. Setiap kali dimatikan (`Ctrl + C`), seluruh isinya
> **dihapus** — akun, proyek, ulasan, pesan, dan gambar yang Anda buat selama website berjalan
> tidak dibawa ke sesi berikutnya.
>
> Seeder mengisi data yang terasa seperti website yang sudah lama berjalan: 120 proyek (12 draf), ±500 akun, 12.000 ulasan (tepat 100 per proyek: ±80% disetujui, ±12% menunggu, ±8% ditolak), 300 pesan kontak, dan ±700 foto proyek (URL foto Wikimedia Commons sesuai kategori, bukan berkas di MinIO).
> Data selalu sama setiap kali dinyalakan.
>
> Akun dari seeder (hanya untuk lokal): administrator `admin@example.test` / `Admin12345`; semua
> akun lain (mis. `anonim1@example.test`) memakai kata sandi `Pengguna123`.

## Pengujian

```bash
npm test
```

93 pengujian otomatis memakai test runner bawaan Node (`node:test`), tanpa paket tambahan:

| Berkas | Isi |
|---|---|
| `tests/unit/auth.test.mjs` | Syarat kata sandi, hash scrypt, normalisasi email, penolakan open redirect |
| `tests/unit/utils.test.mjs` | Slug, pemeriksa UUID, format tanggal |
| `tests/unit/login-throttle.test.mjs` | Kunci sementara setelah salah kata sandi berulang kali |
| `tests/e2e/auth.test.mjs` | Daftar, kode verifikasi (salah, bekas, batas 5 kali, jeda kirim ulang), masuk/keluar, kunci setelah 5 kali salah kata sandi, sesi kedaluwarsa, lupa & ganti kata sandi, akun dibekukan |
| `tests/e2e/public.test.mjs` | Halaman publik, proyek draf tersembunyi, penyaring & halaman, alamat aneh, berkas gambar |
| `tests/e2e/admin.test.mjs` | Hak akses admin, kategori, proyek, gambar (unggah, sampul, urutan, hapus, berkas rusak/besar), pengguna (bekukan, peran) |
| `tests/e2e/reviews-contact.test.mjs` | Ulasan (moderasi, satu per proyek, hapus), pesan kontak |

End-to-end berjalan terhadap website sungguhan di port 4399 dengan database **terpisah**
(`accent_bali_test`) dan bucket MinIO terpisah (`accent-bali-test`), jadi data pengembangan tidak tersentuh. Kode
verifikasi dibaca dari folder email sementara. Daftar ini dapat langsung dipakai sebagai bukti
*black box testing* di laporan.

## Catatan untuk penulisan laporan

- **ERD** — turunkan dari `prisma/schema.prisma`. Delapan entitas: Profile, Session, OtpCode, Category, Project, ProjectImage, Review, ContactMessage.
- **DFD** — alur data terlihat dari daftar endpoint di atas. Entitas eksternal: Guest, Registered User, Admin. Data store: delapan tabel tersebut, ditambah MinIO untuk berkas gambar.
- **Black box testing** — daftar endpoint di atas dapat langsung dipakai sebagai daftar test case (input, expected output, actual output, status).
