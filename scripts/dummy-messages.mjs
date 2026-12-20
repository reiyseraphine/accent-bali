import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const EMAILS = Array.from(
  { length: 100 },
  (_, i) => `anonim${i + 1}@gmail.com`,
);

const MESSAGES = [
  // 1–10: Desain rumah
  [
    "Konsultasi Desain Rumah",
    "Halo, saya berencana membangun rumah dari awal. Apakah bisa membantu membuat desain rumah sesuai kebutuhan keluarga dan luas tanah yang saya miliki?",
  ],
  [
    "Desain Rumah Minimalis",
    "Saya tertarik membangun rumah minimalis satu lantai. Apakah bisa dibuatkan desain dengan 3 kamar tidur dan ruang keluarga yang cukup luas?",
  ],
  [
    "Desain Rumah Dua Lantai",
    "Saya memiliki lahan yang tidak terlalu luas dan berencana membangun rumah dua lantai. Apakah bisa dibantu mengoptimalkan tata ruangnya?",
  ],
  [
    "Konsultasi Desain Rumah Modern",
    "Saya ingin membuat rumah dengan konsep modern dan tampilan fasad yang sederhana tetapi tetap elegan. Bagaimana proses konsultasinya?",
  ],
  [
    "Desain Rumah untuk Keluarga",
    "Saya ingin membangun rumah untuk keluarga dengan 4 anggota. Saya membutuhkan 3 kamar tidur, ruang keluarga, dapur, dan taman kecil.",
  ],
  [
    "Desain Rumah di Lahan Kecil",
    "Lahan yang saya miliki cukup terbatas. Apakah bisa dibuatkan desain rumah yang tetap memiliki ruang terbuka dan sirkulasi udara yang baik?",
  ],
  [
    "Pembuatan Denah Rumah",
    "Apakah tersedia layanan pembuatan denah rumah saja? Saya sudah memiliki gambaran desain, tetapi masih membutuhkan bantuan pengaturan ruang.",
  ],
  [
    "Desain Rumah Tropis",
    "Saya ingin membangun rumah dengan konsep tropis yang memiliki banyak bukaan dan pencahayaan alami. Apakah bisa dibantu?",
  ],
  [
    "Desain Rumah Kontemporer",
    "Saya tertarik dengan desain rumah kontemporer yang menggabungkan material kayu, beton, dan kaca. Apakah konsep tersebut bisa diterapkan?",
  ],
  [
    "Estimasi Biaya Desain Rumah",
    "Halo, saya ingin mengetahui kisaran biaya jasa desain rumah berdasarkan luas bangunan. Apakah perhitungannya menggunakan meter persegi?",
  ],

  // 11–20: Desain interior
  [
    "Desain Interior Rumah",
    "Saya ingin memperbarui interior rumah agar terlihat lebih modern dan nyaman. Apakah tersedia layanan desain interior untuk seluruh ruangan?",
  ],
  [
    "Interior Ruang Tamu",
    "Saya membutuhkan desain ruang tamu dengan konsep minimalis. Ruangannya tidak terlalu besar, jadi saya ingin penataan furnitur yang efisien.",
  ],
  [
    "Desain Interior Kamar Tidur",
    "Saya ingin mendesain ulang kamar tidur utama dengan suasana yang lebih tenang dan nyaman. Apakah bisa dibuatkan visualisasi 3D?",
  ],
  [
    "Desain Interior Dapur",
    "Saya membutuhkan desain dapur dengan konsep modern minimalis. Apakah bisa dibuatkan tata letak kitchen set sesuai ukuran ruangan?",
  ],
  [
    "Interior Rumah Scandinavian",
    "Saya menyukai konsep Scandinavian dengan warna netral dan material kayu. Apakah bisa membantu menerapkan konsep tersebut pada rumah saya?",
  ],
  [
    "Desain Interior Minimalis",
    "Saya ingin interior rumah yang sederhana tetapi tetap terlihat elegan. Bagaimana cara menentukan konsep desain yang sesuai?",
  ],
  [
    "Desain Kamar Anak",
    "Saya ingin membuat kamar anak yang nyaman dengan area belajar dan penyimpanan yang cukup. Apakah bisa dibantu mendesainnya?",
  ],
  [
    "Desain Interior Kamar Mandi",
    "Saya ingin merenovasi kamar mandi agar terlihat lebih modern. Apakah tersedia jasa desain interior khusus kamar mandi?",
  ],
  [
    "Desain Ruang Keluarga",
    "Saya membutuhkan desain ruang keluarga yang bisa digunakan untuk berkumpul bersama keluarga sekaligus menonton televisi.",
  ],
  [
    "Konsultasi Material Interior",
    "Saya ingin mengetahui rekomendasi material untuk interior rumah yang tahan lama dan mudah dirawat. Apakah hal tersebut termasuk konsultasi desain?",
  ],

  // 21–30: Fasad dan eksterior
  [
    "Desain Fasad Rumah",
    "Saya ingin mengubah tampilan depan rumah agar terlihat lebih modern. Apakah bisa dibuatkan beberapa alternatif desain fasad?",
  ],
  [
    "Fasad Rumah Minimalis",
    "Saya menyukai fasad rumah minimalis dengan permainan bentuk geometris. Apakah bisa disesuaikan dengan bangunan yang sudah ada?",
  ],
  [
    "Desain Tampak Depan Rumah",
    "Saya ingin membuat desain tampak depan rumah dua lantai dengan kombinasi batu alam dan aksen kayu.",
  ],
  [
    "Desain Eksterior Rumah",
    "Apakah tersedia layanan desain eksterior termasuk pemilihan warna cat, material dinding, dan elemen dekoratif?",
  ],
  [
    "Fasad Rumah Tropis",
    "Saya ingin fasad rumah dengan konsep tropis modern yang memiliki kanopi dan bukaan lebar. Apakah bisa dibuatkan desainnya?",
  ],
  [
    "Renovasi Tampak Depan",
    "Rumah saya sudah berdiri, tetapi tampilan depannya terlihat kurang menarik. Apakah bisa membantu merancang perubahan fasad tanpa membongkar seluruh bangunan?",
  ],
  [
    "Desain Pagar dan Gerbang",
    "Saya ingin membuat desain pagar dan gerbang yang selaras dengan konsep rumah minimalis modern. Apakah layanan ini tersedia?",
  ],
  [
    "Desain Teras Rumah",
    "Saya membutuhkan desain teras depan yang nyaman dengan tambahan area duduk dan tanaman hias.",
  ],
  [
    "Desain Taman Rumah",
    "Apakah bisa membantu mendesain taman kecil di bagian depan dan belakang rumah agar menyatu dengan konsep bangunan?",
  ],
  [
    "Kombinasi Material Fasad",
    "Saya ingin menggunakan kombinasi batu alam, kayu, dan beton untuk fasad rumah. Apakah bisa diberikan rekomendasi komposisi materialnya?",
  ],

  // 31–40: Renovasi
  [
    "Konsultasi Renovasi Rumah",
    "Saya berencana merenovasi rumah lama agar tampilannya lebih modern. Apakah bisa dilakukan survei dan konsultasi sebelum proses desain?",
  ],
  [
    "Renovasi Rumah Satu Lantai",
    "Saya ingin menambahkan beberapa ruangan pada rumah satu lantai. Apakah bisa dibantu mengevaluasi tata ruang yang sekarang?",
  ],
  [
    "Renovasi Rumah Menjadi Dua Lantai",
    "Saya berencana meningkatkan rumah menjadi dua lantai. Apakah bisa membantu membuat desain pengembangan bangunan yang sesuai?",
  ],
  [
    "Perubahan Tata Ruang Rumah",
    "Saya ingin mengubah posisi beberapa ruangan karena tata letak rumah saat ini kurang nyaman. Apakah bisa dibuatkan denah alternatif?",
  ],
  [
    "Renovasi Dapur",
    "Saya ingin merenovasi dapur agar lebih luas dan memiliki tempat penyimpanan yang cukup. Apakah bisa dibuatkan desainnya?",
  ],
  [
    "Renovasi Kamar Mandi",
    "Kamar mandi rumah saya ingin direnovasi dengan konsep modern. Apakah bisa membantu menentukan tata letak dan material yang cocok?",
  ],
  [
    "Pengembangan Area Belakang",
    "Saya memiliki area kosong di belakang rumah dan ingin mengembangkannya menjadi ruang keluarga tambahan. Apakah bisa dibuatkan desain?",
  ],
  [
    "Renovasi Rumah Lama",
    "Rumah orang tua saya sudah cukup lama dan ingin diperbarui tanpa menghilangkan karakter bangunan aslinya. Apakah bisa dibantu?",
  ],
  [
    "Desain Penambahan Ruangan",
    "Saya ingin menambahkan satu kamar tidur dan ruang kerja di rumah. Apakah bisa dibantu mengatur pembagian ruangnya?",
  ],
  [
    "Konsultasi Perubahan Bangunan",
    "Apakah bisa membantu merancang renovasi rumah dengan tetap mempertahankan sebagian besar struktur bangunan yang sudah ada?",
  ],

  // 41–50: Desain ruang khusus
  [
    "Desain Home Office",
    "Saya membutuhkan ruang kerja di rumah yang nyaman dan memiliki pencahayaan yang baik. Apakah bisa dibuatkan desain interiornya?",
  ],
  [
    "Desain Ruang Makan",
    "Saya ingin membuat ruang makan yang menyatu dengan dapur menggunakan konsep open space. Apakah bisa dibantu?",
  ],
  [
    "Desain Walk In Closet",
    "Saya ingin membuat walk in closet pada kamar utama. Apakah bisa dirancang agar penyimpanan tetap maksimal meskipun ruangannya terbatas?",
  ],
  [
    "Desain Ruang Santai",
    "Saya ingin memiliki ruang santai khusus keluarga dengan konsep yang hangat dan nyaman. Apakah bisa dibuatkan desainnya?",
  ],
  [
    "Desain Ruang Multifungsi",
    "Saya membutuhkan ruangan yang bisa digunakan sebagai ruang kerja sekaligus kamar tamu. Apakah bisa dibuatkan tata ruang yang fleksibel?",
  ],
  [
    "Desain Area Laundry",
    "Saya ingin membuat area laundry yang tertata rapi dan tidak mengganggu tampilan rumah. Apakah bisa dibantu?",
  ],
  [
    "Desain Kamar Tidur Minimalis",
    "Saya memiliki kamar tidur berukuran kecil dan ingin menata ulang furnitur agar lebih lega. Apakah bisa dibuatkan desainnya?",
  ],
  [
    "Desain Ruang Penyimpanan",
    "Saya membutuhkan area penyimpanan tambahan di rumah tetapi tidak ingin ruangan terlihat penuh. Apakah ada solusi desainnya?",
  ],
  [
    "Desain Tangga Rumah",
    "Saya ingin membuat tangga untuk rumah dua lantai dengan desain minimalis dan tetap memperhatikan kenyamanan penggunaannya.",
  ],
  [
    "Desain Area Balkon",
    "Saya ingin memanfaatkan balkon lantai dua menjadi area bersantai dengan tanaman dan tempat duduk kecil.",
  ],

  // 51–60: Gaya arsitektur
  [
    "Rumah Bergaya Japandi",
    "Saya tertarik dengan konsep Japandi yang memadukan gaya Jepang dan Scandinavian. Apakah bisa diterapkan pada rumah dengan luas bangunan sekitar 100 meter persegi?",
  ],
  [
    "Rumah Industrial Modern",
    "Saya ingin membangun rumah dengan konsep industrial modern menggunakan material beton ekspos dan besi. Apakah bisa dibantu?",
  ],
  [
    "Rumah Bergaya Bali Modern",
    "Saya ingin membuat rumah dengan sentuhan arsitektur Bali tetapi tetap memiliki fasilitas dan desain modern.",
  ],
  [
    "Desain Rumah Mediterania",
    "Saya menyukai gaya Mediterania dengan bentuk lengkung dan warna natural. Apakah bisa dibuatkan konsep desain rumah seperti itu?",
  ],
  [
    "Rumah Minimalis Kontemporer",
    "Saya ingin menggabungkan konsep minimalis dan kontemporer untuk rumah dua lantai. Apakah bisa dibuatkan desain yang sesuai?",
  ],
  [
    "Desain Rumah Klasik Modern",
    "Saya tertarik dengan rumah klasik modern yang memiliki detail elegan tetapi tidak terlalu banyak ornamen.",
  ],
  [
    "Rumah Bergaya Tropical Modern",
    "Saya ingin rumah tropical modern dengan banyak ventilasi dan pencahayaan alami agar sesuai dengan iklim Bali.",
  ],
  [
    "Desain Rumah Scandinavian",
    "Saya ingin menggunakan konsep Scandinavian dengan dominasi warna putih dan material kayu. Apakah bisa dibantu dari denah sampai interior?",
  ],
  [
    "Rumah Gaya Modern Luxury",
    "Saya ingin mengetahui apakah bisa membuat desain rumah modern luxury dengan tampilan fasad yang elegan dan interior yang menyatu.",
  ],
  [
    "Konsultasi Konsep Arsitektur",
    "Saya masih bingung menentukan gaya arsitektur untuk rumah yang akan dibangun. Apakah bisa berkonsultasi terlebih dahulu sebelum menentukan konsep?",
  ],

  // 61–70: Bangunan dan properti
  [
    "Desain Villa di Bali",
    "Saya berencana membangun villa di Bali dan membutuhkan jasa desain arsitektur serta interior. Apakah bisa menangani proyek dari tahap konsep?",
  ],
  [
    "Desain Rumah Kost",
    "Saya ingin membangun rumah kost dengan beberapa kamar dan fasilitas bersama. Apakah bisa dibantu membuat denah yang efisien?",
  ],
  [
    "Desain Guest House",
    "Saya berencana membuat guest house dengan konsep modern tropis. Apakah tersedia layanan desain untuk bangunan komersial seperti ini?",
  ],
  [
    "Desain Rumah Kontrakan",
    "Saya memiliki lahan yang ingin dibangun menjadi beberapa unit rumah kontrakan. Apakah bisa dibantu membuat perencanaan tata ruangnya?",
  ],
  [
    "Desain Bangunan Usaha",
    "Saya ingin membangun bangunan untuk usaha pribadi dan membutuhkan desain yang fungsional sekaligus menarik.",
  ],
  [
    "Desain Villa Minimalis",
    "Saya ingin membuat villa minimalis dengan kolam renang dan area terbuka. Apakah bisa dibuatkan konsep desain keseluruhan?",
  ],
  [
    "Desain Rumah di Lahan Memanjang",
    "Lahan saya berbentuk memanjang dan cukup sempit. Saya ingin membangun rumah dua lantai dengan sirkulasi udara yang baik.",
  ],
  [
    "Desain Rumah untuk Investasi",
    "Saya ingin membangun rumah untuk investasi properti. Apakah bisa membantu membuat desain yang efisien dari segi luas dan fungsi ruang?",
  ],
  [
    "Desain Paviliun",
    "Saya ingin membangun paviliun kecil di area belakang rumah. Apakah bisa dibuatkan desain yang tetap menyatu dengan bangunan utama?",
  ],
  [
    "Desain Rumah dengan Kolam Renang",
    "Saya ingin membangun rumah dengan kolam renang pribadi dan area santai. Apakah bisa dibantu mengatur tata letak area tersebut?",
  ],

  // 71–80: Gambar kerja dan visualisasi
  [
    "Visualisasi 3D Rumah",
    "Apakah layanan desain rumah sudah termasuk visualisasi 3D agar saya bisa melihat gambaran bangunan sebelum proses pembangunan?",
  ],
  [
    "Pembuatan Gambar Kerja",
    "Saya ingin mengetahui apakah tersedia jasa pembuatan gambar kerja arsitektur sebagai acuan untuk pelaksanaan pembangunan.",
  ],
  [
    "Desain 3D Interior",
    "Saya ingin melihat gambaran interior rumah dalam bentuk 3D sebelum menentukan material dan furnitur. Apakah layanan tersebut tersedia?",
  ],
  [
    "Konsultasi Denah dan Layout",
    "Saya sudah memiliki ukuran lahan dan ingin dibantu membuat denah serta pengaturan ruang yang sesuai dengan kebutuhan.",
  ],
  [
    "Revisi Desain Rumah",
    "Jika desain yang diberikan belum sesuai dengan keinginan saya, apakah tersedia kesempatan untuk melakukan revisi?",
  ],
  [
    "Desain Rumah Berdasarkan Referensi",
    "Saya memiliki beberapa gambar referensi rumah yang saya sukai. Apakah desain bisa dibuat berdasarkan referensi tersebut tanpa menyalin secara langsung?",
  ],
  [
    "Gambar Tampak dan Potongan",
    "Apakah paket desain arsitektur mencakup gambar tampak depan, samping, dan potongan bangunan?",
  ],
  [
    "Detail Desain Interior",
    "Saya ingin mengetahui apakah desain interior mencakup detail furnitur, pencahayaan, dan rekomendasi material.",
  ],
  [
    "Konsultasi Ukuran Bangunan",
    "Saya memiliki ukuran lahan dan ingin mengetahui kemungkinan luas bangunan yang dapat direncanakan. Apakah bisa dibantu?",
  ],
  [
    "Perencanaan Desain Bangunan",
    "Saya ingin mengetahui tahapan pekerjaan desain mulai dari konsultasi awal, denah, visualisasi, hingga gambar kerja.",
  ],

  // 81–90: Anggaran dan proses
  [
    "Informasi Harga Jasa Arsitek",
    "Halo, saya ingin mengetahui harga jasa arsitek untuk desain rumah tinggal. Apakah ada perbedaan harga berdasarkan luas bangunan?",
  ],
  [
    "Estimasi Biaya Interior",
    "Saya ingin mengetahui estimasi biaya jasa desain interior untuk rumah dengan luas sekitar 80 meter persegi.",
  ],
  [
    "Konsultasi Anggaran Pembangunan",
    "Saya memiliki anggaran pembangunan yang terbatas. Apakah desain rumah bisa disesuaikan dengan anggaran yang tersedia?",
  ],
  [
    "Proses Konsultasi Online",
    "Apakah konsultasi desain bisa dilakukan secara online? Saya belum bisa datang langsung ke lokasi.",
  ],
  [
    "Jadwal Pengerjaan Desain",
    "Berapa lama waktu yang dibutuhkan untuk menyelesaikan desain rumah dua lantai dari tahap awal hingga gambar final?",
  ],
  [
    "Pemesanan Jasa Desain",
    "Saya tertarik menggunakan jasa desain Accent Bali. Bagaimana prosedur pemesanan dan informasi apa saja yang perlu saya siapkan?",
  ],
  [
    "Survei Lokasi Proyek",
    "Apakah tersedia layanan survei lokasi sebelum proses desain dimulai? Saya ingin memastikan kondisi lahan diperhitungkan.",
  ],
  [
    "Konsultasi Proyek Rumah",
    "Saya ingin berkonsultasi mengenai proyek pembangunan rumah yang akan dimulai beberapa bulan lagi. Apakah bisa membuat jadwal konsultasi?",
  ],
  [
    "Informasi Paket Desain",
    "Apakah tersedia beberapa pilihan paket jasa desain rumah, misalnya paket denah saja dan paket lengkap dengan gambar kerja?",
  ],
  [
    "Kerja Sama Pembangunan",
    "Apakah Accent Bali hanya menyediakan jasa desain atau juga bisa membantu proses pengawasan pembangunan rumah?",
  ],

  // 91–100: Pertanyaan calon klien lainnya
  [
    "Desain Rumah dengan Taman",
    "Saya ingin memiliki rumah dengan taman di bagian tengah agar cahaya alami bisa masuk ke dalam rumah. Apakah konsep ini memungkinkan?",
  ],
  [
    "Rumah dengan Konsep Open Space",
    "Saya menyukai konsep open space yang menggabungkan ruang keluarga, ruang makan, dan dapur. Apakah bisa dibuatkan desainnya?",
  ],
  [
    "Desain Rumah Ramah Lingkungan",
    "Saya ingin rumah dengan konsep ramah lingkungan yang memaksimalkan ventilasi alami dan penggunaan cahaya matahari.",
  ],
  [
    "Desain Rumah untuk Lahan Sudut",
    "Saya memiliki lahan di posisi hook atau sudut jalan. Apakah bisa dibuatkan desain fasad yang menarik dari dua sisi?",
  ],
  [
    "Desain Rumah dengan Void",
    "Saya ingin rumah dua lantai dengan area void agar ruangan terasa lebih luas dan memiliki pencahayaan alami yang baik.",
  ],
  [
    "Interior dengan Material Natural",
    "Saya menyukai penggunaan material natural seperti kayu dan batu alam untuk interior. Apakah bisa dibuatkan konsep yang tidak terlihat terlalu ramai?",
  ],
  [
    "Desain Rumah dengan Carport",
    "Saya ingin membangun rumah dengan carport untuk dua mobil. Apakah bisa diatur agar area parkir tidak mengurangi kenyamanan ruang utama?",
  ],
  [
    "Desain Rumah Bertahap",
    "Saya berencana membangun rumah secara bertahap. Apakah desain bisa dipersiapkan agar pengembangan bangunan di masa depan tetap memungkinkan?",
  ],
  [
    "Konsultasi Desain Rumah Bali",
    "Saya ingin membangun rumah tinggal di Bali dengan memperhatikan iklim, sirkulasi udara, dan karakter arsitektur lokal. Apakah bisa dibantu?",
  ],
  [
    "Permintaan Informasi Layanan",
    "Halo, saya tertarik menggunakan jasa Accent Bali untuk proyek rumah pribadi. Saya ingin mengetahui layanan yang tersedia dan bagaimana cara memulai konsultasi.",
  ],
];

async function main() {
  console.log("Memulai pembuatan dummy contact messages...");

  // Validasi jumlah pesan
  if (MESSAGES.length !== 100) {
    throw new Error(`Jumlah pesan harus 100, ditemukan ${MESSAGES.length}`);
  }

  // Cari profil akun anonim
  const profiles = await prisma.profile.findMany({
    where: {
      email: { in: EMAILS },
      role: "USER",
      isBanned: false,
    },
    select: {
      id: true,
      email: true,
    },
  });

  const profileMap = new Map(
    profiles.map((profile) => [profile.email, profile]),
  );

  const missingEmails = EMAILS.filter((email) => !profileMap.has(email));

  if (missingEmails.length > 0) {
    throw new Error(
      `Profil berikut tidak ditemukan:\n${missingEmails.join("\n")}`,
    );
  }

  console.log("100 profil ditemukan.");

  const authorIds = profiles.map((profile) => profile.id);

  // Cegah pesan duplikat dari akun yang sama
  const existingMessages = await prisma.contactMessage.findMany({
    where: {
      authorId: { in: authorIds },
    },
    select: {
      authorId: true,
    },
  });

  if (existingMessages.length > 0) {
    throw new Error(
      `Ditemukan ${existingMessages.length} pesan sebelumnya dari akun tersebut. Proses dihentikan untuk menghindari duplikasi.`,
    );
  }

  // Membuat 100 tanggal unik
  const startDate = new Date("2026-01-01T12:00:00.000Z");
  const endDate = new Date("2026-12-04T12:00:00.000Z");

  const totalDays = Math.floor(
    (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24),
  );

  const dates = Array.from({ length: 100 }, (_, index) => {
    const dayOffset = Math.floor((index * totalDays) / 99);

    return new Date(startDate.getTime() + dayOffset * 24 * 60 * 60 * 1000);
  });

  // Siapkan data pesan
  const data = MESSAGES.map(([subject, message], index) => {
    const email = EMAILS[index];
    const profile = profileMap.get(email);

    return {
      name: `Anonim ${index + 1}`,
      email,
      phone: null,
      subject,
      message,
      isRead: false,
      createdAt: dates[index],
      authorId: profile.id,
    };
  });

  // Masukkan pesan ke database
  const result = await prisma.contactMessage.createMany({
    data,
  });

  console.log("----------------------------------");
  console.log("Dummy contact messages berhasil dibuat!");
  console.log("Jumlah pesan:", result.count);
  console.log("Jumlah akun:", EMAILS.length);
  console.log("Tanggal unik:", dates.length);
  console.log("Status semua pesan: Belum dibaca");
  console.log("Periode: 1 Januari - 4 Desember 2026");
  console.log("----------------------------------");
}

main()
  .catch((error) => {
    console.error("Terjadi kesalahan:");
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
