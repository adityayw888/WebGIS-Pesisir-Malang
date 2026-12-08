export interface CoastalStory {
  id: string;
  topic: string;
  title: string;
  highlightStat: string;
  narrative: string;
  sourceRef: string;
  imageUrl: string;
  imageAlt: string;
  /** Target theme opened when user clicks "Lihat di peta" */
  targetThemeId: string;
  targetButtonLabel: string;
  focusCenter: [number, number];
  focusZoom: number;
}

export interface FeaturedBeach {
  id: string;
  featureId: string;
  name: string;
  desa: string;
  kecamatan: 'Gedangan' | 'Sumbermanjing Wetan';
  tagline: string;
  imageUrl: string;
  imageAlt: string;
  coord: [number, number];
}

export interface BeachItem {
  featureId: string;
  name: string;
  desa: string;
  kecamatan: 'Gedangan' | 'Sumbermanjing Wetan';
  coord: [number, number];
}

const IMG_BASE = `${import.meta.env.BASE_URL}images`;

export const COASTAL_STORIES: CoastalStory[] = [
  {
    id: 'pariwisata',
    topic: 'Pariwisata Bahari',
    title: 'Pemisahan Ruang Wisata Pantai & Bawah Laut',
    highlightStat: 'Koridor Tambakrejo, Teluk Asmara, Sendangbiru & Pulau Sempu',
    narrative:
      'Di sekitar Tambakrejo, wisata pantai dan wisata bawah laut menggunakan ruang yang berbeda. Penataan zonasi mengarahkan aktivitas rekreasi pesisir, perahu wisata, serta pengamatan terumbu agar tidak saling berbenturan dengan alur pelayaran.',
    sourceRef: 'Bab VI — Zona pariwisata',
    imageUrl: `${IMG_BASE}/story-pariwisata.jpg`,
    imageAlt:
      'Teluk jernih berterumbu karang dan pantai pasir putih di koridor wisata bahari Tambakrejo hingga Pulau Sempu',
    targetThemeId: 'pola-ruang',
    targetButtonLabel: 'Lihat Pola Ruang wisata',
    focusCenter: [112.668, -8.442],
    focusZoom: 13.4
  },
  {
    id: 'perikanan',
    topic: 'Perikanan Tangkap',
    title: 'Sentra Tangkap & Penguatan Rantai Dingin Pondokdadap',
    highlightStat: '20.930 ton pendaratan ikan di PPP Pondokdadap (2025)',
    narrative:
      'Laporan mencatat pendaratan ikan sebesar 20.930 ton di PPP Pondokdadap pada 2025. Angka tersebut mendasari penguatan rantai dingin, pelelangan higienis, serta jaringan pengolahan hasil perikanan dari Sumbermanjing Wetan hingga Gedangan.',
    sourceRef: 'Bab VII — Skenario ekonomi kelautan',
    imageUrl: `${IMG_BASE}/story-perikanan.jpg`,
    imageAlt:
      'Aktivitas pendaratan ikan dan kapal nelayan di dermaga pelabuhan perikanan PPP Pondokdadap Sendangbiru',
    targetThemeId: 'struktur-ruang',
    targetButtonLabel: 'Lihat Struktur Ruang perikanan',
    focusCenter: [112.6839, -8.4314],
    focusZoom: 13.8
  },
  {
    id: 'konservasi',
    topic: 'Konservasi Pesisir',
    title: 'Koridor Perlindungan Habitat Pesisir Selatan Malang',
    highlightStat: 'Konservasi Penyu Bajulmati, CMC & Cagar Alam Pulau Sempu',
    narrative:
      'Konservasi penyu di Bajulmati, restorasi ekosistem di Clungup Mangrove Center (CMC), dan Cagar Alam Pulau Sempu menjaga ruang habitat pesisir selatan Kabupaten Malang sebagai penyangga ekologis dari abrasi dan kerusakan terumbu.',
    sourceRef: 'Bab II & VI — Ekosistem dan kawasan konservasi',
    imageUrl: `${IMG_BASE}/story-konservasi.jpg`,
    imageAlt:
      'Muara mangrove hijau bertemu pantai pasir alami kawasan konservasi penyu di pesisir selatan Malang',
    targetThemeId: 'pola-ruang',
    targetButtonLabel: 'Lihat kawasan konservasi',
    focusCenter: [112.658, -8.443],
    focusZoom: 13.2
  }
];

export const FEATURED_BEACHES: FeaturedBeach[] = [
  {
    id: 'teluk-asmara',
    featureId: 'sr-pariwisata:12',
    name: 'Pantai Teluk Asmara',
    desa: 'Desa Tambakrejo',
    kecamatan: 'Sumbermanjing Wetan',
    tagline: 'Teluk tenang bergugus pulau karst dan perairan jernih di koridor wisata bahari.',
    imageUrl: `${IMG_BASE}/hero-teluk-asmara.jpg`,
    imageAlt:
      'Pemandangan Pantai Teluk Asmara dengan gugusan pulau karst dan perairan teluk biru kehijauan di selatan Malang',
    coord: [112.665465, -8.442942]
  },
  {
    id: 'sendang-biru',
    featureId: 'sr-pariwisata:8',
    name: 'Pantai Sendangbiru',
    desa: 'Desa Tambakrejo',
    kecamatan: 'Sumbermanjing Wetan',
    tagline: 'Simpul nelayan & PPP Pondokdadap yang menghadap Selat Sempu dan Cagar Alam Pulau Sempu.',
    imageUrl: `${IMG_BASE}/hero-sendang-biru.jpg`,
    imageAlt:
      'Perahu nelayan bersandar di Pantai Sendangbiru dengan latar perairan Selat Sempu dan Pulau Sempu',
    coord: [112.684167, -8.432222]
  },
  {
    id: 'ngudel',
    featureId: 'sr-pariwisata:5',
    name: 'Pantai Ngudel',
    desa: 'Desa Sindurejo',
    kecamatan: 'Gedangan',
    tagline: 'Hamparan pasir putih dan deretan cemara udang menghadap langsung Samudra Hindia.',
    imageUrl: `${IMG_BASE}/hero-ngudel.jpg`,
    imageAlt:
      'Hamparan pasir putih Pantai Ngudel berjajar cemara udang menghadapi ombak Samudra Hindia di Kecamatan Gedangan',
    coord: [112.585145, -8.416189]
  }
];

/** Seluruh 14 titik pantai dari SHP Strukturs/Pariwisata.shp, diurutkan dari barat ke timur */
export const COASTAL_BEACHES: BeachItem[] = [
  { featureId: 'sr-pariwisata:2', name: 'Pantai Wonogoro', desa: 'Tumpakrejo', kecamatan: 'Gedangan', coord: [112.56614, -8.405531] },
  { featureId: 'sr-pariwisata:5', name: 'Pantai Ngudel', desa: 'Sindurejo', kecamatan: 'Gedangan', coord: [112.585145, -8.416189] },
  { featureId: 'sr-pariwisata:1', name: 'Pantai Batu Bengkung', desa: 'Gajahrejo', kecamatan: 'Gedangan', coord: [112.615187, -8.430187] },
  { featureId: 'sr-pariwisata:4', name: 'Pantai Parang Dowo', desa: 'Gajahrejo', kecamatan: 'Gedangan', coord: [112.62536, -8.428382] },
  { featureId: 'sr-pariwisata:6', name: 'Pantai Ungapan', desa: 'Gajahrejo', kecamatan: 'Gedangan', coord: [112.640362, -8.434982] },
  { featureId: 'sr-pariwisata:3', name: 'Pantai Bajulmati', desa: 'Gajahrejo', kecamatan: 'Gedangan', coord: [112.641667, -8.436944] },
  { featureId: 'sr-pariwisata:9', name: 'Pantai Tanjung Penyu', desa: 'Sitiarjo', kecamatan: 'Sumbermanjing Wetan', coord: [112.64767, -8.436109] },
  { featureId: 'sr-pariwisata:14', name: 'Pantai Watu Leter', desa: 'Sitiarjo', kecamatan: 'Sumbermanjing Wetan', coord: [112.648405, -8.445226] },
  { featureId: 'sr-pariwisata:7', name: 'Pantai Goa Cina', desa: 'Sitiarjo', kecamatan: 'Sumbermanjing Wetan', coord: [112.65371, -8.447192] },
  { featureId: 'sr-pariwisata:12', name: 'Pantai Teluk Asmara', desa: 'Tambakrejo', kecamatan: 'Sumbermanjing Wetan', coord: [112.665465, -8.442942] },
  { featureId: 'sr-pariwisata:11', name: 'Pantai Gatra', desa: 'Tambakrejo', kecamatan: 'Sumbermanjing Wetan', coord: [112.669663, -8.442626] },
  { featureId: 'sr-pariwisata:8', name: 'Pantai Sendangbiru', desa: 'Tambakrejo', kecamatan: 'Sumbermanjing Wetan', coord: [112.684167, -8.432222] },
  { featureId: 'sr-pariwisata:10', name: 'Pantai Tamban', desa: 'Tambakrejo', kecamatan: 'Sumbermanjing Wetan', coord: [112.710304, -8.417327] },
  { featureId: 'sr-pariwisata:13', name: 'Pantai Sendiki', desa: 'Tambakrejo', kecamatan: 'Sumbermanjing Wetan', coord: [112.725938, -8.416813] }
];
