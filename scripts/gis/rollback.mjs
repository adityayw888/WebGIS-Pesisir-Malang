import fs from 'node:fs';
import path from 'node:path';
import { ACTIVE_FILE, RELEASE_INDEX_FILE, RELEASES_DIR } from './config.mjs';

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

export function rollbackRelease({ version, publisher = 'Tim Pengelola Data' } = {}) {
  if (!fs.existsSync(RELEASE_INDEX_FILE)) {
    throw new Error('Belum ada riwayat rilis yang tersedia untuk pemulihan.');
  }
  const index = JSON.parse(fs.readFileSync(RELEASE_INDEX_FILE, 'utf8'));
  const currentActive = fs.existsSync(ACTIVE_FILE)
    ? JSON.parse(fs.readFileSync(ACTIVE_FILE, 'utf8'))
    : null;

  const candidates = (index.releases || []).filter((r) =>
    fs.existsSync(path.join(RELEASES_DIR, r.version, 'catalog.json'))
  );

  let target;
  if (version) {
    target = candidates.find((r) => r.version === version);
    if (!target) {
      throw new Error(`Versi ${version} tidak ditemukan pada rilis yang dipertahankan.`);
    }
  } else {
    target = candidates.find((r) => r.version !== currentActive?.version);
    if (!target) {
      throw new Error('Tidak ada versi sebelumnya yang tersedia untuk pemulihan.');
    }
  }

  const catalogPath = path.join(RELEASES_DIR, target.version, 'catalog.json');
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));

  // Verify assets before switching
  for (const l of catalog.layers) {
    if (!fs.existsSync(path.join(RELEASES_DIR, target.version, l.displayPath))) {
      throw new Error(`Pemulihan dibatalkan: aset ${l.displayPath} hilang pada versi ${target.version}.`);
    }
  }

  const activePayload = {
    version: target.version,
    publishedAt: target.publishedAt,
    publisher: target.publisher,
    rolledBackAt: new Date().toISOString(),
    rolledBackBy: publisher,
    previousVersion: currentActive?.version || null,
    catalogPath: `releases/${target.version}/catalog.json`,
    validationSummary: target.summary
  };

  const tmpActive = `${ACTIVE_FILE}.tmp`;
  fs.writeFileSync(tmpActive, JSON.stringify(activePayload, null, 2), 'utf8');
  fs.renameSync(tmpActive, ACTIVE_FILE);

  console.log(`Pemulihan berhasil: katalog aktif dialihkan dari ${currentActive?.version || '-'} ke ${target.version}.`);
  return activePayload;
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('rollback.mjs')) {
  const args = parseArgs(process.argv.slice(2));
  try {
    rollbackRelease({
      version: args.version,
      publisher: args.publisher || 'Tim Pengelola Data'
    });
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
