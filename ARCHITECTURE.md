# Arsitektur Sistem — Accent Bali

> Klasifikasi: INTERNAL

Dokumen ini menjelaskan bagaimana Sistem Informasi Manajemen Portofolio Accent Bali Architecture
disusun: bagian-bagiannya, bagaimana data mengalir, dan bagaimana semuanya dijalankan di laptop.
Panduan pemasangan langkah demi langkah ada di [SETUP.md](./SETUP.md); daftar endpoint API ada di
[README.md](./README.md).

---

## 1. Gambaran besar

```
                          ┌──────────────────────────── laptop pengembang ───────────────────────────┐
                          │                                                                           │
 Browser ──── HTTP ──────►│  Website Astro 5 (Node, localhost:4321)                                   │
 (Guest / User / Admin)   │   ├─ Halaman (.astro, dirender di server)                                │
                          │   ├─ Middleware  ── cek sesi, peran, akun dibekukan                       │
                          │   └─ /api/*  ──► Hono (REST API) ── Zod (validasi)                        │
                          │                      │                                                    │
                          │                      ▼ Prisma ORM                                         │
                          │   ┌───────────────────────────────────────────┐                           │
                          │   │ Docker: PostgreSQL 16 (localhost:5433)     │  ◄── ./dev.sh             │
                          │   │ volume accent-bali_postgres-data          │                           │
                          │   └───────────────────────────────────────────┘                           │
                          └──────────────┬───────────────────────────┬────────────────────────────────┘
                                         │ internet                  │ internet
                                         ▼                           ▼
                          Supabase (Auth + Storage)          Resend (email notifikasi)
                          login, kode OTP, gambar proyek
```

Sistem ini adalah **satu aplikasi** (monolit): halaman web dan API berada di project yang sama dan
berjalan dalam satu proses Node. Hanya tiga hal berada di luar proses itu:

| Bagian | Di mana | Fungsinya |
|---|---|---|
| **PostgreSQL** | Container Docker di laptop sendiri | Menyimpan seluruh data: profil, kategori, proyek, gambar, ulasan, pesan |
| **Supabase** | Layanan online | Login (Auth): daftar, masuk, kode OTP 6 digit, ganti kata sandi; dan penyimpanan file gambar (Storage, bucket `portfolio`) |
| **Resend** | Layanan online | Mengirim email notifikasi saat ada pesan kontak baru |

> Sejak perubahan ini, **database tidak lagi di Supabase**. Supabase hanya dipakai untuk login dan
> penyimpanan gambar. Data lama yang ada di database Supabase tidak ikut dipindahkan.

---

## 2. Teknologi

| Lapisan | Teknologi | Peran |
|---|---|---|
| Tampilan & server | Astro 5 (`output: 'server'`, adapter Node) | Merender halaman di server setiap kali diminta |
| API | Hono 4 | Seluruh endpoint REST di `/api/*` |
| Validasi | Zod | Memeriksa setiap data yang masuk ke API |
| ORM | Prisma 6 | Penghubung kode TypeScript dengan PostgreSQL |
| Database | PostgreSQL 16 (Docker) | Penyimpanan data utama |
| Autentikasi | Supabase Auth | Akun, sesi (cookie), kode OTP email |
| Penyimpanan file | Supabase Storage | File gambar proyek (WebP) |
| Gambar | Sharp | Mengubah unggahan menjadi WebP yang lebih kecil |
| Email | Resend | Notifikasi pesan kontak |
| Bahasa | TypeScript | Seluruh kode |

---

## 3. Struktur kode

```
accent-bali/
├── docker-compose.yml     Definisi container PostgreSQL
├── dev.sh                 Satu perintah untuk menyalakan database + website
├── .env.example           Templat konfigurasi (disalin menjadi .env, tidak masuk Git)
├── prisma/schema.prisma   Struktur database — sumber ERD laporan
└── src/
    ├── middleware.ts      Penjaga akses halaman
    ├── api/index.ts       Seluruh REST API (Hono)
    ├── lib/
    │   ├── prisma.ts      Koneksi database (satu instance untuk seluruh aplikasi)
    │   ├── supabase.ts    Klien login (berbasis cookie) dan klien Storage (service role)
    │   ├── auth.ts        Syarat kata sandi + pembuatan profil otomatis (ensureProfile)
    │   ├── image.ts       Sharp → WebP → Supabase Storage
    │   ├── email.ts       Notifikasi via Resend
    │   └── utils.ts       Slug dan format tanggal
    ├── pages/             Halaman publik, login, pengguna, dan admin/
    │   └── api/[...path].ts  Meneruskan semua request /api/* ke Hono
    ├── components/        Komponen bersama (PasswordField, OtpBoxes, Popup, FormGuard, …)
    ├── layouts/           MainLayout (publik) dan AdminLayout (dashboard)
    └── styles/global.css  Design system: warna, jarak, kelas bersama
```

---

## 4. Database

Struktur database ditulis di `prisma/schema.prisma` dan menjadi satu-satunya sumber kebenaran.
Enam tabel:

| Tabel | Isi | Relasi penting |
|---|---|---|
| `profiles` | Data tambahan akun: nama, email, peran (`USER`/`ADMIN`), status dibekukan | `id` sama dengan id akun di Supabase Auth |
| `categories` | Kategori proyek (mis. Villa) | Satu kategori → banyak proyek |
| `projects` | Proyek portofolio; `is_published` menentukan tampil/draf | Milik satu kategori; punya banyak gambar dan ulasan |
| `project_images` | Galeri gambar proyek (alamat file di Storage) | Terhapus otomatis bila proyeknya terhapus |
| `reviews` | Bintang 1–5 + komentar, status `PENDING`/`APPROVED`/`REJECTED` | Satu pengguna hanya satu ulasan per proyek |
| `contact_messages` | Pesan dari formulir kontak | `author_id` agar pengguna bisa melihat riwayat pesannya |

**Mengapa `profiles` terpisah dari akun login?** Akun (email, kata sandi, sesi) disimpan Supabase
Auth di internet, sedangkan peran dan data lain disimpan di database lokal. Keduanya dihubungkan
lewat `id` yang sama. Baris `profiles` dibuat otomatis oleh `ensureProfile()` saat akun pertama kali
dipakai, sehingga database lokal yang baru (kosong) langsung bisa dipakai dengan akun Supabase yang
sudah ada — profilnya akan dibuat ulang saat login, dengan peran awal `USER`.

**Perubahan struktur tabel**: ubah `schema.prisma`, lalu jalankan `./dev.sh` — Prisma menyamakan
tabel di database lokal (`prisma db push`). Tidak ada berkas migrasi; database lokal boleh dikosongkan
kapan saja dengan `./dev.sh reset`.

---

## 5. Alur data

### 5.1 Membuka halaman
1. Browser meminta halaman, mis. `/portfolio`.
2. **Middleware** (`src/middleware.ts`) membaca cookie sesi lewat Supabase Auth, memastikan baris
   `profiles` ada, lalu menyimpan `userId`, `role`, dan status dibekukan untuk halaman itu.
3. Middleware menjaga akses: `/admin` hanya untuk admin, akun dibekukan diarahkan ke
   `/akun-dibekukan`, admin diarahkan dari `/profil` dan `/aktivitas` ke `/admin`.
4. Halaman `.astro` mengambil data lewat Prisma dari PostgreSQL lalu dikirim sebagai HTML.

### 5.2 Memanggil API
1. Script di browser memanggil `fetch('/api/...')`.
2. `src/pages/api/[...path].ts` meneruskannya ke aplikasi **Hono** (`src/api/index.ts`).
3. Hono memeriksa sesi sendiri, lalu tiap endpoint dijaga `requireAuth` (wajib masuk dan tidak
   dibekukan) dan/atau `requireAdmin` (wajib admin).
4. Isi request divalidasi dengan **Zod**; data dibaca/ditulis lewat **Prisma**.

### 5.3 Login dan kode OTP
Daftar, masuk, verifikasi email, dan lupa/ganti kata sandi ditangani **Supabase Auth**. Kode 6 digit
dikirim oleh Supabase sesuai template email (`{{ .Token }}`, lihat SETUP.md Langkah 2.1).

### 5.4 Unggah gambar proyek
Admin mengunggah → **Sharp** mengubah ke WebP → file disimpan di **Supabase Storage** (bucket
`portfolio`) → alamat file disimpan di tabel `project_images` (PostgreSQL lokal).

### 5.5 Pesan kontak
Pengguna mengirim formulir → baris baru di `contact_messages` → **Resend** mengirim email notifikasi
ke `CONTACT_TO_EMAIL`.

---

## 6. Peran dan aturan akses

| Peran | Hak akses |
|---|---|
| Guest | Melihat proyek yang sudah dipublikasikan |
| Registered User | + memberi ulasan, mengirim pesan, melihat aktivitas sendiri |
| Admin | + kelola proyek, gambar, kategori, moderasi ulasan, pesan, bekukan pengguna |

Aturan yang dijaga di kode:
- Proyek **tidak pernah dihapus**; disembunyikan dengan status draf.
- Ulasan baru selalu `PENDING` dan baru tampil setelah disetujui admin.
- Akun yang dibekukan ditolak oleh middleware **dan** oleh API.
- Kunci rahasia (`SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `DATABASE_URL`) hanya dipakai di
  server; hanya variabel berawalan `PUBLIC_` yang boleh sampai ke browser.

---

## 7. Lingkungan pengembangan lokal

### 7.1 `docker-compose.yml`
Satu layanan, `postgres` (image `postgres:16-alpine`, container `accent-bali-postgres`):
- Port `5433` di laptop → `5432` di container, **hanya** di `127.0.0.1` sehingga tidak bisa diakses
  dari jaringan lain. Port 5433 dipilih agar tidak bentrok dengan PostgreSQL lain di laptop.
- Data disimpan di volume Docker `accent-bali_postgres-data`, jadi tetap ada walau container
  dimatikan.
- Pengguna, kata sandi, dan nama database dibaca dari `.env` (`POSTGRES_USER`, `POSTGRES_PASSWORD`,
  `POSTGRES_DB`, `POSTGRES_PORT`), dengan nilai bawaan khusus pengembangan lokal.
- `healthcheck` (`pg_isready`) memberi tahu kapan database benar-benar siap menerima koneksi.

### 7.2 `./dev.sh`

```
./dev.sh
  │
  ├─ 1. cek Docker terpasang dan berjalan
  ├─ 2. buat .env dari .env.example bila belum ada
  ├─ 3. npm install bila node_modules belum ada
  ├─ 4. docker compose up -d postgres  →  tunggu status "healthy"
  ├─ 5. prisma db push  (samakan tabel + buat ulang Prisma Client)
  └─ 6. npm run dev  (website di localhost:4321, di latar depan)
           │
        Ctrl + C ──► website berhenti ──► docker compose down ──► semua mati
                                          (volume data tetap disimpan)
```

Bila website berhenti karena error, container juga ikut dimatikan, sehingga tidak ada yang tertinggal
berjalan di latar belakang.

| Perintah | Kegunaan |
|---|---|
| `./dev.sh` | Semua langkah di atas; `Ctrl + C` mematikan website dan database |
| `./dev.sh db` | Langkah 1–5 saja; database tetap berjalan di latar belakang |
| `./dev.sh status` | Status container |
| `./dev.sh logs` | 100 baris log terakhir database |
| `./dev.sh psql` | Konsol SQL ke database lokal |
| `./dev.sh down` | Matikan container (data tetap) |
| `./dev.sh reset` | Hapus volume data (minta konfirmasi), lalu nyalakan database kosong |

### 7.3 Konfigurasi (`.env`)

| Variabel | Untuk |
|---|---|
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT` | Container PostgreSQL |
| `DATABASE_URL` | Alamat database untuk Prisma; harus cocok dengan empat nilai di atas |
| `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY` | Login dari website |
| `SUPABASE_SERVICE_ROLE_KEY` | Unggah/hapus gambar di Storage (server saja) |
| `RESEND_API_KEY`, `CONTACT_TO_EMAIL`, `CONTACT_FROM_EMAIL` | Email notifikasi |

`.env` tidak pernah masuk Git. `.env.example` hanya berisi nama variabel, nilai bawaan database
lokal, dan isian kosong untuk kunci layanan online.

---

## 8. Keterbatasan yang perlu diketahui

- **Login dan gambar tetap butuh internet**, karena Supabase dan Resend adalah layanan online.
  Tanpa kunci Supabase di `.env`, halaman akan menampilkan error `supabaseUrl is required`.
- **Data database tidak dibagi antar-laptop.** Setiap laptop punya database lokalnya sendiri.
  Proyek, kategori, dan ulasan yang dibuat di satu laptop tidak muncul di laptop lain.
- **Akun admin perlu diatur ulang di database baru.** Setelah login pertama di database lokal yang
  kosong, ubah `role` menjadi `ADMIN` lewat `npm run db:studio` (SETUP.md Langkah 3.6).
- Database lokal ini untuk pengembangan dan demo. Bila kelak website dipasang di server, database
  produksi perlu disiapkan terpisah.
