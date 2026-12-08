import { describe, expect, it } from 'vitest';
import turfArea from '@turf/area';
import type { Feature, FeatureCollection, Polygon } from 'geojson';
import type { LayerDef } from '../catalog/types';
import { NULL_FILTER_TOKEN } from '../state/schema';
import { runSpatialQuery } from './spatialQuery';

const areaA: Feature<Polygon> = {
  type: 'Feature',
  id: 'A',
  properties: { _id: 'A', nama: 'Wilayah A' },
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [112.6, -8.4],
        [112.7, -8.4],
        [112.7, -8.3],
        [112.6, -8.3],
        [112.6, -8.4]
      ]
    ]
  }
};

function makeLayer(geometry: 'point' | 'polygon', classField = 'status'): LayerDef {
  return {
    id: 'test-layer',
    title: 'Layer Uji',
    group: 'struktur',
    geometry,
    role: 'thematic',
    areaType: null,
    minzoom: null,
    maxzoom: null,
    idField: 'id',
    idNote: null,
    classField,
    nameField: 'nama',
    nameTemplate: null,
    label: null,
    displayFields: [],
    searchFields: ['nama'],
    filterFields: [{ field: classField, label: 'Status' }],
    filterOptions: {},
    sourceField: null,
    classes: [
      { value: 'Aktif', label: 'Aktif', symbol: {} },
      { value: 'Nonaktif', label: 'Nonaktif', symbol: {} }
    ],
    classCounts: {},
    nullClassCount: 0,
    featureCount: 0,
    extent: [112.5, -8.5, 112.9, -8.2],
    displayPath: '',
    analysisPath: '',
    displayBytes: 0,
    analysisBytes: 0,
    metadata: {
      source: 'Uji',
      license: 'Tampil saja',
      dataDate: null,
      updatePeriod: null,
      sourceFile: 'test.shp',
      crsOriginal: 'EPSG:4326',
      crsNote: null,
      filterNote: null
    },
    capabilities: {
      searchable: true,
      searchReason: null,
      identifiable: true,
      identifyReason: null,
      filterable: true,
      filterReason: null,
      summarizable: true,
      summarizeReason: null,
      downloadable: false,
      downloadReason: null,
      printable: false,
      printReason: null
    }
  };
}

describe('F05 Kasus uji bersama PRD (spatialQuery)', () => {
  it('menghasilkan tepat F1 dan F2 untuk area A + status Aktif, termasuk kontak batas & deduplikasi lintas tile', () => {
    const pointFc: FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        // F1 aktif di dalam A — disengaja muncul dua kali untuk simulasi lintas batas dua tile
        {
          type: 'Feature',
          id: 'F1',
          properties: { _id: 'F1', nama: 'Fasilitas 1', status: 'Aktif', jenis: 'PPP' },
          geometry: { type: 'Point', coordinates: [112.65, -8.35] }
        },
        {
          type: 'Feature',
          id: 'F1',
          properties: { _id: 'F1', nama: 'Fasilitas 1', status: 'Aktif', jenis: 'PPP' },
          geometry: { type: 'Point', coordinates: [112.65, -8.35] }
        },
        // F2 aktif tepat di batas timur A
        {
          type: 'Feature',
          id: 'F2',
          properties: { _id: 'F2', nama: 'Fasilitas 2', status: 'Aktif', jenis: 'PPI' },
          geometry: { type: 'Point', coordinates: [112.7, -8.35] }
        },
        // F3 aktif di luar A
        {
          type: 'Feature',
          id: 'F3',
          properties: { _id: 'F3', nama: 'Fasilitas 3', status: 'Aktif', jenis: 'PPP' },
          geometry: { type: 'Point', coordinates: [112.8, -8.35] }
        },
        // F4 nonaktif di dalam A
        {
          type: 'Feature',
          id: 'F4',
          properties: { _id: 'F4', nama: 'Fasilitas 4', status: 'Nonaktif', jenis: 'PPI' },
          geometry: { type: 'Point', coordinates: [112.62, -8.32] }
        },
        // F5 berstatus null di dalam A
        {
          type: 'Feature',
          id: 'F5',
          properties: { _id: 'F5', nama: 'Fasilitas 5', status: null, jenis: 'PPP' },
          geometry: { type: 'Point', coordinates: [112.64, -8.38] }
        }
      ]
    };

    const res = runSpatialQuery({
      version: 'v1.0.0',
      layer: makeLayer('point'),
      features: pointFc,
      areaId: 'A',
      areaName: 'Wilayah A',
      areaFeature: areaA,
      fields: { status: ['Aktif'] }
    });

    expect(res.totalCount).toBe(2);
    expect(res.matchedIds).toEqual(['F1', 'F2']);
    expect(res.items.map((i) => i.id)).toEqual(['F1', 'F2']);
    expect(res.countMetricLabel).toBe('Jumlah objek bersinggungan');
    expect(res.areaMetricLabel).toBeNull();

    // Uji pilihan eksplisit "Tanpa data" (null)
    const nullRes = runSpatialQuery({
      version: 'v1.0.0',
      layer: makeLayer('point'),
      features: pointFc,
      areaId: 'A',
      areaName: 'Wilayah A',
      areaFeature: areaA,
      fields: { status: [NULL_FILTER_TOKEN] }
    });
    expect(nullRes.matchedIds).toEqual(['F5']);
    expect(nullRes.byClass[0]?.label).toBe('Tanpa data');

    // Uji OR dalam satu field dan AND antar field
    const multiRes = runSpatialQuery({
      version: 'v1.0.0',
      layer: makeLayer('point'),
      features: pointFc,
      areaId: 'A',
      areaName: 'Wilayah A',
      areaFeature: areaA,
      fields: { status: ['Aktif', 'Nonaktif'], jenis: ['PPI'] }
    });
    expect(multiRes.matchedIds).toEqual(['F2', 'F4']);
  });

  it('menghitung luas irisan poligon separuh di dalam A dan nol luas untuk poligon menyentuh tepi A', () => {
    // Poligon P1: x dari 112.65 sampai 112.75 (separuh kiri di dalam A [112.6..112.7], separuh kanan di luar)
    const polyHalf: Feature<Polygon> = {
      type: 'Feature',
      id: 'P1',
      properties: { _id: 'P1', nama: 'Zona Separuh', status: 'Aktif' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [112.65, -8.38],
            [112.75, -8.38],
            [112.75, -8.32],
            [112.65, -8.32],
            [112.65, -8.38]
          ]
        ]
      }
    };

    // Poligon P2: hanya menyentuh tepi timur A di x = 112.7
    const polyEdge: Feature<Polygon> = {
      type: 'Feature',
      id: 'P2',
      properties: { _id: 'P2', nama: 'Zona Tepi', status: 'Aktif' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [112.7, -8.38],
            [112.76, -8.38],
            [112.76, -8.32],
            [112.7, -8.32],
            [112.7, -8.38]
          ]
        ]
      }
    };

    const fullP1Ha = turfArea(polyHalf) / 10000;

    const res = runSpatialQuery({
      version: 'v1.0.0',
      layer: makeLayer('polygon'),
      features: { type: 'FeatureCollection', features: [polyHalf, polyEdge] },
      areaId: 'A',
      areaName: 'Wilayah A',
      areaFeature: areaA,
      fields: { status: ['Aktif'] }
    });

    expect(res.totalCount).toBe(2);
    expect(res.areaMetricLabel).toBe('Luas di dalam area (ha)');

    const p1Item = res.items.find((i) => i.id === 'P1')!;
    const p2Item = res.items.find((i) => i.id === 'P2')!;

    // P1 menyumbang separuh luas sumber (toleransi 0.5%)
    const ratio = (p1Item.areaHa ?? 0) / fullP1Ha;
    expect(ratio).toBeGreaterThan(0.495);
    expect(ratio).toBeLessThan(0.505);

    // P2 yang hanya menyentuh tepi menyumbang nol luas
    expect(p2Item.areaHa).toBe(0);
    expect(res.totalAreaHa).toBeCloseTo(fullP1Ha / 2, 0);
  });
});
