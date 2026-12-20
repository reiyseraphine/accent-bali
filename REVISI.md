# Catatan Revisi

> **Catatan (Desember 2026):** Supabase dan Resend tidak dipakai lagi. Database, login, kode OTP,
> email, dan penyimpanan gambar kini berjalan lokal (lihat [ARCHITECTURE.md](./ARCHITECTURE.md)).
> Langkah tentang template email Supabase dan `ensureProfile()` di bawah ini adalah riwayat;
> perilaku yang dijelaskan (kode 6 digit, kirim ulang, pop-up kode salah, dsb.) tetap sama.

Daftar perubahan terhadap permintaan revisi, beserta berkas yang disentuh.
Nomor mengikuti urutan pada catatan revisi yang diberikan.

---

## Yang harus dijalankan sekali setelah membuka folder ini

```bash
npm install
npx prisma generate
npx prisma db push
npm run dev
```

Struktur database berubah (kolom `luas` dan `description` dihapus, kolom
pembekuan akun ditambah), jadi `db push` wajib dijalankan.

> Agar kode verifikasi 6 digit benar-benar terkirim, template email Supabase
> **Confirm signup** dan **Magic Link** harus memakai `{{ .Token }}`.
> Langkahnya ada di [SETUP.md](./SETUP.md) Langkah 2.1.

---

## Untuk sistem

**1. Hapus semua data awal**
`prisma/seed.ts` dihapus, begitu pula script `npm run db:seed` dan paket `tsx`.
Database mulai kosong — tidak ada kategori, proyek, maupun akun bawaan.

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

## Kenapa menambah user manual di Supabase dulu membuat error

Akun baru dibuat di `auth.users` milik Supabase, tetapi tabel `profiles` tidak
ikut terisi. Padahal `reviews.author_id` dan `contact_messages.author_id`
mengacu ke tabel itu, dan middleware membaca `role` dari sana.

Perbaikannya ada di `ensureProfile()` (`src/lib/auth.ts`): profil dibuat
otomatis begitu akun dipakai pertama kali — dipanggil dari middleware, API, dan
halaman masuk. Sisa profil lama dengan email yang sama (akun auth-nya sudah
dihapus) juga dibersihkan supaya tidak bentrok.

Jadi menambahkan user manual lewat **Authentication → Users → Add user**
sekarang aman. Centang **Auto Confirm User** agar akun langsung bisa masuk.

---

## Pemeriksaan yang sudah dilakukan

- `npm install` bersih pada dependensi baru
- `npx astro build` berhasil tanpa error maupun warning
- Seluruh pemanggilan `prisma.*` dicocokkan dengan skema baru
- Seluruh pemanggilan `fetch('/api/...')` dari browser dicocokkan dengan
  endpoint yang benar-benar ada
- Tidak ada lagi rujukan ke `areaSqm`, `description`, `sanitizeHtml`, atau `seed`

Yang belum dapat diuji dari sini adalah alur runtime yang membutuhkan koneksi
ke Supabase (kirim OTP, unggah gambar, kirim email), karena jaringan ke
Supabase dan Resend tidak tersedia di lingkungan pengerjaan. Bagian itu perlu
Anda coba langsung setelah `npm run dev`.
