// Definisi layer, kelas–simbol dan tema (sumber kebenaran katalog).
// Simbologi pola ruang & struktur ruang dipakai ulang dari pemetaan Atlas lama
// (dicocokkan dari .lyr/.style/.emf & "CONTOH SYMBOLOGY DARAT/LAUT.png").
// Simbol batas wilayah mengikuti konvensi kartografi RTRW/RZWP3K (disetujui pemilik).

const clean = (v) => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
};
const num = (v, d = 2) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Number(n.toFixed(d)) : null;
};

export const GROUPS = [
  { id: 'struktur', title: 'Struktur Ruang', description: 'Pusat kegiatan dan jaringan yang melayani kawasan pesisir.' },
  { id: 'batas', title: 'Batas Wilayah', description: 'Batas administrasi, wilayah perencanaan, garis pantai dan batas laut 12 mil.' },
  { id: 'pola-laut', title: 'Pola Ruang Laut', description: 'Peruntukan ruang perairan pesisir (RZWP3K).' },
  { id: 'pola-darat', title: 'Pola Ruang Darat', description: 'Peruntukan ruang daratan wilayah perencanaan.' }
];

const polygon = (fill, fillOpacity, stroke, strokeWidth, extra = {}) => ({
  fill: { color: fill, opacity: fillOpacity },
  stroke: { color: stroke, width: strokeWidth, ...(extra.dash ? { dash: extra.dash } : {}) },
  ...(extra.pattern ? { pattern: { image: extra.pattern } } : {}),
  ...(extra.badge ? { badge: extra.badge } : {})
});
const line = (color, width, dash) => ({ stroke: { color, width, ...(dash ? { dash } : {}) } });
const icon = (image, size) => ({ icon: { image, size } });

/**
 * Struktur definisi layer:
 * - source.file   : path SHP relatif terhadap BAHAN WEBGIS
 * - source.filter : saring rekaman sumber (dicatat di laporan)
 * - idField       : kolom ID sumber unik & stabil; 'FID' = urutan rekaman pada SHP sumber
 * - mapProps      : kolom publik yang boleh tampil (selain itu tidak dipublikasikan)
 * - classField    : kolom yang mengatur kelas simbol
 */
export const LAYERS = [
  // ============================ STRUKTUR RUANG ============================
  {
    id: 'sr-industri-perikanan',
    title: 'Industri & Pelabuhan Perikanan',
    group: 'struktur',
    geometry: 'point',
    source: { file: 'Strukturs/Industri_Perikanan.shp' },
    idField: 'FID',
    mapProps: (p) => ({ nama: clean(p.nama), jenis: clean(p.layer), SUMBER: null }),
    classField: 'jenis',
    nameField: 'nama',
    displayFields: [
      { field: 'nama', label: 'Nama' },
      { field: 'jenis', label: 'Jenis fasilitas' }
    ],
    searchFields: ['nama', 'jenis'],
    filterFields: [{ field: 'jenis', label: 'Jenis fasilitas' }],
    classes: [
      { value: 'PPP', label: 'Pelabuhan Perikanan Pantai (PPP)', symbol: icon('point-pelabuhan.svg', 28) },
      { value: 'PPI', label: 'Pangkalan Pendaratan Ikan (PPI / TPI)', symbol: icon('point-tpi.svg', 26) },
      { value: 'Pusat Pengolahan Hasil Perikanan', label: 'Pusat Pengolahan Hasil Perikanan', symbol: icon('point-pengolahan-desa.svg', 25) },
      { value: 'Pembekuan Ikan', label: 'Industri Pembekuan Ikan', symbol: icon('point-pembekuan.svg', 25) },
      { value: 'Pengalengan Ikan', label: 'Industri Pengalengan Ikan', symbol: icon('point-pengalengan.svg', 25) },
      { value: 'Sarana Produksi Perikanan', label: 'Sarana Produksi Perikanan', symbol: icon('point-sarana-produksi.svg', 25) }
    ]
  },
  {
    id: 'sr-knmp',
    title: 'Kampung Nelayan Merah Putih (KNMP)',
    group: 'struktur',
    geometry: 'point',
    source: { file: 'Strukturs/KNMP.shp' },
    idField: 'id',
    mapProps: (p) => ({ Nama: clean(p.Nama), KATEGORI: 'KNMP' }),
    classField: 'KATEGORI',
    nameField: 'Nama',
    displayFields: [{ field: 'Nama', label: 'Nama' }],
    searchFields: ['Nama'],
    filterFields: [{ field: 'Nama', label: 'Nama' }],
    classes: [{ value: 'KNMP', label: 'KNMP (Kampung Nelayan Merah Putih)', symbol: icon('point-knmp.svg', 27) }]
  },
  {
    id: 'sr-pariwisata',
    title: 'Titik Pariwisata Pesisir',
    group: 'struktur',
    geometry: 'point',
    source: { file: 'Strukturs/Pariwisata.shp' },
    idField: 'FID',
    mapProps: (p) => ({ Name: clean(p.Name), KATEGORI: 'Objek Pariwisata Pesisir' }),
    classField: 'KATEGORI',
    nameField: 'Name',
    displayFields: [{ field: 'Name', label: 'Nama objek wisata' }],
    searchFields: ['Name'],
    filterFields: [{ field: 'Name', label: 'Nama objek wisata' }],
    classes: [{ value: 'Objek Pariwisata Pesisir', label: 'Objek Pariwisata Pantai', symbol: icon('point-pariwisata.svg', 24) }]
  },
  {
    id: 'sr-pergaraman',
    title: 'Titik Pergaraman',
    group: 'struktur',
    geometry: 'point',
    source: { file: 'Strukturs/Pergaraman.shp' },
    idField: 'FID',
    idNote: 'Kolom OID_ bernilai 0 pada kedua fitur (tidak unik); dipakai urutan rekaman (FID).',
    mapProps: (p) => ({ Name: clean(p.Name), KATEGORI: 'Titik Pergaraman' }),
    classField: 'KATEGORI',
    nameField: 'Name',
    displayFields: [{ field: 'Name', label: 'Lokasi' }],
    searchFields: ['Name'],
    filterFields: [{ field: 'Name', label: 'Lokasi' }],
    classes: [{ value: 'Titik Pergaraman', label: 'Lokasi Pergaraman Pesisir', symbol: icon('point-pergaraman.svg', 25) }]
  },
  {
    id: 'sr-telekomunikasi',
    title: 'Jaringan Telekomunikasi (BTS)',
    group: 'struktur',
    geometry: 'point',
    source: { file: 'Strukturs/Jaringan_Telekomunikasi.shp' },
    idField: 'OBJECTID',
    mapProps: (p) => ({ NAMOBJ: clean(p.NAMOBJ), REMARK: clean(p.REMARK), SBDATA: clean(p.SBDATA) }),
    classField: 'NAMOBJ',
    nameField: 'REMARK',
    displayFields: [
      { field: 'NAMOBJ', label: 'Jenis jaringan' },
      { field: 'REMARK', label: 'Operator / penyedia' }
    ],
    searchFields: ['REMARK', 'NAMOBJ'],
    filterFields: [{ field: 'REMARK', label: 'Operator / penyedia' }],
    sourceField: 'SBDATA',
    classes: [{ value: 'Jaringan Bergerak Seluler', label: 'Menara Jaringan Bergerak Seluler (BTS)', symbol: icon('point-menara-bts.svg', 23) }]
  },
  {
    id: 'sr-sda',
    title: 'Jaringan Sumber Daya Air',
    group: 'struktur',
    geometry: 'line',
    source: { file: 'Strukturs/Jaringan_Sumber_Daya_Air.shp' },
    idField: 'OBJECTID',
    simplify: 0.00003,
    mapProps: (p) => ({ NAMOBJ: clean(p.NAMOBJ), REMARK: clean(p.REMARK), SBDATA: clean(p.SBDATA) }),
    classField: 'NAMOBJ',
    nameField: 'REMARK',
    displayFields: [
      { field: 'NAMOBJ', label: 'Jenis jaringan irigasi' },
      { field: 'REMARK', label: 'Daerah irigasi (DI)' }
    ],
    searchFields: ['REMARK', 'NAMOBJ'],
    filterFields: [
      { field: 'NAMOBJ', label: 'Jenis jaringan irigasi' },
      { field: 'REMARK', label: 'Daerah irigasi (DI)' }
    ],
    sourceField: 'SBDATA',
    classes: [
      { value: 'Jaringan Irigasi Primer', label: 'Jaringan Irigasi Primer', symbol: line('#0369A1', 2.8) },
      { value: 'Jaringan Irigasi Sekunder', label: 'Jaringan Irigasi Sekunder', symbol: line('#0EA5E9', 2.1, [7, 3]) },
      { value: 'Jaringan Irigasi Tersier', label: 'Jaringan Irigasi Tersier', symbol: line('#38BDF8', 1.6, [3, 3]) }
    ]
  },
  {
    id: 'sr-listrik',
    title: 'Jaringan Ketenagalistrikan (SUTR)',
    group: 'struktur',
    geometry: 'line',
    source: {
      file: 'Strukturs/Jaringan_Ketenagalistrikan.shp',
      filter: (p) => String(p.Listrik || '').trim() === 'SUTR',
      filterNote: 'Hanya ruas SUTR; ruas "Belum Terklasifikasi" tidak dipublikasikan (keputusan pemilik).'
    },
    idField: 'full_id',
    simplify: 0.000045,
    minzoom: 10,
    mapProps: (p) => ({ Listrik: clean(p.Listrik), full_id: clean(p.full_id) }),
    classField: 'Listrik',
    nameField: null,
    displayFields: [
      { field: 'Listrik', label: 'Jenis jaringan' },
      { field: 'full_id', label: 'ID ruas sumber' }
    ],
    searchFields: [],
    searchReason: 'Ruas tidak memiliki nama; gunakan filter area untuk menghitung.',
    filterFields: [{ field: 'Listrik', label: 'Jenis jaringan' }],
    classes: [{ value: 'SUTR', label: 'Saluran Udara Tegangan Rendah (SUTR)', symbol: line('#CA8A04', 1.5, [5, 4]) }]
  },
  {
    id: 'sr-jalan',
    title: 'Jaringan Jalan',
    group: 'struktur',
    geometry: 'line',
    source: { file: 'Strukturs/Jaringan_Jalan.shp' },
    idField: 'full_id',
    simplify: 0.000045,
    mapProps: (p) => ({ Kelas: clean(p.Kelas), full_id: clean(p.full_id) }),
    classField: 'Kelas',
    nameField: null,
    displayFields: [
      { field: 'Kelas', label: 'Kelas jalan' },
      { field: 'full_id', label: 'ID ruas sumber' }
    ],
    searchFields: [],
    searchReason: 'Ruas jalan tidak memiliki nama pada data; gunakan pencarian alamat untuk nama jalan.',
    filterFields: [{ field: 'Kelas', label: 'Kelas jalan' }],
    classes: [
      { value: 'Arteri', label: 'Jalan Arteri', symbol: line('#DC2626', 3.4) },
      { value: 'Kolektor', label: 'Jalan Kolektor', symbol: line('#EA580C', 2.6) },
      { value: 'Lokal', label: 'Jalan Lokal', symbol: line('#F59E0B', 1.4) },
      { value: 'Lingkungan', label: 'Jalan Lingkungan', symbol: line('#64748B', 1.0) },
      { value: 'Belum Terklasifikasi', label: 'Jalan Lain / Belum Terklasifikasi', symbol: line('#94A3B8', 0.9, [4, 3]) }
    ]
  },

  // ============================ BATAS WILAYAH ============================
  {
    id: 'wilayah-perencanaan',
    title: 'Wilayah Perencanaan (Desa)',
    group: 'batas',
    geometry: 'polygon',
    role: 'area',
    areaType: 'desa',
    source: { file: 'WilayahPerencanaan.shp' },
    idField: 'KDEPUM',
    simplify: 0.00003,
    mapProps: (p) => ({
      NAMOBJ: clean(p.NAMOBJ),
      WADMKC: clean(p.WADMKC),
      KDEPUM: clean(p.KDEPUM),
      LUAS_HA: num(p.luas, 2),
      KATEGORI: 'Desa Wilayah Perencanaan'
    }),
    classField: 'KATEGORI',
    nameField: 'NAMOBJ',
    label: { field: 'NAMOBJ', minzoom: 11 },
    displayFields: [
      { field: 'NAMOBJ', label: 'Desa' },
      { field: 'WADMKC', label: 'Kecamatan' },
      { field: 'KDEPUM', label: 'Kode desa (Kemendagri)' },
      { field: 'LUAS_HA', label: 'Luas', unit: 'ha' }
    ],
    searchFields: ['NAMOBJ', 'KDEPUM'],
    filterFields: [],
    classes: [
      { value: 'Desa Wilayah Perencanaan', label: 'Batas desa wilayah perencanaan', symbol: { stroke: { color: '#4B5563', width: 1.1, dash: [1.5, 2.5] }, labelColor: '#374151' } }
    ]
  },
  {
    id: 'batas-kecamatan',
    title: 'Batas Kecamatan',
    group: 'batas',
    geometry: 'polygon',
    role: 'area',
    areaType: 'kecamatan',
    source: { file: 'BatasAdministrasiKecamatan.shp' },
    idField: 'KDCPUM',
    simplify: 0.00004,
    mapProps: (p) => ({
      WADMKC: clean(p.WADMKC),
      WADMKK: clean(p.WADMKK),
      KDCPUM: clean(p.KDCPUM),
      METADATA: clean(p.METADATA),
      KATEGORI: 'Batas Kecamatan'
    }),
    classField: 'KATEGORI',
    nameField: 'WADMKC',
    displayFields: [
      { field: 'WADMKC', label: 'Kecamatan' },
      { field: 'WADMKK', label: 'Kabupaten' },
      { field: 'KDCPUM', label: 'Kode kecamatan (Kemendagri)' },
      { field: 'METADATA', label: 'Kode metadata sumber' }
    ],
    searchFields: ['WADMKC', 'KDCPUM'],
    filterFields: [],
    classes: [{ value: 'Batas Kecamatan', label: 'Batas kecamatan', symbol: { stroke: { color: '#6B7280', width: 1.6, dash: [6, 4] } } }]
  },
  {
    id: 'batas-kabupaten',
    title: 'Batas Kabupaten Malang',
    group: 'batas',
    geometry: 'polygon',
    role: 'context',
    source: {
      file: 'BatasAdministrasiKabupaten.shp',
      filter: (p) => p.KDPKAB === '35.07',
      filterNote: 'Hanya Kabupaten Malang (KDPKAB 35.07) dari SHP nasional (541 kabupaten/kota).',
      cache: true
    },
    idField: 'KDPKAB',
    simplify: 0.0001,
    mapProps: (p) => ({
      WADMKK: clean(p.WADMKK),
      WADMPR: clean(p.WADMPR),
      KDPKAB: clean(p.KDPKAB),
      METADATA: clean(p.METADATA),
      KATEGORI: 'Batas Kabupaten'
    }),
    classField: 'KATEGORI',
    nameField: 'WADMKK',
    nameTemplate: 'Kabupaten {WADMKK}',
    displayFields: [
      { field: 'WADMKK', label: 'Kabupaten' },
      { field: 'WADMPR', label: 'Provinsi' },
      { field: 'KDPKAB', label: 'Kode kabupaten (Kemendagri)' },
      { field: 'METADATA', label: 'Kode metadata sumber' }
    ],
    searchFields: ['WADMKK', 'KDPKAB'],
    filterFields: [],
    classes: [{ value: 'Batas Kabupaten', label: 'Batas kabupaten', symbol: { stroke: { color: '#374151', width: 2.6, dash: [10, 3, 2, 3] } } }]
  },
  {
    id: 'batas-laut-12mil',
    title: 'Batas Kawasan Laut 12 Mil',
    group: 'batas',
    geometry: 'line',
    source: { file: 'BatasKawasanLaut12Mil.shp' },
    idField: 'FID',
    mapProps: (p) => ({ BTS: clean(p.BTS) }),
    classField: 'BTS',
    nameField: 'BTS',
    displayFields: [{ field: 'BTS', label: 'Keterangan' }],
    searchFields: ['BTS'],
    filterFields: [],
    classes: [{ value: 'Batas Kawasan Laut', label: 'Batas kawasan laut 12 mil', symbol: line('#1E3A8A', 2, [8, 5]) }]
  },
  {
    id: 'garis-pantai',
    title: 'Garis Pantai',
    group: 'batas',
    geometry: 'line',
    source: {
      file: 'GarisPantai.shp',
      filter: (p) => String(p.BTS || '').trim() === 'Garis Pantai',
      filterNote: 'Hanya 117 ruas "Garis Pantai"; 95 ruas "Batas Kecamatan" diabaikan (keputusan pemilik).'
    },
    idField: 'FID',
    simplify: 0.00002,
    mapProps: (p) => ({ BTS: clean(p.BTS) }),
    classField: 'BTS',
    nameField: 'BTS',
    displayFields: [{ field: 'BTS', label: 'Keterangan' }],
    searchFields: [],
    searchReason: 'Ruas garis pantai tidak memiliki nama.',
    filterFields: [],
    classes: [{ value: 'Garis Pantai', label: 'Garis pantai', symbol: line('#0F3B57', 1.2) }]
  },

  // ============================ POLA RUANG LAUT ============================
  {
    id: 'pr-laut-migrasi',
    title: 'Alur Migrasi Biota',
    group: 'pola-laut',
    geometry: 'polygon',
    source: { file: 'Pola_Ruang_Laut_AlurMigrasi.shp' },
    idField: 'OBJECTID_1',
    simplify: 0.00004,
    mapProps: (p) => ({ NAMOBJ: clean(p.NAMOBJ), REMARK: clean(p.REMARK), SBDATA: clean(p.SBDATA) }),
    classField: 'NAMOBJ',
    nameField: 'NAMOBJ',
    displayFields: [
      { field: 'NAMOBJ', label: 'Alur migrasi' },
      { field: 'REMARK', label: 'Keterangan' }
    ],
    searchFields: ['NAMOBJ'],
    filterFields: [{ field: 'NAMOBJ', label: 'Alur migrasi' }],
    sourceField: 'SBDATA',
    classes: [
      { value: 'Alur Migrasi Penyu', label: 'Alur Migrasi Penyu', symbol: polygon('#00734C', 0.42, '#00734C', 2.2, { badge: { image: 'emf-migrasi-penyu.png', size: 34 } }) },
      { value: 'Alur Migrasi Tuna', label: 'Alur Migrasi Tuna', symbol: polygon('#00734C', 0.34, '#047857', 2.2, { dash: [8, 4], badge: { image: 'emf-migrasi-tuna.png', size: 34 } }) }
    ]
  },
  {
    id: 'pr-laut-pergaraman',
    title: 'Zona Pergaraman',
    group: 'pola-laut',
    geometry: 'polygon',
    source: {
      file: 'Pola_Ruang_Laut_ZonaPergaraman.shp',
      crs: 'EPSG:32749',
      crsNote: 'Berkas .prj tidak tersedia pada sumber; CRS WGS 84 / UTM Zone 49S (EPSG:32749) dikonfirmasi dari paket Pola Ruang Laut dan diverifikasi dalam batas koordinat proyek.'
    },
    idField: 'FID',
    idNote: 'Kolom Id bernilai 0 pada kedua fitur (tidak unik); dipakai urutan rekaman (FID).',
    simplify: 0.00002,
    mapProps: () => ({ KATEGORI: 'Zona Pergaraman' }),
    classField: 'KATEGORI',
    nameField: 'KATEGORI',
    displayFields: [{ field: 'KATEGORI', label: 'Zona' }],
    searchFields: ['KATEGORI'],
    filterFields: [],
    classes: [{ value: 'Zona Pergaraman', label: 'Pergaraman', symbol: polygon('#D1E8FF', 0.85, '#2D4C8C', 1.8, { pattern: 'emf-pergaraman-pattern.png' }) }]
  },
  {
    id: 'pr-laut-pariwisata',
    title: 'Kawasan Pariwisata Pesisir dan Laut',
    group: 'pola-laut',
    geometry: 'polygon',
    source: { file: 'Pola_Ruang_Laut_ZonaPariwisata.shp' },
    idField: 'OBJECTID',
    simplify: 0.00004,
    mapProps: (p) => ({ KATEGORI: 'Kawasan Pariwisata Pesisir dan Laut', LUAS_HA: num((Number(p.Shape_Area) || 0) / 10000, 2) }),
    classField: 'KATEGORI',
    nameField: 'KATEGORI',
    displayFields: [
      { field: 'KATEGORI', label: 'Kawasan' },
      { field: 'LUAS_HA', label: 'Luas (dihitung dari geometri)', unit: 'ha' }
    ],
    searchFields: ['KATEGORI'],
    filterFields: [],
    classes: [{ value: 'Kawasan Pariwisata Pesisir dan Laut', label: 'Kawasan Pariwisata Pesisir dan Laut', symbol: polygon('#FFE4EC', 0.16, '#E82557', 2.4) }]
  },
  {
    id: 'pr-laut-terumbu',
    title: 'Kawasan Terumbu Karang',
    group: 'pola-laut',
    geometry: 'polygon',
    source: { file: 'Pola_Ruang_Laut_KawasanTerumbuKarang.shp' },
    idField: 'OBJECTID',
    simplify: 0.00004,
    mapProps: (p) => ({ KATEGORI: 'Kawasan Terumbu Karang', LUAS_HA: num((Number(p.Shape_Area) || 0) / 10000, 2) }),
    classField: 'KATEGORI',
    nameField: 'KATEGORI',
    displayFields: [
      { field: 'KATEGORI', label: 'Kawasan' },
      { field: 'LUAS_HA', label: 'Luas (dihitung dari geometri)', unit: 'ha' }
    ],
    searchFields: ['KATEGORI'],
    filterFields: [],
    classes: [{ value: 'Kawasan Terumbu Karang', label: 'Kawasan Terumbu Karang', symbol: polygon('#FAF266', 0.74, '#52525B', 1.4) }]
  },
  {
    id: 'pr-laut-perlindungan',
    title: 'Zona Perlindungan Alam & Mangrove',
    group: 'pola-laut',
    geometry: 'polygon',
    source: {
      file: 'Pola_Ruang_Laut_ZonaPerlindunganAlam.shp',
      filter: (p) => p.KODE === 'KK-P3K' || (!p.KODE && !p.SUBZONA),
      filterNote:
        'Hanya KKP3K & Ekosistem Mangrove; 5 fitur zona lain (Pelayaran, Pelagis, Budidaya Laut) tidak dipakai (keputusan pemilik).'
    },
    idField: 'OBJECTID',
    simplify: 0.00004,
    mapProps: (p) => {
      const isKk = p.KODE === 'KK-P3K';
      return {
        KODE: isKk ? 'KK-P3K' : 'KK-MGR',
        KAWASAN: isKk ? clean(p.KAWASAN) : 'Kawasan Konservasi Pesisir',
        ZONA: isKk ? clean(p.ZONA) : 'Ekosistem Mangrove',
        SUBZONA: isKk ? 'KKP3K' : 'Ekosistem Mangrove',
        LUAS_HA: isKk ? num(p.LUAS_HA, 2) : num((Number(p.Shape_Area) || 0) / 10000, 2),
        SUMBER: isKk ? clean(p.SUMBER) : null
      };
    },
    classField: 'SUBZONA',
    nameField: 'ZONA',
    displayFields: [
      { field: 'KAWASAN', label: 'Kawasan' },
      { field: 'ZONA', label: 'Zona' },
      { field: 'KODE', label: 'Kode zona' },
      { field: 'LUAS_HA', label: 'Luas', unit: 'ha' }
    ],
    searchFields: ['ZONA', 'KODE', 'SUBZONA'],
    filterFields: [{ field: 'SUBZONA', label: 'Subzona' }],
    sourceField: 'SUMBER',
    classes: [
      { value: 'KKP3K', label: 'KKP3K (Zona Perlindungan Alam)', symbol: polygon('#E9FFDF', 0.58, '#65C466', 2.2) },
      { value: 'Ekosistem Mangrove', label: 'Ekosistem Mangrove', symbol: polygon('#E6D9FF', 0.72, '#6B7280', 1.5) }
    ]
  },
  {
    id: 'pr-laut-perikanan',
    title: 'Zona Perikanan Tangkap & Alur Pelayaran',
    group: 'pola-laut',
    geometry: 'polygon',
    source: {
      file: 'Pola_Ruang_Laut.shp',
      dissolveValues: ['Pelagis'],
      filterNote: 'Zona Pelagis dan Demersal (OBJECTID 10) digabung (dissolve) ke Zona Perikanan Tangkap Pelagis (ID 9) menjadi 1 objek tunggal (keputusan pemilik).'
    },
    idField: 'OBJECTID',
    simplify: 0.00004,
    mapProps: (p) => {
      const rawSub = clean(p.SUBZONA);
      const isDemersal = rawSub && /demersal/i.test(rawSub);
      return {
        KODE: isDemersal ? 'KPU-PT-P' : clean(p.KODE),
        KAWASAN: clean(p.KAWASAN),
        ZONA: clean(p.ZONA),
        SUBZONA: isDemersal ? 'Pelagis' : rawSub,
        LUAS_HA: num(p.LUAS_HA, 2),
        SUMBER: clean(p.SUMBER)
      };
    },
    classField: 'SUBZONA',
    nameField: 'ZONA',
    displayFields: [
      { field: 'KAWASAN', label: 'Kawasan' },
      { field: 'ZONA', label: 'Zona' },
      { field: 'SUBZONA', label: 'Subzona' },
      { field: 'KODE', label: 'Kode zona' },
      { field: 'LUAS_HA', label: 'Luas', unit: 'ha' }
    ],
    searchFields: ['ZONA', 'SUBZONA', 'KODE'],
    filterFields: [
      { field: 'SUBZONA', label: 'Subzona' },
      { field: 'KAWASAN', label: 'Kawasan' }
    ],
    sourceField: 'SUMBER',
    classes: [
      { value: 'Pelagis', label: 'Perikanan Tangkap — Pelagis', symbol: polygon('#FFCBEF', 0.72, '#FF98DF', 1.3, { pattern: 'emf-pelagis-pattern.png' }) },
      { value: 'Pelayaran', label: 'Alur Pelayaran', symbol: polygon('#DBEAFE', 0.78, '#1D4ED8', 1.6, { pattern: 'pattern-pelayaran.svg' }) }
    ]
  },

  // ============================ POLA RUANG DARAT ============================
  {
    id: 'pr-darat',
    title: 'Pola Ruang Darat',
    group: 'pola-darat',
    geometry: 'polygon',
    source: { file: 'Pola_Ruang_Darat.shp' },
    idField: 'OBJECTID',
    simplify: 0.000045,
    mapProps: (p) => ({
      NAMOBJ: clean(p.NAMOBJ),
      KODKWS: clean(p.KODKWS),
      WADMKC: clean(p.WADMKC),
      LUASHA: num(p.LUASHA, 2),
      KRB_03: clean(p.KRB_03),
      CAGBUD: clean(p.CAGBUD) === 'Tidak Ada' ? 'Tidak Ada' : clean(p.CAGBUD)
    }),
    classField: 'NAMOBJ',
    nameField: 'NAMOBJ',
    displayFields: [
      { field: 'NAMOBJ', label: 'Peruntukan ruang' },
      { field: 'KODKWS', label: 'Kode kawasan' },
      { field: 'WADMKC', label: 'Kecamatan (atribut sumber)' },
      { field: 'LUASHA', label: 'Luas', unit: 'ha' },
      { field: 'KRB_03', label: 'Kawasan rawan bencana' },
      { field: 'CAGBUD', label: 'Cagar budaya / geopark' }
    ],
    searchFields: ['NAMOBJ', 'KODKWS'],
    filterFields: [
      { field: 'NAMOBJ', label: 'Peruntukan ruang' },
      { field: 'KRB_03', label: 'Kawasan rawan bencana' }
    ],
    classes: [
      ['Badan Air', '#97DBF2', 0.82, '#6CB8D4', 0.4],
      ['Cagar Alam', '#4646A5', 0.82, '#2E2E7A', 0.45],
      ['Kawasan Hortikultura', '#E6FF4B', 0.78, '#B8CC33', 0.35],
      ['Kawasan Hutan Lindung', '#325F28', 0.82, '#22431B', 0.35],
      ['Kawasan Hutan Produksi Tetap', '#69B437', 0.8, '#4E8A26', 0.35],
      ['Kawasan Perikanan Budi Daya', '#FFFFFF', 0.85, '#81E2FF', 1.6],
      ['Kawasan Perkebunan', '#AFAF37', 0.78, '#858524', 0.35],
      ['Kawasan Perkebunan Rakyat', '#9BDC9B', 0.8, '#6FB06F', 0.35],
      ['Kawasan Permukiman Perdesaan', '#EB9B3C', 0.82, '#BE7622', 0.35],
      ['Kawasan Permukiman Perkotaan', '#F59B1E', 0.84, '#C2750B', 0.35],
      ['Kawasan Pertahanan dan Keamanan', '#9B00FF', 0.8, '#6B00B3', 0.5],
      ['Kawasan Peruntukan Industri', '#690000', 0.85, '#450000', 0.5],
      ['Kawasan Peruntukan Pertambangan Batuan', '#5F7391', 0.84, '#3F4E63', 0.5],
      ['Kawasan Tanaman Pangan', '#C8F546', 0.78, '#9BC22B', 0.35]
    ].map(([value, f, fo, s, sw]) => ({ value, label: value, symbol: polygon(f, fo, s, sw) }))
  }
];

/** Layer referensi yang ikut tampil di setiap tema. */
export const BASE_LAYERS = ['wilayah-perencanaan', 'batas-kecamatan', 'batas-kabupaten', 'batas-laut-12mil', 'garis-pantai'];

export const THEMES = [
  {
    id: 'pola-ruang',
    group: 'Peta utama',
    title: 'Pola Ruang',
    question: 'Untuk kegiatan apa ruang darat dan laut ini direncanakan?',
    description:
      'Pola Ruang Darat (14 kelas kawasan) dan Pola Ruang Laut: perikanan tangkap, alur pelayaran, KKP3K, mangrove, terumbu karang, pariwisata, pergaraman dan alur migrasi biota.',
    layers: ['pr-darat', 'pr-laut-perikanan', 'pr-laut-perlindungan', 'pr-laut-terumbu', 'pr-laut-pariwisata', 'pr-laut-pergaraman', 'pr-laut-migrasi']
  },
  {
    id: 'struktur-ruang',
    group: 'Peta utama',
    title: 'Struktur Ruang',
    question: 'Jaringan dan pusat kegiatan apa yang melayani kawasan pesisir ini?',
    description:
      'Industri & pelabuhan perikanan, KNMP, titik pariwisata dan pergaraman, serta jaringan jalan, listrik SUTR, sumber daya air dan menara telekomunikasi.',
    layers: ['sr-industri-perikanan', 'sr-knmp', 'sr-pariwisata', 'sr-pergaraman', 'sr-telekomunikasi', 'sr-sda', 'sr-listrik', 'sr-jalan']
  },
  {
    id: 'zona-pariwisata',
    group: 'Pendukung Pola Ruang',
    title: 'Zona Pariwisata',
    question: 'Di mana ruang wisata pesisir dan bawah laut berada?',
    description: 'Kawasan Pariwisata Pesisir dan Laut, Kawasan Terumbu Karang dan Zona Pergaraman.',
    layers: ['pr-laut-pariwisata', 'pr-laut-terumbu', 'pr-laut-pergaraman']
  },
  {
    id: 'zona-perikanan-tangkap',
    group: 'Pendukung Pola Ruang',
    title: 'Zona Perikanan Tangkap',
    question: 'Di mana zona penangkapan ikan pelagis serta alur pelayaran?',
    description: 'Zona Perikanan Tangkap (Pelagis) serta Alur Pelayaran di perairan selatan Malang.',
    layers: ['pr-laut-perikanan']
  },
  {
    id: 'zona-pelestarian-alam',
    group: 'Pendukung Pola Ruang',
    title: 'Zona Pelestarian Alam',
    question: 'Ruang habitat mana yang perlu dilindungi?',
    description: 'Zona Perlindungan Alam (KKP3K & Ekosistem Mangrove), Kawasan Terumbu Karang, serta Alur Migrasi Penyu dan Tuna.',
    layers: ['pr-laut-perlindungan', 'pr-laut-terumbu', 'pr-laut-migrasi']
  },
  {
    id: 'jaringan-transportasi',
    group: 'Pendukung Struktur Ruang',
    title: 'Jaringan Transportasi',
    question: 'Bagaimana jalan menghubungkan pelabuhan, TPI dan kampung nelayan?',
    description: 'Jaringan jalan akses pesisir (arteri, kolektor, lokal, lingkungan) serta simpul PPP Pondokdadap, TPI Sendang Biru dan KNMP.',
    layers: ['sr-jalan', 'sr-knmp', 'sr-industri-perikanan']
  },
  {
    id: 'jaringan-ketenagalistrikan',
    group: 'Pendukung Struktur Ruang',
    title: 'Jaringan Ketenagalistrikan',
    question: 'Ke mana jaringan listrik tegangan rendah menjangkau?',
    description: 'Jaringan distribusi Saluran Udara Tegangan Rendah (SUTR) di Gedangan dan Sumbermanjing Wetan.',
    layers: ['sr-listrik']
  },
  {
    id: 'jaringan-telekomunikasi',
    group: 'Pendukung Struktur Ruang',
    title: 'Jaringan Telekomunikasi',
    question: 'Di mana menara telekomunikasi seluler berada dan siapa operatornya?',
    description: '20 menara jaringan bergerak seluler (Telkomsel, XL, Indosat, Telkom, Protelindo).',
    layers: ['sr-telekomunikasi']
  },
  {
    id: 'jaringan-sumber-daya-air',
    group: 'Pendukung Struktur Ruang',
    title: 'Jaringan Sumber Daya Air',
    question: 'Daerah irigasi mana yang dilayani jaringan primer, sekunder dan tersier?',
    description: '58 ruas jaringan irigasi primer, sekunder dan tersier (Dinas PU SDA Kabupaten Malang).',
    layers: ['sr-sda']
  }
];

/** Layer yang tampil saat "Jelajahi peta" tanpa memilih tema (keputusan pemilik). */
export const DEFAULT_VIEW_LAYERS = BASE_LAYERS;
