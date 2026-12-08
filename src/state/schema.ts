import type { Catalog, LayerDef } from '../catalog/types';
import type { BasemapId } from './basemaps';

export const STATE_SCHEMA_VERSION = 1;
export const NULL_FILTER_TOKEN = '__NULL__';

export interface CameraState {
  lng: number;
  lat: number;
  zoom: number;
}

export interface LayerVisualState {
  id: string;
  visible: boolean;
  opacity: number; // 0..1
}

export interface FilterCriteria {
  /** Selected analysis layer ID */
  layerId: string | null;
  /** Selected administrative area ID (e.g. "kec:35.07.01" or "desa:35.07.01.2001") */
  areaId: string | null;
  /** Map of fieldName -> selected values (OR within field, AND across fields; NULL_FILTER_TOKEN for null) */
  fields: Record<string, string[]>;
}

export interface SelectionState {
  layerId: string;
  featureId: string;
}

export interface MapViewSnapshot {
  schemaVersion: number;
  version: string;
  themeId: string | null;
  basemap: BasemapId;
  camera: CameraState | null;
  /** Ordered top-to-bottom list of layer states */
  layers: LayerVisualState[];
  filter: FilterCriteria;
  selection: SelectionState | null;
}

export interface DeserializedResult {
  snapshot: MapViewSnapshot;
  removedLayerIds: string[];
}

export function buildDefaultLayers(catalog: Catalog, activeIds: string[]): LayerVisualState[] {
  const activeSet = new Set(activeIds);
  return catalog.layers.map((l) => ({
    id: l.id,
    visible: activeSet.has(l.id),
    opacity: 1
  }));
}

export function buildThemeSnapshot(catalog: Catalog, themeId: string | null): MapViewSnapshot {
  const theme = themeId ? catalog.themes.find((t) => t.id === themeId) : null;
  const activeLayerIds = theme
    ? [...theme.layers, ...catalog.baseLayers]
    : [...catalog.defaultViewLayers];

  return {
    schemaVersion: STATE_SCHEMA_VERSION,
    version: catalog.version,
    themeId: theme?.id ?? null,
    basemap: 'netral',
    camera: null,
    layers: buildDefaultLayers(catalog, activeLayerIds),
    filter: { layerId: null, areaId: null, fields: {} },
    selection: null
  };
}

/**
 * Serialize public map state into query string (F06).
 * Raw GPS coordinates are never serialized here.
 */
export function serializeMapState(snapshot: MapViewSnapshot): string {
  const params = new URLSearchParams();
  params.set('s', String(STATE_SCHEMA_VERSION));
  params.set('v', snapshot.version);
  params.set('b', snapshot.basemap);

  if (snapshot.themeId) {
    params.set('t', snapshot.themeId);
  }

  if (snapshot.camera) {
    const lng = snapshot.camera.lng.toFixed(4);
    const lat = snapshot.camera.lat.toFixed(4);
    const zoom = snapshot.camera.zoom.toFixed(2);
    params.set('c', `${lng},${lat},${zoom}`);
  }

  // Encode visible layers in order with opacity percentage (omit :100 for compactness)
  const visibleEncoded = snapshot.layers
    .filter((l) => l.visible)
    .map((l) => {
      const pct = Math.round(Math.max(0, Math.min(1, l.opacity)) * 100);
      return pct === 100 ? l.id : `${l.id}:${pct}`;
    });
  params.set('l', visibleEncoded.join(','));

  if (snapshot.filter.areaId) {
    params.set('a', snapshot.filter.areaId);
  }
  if (snapshot.filter.layerId) {
    params.set('fl', snapshot.filter.layerId);
  }

  const nonEmptyFields: Record<string, string[]> = {};
  for (const [k, vals] of Object.entries(snapshot.filter.fields)) {
    if (vals.length > 0) nonEmptyFields[k] = vals;
  }
  if (Object.keys(nonEmptyFields).length > 0) {
    params.set('f', JSON.stringify(nonEmptyFields));
  }

  if (snapshot.selection) {
    params.set('sel', `${snapshot.selection.layerId}~${snapshot.selection.featureId}`);
  }

  return params.toString();
}

export function parseRequestedVersion(search: string): string | null {
  const params = new URLSearchParams(search);
  return params.get('v');
}

/**
 * Restore map state from URL query string against a loaded catalog.
 * Handles missing/withdrawn layers gracefully and preserves layer ordering & opacity.
 */
export function deserializeMapState(search: string, catalog: Catalog): DeserializedResult {
  const params = new URLSearchParams(search);
  const themeId = params.get('t');
  const base = buildThemeSnapshot(catalog, themeId);

  const basemapRaw = params.get('b');
  const basemap: BasemapId = basemapRaw === 'jalan' ? 'jalan' : 'netral';

  let camera: CameraState | null = null;
  const cRaw = params.get('c');
  if (cRaw) {
    const parts = cRaw.split(',').map(Number);
    if (
      parts.length === 3 &&
      parts.every((n) => Number.isFinite(n)) &&
      parts[0] >= -180 &&
      parts[0] <= 180 &&
      parts[1] >= -90 &&
      parts[1] <= 90 &&
      parts[2] >= 0 &&
      parts[2] <= 22
    ) {
      camera = { lng: parts[0], lat: parts[1], zoom: parts[2] };
    }
  }

  const catalogIds = new Set(catalog.layers.map((l) => l.id));
  const removedLayerIds: string[] = [];
  let layers = base.layers;

  if (params.has('l')) {
    const lRaw = params.get('l') ?? '';
    const tokens = lRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const visibleList: LayerVisualState[] = [];
    const seen = new Set<string>();
    for (const tok of tokens) {
      const [id, pctStr] = tok.split(':');
      if (!id || seen.has(id)) continue;
      if (!catalogIds.has(id)) {
        removedLayerIds.push(id);
        continue;
      }
      seen.add(id);
      const pct = pctStr !== undefined ? Number(pctStr) : 100;
      const opacity = Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) / 100 : 1;
      visibleList.push({ id, visible: true, opacity });
    }

    const hiddenList: LayerVisualState[] = catalog.layers
      .filter((l) => !seen.has(l.id))
      .map((l) => ({ id: l.id, visible: false, opacity: 1 }));

    layers = [...visibleList, ...hiddenList];
  }

  const areaId = params.get('a') || null;
  const flRaw = params.get('fl');
  let filterLayerId: string | null = null;
  if (flRaw) {
    if (catalogIds.has(flRaw)) {
      filterLayerId = flRaw;
    } else if (!removedLayerIds.includes(flRaw)) {
      removedLayerIds.push(flRaw);
    }
  }

  let fields: Record<string, string[]> = {};
  const fRaw = params.get('f');
  if (fRaw) {
    try {
      const parsed = JSON.parse(fRaw);
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) {
          if (Array.isArray(v)) {
            fields[k] = v.map((item) => String(item));
          }
        }
      }
    } catch {
      fields = {};
    }
  }

  let selection: SelectionState | null = null;
  const selRaw = params.get('sel');
  if (selRaw) {
    const sep = selRaw.indexOf('~');
    if (sep > 0) {
      const layerId = selRaw.slice(0, sep);
      const featureId = selRaw.slice(sep + 1);
      if (catalogIds.has(layerId) && featureId) {
        selection = { layerId, featureId };
      } else if (!catalogIds.has(layerId) && !removedLayerIds.includes(layerId)) {
        removedLayerIds.push(layerId);
      }
    }
  }

  return {
    snapshot: {
      schemaVersion: STATE_SCHEMA_VERSION,
      version: catalog.version,
      themeId: themeId && catalog.themes.some((t) => t.id === themeId) ? themeId : null,
      basemap,
      camera,
      layers,
      filter: { layerId: filterLayerId, areaId, fields },
      selection
    },
    removedLayerIds
  };
}

export function buildThemeMapUrl(
  catalog: Catalog,
  themeId: string | null,
  camera?: CameraState | null
): string {
  const snap = buildThemeSnapshot(catalog, themeId);
  if (camera) snap.camera = camera;
  const qs = serializeMapState(snap);
  return `#/peta?${qs}`;
}

export function buildBeachMapUrl(
  catalog: Catalog,
  featureId: string,
  coord: [number, number]
): string {
  const snap = buildThemeSnapshot(catalog, 'struktur-ruang');
  snap.camera = { lng: coord[0], lat: coord[1], zoom: 14.8 };
  snap.selection = { layerId: 'sr-pariwisata', featureId };
  return `#/peta?${serializeMapState(snap)}`;
}

export function buildFullShareUrl(snapshot: MapViewSnapshot): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#/peta?${serializeMapState(snapshot)}`;
}

export function describeSharePreview(
  snapshot: MapViewSnapshot,
  catalog: Catalog,
  areaName?: string | null,
  selectedTitle?: string | null
): string[] {
  const lines: string[] = [];
  lines.push(`Versi data: ${snapshot.version}`);
  lines.push(`Peta latar: ${snapshot.basemap === 'jalan' ? 'Peta Jalan (OSM)' : 'Peta Latar Netral'}`);

  const activeLayers = snapshot.layers.filter((l) => l.visible);
  const layerMap = new Map<string, LayerDef>(catalog.layers.map((l) => [l.id, l]));
  const layerNames = activeLayers.slice(0, 4).map((l) => {
    const title = layerMap.get(l.id)?.title ?? l.id;
    const pct = Math.round(l.opacity * 100);
    return pct < 100 ? `${title} (${pct}%)` : title;
  });
  const more = activeLayers.length > 4 ? ` +${activeLayers.length - 4} lainnya` : '';
  lines.push(`Layer aktif (${activeLayers.length}): ${layerNames.join(', ')}${more || (activeLayers.length === 0 ? 'Tidak ada' : '')}`);

  if (snapshot.camera) {
    lines.push(
      `Kamera: ${snapshot.camera.lat.toFixed(4)}° LU/LS, ${snapshot.camera.lng.toFixed(4)}° BT (zoom ${snapshot.camera.zoom.toFixed(1)})`
    );
  }
  if (areaName) {
    lines.push(`Area analisis: ${areaName}`);
  }
  if (snapshot.filter.layerId) {
    const flTitle = layerMap.get(snapshot.filter.layerId)?.title ?? snapshot.filter.layerId;
    const activeCriteria = Object.entries(snapshot.filter.fields)
      .filter(([, vals]) => vals.length > 0)
      .map(([k, vals]) => `${k}: ${vals.map((v) => (v === NULL_FILTER_TOKEN ? 'Tanpa data' : v)).join(' / ')}`);
    lines.push(
      `Filter (${flTitle}): ${activeCriteria.length > 0 ? activeCriteria.join('; ') : 'Semua nilai'}`
    );
  }
  if (snapshot.selection) {
    lines.push(`Objek terpilih: ${selectedTitle || snapshot.selection.featureId}`);
  }
  lines.push('Posisi GPS mentah tidak disertakan dalam tautan.');
  return lines;
}
