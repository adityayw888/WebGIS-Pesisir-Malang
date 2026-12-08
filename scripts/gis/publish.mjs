import fs from 'node:fs';
import path from 'node:path';
import {
  ACTIVE_FILE,
  PUBLIC_DATA_DIR,
  RELEASE_INDEX_FILE,
  RELEASES_DIR,
  RETENTION_COUNT,
  STAGING_DIR
} from './config.mjs';
import { copyDirRecursive, ensureDir } from './lib.mjs';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    }
  }
  return args;
}

function findLatestStaging() {
  if (!fs.existsSync(STAGING_DIR)) return null;
  const dirs = fs
    .readdirSync(STAGING_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => ({
      name: d.name,
      mtime: fs.statSync(path.join(STAGING_DIR, d.name)).mtimeMs
    }))
    .sort((a, b) => b.mtime - a.mtime);
  return dirs[0]?.name || null;
}

export function publishRelease({ version, publisher = 'Tim Pengelola Data', note = '' } = {}) {
  const targetVersion = version || findLatestStaging();
  if (!targetVersion) {
    throw new Error('Tidak ada rilis staging yang ditemukan. Jalankan `npm run gis:build` terlebih dahulu.');
  }

  const stagingDir = path.join(STAGING_DIR, targetVersion);
  const reportPath = path.join(stagingDir, 'validation-report.json');
  const catalogPath = path.join(stagingDir, 'catalog.json');

  if (!fs.existsSync(reportPath) || !fs.existsSync(catalogPath)) {
    throw new Error(`Staging ${targetVersion} tidak lengkap (validation-report.json atau catalog.json hilang).`);
  }

  const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  if (!report.passed) {
    const failed = report.layers
      .filter((l) => !l.ok)
      .map((l) => `${l.id}: ${l.errors.join('; ')}`)
      .join('\n  - ');
    throw new Error(`PUBLIKASI DITOLAK: Rilis ${targetVersion} tidak lolos validasi F08:\n  - ${failed}`);
  }

  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  // Verify every referenced asset exists in staging BEFORE publishing
  const requiredFiles = [
    'catalog.json',
    'validation-report.json',
    'search-index.json',
    'areas.json',
    ...catalog.layers.map((l) => l.displayPath),
    ...catalog.layers.map((l) => l.analysisPath),
    ...catalog.themes.map((t) => t.previewPath)
  ];
  for (const rel of requiredFiles) {
    if (!fs.existsSync(path.join(stagingDir, rel))) {
      throw new Error(`PUBLIKASI DITOLAK: Aset staging hilang: ${rel}`);
    }
  }

  ensureDir(RELEASES_DIR);
  const destDir = path.join(RELEASES_DIR, targetVersion);
  const tempDestDir = path.join(RELEASES_DIR, `.tmp-${targetVersion}-${Date.now()}`);

  try {
    copyDirRecursive(stagingDir, tempDestDir);
    if (fs.existsSync(destDir)) {
      fs.rmSync(destDir, { recursive: true, force: true });
    }
    try {
      fs.renameSync(tempDestDir, destDir);
    } catch (renameErr) {
      if (renameErr && (renameErr.code === 'EPERM' || renameErr.code === 'EACCES')) {
        copyDirRecursive(tempDestDir, destDir);
        fs.rmSync(tempDestDir, { recursive: true, force: true });
      } else {
        throw renameErr;
      }
    }
  } catch (err) {
    if (fs.existsSync(tempDestDir)) {
      fs.rmSync(tempDestDir, { recursive: true, force: true });
    }
    throw err;
  }

  const publishedAt = new Date().toISOString();
  // Stamp publishedAt & publisher into published catalog
  catalog.publishedAt = publishedAt;
  catalog.publisher = publisher || catalog.publisher;
  fs.writeFileSync(path.join(destDir, 'catalog.json'), JSON.stringify(catalog, null, 2), 'utf8');

  // Update releases/index.json
  let index = { releases: [] };
  if (fs.existsSync(RELEASE_INDEX_FILE)) {
    try {
      index = JSON.parse(fs.readFileSync(RELEASE_INDEX_FILE, 'utf8'));
    } catch {
      index = { releases: [] };
    }
  }

  const entry = {
    version: targetVersion,
    publishedAt,
    publisher: catalog.publisher,
    note: note || report.note || '',
    validationPassed: true,
    summary: report.summary
  };

  index.releases = [entry, ...(index.releases || []).filter((r) => r.version !== targetVersion)];

  // Enforce retention policy (keep newest RETENTION_COUNT releases)
  const kept = index.releases.slice(0, RETENTION_COUNT);
  const evicted = index.releases.slice(RETENTION_COUNT);
  for (const old of evicted) {
    const oldDir = path.join(RELEASES_DIR, old.version);
    if (fs.existsSync(oldDir)) {
      fs.rmSync(oldDir, { recursive: true, force: true });
    }
  }
  index.releases = kept;

  ensureDir(PUBLIC_DATA_DIR);
  fs.writeFileSync(RELEASE_INDEX_FILE, JSON.stringify(index, null, 2), 'utf8');

  // Switch active.json atomically ONLY after all assets are copied and verified
  const activePayload = {
    version: targetVersion,
    publishedAt,
    publisher: catalog.publisher,
    catalogPath: `releases/${targetVersion}/catalog.json`,
    validationSummary: report.summary
  };
  const tmpActive = `${ACTIVE_FILE}.tmp`;
  fs.writeFileSync(tmpActive, JSON.stringify(activePayload, null, 2), 'utf8');
  fs.renameSync(tmpActive, ACTIVE_FILE);

  console.log(`Rilis ${targetVersion} BERHASIL DITERBITKAN oleh ${catalog.publisher} pada ${publishedAt}.`);
  console.log(`Katalog aktif: ${ACTIVE_FILE}`);
  return activePayload;
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('publish.mjs')) {
  const args = parseArgs(process.argv.slice(2));
  try {
    publishRelease({
      version: args.version,
      publisher: args.publisher || 'Tim Pengelola Data',
      note: args.note || ''
    });
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
