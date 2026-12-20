# Catatan Revisi

Daftar perubahan terhadap permintaan revisi, beserta berkas yang disentuh.
Nomor mengikuti urutan pada catatan revisi yang diberikan. Revisi terbaru (Desember 2026)
ada di bagian [Revisi Desember 2026](#revisi-desember-2026--sistem-berjalan-lokal).

---

## Yang harus dijalankan setelah membuka folder ini

Pastikan Docker Desktop berjalan, lalu:

```bash
./dev.sh
```

Perintah ini memasang dependencies, menyalakan database dan MinIO yang baru, membuat tabel,
mengisi data awal dari folder `temp/`, lalu menjalankan website. `Ctrl + C` mematikan semuanya dan
menghapus isinya — sesi berikutnya mulai lagi dari data seeder.

---

## Untuk sistem

**1. Hapus semua data awal**
`prisma/seed.ts` dihapus, begitu pula script `npm run db:seed` dan paket `tsx`.
(Diganti pada Revisi Desember 2026: seeder baru `scripts/seed.mjs` mengisi data dari `temp/`.)

**2. Perbaiki penambahan user & verifikasi**
- Penyebab "hanya bisa 1 user": di `daftar.astro` ada blok `else if (data.user)`
  ganda; cabang pertama kosong sehingga pendaftaran berhenti tanpa pesan apa pun.
  Sudah diperbaiki.
- Halaman `verifikasi.astro` kini memakai kotak-kotak 6 digit yang sama persis
  dengan lupa kata sandi, lewat komponen bersama `OtpBoxes.astro`.
- Halaman masuk mendeteksi email yang belum diverifikasi dan mengarahkan ke
  halaman verifikasi, bukan menampilkan pesan gagal yang membingungkan.

**3. Syarat kata sandi tampil saat mengetik**
Komponen `PasswordField.astro` menampilkan tiga syarat yang berubah menjadi ✓/✗
pada setiap ketikan:
1. Minimal 8 karakter
2. Ada huruf besar dan huruf kecil
3. Ada minimal satu angka

Aturan yang sama dipakai server (`src/lib/auth.ts`) agar tidak pernah berbeda.

**4. Data tidak dikosongkan saat terjadi kesalahan**
- **Masuk** — email dipertahankan, hanya kata sandi yang dikosongkan.
- **Daftar** — tidak ada satu pun isian yang dikosongkan, hanya muncul
  keterangan di bawah isian yang bermasalah.
- **Lupa kata sandi & ganti kata sandi** — kata sandi baru yang sudah diketik
  ikut dipertahankan.

**5. Tombol kirim ulang OTP**
Komponen `ResendOtp.astro`. Tombol terkunci satu menit dengan hitung mundur
yang terlihat, lalu bisa ditekan lagi. Dipakai di verifikasi, lupa kata sandi,
dan ganti kata sandi di halaman profil.

**6. OTP salah → pop-up, hanya kotak OTP yang dikosongkan**
Komponen `Popup.astro`. Saat kode salah, pop-up muncul dan hanya mengosongkan
kotak OTP; kata sandi baru yang sudah diketik tetap ada.

**7. Tombol submit selalu bisa ditekan**
Komponen `FormGuard.astro`. Tombol tidak pernah dimatikan. Saat ditekan dengan
data belum lengkap, halaman tidak berpindah dan keterangan muncul di bawah
isian yang salah. Bila data lengkap tetapi salah, berlaku aturan nomor 4.

**8. Website lebih ramah pengguna**
Seluruh pesan berbahasa Indonesia dan spesifik, tanpa login pihak ketiga —
hanya email dan kata sandi.

**9. Nomor telepon**
`(+62) 816 576303` ditambahkan di footer (semua halaman) dan di halaman kontak,
memakai tautan `tel:` agar bisa langsung ditekan di ponsel.

---

## Untuk role admin

**1. Tampilan khusus admin**
Setelah masuk, administrator langsung diarahkan ke `/admin`, bukan halaman
depan. Saat membuka sisi publik, muncul batang hitam di paling atas berisi
tautan cepat ke Dashboard, Kelola proyek, dan Moderasi ulasan.

**2. "Kembali ke website" diganti "Lihat di website"**
Tautan lama di sidebar dihapus. Sebagai gantinya, setiap ulasan dan setiap
proyek punya tombol **Lihat di website** yang membawa langsung ke lokasinya
(ulasan memakai tanda `#ulasan-<id>` dan disorot). Di halaman tujuan tersedia
tombol **← Kembali** ke halaman asal.

**3. Daftar pengguna terdaftar + banned/unbanned**
- `/admin/pengguna` — daftar akun, disaring: semua / administrator / dibekukan.
- `/admin/pengguna/[id]` — identitas lengkap, riwayat ulasan, dan pesan.
- Tombol **Bekukan akun (banned)** dan **Aktifkan kembali**.
- Pengguna yang dibekukan diarahkan ke `/akun-dibekukan` dan menerima pop-up
  bahwa akunnya telah dibekukan. API juga menolak seluruh aksinya.

**4. Portofolio tanpa fitur hapus**
Tombol hapus dihilangkan dari daftar proyek, dan endpoint
`DELETE /api/projects/:id` dihapus dari API. Untuk menyembunyikan proyek,
ubah statusnya menjadi draf.

---

## Untuk role registered user

**1. Halaman aktivitas**
`/aktivitas` dengan dua tab:
- **Ulasan saya** — status jelas (Menunggu persetujuan / Sudah tampil / Tidak
  disetujui), keterangan letak ulasan, tombol **Lihat di website**, dan tombol
  **Hapus ulasan**.
- **Pesan terkirim** — riwayat pesan kontak, tidak dapat dihapus.

Agar ini mungkin, tabel `contact_messages` mendapat kolom `author_id`.

---

## Untuk portofolio

**1. "Luas" dihapus** — kolom `area_sqm` dihapus dari database, formulir admin,
dan kop spesifikasi halaman detail.

**2. Deskripsi hanya satu** — kolom `description` beserta bagian "Catatan
rancangan" dan editor teks kayanya dihapus. Yang tersisa satu isian deskripsi
yang tampil di kartu daftar sekaligus di halaman detail.

---

## Kode yang dibersihkan

- `prisma/seed.ts`, script `db:seed`, dependensi `tsx`
- `sanitizeHtml()` di `src/lib/utils.ts` (tidak ada lagi HTML dari editor)
- Endpoint yang tidak pernah dipanggil: `GET /users`, `GET /contact`, `GET /stats`
- CSS ganda `.page-top`, `.h-title`, `.sub`, `.panel`, `.tabs` dipindah ke
  `global.css`; `.otp-input`, `.stack-2`, `.stack-4` yang tidak terpakai dihapus
- Duplikasi tombol mata, kotak OTP, dan pengecek kata sandi di empat halaman
  diringkas menjadi komponen bersama
- Halaman `/admin/kategori` sebelumnya tidak ada di menu sidebar — sekarang ada
- Alamat gambar `logo.webp` dan `background.jpeg` diperbaiki menjadi absolut

---

## Revisi Desember 2026 — sistem berjalan lokal

**1. Database pindah ke Docker di laptop**
PostgreSQL 16 berjalan di container Docker (`docker-compose.yml`) dan dinyalakan bersama website
oleh `./dev.sh`. Setiap kali dinyalakan, database dibuat baru dan diisi seeder; setiap kali
dimatikan (`Ctrl + C`), isinya dihapus.

**2. Login, sesi, dan kode OTP dibuat sendiri**
Tidak lagi memakai layanan login dari luar. Akun, sesi, dan kode OTP disimpan di database sendiri
(`src/lib/auth.ts`, `session.ts`, `otp.ts`; tabel baru `sessions` dan `otp_codes`):
- Kata sandi disimpan sebagai hash scrypt, tidak pernah dalam bentuk asli.
- Sesi memakai cookie `ab_session` yang tidak bisa dibaca JavaScript; database hanya menyimpan
  hash tokennya.
- Kode 6 digit berlaku 1 jam, sekali pakai, hangus setelah 5 kali salah, dan kirim ulang dibatasi
  1 kali per menit — perilaku di layar (kotak kode, tombol kirim ulang, pop-up kode salah) sama
  seperti sebelumnya.

**3. Email dicetak di terminal**
Tidak ada layanan email. Kode OTP (untuk email akun itu sendiri) dan notifikasi pesan kontak (untuk
email terdaftar setiap administrator) dicetak di terminal tempat `./dev.sh` berjalan — salin kodenya
dari sana. Isi pesan dibersihkan dari karakter kendali sebelum dicetak.

**4. Gambar disimpan di MinIO**
Unggahan diubah ke WebP oleh Sharp, disimpan di MinIO (penyimpanan S3 di Docker, dinyalakan dan
dihapus bersama database oleh `./dev.sh`), dan disajikan website di `/uploads/...`. Konsol MinIO:
http://localhost:9001.

**5. Kunci sementara setelah salah kata sandi berulang kali**
5 kali salah dalam 15 menit untuk satu email → email itu tidak bisa dipakai masuk selama
15 menit, walaupun kata sandinya benar (`src/lib/login-throttle.ts`). Email yang tidak terdaftar
diperlakukan sama, dan atur ulang kata sandi lewat email langsung membuka kuncinya.

**6. Data awal (seeder) dan administrator**
`scripts/seed.mjs` mengisi data yang terasa seperti website yang sudah lama berjalan: data dari
folder `temp/` ditambah data sintetis sampai 120 proyek (12 draf), ±500 akun, 12.000 ulasan (tepat 100 per proyek: ±80% disetujui, ±12% menunggu, ±8% ditolak), 300 pesan kontak, dan ±700 foto proyek (URL foto Wikimedia Commons sesuai kategori, bukan berkas di MinIO). Datanya sama setiap kali
dinyalakan. Foto proyek contoh ditautkan dari Wikimedia Commons (dengan nama pemotret dan
lisensinya di keterangan foto); gambar yang diunggah lewat dashboard tetap disimpan di MinIO.
Email diubah ke domain `example.test` dan pengirim yang bukan akun contoh diganti
identitas fiktif, sehingga tidak ada data pribadi asli. Akun siap pakai: administrator
`admin@example.test` / `Admin12345`; semua akun lain memakai kata sandi `Pengguna123`. Akun lain
bisa dijadikan administrator dengan `./dev.sh admin EMAIL`.

**7. Halaman kategori**
`/admin/kategori` — daftar kategori beserta jumlah proyeknya, tambah kategori, dan hapus kategori
yang belum dipakai proyek.

**8. Perbaikan kesalahan**
- Alamat `?next=` dan `?dari=` tidak bisa lagi membawa pengguna ke situs lain.
- Akun yang dibekukan tidak bisa dijadikan administrator.
- Gambar maksimal 10 MB; berkas rusak dilewati tanpa menggagalkan gambar lain.
- Proyek baru yang gambarnya gagal diunggah tidak lagi tersimpan dua kali.
- Pengguna tidak bisa mengulas proyek yang masih draf.
- Alamat atau data yang tidak sah (id aneh, nomor halaman huruf, JSON rusak) dijawab dengan pesan
  yang jelas, bukan halaman error.

**9. Daftar panjang per halaman**
Dengan data sebanyak itu, halaman moderasi ulasan sempat berukuran 38 MB (±9.600 ulasan sekaligus).
Sekarang moderasi ulasan tampil 25 per halaman dan daftar pengguna 50 per halaman; API
`GET /api/reviews` juga per halaman. Halaman moderasi kini ±160 KB dan terbuka dalam ±20 ms.

---

## Pemeriksaan yang sudah dilakukan

```bash
npm test
```

93 pengujian otomatis lulus (unit + end-to-end terhadap website sungguhan, dengan database uji
dan bucket MinIO terpisah). Rinciannya ada di bagian **Pengujian** di [README.md](./README.md). Selain itu:
- `npm run build` dan pemeriksaan tipe TypeScript bersih tanpa error.
- Isi email tidak diuji otomatis (keputusan pemilik): fungsi pengirimnya terpanggil, dan saat
  pengujian isinya ditulis ke folder sementara alih-alih dicetak. Pencetakan ke terminal (termasuk
  pembersihan karakter kendali) dicoba langsung.
