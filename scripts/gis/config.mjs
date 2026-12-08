// Konfigurasi umum pipeline data (F08).
// Semua path relatif terhadap root proyek webgis-tematik/.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(here, '..', '..');

/** Input asli (SHP & simbologi pemilik proyek). Tidak pernah diubah oleh pipeline. */
export const RAW_DIR = path.resolve(PROJECT_ROOT, '..', 'BAHAN WEBGIS');

/** Aset simbol (SVG/PNG) yang dipasangkan dengan kelas. Disalin ke setiap rilis. */
export const SYMBOLS_DIR = path.resolve(PROJECT_ROOT, 'data', 'symbols');

/** Cache ekstraksi berat (mis. Kabupaten Malang dari SHP nasional 435 MB). */
export const CACHE_DIR = path.resolve(PROJECT_ROOT, 'data', 'cache');

/** Hasil build yang belum diterbitkan. */
export const STAGING_DIR = path.resolve(PROJECT_ROOT, 'data', 'staging');

/** Laporan inventaris. */
export const REPORTS_DIR = path.resolve(PROJECT_ROOT, 'data', 'reports');

/** Aset publik berversi yang ikut ter-deploy. */
export const PUBLIC_DATA_DIR = path.resolve(PROJECT_ROOT, 'public', 'data');
export const RELEASES_DIR = path.join(PUBLIC_DATA_DIR, 'releases');
export const ACTIVE_FILE = path.join(PUBLIC_DATA_DIR, 'active.json');
export const RELEASE_INDEX_FILE = path.join(RELEASES_DIR, 'index.json');

/** Kebijakan retensi: jumlah versi terbit yang dipertahankan untuk pemulihan & tautan lama. */
export const RETENTION_COUNT = 5;

/** Batas kewajaran koordinat proyek (WGS 84) untuk validasi extent. */
export const SANITY_EXTENT = { west: 111.5, south: -9.6, east: 113.8, north: -7.4 };

/** Metadata default (disetujui pemilik proyek, dapat diubah kemudian). */
export const DEFAULT_META = {
  source: 'Kelompok 1 Kelas C Studio Pesisir PWK ITS, 2026',
  license: 'Tampil saja, untuk keperluan akademik',
  dataDate: null, // "Tanggal belum tersedia"
  updatePeriod: null
};

/** Nilai izin yang dianggap belum jelas → layer tertahan. */
export const UNCLEAR_LICENSE_VALUES = ['', 'belum jelas', 'tidak diketahui', 'unknown'];

export const SITE = {
  title: 'Atlas Pesisir Malang',
  regionName: 'Kecamatan Gedangan dan Sumbermanjing Wetan, Kabupaten Malang, Jawa Timur',
  regionShort: 'Gedangan – Sumbermanjing Wetan, Kab. Malang',
  benefit:
    'Lihat untuk kegiatan apa ruang pesisir dan laut selatan Malang direncanakan, dan jaringan apa yang melayaninya.',
  compiler: 'Kelompok 1 Kelas C · Studio Pesisir PWK ITS',
  report:
    'Laporan Akhir Rencana Zonasi Wilayah Pesisir dan Pulau-Pulau Kecil di Kabupaten Malang, 2026',
  coverage:
    '23 desa wilayah perencanaan di Kecamatan Gedangan dan Sumbermanjing Wetan, beserta perairan hingga 12 mil laut',
  addressCoverage: 'Kabupaten Malang',
  // viewbox Nominatim (barat, utara, timur, selatan) — cakupan alamat Kab. Malang
  geocoderViewbox: [112.25, -7.75, 113.05, -8.62]
};
