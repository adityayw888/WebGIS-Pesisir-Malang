import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Catalog } from '../catalog/types';
import {
  NULL_FILTER_TOKEN,
  describeSharePreview,
  deserializeMapState,
  serializeMapState,
  type MapViewSnapshot
} from './schema';

const catalogPath = path.resolve(
  process.cwd(),
  'public/data/releases/v1.0.0/catalog.json'
);
const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8')) as Catalog;

describe('F06 Serialisasi & pemulihan tautan tampilan', () => {
  it('memulihkan kamera (toleransi <= 0.001° & 0.1 zoom), basemap, urutan, opacity, filter, area, versi dan seleksi', () => {
    const input: MapViewSnapshot = {
      schemaVersion: 1,
      version: catalog.version,
      themeId: 'pola-ruang',
      basemap: 'jalan',
      camera: { lng: 112.68345, lat: -8.43127, zoom: 13.46 },
      layers: [
        { id: 'sr-industri-perikanan', visible: true, opacity: 0.4 },
        { id: 'pr-laut-perikanan', visible: true, opacity: 0.85 },
        ...catalog.layers
          .filter((l) => l.id !== 'sr-industri-perikanan' && l.id !== 'pr-laut-perikanan')
          .map((l) => ({ id: l.id, visible: false, opacity: 1 }))
      ],
      filter: {
        layerId: 'sr-industri-perikanan',
        areaId: 'kec:35.07.05',
        fields: { jenis: ['PPP', NULL_FILTER_TOKEN] }
      },
      selection: {
        layerId: 'sr-industri-perikanan',
        featureId: 'sr-industri-perikanan:1'
      }
    };

    const qs = serializeMapState(input);
    const { snapshot: restored, removedLayerIds } = deserializeMapState(`?${qs}`, catalog);

    expect(removedLayerIds).toEqual([]);
    expect(restored.version).toBe(catalog.version);
    expect(restored.basemap).toBe('jalan');
    expect(restored.themeId).toBe('pola-ruang');
    expect(Math.abs(restored.camera!.lng - input.camera!.lng)).toBeLessThan(0.001);
    expect(Math.abs(restored.camera!.lat - input.camera!.lat)).toBeLessThan(0.001);
    expect(Math.abs(restored.camera!.zoom - input.camera!.zoom)).toBeLessThan(0.1);

    const visibleRestored = restored.layers.filter((l) => l.visible);
    expect(visibleRestored.map((l) => l.id)).toEqual([
      'sr-industri-perikanan',
      'pr-laut-perikanan'
    ]);
    expect(visibleRestored[0].opacity).toBeCloseTo(0.4, 2);
    expect(visibleRestored[1].opacity).toBeCloseTo(0.85, 2);

    expect(restored.filter).toEqual(input.filter);
    expect(restored.selection).toEqual(input.selection);

    const preview = describeSharePreview(restored, catalog, 'Kecamatan Sumbermanjing Wetan', 'PPP Pondokdadap');
    expect(preview.some((l) => l.includes('GPS mentah tidak disertakan'))).toBe(true);
  });

  it('menangani layer yang sudah ditarik dari katalog secara aman', () => {
    const { snapshot, removedLayerIds } = deserializeMapState(
      '?v=v1.0.0&l=layer-lama-dihapus:50,sr-knmp&sel=layer-lama-dihapus~1',
      catalog
    );
    expect(removedLayerIds).toContain('layer-lama-dihapus');
    expect(snapshot.layers.filter((l) => l.visible).map((l) => l.id)).toEqual(['sr-knmp']);
    expect(snapshot.selection).toBeNull();
  });
});
