# Laporan Inventarisasi SHP — WebGIS Tematik

Dibuat: 2026-12-08T19:36:05.911Z
Total layer terkonfigurasi: 20 (20 valid, 0 bermasalah)

| ID Layer | Nama Publik | Geometri | CRS | Fitur (Dipakai/Total) | Status | Catatan |
|---|---|---|---|---|---|---|
| `sr-industri-perikanan` | Industri & Pelabuhan Perikanan | point | EPSG:4326 (.prj) | 9/9 | Valid | - |
| `sr-knmp` | Kampung Nelayan Merah Putih (KNMP) | point | EPSG:32749 (.prj) | 1/1 | Valid | - |
| `sr-pariwisata` | Titik Pariwisata Pesisir | point | EPSG:32749 (.prj) | 14/14 | Valid | - |
| `sr-pergaraman` | Titik Pergaraman | point | EPSG:4326 (.prj) | 2/2 | Valid | - |
| `sr-telekomunikasi` | Jaringan Telekomunikasi (BTS) | point | EPSG:4326 (.prj) | 20/20 | Valid | - |
| `sr-sda` | Jaringan Sumber Daya Air | line | EPSG:4326 (.prj) | 58/58 | Valid | - |
| `sr-listrik` | Jaringan Ketenagalistrikan (SUTR) | line | EPSG:4326 (.prj) | 4133/4456 | Valid | Hanya ruas SUTR; ruas "Belum Terklasifikasi" tidak dipublikasikan (keputusan pemilik). |
| `sr-jalan` | Jaringan Jalan | line | EPSG:4326 (.prj) | 4456/4456 | Valid | - |
| `wilayah-perencanaan` | Wilayah Perencanaan (Desa) | polygon | EPSG:4326 (.prj) | 23/23 | Valid | - |
| `batas-kecamatan` | Batas Kecamatan | polygon | EPSG:4326 (.prj) | 33/33 | Valid | - |
| `batas-kabupaten` | Batas Kabupaten Malang | polygon | EPSG:4326 (.prj) | 1/541 | Valid | Hanya Kabupaten Malang (KDPKAB 35.07) dari SHP nasional (541 kabupaten/kota). |
| `batas-laut-12mil` | Batas Kawasan Laut 12 Mil | line | EPSG:32749 (.prj) | 1/1 | Valid | - |
| `garis-pantai` | Garis Pantai | line | EPSG:32749 (.prj) | 117/212 | Valid | Hanya 117 ruas "Garis Pantai"; 95 ruas "Batas Kecamatan" diabaikan (keputusan pemilik). |
| `pr-laut-migrasi` | Alur Migrasi Biota | polygon | EPSG:4326 (.prj) | 2/2 | Valid | - |
| `pr-laut-pergaraman` | Zona Pergaraman | polygon | EPSG:32749 (confirmed) | 2/2 | Valid | Berkas .prj tidak tersedia pada sumber; CRS WGS 84 / UTM Zone 49S (EPSG:32749) dikonfirmasi dari paket Pola Ruang Laut dan diverifikasi dalam batas koordinat proyek. |
| `pr-laut-pariwisata` | Kawasan Pariwisata Pesisir dan Laut | polygon | EPSG:32749 (.prj) | 1/1 | Valid | - |
| `pr-laut-terumbu` | Kawasan Terumbu Karang | polygon | EPSG:32749 (.prj) | 1/1 | Valid | - |
| `pr-laut-perlindungan` | Zona Perlindungan Alam & Mangrove | polygon | EPSG:32749 (.prj) | 5/11 | Valid | Hanya KKP3K & Ekosistem Mangrove; 5 fitur zona lain (Pelayaran, Pelagis, Budidaya Laut) tidak dipakai (keputusan pemilik). |
| `pr-laut-perikanan` | Zona Perikanan Tangkap & Alur Pelayaran | polygon | EPSG:32749 (.prj) | 2/3 | Valid | Zona Pelagis dan Demersal (OBJECTID 10) digabung (dissolve) ke Zona Perikanan Tangkap Pelagis (ID 9) menjadi 1 objek tunggal (keputusan pemilik). |
| `pr-darat` | Pola Ruang Darat | polygon | EPSG:4326 (.prj) | 5116/5116 | Valid | - |

## SHP Tidak Masuk Katalog Publik
- `Struktur Ruang Laut.shp` (duplikat / tidak dipakai pada rilis publik)
- `struktur ruang pesisir/wwimup/Struktur Ruang Laut.shp` (duplikat / tidak dipakai pada rilis publik)