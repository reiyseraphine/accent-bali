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

Setiap kali dijalankan, perintah ini:
1. membuat berkas konfigurasi `.env` dari `.env.example` bila belum ada,
2. memasang dependencies (`npm install`) bila belum ada (±2–3 menit pertama kali),
3. menyalakan dua container Docker yang **baru**: **PostgreSQL** (database) dan **MinIO**
   (penyimpanan gambar),
4. membuat seluruh tabel dari `prisma/schema.prisma`,
5. mengisi **data awal** (seeder `scripts/seed.mjs`, ±1 detik): data dari folder `temp/` ditambah
   data contoh sintetis sampai terasa seperti website yang sudah lama berjalan — 120 proyek (12 draf), ±500 akun, 12.000 ulasan (tepat 100 per proyek: ±80% disetujui, ±12% menunggu, ±8% ditolak), 300 pesan kontak, dan ±700 foto proyek (URL foto Wikimedia Commons sesuai kategori, bukan berkas di MinIO),
6. menjalankan website di **http://localhost:4321**.

Tekan **`Ctrl + C`** untuk mematikan **website, database, dan MinIO sekaligus**.

> **Data selalu mulai dari awal.** Setiap `./dev.sh` dinyalakan, database dan MinIO dibuat baru
> lalu diisi seeder dari folder `temp/`. Setiap kali dimatikan (`Ctrl + C`), seluruh isinya
> **dihapus** — akun, proyek, ulasan, pesan, dan gambar yang Anda buat selama website berjalan
> tidak dibawa ke sesi berikutnya.

Akun dari seeder (hanya untuk lokal):

| Akun | Email | Kata sandi |
|---|---|---|
| Administrator | `admin@example.test` | `Admin12345` |
| Semua akun lain (±500, mis. `anonim1@example.test`; daftar lengkap di **Pengguna**) | email akun itu | `Pengguna123` |

> Website tidak mengirim email sungguhan. Kode verifikasi dan notifikasi pesan kontak **dicetak di
> terminal** tempat `./dev.sh` berjalan (lihat Langkah 2.3), jadi alamat email apa pun boleh dipakai
> saat mendaftar.

Foto proyek dari seeder dimuat langsung dari Wikimedia Commons (butuh internet; keterangan di bawah
foto menyebut pemotret dan lisensinya). Gambar yang Anda unggah lewat dashboard disimpan di MinIO.

Konsol MinIO (melihat berkas gambar yang diunggah): **http://localhost:9001**, login `accent` /
`accent_dev_minio` (nilai bawaan di `.env.example`).

---

### Langkah 2.3 — Kode verifikasi muncul di terminal

Website tidak memakai layanan email apa pun. Setiap "email" — kode verifikasi pendaftaran, kode lupa
kata sandi, dan notifikasi pesan kontak untuk admin — dicetak di terminal tempat `./dev.sh` berjalan,
seperti ini:

```
┌─ EMAIL (tidak dikirim — hanya dicatat di terminal) ──────────────
│ Kepada   : nama@example.test
│ Subjek   : Kode verifikasi Accent Bali
│
│ Masukkan kode berikut di halaman verifikasi untuk mengaktifkan akun Anda:
│
│ KODE: 123456
│
│ Kode berlaku selama 1 jam.
└───────────────────────────────────────────────────────────────────
```

Salin angka setelah `KODE:` ke halaman verifikasi. Tidak ada kunci API atau akun layanan online yang
perlu diisi.

---

### Langkah 2.4 — Buat akun administrator

Seeder sudah membuat administrator `admin@example.test` / `Admin12345` — cukup masuk dengan akun
itu. Bila ingin memakai akun Anda sendiri sebagai administrator:

1. Di website, buka **Daftar** → isi nama, email, kata sandi → **Buat akun**.
2. Lihat terminal `./dev.sh`: salin 6 digit setelah `KODE:` (Langkah 2.3), lalu masukkan di halaman
   verifikasi. Anda langsung masuk.
3. Di **Terminal baru** (biarkan `./dev.sh` tetap berjalan), jadikan akun itu administrator:

   ```bash
   ./dev.sh admin email-anda@example.test
   ```

4. Muat ulang halaman website — menu admin langsung muncul.

Karena data dihapus setiap kali `./dev.sh` dimatikan, langkah 1–3 perlu diulang setiap sesi.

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
| `./dev.sh` | Database + MinIO baru, seeder, website; `Ctrl + C` mematikan dan **menghapus** semuanya |
| `./dev.sh db` | Sama seperti `./dev.sh` tetapi tanpa website; layanan tetap berjalan di latar belakang |
| `./dev.sh admin EMAIL` | Jadikan akun EMAIL sebagai administrator |
| `./dev.sh status` | Cek container yang berjalan |
| `./dev.sh logs` | Log database (`./dev.sh logs minio` untuk MinIO) |
| `./dev.sh psql` | Buka konsol SQL |
| `./dev.sh down` | Matikan container dan **hapus** isi database & MinIO |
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

Berkas `.env` dan folder `temp/` (data sumber seeder) **tidak ikut tersimpan** karena sudah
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

**Kode verifikasi tidak muncul**
Kode tidak dikirim ke email — lihat terminal tempat `./dev.sh` berjalan, cari kotak
`EMAIL (tidak dikirim …)` dan baris `KODE:`. Bila Anda meminta kode lagi kurang dari 1 menit
setelahnya, kode baru belum dibuat (ada jeda 1 menit).

**Kode verifikasi ditolak**
Kode berlaku 1 jam dan hangus setelah 5 kali salah. Kode lama juga tidak berlaku lagi setelah Anda
meminta kode baru — selalu pakai email yang paling baru.

**`seed: GAGAL` saat `./dev.sh` dinyalakan**
Biasanya MinIO belum siap atau port 9000 dipakai program lain. Matikan dengan `Ctrl + C` lalu
jalankan `./dev.sh` lagi. Bila port bentrok, ganti `MINIO_PORT` (dan `MINIO_CONSOLE_PORT` untuk
9001) di `.env`.

**`Terlalu banyak percobaan masuk yang gagal`**
Kata sandi salah 5 kali dalam 15 menit membuat email itu dikunci 15 menit — kata sandi yang benar
pun ditolak sampai waktunya habis. Tunggu, atau pakai **Lupa kata sandi**: setelah kata sandi
baru disimpan, kuncinya langsung terbuka. Menyalakan ulang `./dev.sh` juga menghapus semua kunci.

**Gambar gagal diunggah atau tidak tampil**
Gambar disimpan di MinIO. Periksa MinIO berjalan dengan `./dev.sh status` dan lihat isinya di
konsol http://localhost:9001.

**Halaman error setelah mengubah `schema.prisma` (mis. `Argument id is missing` atau `Unknown argument`)**
Website yang sedang berjalan masih memakai Prisma Client versi lama — Prisma Client hanya dibaca
sekali saat website dinyalakan. Matikan dengan `Ctrl + C`, lalu jalankan `./dev.sh` lagi: tabel
disamakan, Prisma Client dibuat ulang, dan website menyala dengan versi baru.

**Akun terlanjur dibekukan (banned) dan ingin dibuka**
Buka dashboard admin → **Pengguna** → klik nama pengguna → **Aktifkan kembali**.
Bisa juga lewat `npm run db:studio`: tabel `Profile`, ubah `isBanned` menjadi `false`.
