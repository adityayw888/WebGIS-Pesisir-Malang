import { describe, expect, it } from 'vitest';
import type { SearchIndexItem } from '../catalog/types';
import { searchLocalObjects } from './searchIndex';

const sampleIndex: SearchIndexItem[] = [
  {
    id: '1',
    layerId: 'sr-pariwisata',
    layerTitle: 'Titik Pariwisata Pesisir',
    title: 'Pantai Tamban',
    classLabel: 'Objek Pariwisata Pantai',
    parentRegion: 'Desa Tambakrejo, Kec. Sumbermanjing Wetan',
    areaId: null,
    bbox: [112.69, -8.43, 112.69, -8.43],
    center: [112.69, -8.43],
    tokens: ['Pantai Tamban']
  },
  {
    id: '2',
    layerId: 'sr-pariwisata',
    layerTitle: 'Titik Pariwisata Pesisir',
    title: 'Pantai Tamban',
    classLabel: 'Objek Pariwisata Pantai',
    parentRegion: 'Desa Sindurejo, Kec. Gedangan',
    areaId: null,
    bbox: [112.61, -8.42, 112.61, -8.42],
    center: [112.61, -8.42],
    tokens: ['Pantai Tamban']
  },
  {
    id: '35.07.05',
    layerId: 'batas-kecamatan',
    layerTitle: 'Batas Kecamatan',
    title: 'Sumbermanjing Wetan',
    classLabel: 'Batas kecamatan',
    parentRegion: 'Kab. Malang',
    areaId: 'kec:35.07.05',
    bbox: [112.65, -8.45, 112.82, -8.28],
    center: [112.73, -8.36],
    tokens: ['Sumbermanjing Wetan', '35.07.05']
  },
  {
    id: 'sr-industri-perikanan:5',
    layerId: 'sr-industri-perikanan',
    layerTitle: 'Industri & Pelabuhan Perikanan',
    title: 'Pelabuhan Perikanan Pantai Pondok Dadap',
    classLabel: 'Pelabuhan Perikanan Pantai (PPP)',
    parentRegion: 'Desa Tambakrejo, Kec. Sumbermanjing Wetan',
    areaId: null,
    bbox: [112.68, -8.43, 112.68, -8.43],
    center: [112.68, -8.43],
    tokens: ['Pelabuhan Perikanan Pantai Pondok Dadap', 'PPP']
  }
];

describe('F01 Pencarian objek lokal (searchIndex)', () => {
  it('membedakan dua objek bernama sama lewat wilayah induknya', () => {
    const res = searchLocalObjects(sampleIndex, 'Pantai Tamban');
    expect(res).toHaveLength(2);
    expect(new Set(res.map((r) => r.parentRegion))).toEqual(
      new Set(['Desa Tambakrejo, Kec. Sumbermanjing Wetan', 'Desa Sindurejo, Kec. Gedangan'])
    );
  });

  it('menemukan objek berdasarkan kode atribut publik (KDCPUM) terlepas dari viewport', () => {
    const res = searchLocalObjects(sampleIndex, '35.07.05');
    expect(res).toHaveLength(1);
    expect(res[0].title).toBe('Sumbermanjing Wetan');
    expect(res[0].areaId).toBe('kec:35.07.05');
  });

  it('menemukan "Pondok Dadap" baik ditulis dengan spasi maupun tanpa spasi ("Pondokdadap")', () => {
    const res = searchLocalObjects(sampleIndex, 'Pondokdadap');
    expect(res).toHaveLength(1);
    expect(res[0].title).toBe('Pelabuhan Perikanan Pantai Pondok Dadap');
  });
});
