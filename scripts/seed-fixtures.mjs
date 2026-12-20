// Pembuat data contoh untuk seeder (scripts/seed.mjs).
//
// Semua data di sini SINTETIS: nama orang adalah gabungan acak nama depan + belakang yang umum,
// email selalu memakai domain example.test, nama klien berbentuk "PT … Contoh", dan tidak ada nomor
// telepon asli. Angka acak memakai generator ber-seed, jadi setiap ./dev.sh menghasilkan data
// yang sama persis (mudah untuk demo dan pelaporan).

/** Generator angka acak ber-seed (mulberry32): hasilnya sama setiap kali dijalankan. */
export function createRandom(seed = 20241221) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min, max) => min + Math.floor(next() * (max - min + 1));
  const pick = (list) => list[Math.floor(next() * list.length)];
  /** Pilih berdasarkan bobot: [[nilai, bobot], …]. */
  const weighted = (pairs) => {
    const total = pairs.reduce((s, [, w]) => s + w, 0);
    let r = next() * total;
    for (const [value, w] of pairs) {
      r -= w;
      if (r < 0) return value;
    }
    return pairs[pairs.length - 1][0];
  };
  /** `n` anggota berbeda dari `list` (Fisher–Yates parsial). */
  const sample = (list, n) => {
    const copy = [...list];
    for (let i = 0; i < n; i += 1) {
      const j = i + Math.floor(next() * (copy.length - i));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, n);
  };
  const date = (from, to) => new Date(from.getTime() + next() * (to.getTime() - from.getTime()));
  return { next, int, pick, weighted, sample, date };
}

// ── Kosakata ─────────────────────────────────────────────────────────────────

const FIRST_NAMES = [
  'Ayu', 'Putu', 'Made', 'Kadek', 'Komang', 'Ketut', 'Wayan', 'Nyoman', 'Gede', 'Dewi', 'Agus', 'Budi',
  'Rina', 'Sari', 'Andi', 'Rizky', 'Dian', 'Fajar', 'Indah', 'Yoga', 'Nadia', 'Bayu', 'Citra', 'Eka',
  'Galih', 'Hendra', 'Intan', 'Joko', 'Laras', 'Maya', 'Nanda', 'Oka', 'Prasetyo', 'Ratih', 'Sinta',
  'Teguh', 'Utami', 'Vina', 'Wulan', 'Yudha', 'Arif', 'Bagus', 'Clara', 'Diah', 'Evi', 'Fitri', 'Gita',
  'Hana', 'Irfan', 'Lina', 'Mira', 'Novi', 'Raka', 'Sekar', 'Tari', 'Widi', 'Yuni', 'Zahra',
];
const LAST_NAMES = [
  'Pratama', 'Wijaya', 'Saputra', 'Lestari', 'Santoso', 'Hidayat', 'Kusuma', 'Permana', 'Wibowo',
  'Nugroho', 'Purnama', 'Setiawan', 'Maharani', 'Astuti', 'Utama', 'Suardana', 'Mahendra', 'Adnyana',
  'Wirawan', 'Sanjaya', 'Paramitha', 'Ardana', 'Yasa', 'Darma', 'Suryani', 'Kurniawan', 'Halim',
  'Gunawan', 'Rahayu', 'Prameswari', 'Anggraini', 'Firmansyah', 'Ramadhan', 'Salim', 'Tanjung',
];
const PLACES = [
  'Canggu', 'Ubud', 'Seminyak', 'Uluwatu', 'Sanur', 'Jimbaran', 'Nusa Dua', 'Kerobokan', 'Pererenan',
  'Berawa', 'Tabanan', 'Gianyar', 'Denpasar', 'Kuta', 'Legian', 'Amed', 'Lovina', 'Sidemen',
  'Tegallalang', 'Pecatu', 'Ungasan', 'Tanah Lot', 'Bingin', 'Mengwi', 'Nusa Penida', 'Munduk',
];
const NAME_WORDS = [
  'Sawah', 'Teratai', 'Bambu', 'Karang', 'Ombak', 'Senja', 'Kembang', 'Batu', 'Padi', 'Angsana', 'Kenanga',
  'Cempaka', 'Tirta', 'Giri', 'Segara', 'Alas', 'Puri', 'Taman', 'Lontar', 'Kayu', 'Pandan', 'Melati',
  'Lembah', 'Tebing', 'Bukit', 'Embun', 'Surya', 'Bulan', 'Kirana', 'Sekar',
];

/** Jenis proyek per kategori: [awalan judul, kata kunci ringkasan]. */
const PROJECT_KINDS = {
  Rumah: [['Rumah', 'rumah tinggal'], ['Rumah Tropis', 'rumah tinggal tropis'], ['Rumah Keluarga', 'rumah keluarga dua lantai'], ['Townhouse', 'deretan townhouse']],
  Villa: [['Villa', 'villa pribadi'], ['Villa', 'villa sewa harian'], ['Retreat', 'villa retreat'], ['Resort', 'resort butik']],
  Komersial: [['Kafe', 'kafe'], ['Restoran', 'restoran'], ['Kantor', 'kantor'], ['Ruang Kerja Bersama', 'ruang kerja bersama'], ['Toko', 'toko ritel']],
  Interior: [['Interior', 'penataan interior'], ['Renovasi Interior', 'renovasi interior'], ['Lobi', 'interior lobi hotel'], ['Studio', 'interior studio']],
};

const SUMMARY_OPENERS = [
  'Proyek {kind} di {place} dengan konsep arsitektur tropis yang terbuka ke alam.',
  '{Kind} seluas {area} m² di {place}, dirancang mengikuti orientasi matahari dan arah angin.',
  'Perancangan {kind} di {place} yang menggabungkan material lokal dengan bentuk modern.',
  '{Kind} di kawasan {place} untuk klien yang menginginkan ruang tenang dan mudah dirawat.',
];
const SUMMARY_DETAILS = [
  'Atap miring lebar dan teritis dalam menjaga interior tetap teduh tanpa pendingin berlebihan.',
  'Batu paras, kayu ulin, dan beton ekspos dibiarkan tampil apa adanya.',
  'Taman tengah menjadi pusat sirkulasi sekaligus sumber cahaya alami.',
  'Kolam renang memanjang mengarah ke pemandangan sawah di sisi barat.',
  'Bukaan lebar dan ventilasi silang membuat udara mengalir sepanjang hari.',
  'Tata ruang dibuat fleksibel sehingga mudah disesuaikan dengan kebutuhan penghuni.',
  'Detail sambungan kayu dikerjakan bersama perajin setempat.',
  'Air hujan ditampung dan dipakai kembali untuk menyiram taman.',
];

const REVIEW_BY_RATING = {
  5: [
    'Hasilnya melebihi harapan kami. Setiap detail dikerjakan dengan sangat rapi.',
    'Desainnya indah dan nyaman ditinggali. Tim sangat komunikatif dari awal sampai akhir.',
    'Sangat puas! Cahaya alami masuk dengan sempurna dan rumah terasa sejuk.',
    'Prosesnya transparan dan tepat waktu. Kami pasti akan bekerja sama lagi.',
    'Konsep tropisnya terasa sekali, tamu villa kami selalu memuji desainnya.',
  ],
  4: [
    'Desainnya bagus dan fungsional, hanya ada sedikit revisi kecil di tahap akhir.',
    'Secara keseluruhan memuaskan. Komunikasi baik meski jadwal sedikit mundur.',
    'Material yang dipilih berkualitas, hasilnya rapi. Terima kasih atas kerja samanya.',
    'Suka dengan tata ruangnya, terasa lapang walau lahan tidak terlalu besar.',
  ],
  3: [
    'Hasil akhirnya cukup baik, tetapi beberapa detail perlu diperbaiki setelah serah terima.',
    'Desainnya menarik, hanya saja prosesnya lebih lama dari yang dijanjikan.',
    'Lumayan. Ada beberapa bagian yang tidak sesuai gambar kerja.',
  ],
  2: [
    'Kurang puas dengan koordinasi di lapangan, banyak pekerjaan yang harus diulang.',
    'Desain awalnya bagus, tetapi pelaksanaannya kurang rapi.',
  ],
  1: [
    'Tidak sesuai harapan. Jadwal molor jauh dan komunikasi sulit.',
    'Banyak masalah setelah serah terima dan penanganannya lambat.',
  ],
};
const REVIEW_TAILS = [
  '', '', '',
  ' Area dapur dan ruang keluarga jadi favorit kami.',
  ' Kolam renangnya menjadi pusat perhatian.',
  ' Taman tengahnya membuat suasana sangat tenang.',
  ' Pemilihan warna dan materialnya pas sekali.',
];

const MESSAGE_SUBJECTS = [
  ['Konsultasi desain rumah', 'Saya berencana membangun rumah di {place} di lahan sekitar {area} m². Apakah bisa dijadwalkan konsultasi awal?'],
  ['Pertanyaan biaya villa', 'Kami ingin membangun villa sewa di {place}. Berapa kisaran biaya jasa perancangan untuk villa tiga kamar?'],
  ['Renovasi interior kafe', 'Kafe kami di {place} ingin direnovasi agar lebih nyaman. Apakah menerima proyek renovasi interior?'],
  ['Jadwal survei lokasi', 'Apakah tim bisa melakukan survei ke lokasi kami di {place} minggu depan?'],
  ['Kerja sama proyek', 'Kami dari pengembang properti di {place} tertarik bekerja sama untuk beberapa unit townhouse.'],
  ['Desain mirip {project}', 'Saya melihat proyek {project} di portofolio dan ingin desain serupa untuk lahan saya di {place}.'],
  ['Pertanyaan perizinan', 'Apakah layanan termasuk pendampingan pengurusan izin bangunan di {place}?'],
  ['Desain resort', 'Kami merencanakan resort butik di {place}. Bagaimana tahapan kerja dan perkiraan waktunya?'],
];

// ── Pembuat data ─────────────────────────────────────────────────────────────

const slugify = (s) =>
  s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '');

const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Akun pengguna sintetis dengan email unik di example.test. */
export function generateUsers(rand, count, { from, to }) {
  const used = new Set();
  const users = [];
  while (users.length < count) {
    const first = rand.pick(FIRST_NAMES);
    const last = rand.pick(LAST_NAMES);
    let local = `${first}.${last}`.toLowerCase();
    let n = 1;
    while (used.has(local)) local = `${first}.${last}${(n += 1)}`.toLowerCase();
    used.add(local);
    const createdAt = rand.date(from, to);
    users.push({ fullName: `${first} ${last}`, email: `${local}@example.test`, createdAt });
  }
  return users;
}

/** Proyek sintetis untuk kategori yang tersedia; judul (dan slug) unik. */
export function generateProjects(rand, count, categories, { from, to, takenSlugs }) {
  const projects = [];
  const slugs = new Set(takenSlugs);
  while (projects.length < count) {
    const category = rand.pick(categories);
    const [prefix, kind] = rand.pick(PROJECT_KINDS[category.name] ?? PROJECT_KINDS.Rumah);
    const place = rand.pick(PLACES);
    const title = `${prefix} ${rand.pick(NAME_WORDS)} ${place}`;
    const slug = slugify(title);
    if (slugs.has(slug)) continue;
    slugs.add(slug);
    const area = rand.int(8, 60) * 10;
    const opener = rand.pick(SUMMARY_OPENERS)
      .replace('{kind}', kind).replace('{Kind}', capitalize(kind)).replace('{place}', place).replace('{area}', area);
    const details = rand.sample(SUMMARY_DETAILS, 2).join(' ');
    const createdAt = rand.date(from, to);
    projects.push({
      title,
      slug,
      summary: `${opener} ${details}`,
      location: `${place}, Bali`,
      // Tahun selesai proyek: studio sudah berdiri lama, jadi tersebar sejak 2008 hingga tahun
      // proyek itu dimuat di website.
      year: rand.int(2008, Math.min(createdAt.getFullYear(), new Date().getFullYear())),
      clientName: rand.next() < 0.6 ? `PT ${rand.pick(NAME_WORDS)} ${rand.pick(NAME_WORDS)} Contoh` : null,
      isPublished: rand.next() < 0.9,
      categoryId: category.id,
      createdAt,
    });
  }
  return projects;
}

/** Satu ulasan: rating condong positif, status sebagian besar disetujui. */
export function generateReview(rand) {
  const rating = rand.weighted([[5, 46], [4, 30], [3, 13], [2, 7], [1, 4]]);
  const status = rand.weighted([['APPROVED', 80], ['PENDING', 12], ['REJECTED', 8]]);
  const comment = `${rand.pick(REVIEW_BY_RATING[rating])}${rand.pick(REVIEW_TAILS)}`;
  return { rating, status, comment };
}

/** Pesan kontak sintetis; sebagian mengacu ke judul proyek yang ada. */
export function generateMessage(rand, { projectTitles }) {
  const place = rand.pick(PLACES);
  const project = rand.pick(projectTitles);
  const [subject, body] = rand.pick(MESSAGE_SUBJECTS);
  const fill = (s) => s.replace('{place}', place).replace('{area}', rand.int(10, 50) * 10).replace('{project}', project);
  return { subject: fill(subject), message: fill(body) };
}
