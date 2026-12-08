import fs from 'node:fs';
import path from 'node:path';
import { RAW_DIR, REPORTS_DIR } from './config.mjs';
import { LAYERS } from './layers.config.mjs';
import { ensureDir, processLayerRecords, readLayerFromSource } from './lib.mjs';

function walkShp(dir, relBase = '') {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkShp(full, rel));
    } else if (/\.shp$/i.test(entry.name)) {
      results.push(rel);
    }
  }
  return results;
}

async function main() {
  ensureDir(REPORTS_DIR);
  const allShpFiles = walkShp(RAW_DIR);
  const mappedFiles = new Set(LAYERS.map((l) => l.source.file.replace(/\\/g, '/').toLowerCase()));
  const unmappedFiles = allShpFiles.filter((f) => !mappedFiles.has(f.replace(/\\/g, '/').toLowerCase()));

  const items = [];
  for (const layer of LAYERS) {
    process.stdout.write(`Menginventarisasi ${layer.id} (${layer.source.file})... `);
    const readRes = await readLayerFromSource(layer);
    const proc = processLayerRecords(layer, readRes);
    console.log(proc.ok ? `OK (${proc.keptCount}/${proc.rawCount})` : `GAGAL (${proc.errors.join('; ')})`);
    items.push({
      id: layer.id,
      title: layer.title,
      group: layer.group,
      geometry: layer.geometry,
      sourceFile: layer.source.file,
      filterNote: layer.source.filterNote || null,
      bundle: readRes.bundle,
      crs: readRes.crs?.code || 'UNKNOWN',
      crsSource: readRes.crs?.source || 'missing',
      crsNote: readRes.crs?.crsNote || null,
      encoding: readRes.enc?.encoding || 'utf-8',
      rawCount: proc.rawCount ?? 0,
      keptCount: proc.keptCount ?? 0,
      rawFields: readRes.rawFields || [],
      idField: layer.idField,
      classField: layer.classField,
      extent: proc.extent || null,
      classCounts: proc.classCounts || {},
      nullClassCount: proc.nullClassCount ?? 0,
      unmatchedClasses: proc.unmatchedClasses || [],
      ok: proc.ok,
      errors: proc.errors,
      warnings: proc.warnings
    });
  }

  const report = {
    generatedAt: new Date().toISOString(),
    rawDir: RAW_DIR,
    totalConfiguredLayers: items.length,
    passedLayers: items.filter((i) => i.ok).length,
    failedLayers: items.filter((i) => !i.ok).length,
    unmappedShapefiles: unmappedFiles,
    layers: items
  };

  const jsonPath = path.join(REPORTS_DIR, 'inventory.json');
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2), 'utf8');

  const mdLines = [
    '# Laporan Inventarisasi SHP — WebGIS Tematik',
    '',
    `Dibuat: ${report.generatedAt}`,
    `Total layer terkonfigurasi: ${report.totalConfiguredLayers} (${report.passedLayers} valid, ${report.failedLayers} bermasalah)`,
    '',
    '| ID Layer | Nama Publik | Geometri | CRS | Fitur (Dipakai/Total) | Status | Catatan |',
    '|---|---|---|---|---|---|---|',
    ...items.map((i) => {
      const notes = [
        ...i.errors,
        ...i.warnings,
        i.filterNote,
        i.crsNote
      ]
        .filter(Boolean)
        .join(' | ');
      return `| \`${i.id}\` | ${i.title} | ${i.geometry} | ${i.crs} (${i.crsSource}) | ${i.keptCount}/${i.rawCount} | ${i.ok ? 'Valid' : 'Tertahan'} | ${notes || '-'} |`;
    }),
    '',
    '## SHP Tidak Masuk Katalog Publik',
    ...(unmappedFiles.length > 0
      ? unmappedFiles.map((f) => `- \`${f}\` (duplikat / tidak dipakai pada rilis publik)`)
      : ['- Tidak ada'])
  ];

  const mdPath = path.join(REPORTS_DIR, 'inventory.md');
  fs.writeFileSync(mdPath, mdLines.join('\n'), 'utf8');
  console.log(`\nInventaris selesai:\n- ${jsonPath}\n- ${mdPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
