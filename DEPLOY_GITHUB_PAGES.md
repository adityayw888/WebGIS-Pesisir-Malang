# Panduan Hosting GitHub Pages — Atlas Pesisir Malang

Paket statis siap unggah sudah disiapkan di folder `github-pages/` dan arsip `WebGIS_Tematik_Pesisir_Malang_GitHub_Pages.zip`.
Seluruh aset (HTML, CSS, JS, MapLibre worker, 20 layer GeoJSON, simbol SVG/PNG, foto pesisir, dan pratinjau SVG gelap/terang) memakai **path relatif (`./`)** dan **routing hash (`#/peta?...`)** sehingga langsung berjalan di nama repositori GitHub apa pun tanpa perlu mengubah kode.

---

## Cara 1 — Paling Cepat (Unggah Paket Statis via Browser GitHub)

1. Masuk ke [github.com](https://github.com) lalu klik **New repository** (misalnya: `atlas-pesisir-malang`), pilih **Public**, centang **Add a README file**, lalu klik **Create repository**.
2. Ekstrak file `WebGIS_Tematik_Pesisir_Malang_GitHub_Pages.zip` (atau langsung buka folder `webgis-tematik/github-pages/`).
3. Di halaman repositori GitHub Anda, klik **Add file → Upload files**.
4. Seret (*drag & drop*) **seluruh isi** di dalam folder `github-pages/` (`index.html`, `404.html`, `.nojekyll`, `assets/`, `data/`, `images/`) ke halaman unggah GitHub, lalu klik **Commit changes**.
   - *Catatan:* File terbesar sekitar 6,5 MB (`analysis/pr-darat.geojson`), masih jauh di bawah batas unggah GitHub (25 MB per file lewat web, 100 MB lewat git).
5. Buka tab **Settings → Pages** pada repositori Anda:
   - Pada **Source**, pilih **Deploy from a branch**.
   - Pada **Branch**, pilih **`main`** dan folder **`/ (root)`**, lalu klik **Save**.
6. Tunggu 1–2 menit lalu muat ulang halaman **Settings → Pages**. Tautan publik Anda akan muncul di:
   `https://<username-github-anda>.github.io/<nama-repo>/`

---

## Cara 2 — Otomatis via GitHub Actions (Jika Mengunggah Kode Sumber `webgis-tematik/`)

1. Unggah seluruh folder `webgis-tematik/` (kecuali `node_modules/`, `dist/`, dan `github-pages/`) ke repositori GitHub pada branch `main`.
2. File workflow sudah tersedia di `.github/workflows/deploy-pages.yml`.
3. Buka **Settings → Pages → Source**, lalu pilih **GitHub Actions**.
4. Setiap kali ada perubahan di branch `main` (atau klik **Run workflow** di tab **Actions**), GitHub otomatis menjalankan `npm ci && npm run build` dan menerbitkan hasilnya ke GitHub Pages.

---

## Membangun Ulang Paket di Lokal

Jalankan perintah berikut di folder `webgis-tematik/`:
```powershell
npm.cmd run build:pages
```
Perintah ini menjalankan `tsc -b && vite build`, menyegarkan folder `github-pages/`, dan membuat ulang file `WebGIS_Tematik_Pesisir_Malang_GitHub_Pages.zip`.
