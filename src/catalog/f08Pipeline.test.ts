import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error ESM JS module from scripts/gis
import { processLayerRecords } from '../../scripts/gis/lib.mjs';

const dummyLayer = {
  id: 'uji-f08',
  title: 'Layer Uji F08',
  idField: 'OBJID',
  classField: 'KLS',
  source: { file: 'dummy.shp' },
  mapProps: (p: Record<string, unknown>) => ({ KLS: p.KLS ?? null }),
  classes: [{ value: 'A', label: 'Kelas A', symbol: {} }]
};

const validGeom = { type: 'Point', coordinates: [112.68, -8.43] };

describe('F08 Validasi rilis & integritas katalog publik', () => {
  it('menahan rilis jika CRS belum diketahui', () => {
    const proc = processLayerRecords(dummyLayer, {
      error: 'CRS belum diketahui untuk dummy.shp (tidak ada .prj dan belum dikonfirmasi).'
    });
    expect(proc.ok).toBe(false);
    expect(proc.errors[0]).toMatch(/CRS belum diketahui/i);
  });

  it('menahan rilis jika ditemukan ID ganda', () => {
    const proc = processLayerRecords(dummyLayer, {
      crs: { code: 'EPSG:4326', source: '.prj' },
      enc: { encoding: 'utf-8' },
      rawCount: 2,
      nullGeomCount: 0,
      records: [
        { fid: 1, rawProperties: { OBJID: '101', KLS: 'A' }, geometry: validGeom },
        { fid: 2, rawProperties: { OBJID: '101', KLS: 'A' }, geometry: validGeom }
      ]
    });
    expect(proc.ok).toBe(false);
    expect(proc.errors.some((e: string) => /ID ganda/i.test(e))).toBe(true);
  });

  it('menahan rilis jika hak publikasi / lisensi belum jelas', () => {
    const proc = processLayerRecords(
      dummyLayer,
      {
        crs: { code: 'EPSG:4326', source: '.prj' },
        enc: { encoding: 'utf-8' },
        rawCount: 1,
        nullGeomCount: 0,
        records: [{ fid: 1, rawProperties: { OBJID: '101', KLS: 'A' }, geometry: validGeom }]
      },
      { license: 'belum jelas' }
    );
    expect(proc.ok).toBe(false);
    expect(proc.errors.some((e: string) => /lisensi|hak publikasi/i.test(e))).toBe(true);
  });

  it('memastikan katalog publik aktif memiliki metadata lengkap dan semua aset tersedia di disk', () => {
    const publicDir = path.resolve(process.cwd(), 'public/data');
    const active = JSON.parse(fs.readFileSync(path.join(publicDir, 'active.json'), 'utf8'));
    const releaseDir = path.join(publicDir, 'releases', active.version);
    const catalog = JSON.parse(fs.readFileSync(path.join(releaseDir, 'catalog.json'), 'utf8'));

    expect(catalog.layers.length).toBe(20);
    expect(catalog.validation.passed).toBe(true);
    for (const l of catalog.layers) {
      expect(l.metadata.source).toBeTruthy();
      expect(l.metadata.license).toBeTruthy();
      expect(fs.existsSync(path.join(releaseDir, l.displayPath))).toBe(true);
      expect(fs.existsSync(path.join(releaseDir, l.analysisPath))).toBe(true);
    }
    for (const t of catalog.themes) {
      expect(fs.existsSync(path.join(releaseDir, t.previewPath))).toBe(true);
    }
  });
});
