import fs from 'node:fs';
import path from 'node:path';
import { ACTIVE_FILE, RELEASE_INDEX_FILE, STAGING_DIR } from './config.mjs';

function main() {
  console.log('=== Status Rilis Data WebGIS Tematik (F08) ===\n');

  if (fs.existsSync(ACTIVE_FILE)) {
    const active = JSON.parse(fs.readFileSync(ACTIVE_FILE, 'utf8'));
    console.log(`Versi aktif    : ${active.version}`);
    console.log(`Diterbitkan    : ${active.publishedAt}`);
    console.log(`Penerbit       : ${active.publisher}`);
    if (active.rolledBackAt) {
      console.log(`Dipulihkan pd  : ${active.rolledBackAt} (dari ${active.previousVersion})`);
    }
    if (active.validationSummary) {
      const s = active.validationSummary;
      console.log(`Ringkasan      : ${s.passedLayers}/${s.totalLayers} layer valid, ${s.totalFeatures} fitur, ${s.searchEntries} indeks cari`);
    }
  } else {
    console.log('Versi aktif    : (belum ada rilis yang diterbitkan)');
  }

  console.log('\nVersi terbit tersimpan (retensi):');
  if (fs.existsSync(RELEASE_INDEX_FILE)) {
    const idx = JSON.parse(fs.readFileSync(RELEASE_INDEX_FILE, 'utf8'));
    for (const r of idx.releases || []) {
      console.log(`  - ${r.version} | ${r.publishedAt} | ${r.publisher} | ${r.summary?.totalFeatures ?? '?'} fitur`);
    }
  } else {
    console.log('  (belum ada)');
  }

  console.log('\nStaging:');
  if (fs.existsSync(STAGING_DIR)) {
    const dirs = fs.readdirSync(STAGING_DIR, { withFileTypes: true }).filter((d) => d.isDirectory());
    if (dirs.length === 0) console.log('  (kosong)');
    for (const d of dirs) {
      const repPath = path.join(STAGING_DIR, d.name, 'validation-report.json');
      if (fs.existsSync(repPath)) {
        const rep = JSON.parse(fs.readFileSync(repPath, 'utf8'));
        console.log(`  - ${d.name} | ${rep.passed ? 'LOLOS' : 'TERTAHAN'} | ${rep.builtAt}`);
      } else {
        console.log(`  - ${d.name} | (tanpa laporan)`);
      }
    }
  } else {
    console.log('  (kosong)');
  }
}

main();
