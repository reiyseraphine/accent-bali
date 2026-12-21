# Alur Pengembangan (SDLC) — Accent Bali

> Klasifikasi: INTERNAL

Dokumen ini menjelaskan **perjalanan sebuah perubahan**, dari ide sampai tampil di website yang
dipakai orang, dengan bahasa sesederhana mungkin. Ini gambaran **disederhanakan** untuk pembaca
non-teknis; rincian teknis yang sebenarnya ada di [ARCHITECTURE.md](./ARCHITECTURE.md).

> **Catatan:** saat ini aplikasi baru berjalan di laptop (tahap **Pengembangan**). Tahap
> **Produksi** di bawah adalah **rencana**: layanan yang disebut (Supabase, Resend) belum dipasang.
>
> Diagram memakai [Mermaid](https://mermaid.js.org) dan tampil otomatis di GitHub/GitLab.

---

## 1. Gambaran besar: dua "rumah" untuk satu aplikasi

Bayangkan aplikasi ini punya dua rumah:

- **Pengembangan (Dev)** — *bengkel*. Semua dikerjakan dan dicoba di laptop. Datanya data contoh,
  boleh rusak, dan dibuang setiap kali selesai.
- **Produksi (Prod)** — *etalase*. Website sungguhan yang dibuka klien Accent Bali di internet.
  Datanya asli dan harus aman.

Perubahan selalu dibuat di bengkel dulu, diperiksa, baru dipajang di etalase.

```mermaid
flowchart LR
  subgraph dev["🛠️ Pengembangan · laptop"]
    direction TB
    d1["Tulis & ubah kode"]
    d2["Coba di localhost:4321<br/>dengan data contoh"]
    d3["Uji otomatis<br/>npm test"]
    d1 --> d2 --> d3
  end

  subgraph git["📦 GitHub · gudang kode"]
    direction TB
    g1["Cabang dev<br/>kumpulan perubahan yang lolos uji"]
    g2["Cabang main<br/>versi resmi"]
    g1 -->|"disetujui pemilik"| g2
  end

  subgraph prod["🌐 Produksi · internet"]
    direction TB
    p1["Website sungguhan<br/>dibuka klien & admin"]
  end

  dev -->|"kirim perubahan"| g1
  g2 -->|"rilis"| prod
```

---

## 2. Apa yang dipakai di masing-masing rumah

Aplikasinya **sama persis** di kedua tempat. Yang berbeda hanya "perlengkapan" di sekitarnya: di
laptop semuanya tiruan lokal yang gratis dan mudah dibuang; di produksi diganti layanan online yang
andal.

```mermaid
flowchart TB
  subgraph dev["🛠️ PENGEMBANGAN · semua di laptop"]
    direction LR
    dweb["Website Accent Bali<br/>localhost:4321"]
    ddb[("PostgreSQL<br/>di Docker")]
    dfile[("MinIO<br/>di Docker")]
    dmail["Terminal<br/>email hanya dicetak di layar"]
    dweb --- ddb
    dweb --- dfile
    dweb --- dmail
  end

  subgraph prod["🌐 PRODUKSI · layanan online"]
    direction LR
    pweb["Website Accent Bali<br/>alamat domain sungguhan"]
    pdb[("Supabase<br/>Database PostgreSQL")]
    pfile[("Supabase<br/>Storage")]
    pmail["Resend<br/>email terkirim ke inbox"]
    pweb --- pdb
    pweb --- pfile
    pweb --- pmail
  end

  ddb -.->|"diganti"| pdb
  dfile -.->|"diganti"| pfile
  dmail -.->|"diganti"| pmail
  dweb -.->|"kode yang sama"| pweb
```

| Kebutuhan | 🛠️ Pengembangan (laptop) | 🌐 Produksi (rencana) | Dengan kata sederhana |
|---|---|---|---|
| **Website** | Berjalan di laptop (`localhost:4321`) | Server hosting dengan domain sungguhan (penyedia belum dipilih) | Tempat halaman web "tinggal" |
| **Database** | PostgreSQL di Docker | **Supabase** (PostgreSQL online) | Lemari arsip: akun, proyek, ulasan, pesan |
| **Gambar** | MinIO di Docker; foto contoh dari Wikimedia Commons | **Supabase Storage** | Album foto proyek |
| **Email** (kode OTP, notifikasi) | Tidak dikirim — dicetak di layar terminal | **Resend** — dikirim ke inbox pengguna | Tukang pos |
| **Data** | Data contoh palsu, dibuat ulang & dihapus setiap kali dinyalakan/dimatikan | Data asli klien, disimpan permanen dan dicadangkan | Latihan vs sungguhan |
| **Siapa yang membuka** | Hanya pengembang | Publik, pengguna terdaftar, admin Accent Bali | |

**Kenapa dibedakan?** Di laptop, pengembang bisa mencoba apa saja tanpa takut merusak data klien
atau mengirim email sungguhan ke orang. Di produksi, yang penting adalah data aman, email sampai,
dan website selalu bisa dibuka.

---

## 3. Langkah-langkah sebuah perubahan

```mermaid
flowchart LR
  a["1 · Rencana<br/>apa yang mau diubah<br/>dan kenapa"] --> b["2 · Kembangkan<br/>tulis kode di laptop"]
  b --> c["3 · Uji<br/>dicoba manual +<br/>uji otomatis"]
  c -->|"gagal"| b
  c -->|"lolos"| d["4 · Tinjau<br/>diperiksa sebelum<br/>digabung"]
  d -->|"perlu perbaikan"| b
  d -->|"disetujui"| e["5 · Rilis<br/>dikirim ke produksi"]
  e --> f["6 · Pantau<br/>cek website berjalan,<br/>catat masukan"]
  f -.->|"ide berikutnya"| a
```

| Langkah | Apa yang terjadi | Contoh |
|---|---|---|
| **1. Rencana** | Perubahan ditulis dulu: apa, untuk siapa, kenapa | "Admin perlu melihat ulasan per halaman, bukan semua sekaligus" |
| **2. Kembangkan** | Kode ditulis dan dicoba di laptop dengan data contoh | Website dibuka di `localhost:4321` |
| **3. Uji** | Diperiksa manual dan oleh pengujian otomatis (`npm test`) | Skenario daftar, masuk, kirim ulasan, kirim pesan, dll. |
| **4. Tinjau** | Perubahan diperiksa ulang: benar, aman, rapi | Lewat *pull request* di GitHub |
| **5. Rilis** | Versi yang disetujui dipasang ke website produksi | Pemilik menyetujui `dev` → `main` |
| **6. Pantau** | Pastikan website berjalan; masukan jadi ide berikutnya | Kembali ke langkah 1 |

---

## 4. Cabang kode: siapa boleh menyentuh apa

Kode disimpan di GitHub dalam beberapa "cabang", seperti salinan dokumen dengan status berbeda:

```mermaid
gitGraph
  commit id: "versi resmi"
  branch dev
  checkout dev
  branch fitur-ulasan
  checkout fitur-ulasan
  commit id: "kerjakan fitur"
  commit id: "perbaiki hasil uji"
  checkout dev
  merge fitur-ulasan id: "lolos uji & tinjau"
  checkout main
  merge dev id: "rilis (disetujui pemilik)"
```

| Cabang | Ibaratnya | Aturan |
|---|---|---|
| **fitur** (`feat/…`, `fix/…`) | Draf pribadi | Tempat bekerja; boleh berantakan |
| **`dev`** | Draf bersama yang sudah diperiksa | Hanya menerima fitur yang lolos uji dan tinjauan |
| **`main`** | Versi resmi yang dipajang | **Tidak pernah diubah langsung**; hanya berubah saat pemilik menyetujui `dev` → `main` |

---

## 5. Ringkasan satu kalimat

> Semua perubahan **dibuat dan diuji di laptop** dengan perlengkapan tiruan (Docker, terminal),
> **diperiksa di GitHub**, lalu **dirilis ke produksi** yang memakai layanan sungguhan —
> **Supabase** untuk database dan gambar, **Resend** untuk email.
