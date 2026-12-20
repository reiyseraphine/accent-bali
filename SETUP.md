# Panduan Pemasangan — MacBook Air M1

Panduan ini menganggap laptop Anda **belum terpasang apa pun selain VS Code**. Ikuti berurutan. Perkiraan waktu total: 30–45 menit.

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

## Bagian 2 — Menjalankan project

Tidak perlu membuat akun layanan online apa pun. Database, login, email, dan penyimpanan gambar
semuanya berjalan di laptop Anda sendiri.

### Langkah 2.1 — Letakkan folder project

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

Harus terlihat `package.json`, `dev.sh`, `prisma`, `src`, dan lainnya.

---

### Langkah 2.2 — Nyalakan semuanya dengan satu perintah

Pastikan Docker Desktop sudah berjalan, lalu:

```bash
./dev.sh
```

Pada kali pertama, perintah ini:
1. membuat berkas konfigurasi `.env` dari `.env.example` (semua nilainya sudah siap pakai),
2. memasang dependencies (`npm install`, ±2–3 menit; beberapa `warn` itu wajar),
3. menyalakan container Docker **PostgreSQL** (database),
4. membaca `prisma/schema.prisma` dan membuat seluruh tabel
   (muncul `Your database is now in sync with your Prisma schema.`),
5. menjalankan website di **http://localhost:4321**.

Tekan **`Ctrl + C`** untuk mematikan **website dan database sekaligus**. Data di database
dan gambar yang diunggah tetap tersimpan dan muncul lagi saat `./dev.sh` dijalankan berikutnya.

> Database sengaja dibiarkan **kosong** — tidak ada kategori, proyek, atau akun bawaan.
> Semua isi website adalah data yang Anda masukkan sendiri lewat dashboard admin.

---

### Langkah 2.3 — Isi kunci Resend untuk email

Kode verifikasi dan notifikasi pesan kontak dikirim lewat [Resend](https://resend.com).

1. Daftar di resend.com → menu **API Keys** → **Create API Key** → salin kuncinya (diawali `re_`).
2. Buka berkas `.env` di VS Code dan isi:

   ```env
   RESEND_API_KEY="re_xxxxxxxx"
   ```

3. Simpan, lalu matikan `./dev.sh` dengan `Ctrl + C` dan jalankan lagi (`.env` dibaca saat menyala).

> **Jangan pernah** menulis kunci ini di kode atau mengirimkannya ke orang lain. Bila terlanjur
> tersebar, hapus kunci itu di Resend dan buat yang baru.

> Dengan pengirim bawaan `onboarding@resend.dev`, Resend kemungkinan hanya mengirim ke email
> pemilik akun Resend. Untuk mencoba, daftar di website memakai email itu. Agar email sampai ke
> pengguna lain, verifikasi domain sendiri di Resend lalu ganti `MAIL_FROM` di `.env`.

---

### Langkah 2.4 — Buat akun administrator

Ini langkah terakhir dan penting — tanpa ini Anda tidak bisa masuk ke dashboard.

1. Di website, buka **Daftar** → isi nama, email, kata sandi → **Buat akun**.
2. Buka kotak masuk email Anda, buka email **Kode verifikasi Accent Bali**, salin 6 digit kodenya,
   lalu masukkan di halaman verifikasi. Anda langsung masuk.
3. Di **Terminal baru** (biarkan `./dev.sh` tetap berjalan), jadikan akun itu administrator:

   ```bash
   ./dev.sh admin email-anda@example.test
   ```

4. Muat ulang halaman website — menu admin langsung muncul.

Administrator yang masuk **langsung diarahkan ke dashboard** di
**http://localhost:4321/admin**, bukan ke halaman depan.

Langkah pertama di dashboard: buka menu **Kategori** dan buat minimal satu kategori
(mis. `Villa`), karena setiap proyek wajib memiliki kategori.

---

## Alur kerja harian

Setiap kali ingin melanjutkan mengerjakan (Docker Desktop sudah berjalan):

```bash
cd ~/Documents/accent-bali
./dev.sh
```

Selesai bekerja: tekan `Ctrl + C`.

| Perintah | Kegunaan |
|---|---|
| `./dev.sh` | Nyalakan database + website; `Ctrl + C` mematikan semuanya |
| `./dev.sh db` | Hanya nyalakan database (tetap berjalan di latar belakang) |
| `./dev.sh admin EMAIL` | Jadikan akun EMAIL sebagai administrator |
| `./dev.sh status` | Cek container yang berjalan |
| `./dev.sh logs` | Log database |
| `./dev.sh psql` | Buka konsol SQL |
| `./dev.sh down` | Matikan container (data tetap tersimpan) |
| `./dev.sh reset` | **Hapus semua data dan gambar**, lalu mulai dari database kosong |
| `npm run dev` | Jalankan website saja (container harus sudah menyala: `./dev.sh db`) |
| `npm test` | Jalankan seluruh pengujian otomatis (butuh Docker berjalan) |
| `npm run build` | Build untuk produksi |
| `npm run db:studio` | Buka Prisma Studio — lihat & edit isi database lewat browser |

---

## Menyimpan pekerjaan dengan Git

Sangat disarankan agar pekerjaan Anda tidak hilang dan progresnya terlacak.

```bash
git add . && git commit -m "Menambahkan fitur moderasi ulasan"
```

Berkas `.env` dan folder `uploads/` (gambar yang diunggah) **tidak ikut tersimpan** karena sudah
tercantum di `.gitignore`.

---

## Bila terjadi masalah

**`command not found: brew`**
Jalankan `eval "$(/opt/homebrew/bin/brew shellenv)"`, lalu tutup dan buka ulang Terminal.

**`command not found: npm`**
Node belum masuk PATH. Jalankan `source ~/.zshrc`, lalu periksa dengan `node -v`.

**`Docker belum berjalan` saat `./dev.sh`**
Buka aplikasi Docker Desktop, tunggu ikon paus berhenti bergerak, lalu ulangi.

**`Can't reach database server`**
Database belum menyala. Jalankan `./dev.sh` (atau `./dev.sh db`). Periksa juga `DATABASE_URL` di
`.env` sama dengan contoh di `.env.example`.

**Port 5433 sudah dipakai**
Ganti `POSTGRES_PORT` dan angka port yang sama di `DATABASE_URL` di `.env`, lalu jalankan
`./dev.sh down` dan `./dev.sh`.

**Port 4321 sudah dipakai**
Ada website lain (atau `./dev.sh` lain) yang masih berjalan. Tutup dulu, atau jalankan
`./dev.sh db` lalu `npm run dev -- --port 3000` dan buka `http://localhost:3000`.

**Kode verifikasi tidak datang**
- Periksa folder spam.
- Pastikan `RESEND_API_KEY` di `.env` terisi, lalu nyalakan ulang `./dev.sh`. Bila kosong,
  `./dev.sh` menampilkan peringatan.
- Buka dashboard Resend → **Emails**: bila email tercatat ditolak, alamat tujuan bukan email
  pemilik akun Resend (lihat Langkah 2.3) — verifikasi domain sendiri atau daftar memakai email itu.

**Kode verifikasi ditolak**
Kode berlaku 1 jam dan hangus setelah 5 kali salah. Kode lama juga tidak berlaku lagi setelah Anda
meminta kode baru — selalu pakai email yang paling baru.

**`./dev.sh` gagal dengan pesan tentang kolom `password_hash`**
Database Anda masih berisi data dari versi lama. Jalankan `./dev.sh reset` (menghapus semua data
lokal) lalu `./dev.sh`.

**`Terlalu banyak percobaan masuk yang gagal`**
Kata sandi salah 5 kali dalam 15 menit membuat email itu dikunci 15 menit — kata sandi yang benar
pun ditolak sampai waktunya habis. Tunggu, atau pakai **Lupa kata sandi**: setelah kata sandi
baru disimpan, kuncinya langsung terbuka. Menyalakan ulang `./dev.sh` juga menghapus semua kunci.

**Gambar gagal diunggah**
Pastikan folder project bisa ditulisi. Gambar disimpan di folder `uploads/` di dalam project.

**Halaman error setelah mengubah `schema.prisma` (mis. `Argument id is missing` atau `Unknown argument`)**
Website yang sedang berjalan masih memakai Prisma Client versi lama — Prisma Client hanya dibaca
sekali saat website dinyalakan. Matikan dengan `Ctrl + C`, lalu jalankan `./dev.sh` lagi: tabel
disamakan, Prisma Client dibuat ulang, dan website menyala dengan versi baru.

**Akun terlanjur dibekukan (banned) dan ingin dibuka**
Buka dashboard admin → **Pengguna** → klik nama pengguna → **Aktifkan kembali**.
Bisa juga lewat `npm run db:studio`: tabel `Profile`, ubah `isBanned` menjadi `false`.
