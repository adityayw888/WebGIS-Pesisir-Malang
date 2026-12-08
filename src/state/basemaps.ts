export type BasemapId = 'netral' | 'jalan';

export interface BasemapDef {
  id: BasemapId;
  label: string;
  description: string;
  tiles: string[];
  tileSize: number;
  maxzoom: number;
  attribution: string;
  licenseNote: string;
  rasterPaint?: {
    'raster-saturation'?: number;
    'raster-brightness-min'?: number;
    'raster-brightness-max'?: number;
    'raster-contrast'?: number;
    'raster-opacity'?: number;
  };
}

export const BASEMAPS: BasemapDef[] = [
  {
    id: 'netral',
    label: 'Peta Latar Netral',
    description:
      'Latar terang bernuansa abu-abu netral (OpenStreetMap dinetralkan) agar simbologi tematik tetap menonjol.',
    tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
    tileSize: 256,
    maxzoom: 19,
    attribution: '© OpenStreetMap contributors',
    licenseNote: 'Data dan ubin peta © kontributor OpenStreetMap (ODbL), ditampilkan dengan filter netral.',
    rasterPaint: {
      'raster-saturation': -0.92,
      'raster-brightness-min': 0.28,
      'raster-brightness-max': 1,
      'raster-contrast': -0.18,
      'raster-opacity': 0.92
    }
  },
  {
    id: 'jalan',
    label: 'Peta Jalan (OSM)',
    description: 'Peta jalan dan nama tempat rinci berwarna penuh (OpenStreetMap Standard).',
    tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
    tileSize: 256,
    maxzoom: 19,
    attribution: '© OpenStreetMap contributors',
    licenseNote: 'Data dan ubin peta © kontributor OpenStreetMap (ODbL).'
  }
];

export function getBasemap(id: string | null | undefined): BasemapDef {
  return BASEMAPS.find((b) => b.id === id) ?? BASEMAPS[0];
}
