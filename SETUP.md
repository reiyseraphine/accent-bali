# Panduan Pemasangan — MacBook Air M1

Panduan ini menganggap laptop Anda **belum terpasang apa pun selain VS Code**. Ikuti berurutan. Perkiraan waktu total: 45–60 menit.

Semua perintah dijalankan di **Terminal**. Cara membukanya: tekan `Cmd + Space`, ketik `Terminal`, tekan Enter. Anda juga bisa memakai terminal bawaan VS Code lewat menu **Terminal → New Terminal**.

> **Catatan tentang menyalin perintah:** salin satu baris, tempel ke Terminal, tekan Enter, tunggu selesai, baru lanjut ke baris berikutnya.

---

## Bagian 1 — Menyiapkan komputer

### Langkah 1.1 — Pasang Homebrew

Homebrew adalah pengelola paket untuk macOS. Semua perangkat lunak lain akan dipasang lewat ini.

```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
```

Saat diminta, ketik kata sandi Mac Anda (**tidak akan terlihat saat diketik** — itu normal), lalu Enter. Tekan Enter lagi bila diminta konfirmasi.

Setelah selesai, Homebrew akan menampilkan pesan **"Next steps"**. Pada Mac M1 Anda harus menjalankan dua baris ini:

```bash
echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> ~/.zprofile
```

```bash
eval "$(/opt/homebrew/bin/brew shellenv)"
```

Pastikan berhasil:

```bash
brew --version
```

Jika muncul nomor versi (mis. `Homebrew 4.x.x`), lanjut.

---

### Langkah 1.2 — Pasang Node.js

Node.js adalah runtime JavaScript yang menjalankan Astro dan Hono.

```bash
brew install node@22
```

```bash
echo 'export PATH="/opt/homebrew/opt/node@22/bin:$PATH"' >> ~/.zshrc
```

```bash
source ~/.zshrc
```

Periksa:

```bash
node -v && npm -v
```

Harus muncul `v22.x.x` dan versi npm. **Node 18 ke atas wajib** — Astro 5 tidak jalan di bawah itu.

---

### Langkah 1.3 — Pasang Git

```bash
brew install git
```

```bash
git --version
```

Atur identitas Anda (dipakai saat menyimpan riwayat perubahan):

```bash
git config --global user.name "Putu Merry Suryaputri"
```

```bash
git config --global user.email "email-anda@contoh.com"
```

---

## Bagian 2 — Menyiapkan layanan online

Tiga layanan ini gratis dan tidak memerlukan kartu kredit.

### Langkah 2.1 — Buat proyek Supabase (database + login + penyimpanan gambar)

1. Buka [supabase.com](https://supabase.com) → **Start your project** → daftar dengan akun GitHub atau email.
2. Klik **New Project**.
3. Isi:
   - **Name**: `accent-bali`
   - **Database Password**: buat kata sandi kuat — **salin dan simpan di tempat aman**, Anda akan memerlukannya sebentar lagi dan tidak bisa dilihat ulang.
   - **Region**: `Southeast Asia (Singapore)` — paling dekat dari Bali.
4. Klik **Create new project**. Tunggu ±2 menit sampai proses selesai.

**Ambil kunci API:**

Masuk ke **Project Settings** (ikon gerigi) → **API**. Catat tiga nilai berikut:

| Yang dicari di halaman | Untuk diisi ke |
|---|---|
| Project URL | `PUBLIC_SUPABASE_URL` |
| `anon` `public` key | `PUBLIC_SUPABASE_ANON_KEY` |
| `service_role` key (klik *Reveal*) | `SUPABASE_SERVICE_ROLE_KEY` |

> `service_role` adalah kunci rahasia dengan akses penuh. Jangan pernah dibagikan atau diunggah ke GitHub.

**Ambil alamat database:**

Masuk ke **Project Settings** → **Database** → bagian **Connection string** → pilih tab **URI**.

Anda butuh dua bentuk:
- **Transaction pooler** (port `6543`) → untuk `DATABASE_URL`
- **Session pooler / Direct connection** (port `5432`) → untuk `DIRECT_URL`

Ganti bagian `[YOUR-PASSWORD]` pada kedua alamat itu dengan kata sandi database yang Anda buat di langkah 3.

**Buat tempat penyimpanan gambar:**

1. Menu kiri → **Storage** → **New bucket**.
2. Nama bucket: `portfolio` (harus persis, huruf kecil semua).
3. Aktifkan **Public bucket** → **Create bucket**.

**Atur verifikasi email:**

Menu kiri → **Authentication** → **Sign In / Providers** → **Email**.

- **Confirm email** biarkan **menyala** bila Anda ingin memakai alur verifikasi kode 6 digit
  yang ada di website (halaman `/verifikasi`).
- Matikan bila ingin akun langsung aktif tanpa verifikasi. Website tetap berjalan; pengguna
  langsung masuk setelah menekan **Buat akun**.

**Penting — ubah template email agar mengirim KODE, bukan tautan:**

Sistem ini memakai kode 6 digit (kotak-kotak), bukan tautan konfirmasi. Karena itu template
email Supabase harus diubah:

1. Menu kiri → **Authentication** → **Emails** → tab **Templates**.
2. Buka template **Confirm signup**, lalu ganti isinya sehingga memakai `{{ .Token }}`:

```html
<h2>Kode verifikasi Accent Bali</h2>
<p>Masukkan kode berikut di halaman verifikasi:</p>
<p style="font-size:28px;letter-spacing:6px"><strong>{{ .Token }}</strong></p>
<p>Kode berlaku selama 1 jam.</p>
```

3. Lakukan hal yang sama untuk template **Magic Link** — template inilah yang dipakai
   fitur **Lupa kata sandi** dan **Ganti kata sandi** di halaman profil.

> Bila langkah ini dilewati, email yang datang hanya berisi tautan dan kotak kode di website
> tidak akan pernah cocok. Inilah penyebab verifikasi terasa "kadang error".

---

### Langkah 2.2 — Buat akun Resend (pengiriman email)

1. Buka [resend.com](https://resend.com) → daftar.
2. Menu **API Keys** → **Create API Key** → beri nama `accent-bali` → **Add**.
3. Salin kunci yang muncul (diawali `re_`). **Kunci ini hanya tampil sekali.**

Untuk pengembangan, alamat pengirim `onboarding@resend.dev` sudah bisa dipakai tanpa verifikasi domain — cukup untuk kebutuhan Tugas Akhir.

---

## Bagian 3 — Menjalankan project

### Langkah 3.1 — Letakkan folder project

Unduh dan ekstrak `accent-bali.zip`. Pindahkan foldernya ke folder Documents agar mudah dicari.

Buka Terminal, lalu masuk ke folder project:

```bash
cd ~/Documents/accent-bali
```

Jika lokasinya berbeda, cara termudah: ketik `cd ` (dengan spasi di belakang), lalu **seret folder project dari Finder ke jendela Terminal** — alamatnya terisi otomatis. Tekan Enter.

Pastikan Anda di tempat yang benar:

```bash
ls
```

Harus terlihat `package.json`, `prisma`, `src`, dan lainnya.

---

### Langkah 3.2 — Pasang dependencies

```bash
npm install
```

Proses ini mengunduh semua pustaka yang dibutuhkan (±2–3 menit). Muncul beberapa `warn` itu wajar.

---

### Langkah 3.3 — Isi berkas konfigurasi

Salin templat konfigurasi:

```bash
cp .env.example .env
```

Buka project di VS Code:

```bash
code .
```

> Jika perintah `code` tidak dikenali: buka VS Code, tekan `Cmd + Shift + P`, ketik `shell command`, pilih **Shell Command: Install 'code' command in PATH**, lalu ulangi.

Di VS Code, buka berkas `.env` dan isi dengan nilai yang Anda catat tadi:

```env
DATABASE_URL="postgresql://postgres.abcdefgh:KataSandiAnda@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres?pgbouncer=true"
DIRECT_URL="postgresql://postgres.abcdefgh:KataSandiAnda@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres"

PUBLIC_SUPABASE_URL="https://abcdefgh.supabase.co"
PUBLIC_SUPABASE_ANON_KEY="eyJhbGciOi..."
SUPABASE_SERVICE_ROLE_KEY="eyJhbGciOi..."

RESEND_API_KEY="re_xxxxxxxxxx"
CONTACT_TO_EMAIL="email-anda@contoh.com"
CONTACT_FROM_EMAIL="onboarding@resend.dev"
```

Simpan dengan `Cmd + S`.

> Isi `CONTACT_TO_EMAIL` dengan email pribadi Anda dulu supaya bisa menguji apakah notifikasi benar-benar masuk.

---

### Langkah 3.4 — Buat tabel di database

```bash
npx prisma generate
```

```bash
npx prisma db push
```

Perintah kedua membaca `prisma/schema.prisma` dan membuat seluruh tabel di Supabase. Jika berhasil, muncul `Your database is now in sync with your Prisma schema.`

> Database sengaja dibiarkan **kosong** — tidak ada kategori, proyek, atau akun bawaan.
> Semua isi website adalah data yang Anda masukkan sendiri lewat dashboard admin.

---

### Langkah 3.5 — Jalankan website

```bash
npm run dev
```

Buka browser ke **http://localhost:4321**

Website sudah hidup. Untuk menghentikannya, tekan `Ctrl + C` di Terminal.

---

### Langkah 3.6 — Buat akun administrator

Ini langkah terakhir dan penting — tanpa ini Anda tidak bisa masuk ke dashboard.

1. Di website, buka **Daftar** → isi nama, email, kata sandi → **Buat akun**.
2. Buka dashboard Supabase → menu **Table Editor** → pilih tabel **`profiles`**.
3. Cari baris dengan email Anda → klik kolom **`role`** → ubah dari `USER` menjadi `ADMIN` → simpan.
4. Kembali ke website, keluar lalu masuk lagi.

Setelah masuk, administrator **langsung diarahkan ke dashboard** di
**http://localhost:4321/admin**, bukan ke halaman depan.

Langkah pertama di dashboard: buka menu **Kategori** dan buat minimal satu kategori
(mis. `Villa`), karena setiap proyek wajib memiliki kategori.

**Menambahkan pengguna secara manual lewat Supabase**

Boleh dilakukan: **Authentication → Users → Add user**. Sistem tidak akan error lagi —
baris di tabel `profiles` dibuat otomatis saat akun tersebut dipakai pertama kali.
Bila ingin akun itu langsung bisa masuk, centang **Auto Confirm User** saat membuatnya.

---

## Alur kerja harian

Setiap kali ingin melanjutkan mengerjakan:

```bash
cd ~/Documents/accent-bali
npm run dev
```

Perintah lain yang berguna:

| Perintah | Kegunaan |
|---|---|
| `npm run dev` | Jalankan website di mode pengembangan |
| `npm run build` | Build untuk produksi |
| `npm run db:studio` | Buka Prisma Studio — lihat & edit isi database lewat browser |
| `npm run db:push` | Terapkan perubahan `schema.prisma` ke database |
| `npm run db:generate` | Buat ulang Prisma Client setelah `schema.prisma` berubah |

---

## Menyimpan pekerjaan dengan Git

Sangat disarankan agar pekerjaan Anda tidak hilang dan progresnya terlacak.

```bash
git init
```

```bash
git add .
```

```bash
git commit -m "Versi awal sistem manajemen portofolio"
```

Berkas `.env` **tidak akan ikut tersimpan** karena sudah tercantum di `.gitignore` — memang begitu seharusnya, karena berisi kunci rahasia.

Untuk mengunggah ke GitHub: buat repository baru di [github.com](https://github.com) (pilih **Private**), lalu ikuti perintah yang ditampilkan GitHub di bagian *"…or push an existing repository"*.

Setelah itu, biasakan menyimpan setiap kali selesai satu bagian:

```bash
git add . && git commit -m "Menambahkan fitur moderasi ulasan"
```

---

## Bila terjadi masalah

**`command not found: brew`**
Jalankan `eval "$(/opt/homebrew/bin/brew shellenv)"`, lalu tutup dan buka ulang Terminal.

**`command not found: npm`**
Node belum masuk PATH. Jalankan `source ~/.zshrc`, lalu periksa dengan `node -v`.

**`Can't reach database server` saat `prisma db push`**
Periksa `DATABASE_URL` dan `DIRECT_URL` di `.env`. Penyebab paling umum: `[YOUR-PASSWORD]` belum diganti dengan kata sandi asli, atau ada spasi tersisip di dalam tanda kutip.

**Error `prepared statement already exists`**
Pastikan `DATABASE_URL` memakai port `6543` dan diakhiri `?pgbouncer=true`.

**Gambar gagal diunggah**
Periksa bucket Supabase bernama persis `portfolio` dan statusnya **Public**. Periksa juga `SUPABASE_SERVICE_ROLE_KEY` sudah terisi.

**Email tidak terkirim**
Cek `RESEND_API_KEY` benar. Selama masih memakai `onboarding@resend.dev`, Resend hanya mengirim ke alamat email yang terdaftar di akun Resend Anda.

**Sudah `ADMIN` tapi menu Dashboard tidak muncul**
Keluar lalu masuk kembali. Peran dibaca saat sesi dibuat.

**Port 4321 sudah dipakai**
Jalankan `npm run dev -- --port 3000`, lalu buka `http://localhost:3000`.

**Halaman error setelah mengubah `schema.prisma`**
Jalankan `npx prisma generate` lalu `npx prisma db push`, kemudian nyalakan ulang `npm run dev`.

**Kode verifikasi selalu ditolak**
Template email Supabase masih mengirim tautan. Ubah template **Confirm signup** dan
**Magic Link** agar memakai `{{ .Token }}` (lihat Langkah 2.1).

**Menambah user manual di Supabase lalu website error**
Sudah tidak terjadi lagi: profil dibuat otomatis. Bila tetap bermasalah, periksa apakah
tabel `profiles` sudah ada dengan menjalankan `npx prisma db push`.

**Akun terlanjur dibekukan (banned) dan ingin dibuka**
Buka dashboard admin → **Pengguna** → klik nama pengguna → **Aktifkan kembali**.
Bisa juga lewat Supabase Table Editor: tabel `profiles`, ubah `is_banned` menjadi `false`.
