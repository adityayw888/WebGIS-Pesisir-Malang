import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const distDir = path.join(root, 'dist');
const outDir = path.join(root, 'github-pages');
const zipPath = path.join(root, 'WebGIS_Tematik_Pesisir_Malang_GitHub_Pages.zip');

if (!fs.existsSync(distDir)) {
  throw new Error('Folder dist/ belum ada. Jalankan `npm run build` terlebih dahulu.');
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

if (fs.existsSync(outDir)) {
  fs.rmSync(outDir, { recursive: true, force: true });
}
copyDir(distDir, outDir);

// Verify critical GitHub Pages files exist
const required = [
  'index.html',
  '404.html',
  '.nojekyll',
  'data/active.json',
  'data/releases/v1.0.0/catalog.json',
  'images/hero-teluk-asmara.jpg'
];
for (const rel of required) {
  if (!fs.existsSync(path.join(outDir, rel))) {
    throw new Error(`Berkas wajib GitHub Pages hilang: ${rel}`);
  }
}

// Create ZIP package using PowerShell Compress-Archive on Windows (or zip on POSIX)
if (fs.existsSync(zipPath)) {
  fs.rmSync(zipPath, { force: true });
}
if (process.platform === 'win32') {
  execSync(
    `powershell -NoProfile -Command "Compress-Archive -Path '${outDir}\\*' -DestinationPath '${zipPath}' -Force"`,
    { stdio: 'inherit' }
  );
} else {
  execSync(`cd "${outDir}" && zip -r "${zipPath}" .`, { stdio: 'inherit' });
}

const zipMb = (fs.statSync(zipPath).size / (1024 * 1024)).toFixed(2);
console.log(`\nPaket GitHub Pages siap:\n- Folder: ${outDir}\n- Arsip : ${zipPath} (${zipMb} MB)`);
