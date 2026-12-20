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

### Langkah 1.4 — Pasang Docker Desktop

Database dijalankan di laptop Anda sendiri, di dalam Docker.

```bash
brew install --cask docker
```

Buka aplikasi **Docker** dari Launchpad, setujui izin yang diminta, lalu tunggu sampai ikon paus di
menu bar berhenti bergerak. Periksa:

```bash
docker compose version
```

> Docker Desktop harus **sedang berjalan** setiap kali Anda mengerjakan project ini.

---

## Bagian 2 — Menyiapkan layanan online

Tiga layanan ini gratis dan tidak memerlukan kartu kredit.

### Langkah 2.1 — Buat proyek Supabase (login + penyimpanan gambar)

> Database **tidak** memakai Supabase lagi — database berjalan lokal di Docker (Langkah 3.4).
> Supabase hanya dipakai untuk login (Auth) dan penyimpanan gambar (Storage).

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
# Bagian database sudah terisi untuk Docker lokal — biarkan apa adanya.
POSTGRES_USER="accent"
POSTGRES_PASSWORD="accent_dev"
POSTGRES_DB="accent_bali"
POSTGRES_PORT="5433"
DATABASE_URL="postgresql://accent:accent_dev@localhost:5433/accent_bali?schema=public"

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

### Langkah 3.4 — Nyalakan database dan website sekaligus

Pastikan Docker Desktop sudah berjalan, lalu:

```bash
./dev.sh
```

Satu perintah ini:
1. menyalakan PostgreSQL di Docker (alamat `localhost:5433`) dan menunggu sampai siap,
2. membaca `prisma/schema.prisma` dan membuat/menyamakan seluruh tabel
   (muncul `Your database is now in sync with your Prisma schema.`),
3. menjalankan website (`npm run dev`) di **http://localhost:4321**.

Tekan **`Ctrl + C`** untuk mematikan **website dan database sekaligus**. Data di database tetap
tersimpan dan muncul lagi saat `./dev.sh` dijalankan berikutnya.

Perintah lain dari `./dev.sh`:

| Perintah | Kegunaan |
|---|---|
| `./dev.sh` | Nyalakan database + samakan tabel + jalankan website; `Ctrl + C` mematikan semuanya |
| `./dev.sh db` | Hanya nyalakan database (tetap berjalan di latar belakang) |
| `./dev.sh status` | Cek apakah database berjalan |
| `./dev.sh logs` | Lihat log database |
| `./dev.sh psql` | Buka konsol SQL |
| `./dev.sh down` | Matikan database (data tetap tersimpan) |
| `./dev.sh reset` | **Hapus semua data** lalu mulai dari database kosong |

> Database sengaja dibiarkan **kosong** — tidak ada kategori, proyek, atau akun bawaan.
> Semua isi website adalah data yang Anda masukkan sendiri lewat dashboard admin.

---

### Langkah 3.5 — Buka website

Setelah `./dev.sh` menampilkan alamat `http://localhost:4321`, buka alamat itu di browser.

Website sudah hidup. Untuk menghentikannya, tekan `Ctrl + C` di Terminal tempat `./dev.sh` berjalan.

> Ingin menjalankan website saja tanpa skrip? Nyalakan database dengan `./dev.sh db`, lalu
> `npm run dev`. Matikan database dengan `./dev.sh down`.

---

### Langkah 3.6 — Buat akun administrator

Ini langkah terakhir dan penting — tanpa ini Anda tidak bisa masuk ke dashboard.

1. Di website, buka **Daftar** → isi nama, email, kata sandi → **Buat akun**.
2. Di Terminal baru jalankan `npm run db:studio` — Prisma Studio terbuka di browser.
3. Pilih tabel **`Profile`** → cari baris dengan email Anda → klik kolom **`role`** → ubah dari
   `USER` menjadi `ADMIN` → **Save 1 change**.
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

Setiap kali ingin melanjutkan mengerjakan (Docker Desktop sudah berjalan):

```bash
cd ~/Documents/accent-bali
./dev.sh
```

Selesai bekerja: tekan `Ctrl + C`.

Perintah lain yang berguna:

| Perintah | Kegunaan |
|---|---|
| `./dev.sh` | Nyalakan database + website; `Ctrl + C` mematikan semuanya |
| `npm run dev` | Jalankan website saja (database harus sudah menyala: `./dev.sh db`) |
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

**`Can't reach database server`**
Database belum menyala. Buka Docker Desktop, lalu jalankan `./dev.sh`. Periksa juga
`DATABASE_URL` di `.env` sama dengan contoh di `.env.example`.

**`Docker belum berjalan` saat `./dev.sh`**
Buka aplikasi Docker Desktop, tunggu ikon paus berhenti bergerak, lalu ulangi.

**Port 5433 sudah dipakai**
Ganti `POSTGRES_PORT` di `.env` (mis. `5434`) dan angka port yang sama di `DATABASE_URL`, lalu
jalankan `./dev.sh down` dan `./dev.sh`.

**Website menampilkan error `supabaseUrl is required`**
Kunci Supabase di `.env` masih kosong. Isi `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY` dan
`SUPABASE_SERVICE_ROLE_KEY` (Langkah 2.1 dan 3.3), lalu jalankan ulang `./dev.sh`.

**Gambar gagal diunggah**
Periksa bucket Supabase bernama persis `portfolio` dan statusnya **Public**. Periksa juga `SUPABASE_SERVICE_ROLE_KEY` sudah terisi.

**Email tidak terkirim**
Cek `RESEND_API_KEY` benar. Selama masih memakai `onboarding@resend.dev`, Resend hanya mengirim ke alamat email yang terdaftar di akun Resend Anda.

**Sudah `ADMIN` tapi menu Dashboard tidak muncul**
Keluar lalu masuk kembali. Peran dibaca saat sesi dibuat.

**Port 4321 sudah dipakai**
Jalankan `npm run dev -- --port 3000`, lalu buka `http://localhost:3000`.

**Halaman error setelah mengubah `schema.prisma`**
Matikan dengan `Ctrl + C`, lalu jalankan `./dev.sh` lagi — tabel disamakan dan Prisma Client dibuat ulang otomatis.

**Kode verifikasi selalu ditolak**
Template email Supabase masih mengirim tautan. Ubah template **Confirm signup** dan
**Magic Link** agar memakai `{{ .Token }}` (lihat Langkah 2.1).

**Menambah user manual di Supabase lalu website error**
Sudah tidak terjadi lagi: profil dibuat otomatis. Bila tetap bermasalah, periksa apakah
tabel `profiles` sudah ada dengan menjalankan `./dev.sh`.

**Akun terlanjur dibekukan (banned) dan ingin dibuka**
Buka dashboard admin → **Pengguna** → klik nama pengguna → **Aktifkan kembali**.
Bisa juga lewat `npm run db:studio`: tabel `Profile`, ubah `isBanned` menjadi `false`.
