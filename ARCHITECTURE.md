# Arsitektur Sistem — Accent Bali

> Klasifikasi: INTERNAL

Dokumen ini menjelaskan bagaimana Sistem Informasi Manajemen Portofolio Accent Bali Architecture
disusun: bagian-bagiannya, bagaimana data mengalir, dan bagaimana semuanya dijalankan di laptop.
Panduan pemasangan langkah demi langkah ada di [SETUP.md](./SETUP.md); daftar endpoint API ada di
[README.md](./README.md).

---

## 1. Gambaran besar

```
                    ┌──────────────────────────── laptop pengembang ─────────────────────────────┐
                    │                                                                            │
 Browser ── HTTP ──►│  Website Astro 5 (Node, localhost:4321)                                    │
 (Guest/User/Admin) │   ├─ Halaman .astro (dirender di server)                                   │
                    │   ├─ Middleware ── baca cookie sesi → profil, peran, status dibekukan      │
                    │   ├─ /api/*     ──► Hono (REST API) ── Zod (validasi)                      │
                    │   └─ /uploads/* ──► berkas gambar dari MinIO                               │
                    │          │                                              │                  │
                    │          ▼ Prisma ORM                                   ▼ Sharp → WebP     │
                    │   ┌──────────────────────┐                       ┌──────────────────┐      │
                    │   │ Docker: PostgreSQL 16 │ ◄── ./dev.sh ──►      │ Docker: MinIO    │      │
                    │   │ localhost:5433        │   (+ seeder)          │ S3 :9000, UI 9001│      │
                    │   └──────────────────────┘                       └──────────────────┘      │
                    └──────────────────────────────────────┬─────────────────────────────────────┘
                                                           │ internet (HTTPS, RESEND_API_KEY)
                                                           ▼
                                              Resend — kirim email kode OTP
                                              dan notifikasi pesan kontak
```

Sistem ini adalah **satu aplikasi** (monolit): halaman web dan API berada di project yang sama dan
berjalan dalam satu proses Node. Semuanya berjalan di laptop, **kecuali pengiriman email** yang
memakai layanan online Resend:

| Bagian | Di mana | Fungsinya |
|---|---|---|
| **PostgreSQL** | Container Docker | Seluruh data: akun, sesi login, kode OTP, kategori, proyek, gambar, ulasan, pesan |
| **Resend** | Layanan online (resend.com) | Mengirim email sungguhan: kode OTP ke email akun yang mendaftar, notifikasi pesan kontak ke email terdaftar setiap admin |
| **MinIO** | Container Docker | Penyimpanan berkas (S3) untuk gambar proyek (WebP); konsol di http://localhost:9001 |

---

## 2. Teknologi

| Lapisan | Teknologi | Peran |
|---|---|---|
| Tampilan & server | Astro 5 (`output: 'server'`, adapter Node) | Merender halaman di server setiap kali diminta |
| API | Hono 4 | Seluruh endpoint REST di `/api/*` |
| Validasi | Zod | Memeriksa setiap data yang masuk ke API |
| ORM | Prisma 6 | Penghubung kode TypeScript dengan PostgreSQL |
| Database | PostgreSQL 16 (Docker) | Penyimpanan data utama |
| Autentikasi | Buatan sendiri (modul `crypto` bawaan Node) | Hash kata sandi scrypt, sesi login, kode OTP |
| Email | Resend (paket `resend`) | Kirim kode OTP dan notifikasi pesan kontak |
| Gambar | Sharp | Mengubah unggahan menjadi WebP yang lebih kecil |
| Penyimpanan berkas | MinIO (paket `minio`) | Menyimpan, membaca, dan menghapus berkas gambar lewat API S3 |
| Bahasa | TypeScript | Seluruh kode |

---

## 3. Struktur kode

```
accent-bali/
├── docker-compose.yml     Definisi container PostgreSQL dan MinIO
├── dev.sh                 Satu perintah untuk menyalakan semua layanan + website
├── .env.example           Templat konfigurasi (disalin menjadi .env, tidak masuk Git)
├── scripts/seed.mjs       Seeder: data awal dari temp/ + gambar sementara ke MinIO
├── temp/                  Data sumber seeder (ekspor tabel; tidak masuk Git)
├── tests/                 Pengujian otomatis: unit/ dan e2e/ (npm test)
├── prisma/schema.prisma   Struktur database — sumber ERD laporan
└── src/
    ├── middleware.ts      Penjaga akses halaman
    ├── api/index.ts       Seluruh REST API (Hono)
    ├── lib/
    │   ├── prisma.ts      Koneksi database (satu instance untuk seluruh aplikasi)
    │   ├── auth.ts        Syarat kata sandi, hash & cek kata sandi (scrypt)
    │   ├── session.ts     Membuat, membaca, dan menghapus sesi login
    │   ├── login-throttle.ts  Kunci sementara setelah salah kata sandi berulang kali
    │   ├── otp.ts         Membuat, mengirim, dan mencocokkan kode OTP 6 digit
    │   ├── mailer.ts      Pengiriman email lewat Resend
    │   ├── email.ts       Isi email notifikasi pesan kontak
    │   ├── storage.ts     Klien MinIO (dipakai website dan seeder)
    │   ├── image.ts       Sharp → WebP → simpan/hapus/baca di MinIO
    │   └── utils.ts       Slug dan format tanggal
    ├── pages/             Halaman publik, login, pengguna, dan admin/
    │   ├── api/[...path].ts      Meneruskan semua request /api/* ke Hono
    │   └── uploads/[...path].ts  Menyajikan berkas gambar dari MinIO
    ├── components/        Komponen bersama (PasswordField, OtpBoxes, Popup, FormGuard, …)
    ├── layouts/           MainLayout (publik) dan AdminLayout (dashboard)
    └── styles/global.css  Design system: warna, jarak, kelas bersama
```

---

## 4. Database

Struktur database ditulis di `prisma/schema.prisma` dan menjadi satu-satunya sumber kebenaran.
Delapan tabel:

| Tabel | Isi | Catatan penting |
|---|---|---|
| `profiles` | Akun: nama, email, **hash** kata sandi, waktu verifikasi email, peran (`USER`/`ADMIN`), status dibekukan | Email selalu huruf kecil dan unik. Kata sandi asli tidak pernah disimpan |
| `sessions` | Sesi login yang aktif | Menyimpan **hash** token, bukan token aslinya; berlaku 7 hari dan diperpanjang otomatis saat dipakai |
| `otp_codes` | Kode OTP 6 digit | Menyimpan **hash** kode; berlaku 1 jam, sekali pakai, hangus setelah 5 kali salah |
| `categories` | Kategori proyek (mis. Villa) | Satu kategori → banyak proyek |
| `projects` | Proyek portofolio; `is_published` menentukan tampil/draf | Proyek tidak pernah dihapus |
| `project_images` | Galeri gambar proyek (alamat `/uploads/...`) | Terhapus otomatis bila proyeknya terhapus |
| `reviews` | Bintang 1–5 + komentar, status `PENDING`/`APPROVED`/`REJECTED` | Satu pengguna hanya satu ulasan per proyek |
| `contact_messages` | Pesan dari formulir kontak | `author_id` agar pengguna bisa melihat riwayat pesannya |

**Perubahan struktur tabel**: ubah `schema.prisma`, lalu jalankan `./dev.sh` — Prisma menyamakan
tabel di database lokal (`prisma db push`). Tidak ada berkas migrasi.

**Siklus data**: database dan MinIO dibuat baru setiap kali `./dev.sh` dinyalakan lalu diisi seeder,
dan dihapus setiap kali dimatikan. Isi database selama pengembangan selalu = data seeder + apa
yang Anda tambahkan di sesi itu saja.

### 4.1 Seeder (`scripts/seed.mjs`)

Membaca ekspor tabel di `temp/` (`categories`, `projects`, `profiles`, `reviews`,
`contact_messages`) dan menyesuaikannya dengan sistem sekarang:

| Data | Penyesuaian |
|---|---|
| Akun | Email diubah ke domain `example.test`; semua aktif dengan kata sandi contoh `Pengguna123`; ditambah administrator `admin@example.test` / `Admin12345` |
| Proyek | Data tetap; gambar lama tidak tersedia, jadi tiap proyek diberi 3 **gambar sementara** (dibuat otomatis) yang disimpan ke MinIO, gambar pertama jadi sampul |
| Ulasan | Ulasan yang akun/proyeknya tidak ada dilewati |
| Pesan kontak | Email ke `example.test`; pengirim yang bukan akun contoh diganti identitas fiktif dan nomor teleponnya dihapus |

Tidak ada data pribadi asli yang masuk ke database. Bila gambar proyek asli sudah tersedia,
seeder cukup diubah untuk mengunggah berkas itu menggantikan gambar sementara.

---

## 5. Keamanan login

| Ancaman | Cara sistem menahannya |
|---|---|
| Database bocor | Kata sandi disimpan sebagai hash **scrypt** dengan salt acak per akun; token sesi dan kode OTP disimpan sebagai hash SHA-256. Isi database tidak bisa langsung dipakai untuk masuk |
| Cookie dicuri lewat JavaScript | Cookie sesi `ab_session` bersifat **HttpOnly** (tidak terbaca JavaScript), `SameSite=Lax`, dan `Secure` saat produksi |
| Menebak kata sandi | 5 kali salah dalam 15 menit untuk satu email → email itu dikunci 15 menit (kata sandi yang benar pun ditolak). Email tak terdaftar diperlakukan sama. Atur ulang kata sandi lewat email membuka kunci |
| Menebak kode OTP | Maksimal 5 kali salah per kode, kode berlaku 1 jam, permintaan kode baru dibatasi 1 kali per menit |
| Menebak apakah email terdaftar lewat halaman masuk | Email tak terdaftar dan kata sandi salah mendapat pesan dan lama proses yang sama |
| Kata sandi lama masih dipakai di perangkat lain | Setelah atur ulang kata sandi, semua sesi lama ditutup; setelah ganti kata sandi di profil, semua sesi lain ditutup |
| Mengakses berkas di luar folder gambar | Alamat `/uploads/` hanya menerima pola nama berkas yang dibuat sistem sendiri (`folder/uuid.webp`) |
| Dibawa ke situs lain setelah masuk (open redirect) | `?next=` dan `?dari=` hanya menerima alamat di situs ini; `//situs-lain` dan alamat lengkap diabaikan |
| Unggahan raksasa | Setiap gambar maksimal 10 MB; berkas yang bukan gambar atau rusak dilewati |
| Data/id aneh membuat server error | Id yang bukan UUID, JSON rusak, dan data yang tidak ada dijawab 400/404 dengan pesan, bukan 500 |

---

## 6. Alur data

### 6.1 Membuka halaman
1. Browser meminta halaman, mis. `/portfolio`.
2. **Middleware** (`src/middleware.ts`) membaca cookie `ab_session`, mencari sesinya di tabel
   `sessions`, lalu menyimpan `userId`, `role`, dan status dibekukan untuk halaman itu.
3. Middleware menjaga akses: `/admin` hanya untuk admin, akun dibekukan diarahkan ke
   `/akun-dibekukan`, admin diarahkan dari `/profil` dan `/aktivitas` ke `/admin`.
4. Halaman `.astro` mengambil data lewat Prisma lalu dikirim sebagai HTML.

### 6.2 Memanggil API
1. Script di browser memanggil `fetch('/api/...')`.
2. `src/pages/api/[...path].ts` meneruskannya ke aplikasi **Hono** (`src/api/index.ts`).
3. Hono membaca cookie sesi yang sama, lalu tiap endpoint dijaga `requireAuth` (wajib masuk dan
   tidak dibekukan) dan/atau `requireAdmin` (wajib admin).
4. Isi request divalidasi dengan **Zod**; data dibaca/ditulis lewat **Prisma**.

### 6.3 Daftar dan verifikasi email
```
/daftar ── nama, email, kata sandi ──► profiles (password_hash, email_verified_at = kosong)
                                       └─► otp_codes (hash kode) ──► email kode via Resend
/verifikasi ── kode 6 digit ──► cocok? ──► email_verified_at diisi ──► sesi dibuat ──► masuk
```
Akun yang belum diverifikasi belum bisa masuk; halaman masuk mengarahkannya ke `/verifikasi`.

### 6.4 Masuk dan keluar
- **Masuk** (`/masuk`): email sedang dikunci? → tolak. Bila tidak: cari akun berdasarkan email →
  cocokkan kata sandi dengan hash → buat baris `sessions` dan cookie `ab_session`. Setiap kata sandi
  salah dihitung; 5 kali dalam 15 menit mengunci email itu selama 15 menit. Hitungan disimpan di
  memori server, jadi kembali nol saat website dinyalakan ulang.
- **Keluar** (`/keluar`): hapus baris sesi dan cookie-nya.

### 6.5 Lupa dan ganti kata sandi
Kode OTP tujuan `RESET_PASSWORD` dikirim ke email → kode cocok → hash kata sandi diganti → sesi
lama ditutup. Halaman profil memakai alur yang sama untuk mengganti kata sandi.

### 6.6 Unggah gambar proyek
Admin mengunggah → **Sharp** mengubah ke WebP (maks. 1800 px) → disimpan ke **MinIO** dengan kunci
`projects/<uuid>.webp` → alamat `/uploads/projects/<uuid>.webp` disimpan di `project_images` →
disajikan oleh `src/pages/uploads/[...path].ts`, yang membaca berkasnya dari MinIO (browser tidak
pernah berbicara langsung dengan MinIO).

### 6.7 Pesan kontak
Pengguna mengirim formulir (email pengirim otomatis terisi email akunnya) → baris baru di
`contact_messages` → email notifikasi via Resend ke **email terdaftar setiap administrator** aktif,
dengan Reply-To ke pengirim. Bila email gagal terkirim, pesan tetap tersimpan.

---

## 7. Peran dan aturan akses

| Peran | Hak akses |
|---|---|
| Guest | Melihat proyek yang sudah dipublikasikan |
| Registered User | + memberi ulasan, mengirim pesan, melihat aktivitas sendiri |
| Admin | + kelola proyek, gambar, kategori, moderasi ulasan, pesan, bekukan pengguna |

Aturan yang dijaga di kode:
- Proyek **tidak pernah dihapus**; disembunyikan dengan status draf.
- Ulasan baru selalu `PENDING` dan baru tampil setelah disetujui admin.
- Akun yang dibekukan ditolak oleh middleware **dan** oleh API.
- Peran dibaca ulang dari database pada setiap request, jadi perubahan peran langsung berlaku.
- Admin pertama dibuat dengan `./dev.sh admin EMAIL` setelah akun itu mendaftar.

---

## 8. Lingkungan pengembangan lokal

### 8.1 `docker-compose.yml`

| Layanan | Image | Port (hanya `127.0.0.1`) | Data |
|---|---|---|---|
| `postgres` | `postgres:16-alpine` | `5433` → 5432 | Volume `accent-bali_postgres-data` |
| `minio` | `bitnamilegacy/minio:2025.7.23-debian-12-r5` | `9000` (API S3), `9001` (konsol) | Volume `accent-bali_minio-data` |

Kedua volume dihapus setiap kali `./dev.sh` dimatikan.

> Image resmi MinIO tidak lagi diterbitkan (Docker Hub dan Quay). Yang dipakai adalah salinan
> terakhir dari Bitnami (Agustus 2025), dikunci ke versi itu dan tidak menerima pembaruan keamanan —
> cukup untuk pengembangan lokal. Karena website memakai API S3 standar, MinIO bisa diganti
> penyimpanan S3 lain cukup dengan mengubah `docker-compose.yml`.

Port hanya dibuka di `127.0.0.1`, jadi tidak bisa diakses dari jaringan lain. Port 5433 dipilih agar
tidak bentrok dengan PostgreSQL lain di laptop. `healthcheck` (`pg_isready`) memberi tahu kapan
database siap.

### 8.2 `./dev.sh`

```
./dev.sh
  │
  ├─ 1. cek Docker terpasang dan berjalan
  ├─ 2. buat .env dari .env.example bila belum ada
  ├─ 3. npm install bila node_modules belum ada
  ├─ 4. hapus sisa sesi sebelumnya (docker compose down -v)
  ├─ 5. docker compose up -d postgres minio  →  tunggu keduanya siap
  ├─ 6. prisma db push  (buat tabel + buat ulang Prisma Client)
  ├─ 7. node scripts/seed.mjs  (data awal dari temp/ + gambar sementara ke MinIO)
  └─ 8. npm run dev  (website di localhost:4321, di latar depan)
           │
        Ctrl + C ──► website berhenti ──► docker compose down -v ──► semua mati,
                                          isi database & MinIO DIHAPUS
```

Bila website berhenti karena error, container juga ikut dimatikan, sehingga tidak ada yang tertinggal
berjalan di latar belakang.

| Perintah | Kegunaan |
|---|---|
| `./dev.sh` | Semua langkah di atas; `Ctrl + C` mematikan dan menghapus semuanya |
| `./dev.sh db` | Langkah 1–7 saja; container tetap berjalan di latar belakang |
| `./dev.sh admin EMAIL` | Jadikan akun EMAIL administrator |
| `npm test` | Seluruh pengujian otomatis (lihat bagian 9) |
| `./dev.sh status` | Status container |
| `./dev.sh logs [postgres\|minio]` | 100 baris log terakhir |
| `./dev.sh psql` | Konsol SQL ke database lokal |
| `./dev.sh down` | Matikan container dan hapus isinya |

### 8.3 Konfigurasi (`.env`)

| Variabel | Untuk | Bawaan |
|---|---|---|
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT` | Container PostgreSQL | `accent` / `accent_dev` / `accent_bali` / `5433` |
| `DATABASE_URL` | Alamat database untuk Prisma; harus cocok dengan empat nilai di atas | — |
| `RESEND_API_KEY` | Kunci API Resend untuk mengirim email | — (wajib diisi sendiri) |
| `MAIL_FROM` | Pengirim email | `Accent Bali <onboarding@resend.dev>` |
| `MAIL_OUTBOX_DIR` | Hanya untuk pengujian: email ditulis ke folder, tidak dikirim | — |
| `MINIO_ENDPOINT`, `MINIO_PORT`, `MINIO_CONSOLE_PORT`, `MINIO_USE_SSL` | Alamat MinIO | `localhost`, `9000`, `9001`, `false` |
| `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY` | Login MinIO (lokal) | `accent` / `accent_dev_minio` |
| `MINIO_BUCKET` | Nama bucket gambar | `accent-bali` |

`.env` tidak pernah masuk Git, dan kunci API **tidak pernah** ditulis di kode. Penerima email tidak
diatur di `.env`: kode OTP dikirim ke email akun itu sendiri, notifikasi ke email terdaftar admin.

> Dengan pengirim `onboarding@resend.dev`, Resend kemungkinan hanya mengirim ke email pemilik akun
> Resend. Agar email sampai ke pengguna lain, verifikasi domain sendiri di Resend lalu ganti
> `MAIL_FROM`.

---

## 9. Pengujian otomatis

`npm test` menjalankan `tests/run.sh`:

```
npm test
  ├─ nyalakan Postgres + MinIO (bila belum)
  ├─ siapkan database accent_bali_test (terpisah dari data pengembangan) + samakan tabel
  ├─ nyalakan website uji di port 4399 dengan bucket MinIO terpisah (accent-bali-test)
  │  dan folder email sementara
  ├─ node --test  →  tests/unit/*.test.mjs  +  tests/e2e/*.test.mjs
  └─ matikan website uji, hapus folder sementara (container yang tadinya mati dimatikan lagi)
```

- **Unit** (`tests/unit/`) menguji fungsi murni: syarat & hash kata sandi, slug, UUID, alamat aman.
- **End-to-end** (`tests/e2e/`) memakai website sungguhan lewat HTTP, persis seperti browser:
  menyimpan cookie, mengirim formulir, membaca kode OTP dari folder email sementara.
- **Email tidak diuji.** Fungsi pengirim tetap terpanggil, tetapi server uji menulis email ke
  folder sementara (`MAIL_OUTBOX_DIR`) dan kunci Resend dikosongkan, jadi tidak ada email terkirim.
- Setiap putaran memberi penanda unik pada datanya (email `…@example.test`, judul proyek), jadi
  data dari putaran sebelumnya tidak mengganggu dan database uji tidak perlu dikosongkan.
- Pengujian menolak berjalan bila `DATABASE_URL` bukan database `*_test`.

## 10. Bila kelak dipasang di server

Arsitektur ini tidak terikat pada layanan tertentu. Untuk server sungguhan cukup:
- `DATABASE_URL` diarahkan ke PostgreSQL server,
- `MAIL_FROM` memakai domain sendiri yang sudah diverifikasi di Resend,
- `MINIO_*` diarahkan ke penyimpanan S3 sungguhan (MinIO, AWS S3, dsb.) yang dicadangkan,
- siklus "hapus setiap dimatikan" milik `./dev.sh` tidak dipakai — itu hanya untuk pengembangan.

Kode aplikasi tidak perlu diubah.
