import turfArea from '@turf/area';
import turfBbox from '@turf/bbox';
import booleanIntersects from '@turf/boolean-intersects';
import turfIntersect from '@turf/intersect';
import { featureCollection } from '@turf/helpers';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import type { LayerDef } from '../catalog/types';
import { NULL_FILTER_TOKEN } from '../state/schema';

export interface SpatialQueryInput {
  version: string;
  layer: LayerDef;
  features: FeatureCollection;
  areaId: string | null;
  areaName: string | null;
  areaFeature: Feature<Polygon | MultiPolygon> | null;
  /** OR within one field, AND across fields. Use NULL_FILTER_TOKEN for null/empty values. */
  fields: Record<string, string[]>;
}

export interface ClassSummaryRow {
  value: string;
  label: string;
  count: number;
  areaHa: number | null;
  isNull: boolean;
}

export interface MatchedFeatureItem {
  id: string;
  title: string;
  classValue: string | null;
  classLabel: string;
  areaHa: number | null;
  bbox: [number, number, number, number];
  center: [number, number];
  properties: Record<string, unknown>;
}

export interface SpatialQueryResult {
  version: string;
  layerId: string;
  layerTitle: string;
  geometry: LayerDef['geometry'];
  areaId: string | null;
  areaName: string | null;
  fields: Record<string, string[]>;
  predicate: 'intersects';
  countMetricLabel: string;
  areaMetricLabel: string | null;
  totalCount: number;
  totalAreaHa: number | null;
  byClass: ClassSummaryRow[];
  matchedIds: string[];
  items: MatchedFeatureItem[];
}

function isNullishValue(val: unknown): boolean {
  return val === null || val === undefined || String(val).trim() === '';
}

function bboxesOverlap(
  a: [number, number, number, number],
  b: [number, number, number, number]
): boolean {
  return !(a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3]);
}

function getCanonicalId(feature: Feature, fallbackIdx: number): string {
  const props = (feature.properties || {}) as Record<string, unknown>;
  if (props._id !== undefined && props._id !== null && String(props._id).trim() !== '') {
    return String(props._id);
  }
  if (feature.id !== undefined && feature.id !== null && String(feature.id).trim() !== '') {
    return String(feature.id);
  }
  return `idx:${fallbackIdx}`;
}

function formatFeatureTitle(layer: LayerDef, props: Record<string, unknown>, id: string): string {
  if (layer.nameTemplate) {
    const rendered = layer.nameTemplate.replace(/\{(\w+)\}/g, (_, k) => String(props[k] ?? '')).trim();
    if (rendered) return rendered;
  }
  if (layer.nameField && !isNullishValue(props[layer.nameField])) {
    return String(props[layer.nameField]);
  }
  if (layer.classField && !isNullishValue(props[layer.classField])) {
    return `${String(props[layer.classField])} (${id})`;
  }
  return `${layer.title} #${id}`;
}

function matchesAttributeFilters(
  props: Record<string, unknown>,
  fields: Record<string, string[]>
): boolean {
  for (const [field, allowed] of Object.entries(fields)) {
    if (!allowed || allowed.length === 0) continue;
    const rawVal = props[field];
    const isNull = isNullishValue(rawVal);
    // OR within one field
    const fieldMatched = allowed.some((choice) => {
      if (choice === NULL_FILTER_TOKEN) return isNull;
      return !isNull && String(rawVal) === choice;
    });
    // AND across fields
    if (!fieldMatched) return false;
  }
  return true;
}

function computeClippedAreaHa(
  feature: Feature,
  areaFeature: Feature<Polygon | MultiPolygon> | null
): number | null {
  if (feature.geometry.type !== 'Polygon' && feature.geometry.type !== 'MultiPolygon') {
    return null;
  }
  const polyFeature = feature as Feature<Polygon | MultiPolygon>;
  if (!areaFeature) {
    return turfArea(polyFeature) / 10000;
  }
  try {
    const clipped = turfIntersect(featureCollection([polyFeature, areaFeature]));
    if (!clipped) return 0;
    return turfArea(clipped) / 10000;
  } catch {
    return 0;
  }
}

/**
 * Execute deterministic client-side query over validated full analysis geometries (F05).
 * - Independent of viewport / pan / zoom / tile boundaries.
 * - Bbox pre-filter -> exact `intersects` predicate -> strict ID deduplication.
 * - Separates unique intersecting object count from clipped interior area (ha) for polygons.
 */
export function runSpatialQuery(input: SpatialQueryInput): SpatialQueryResult {
  const { version, layer, features, areaId, areaName, areaFeature, fields } = input;
  const classLabelMap = new Map(layer.classes.map((c) => [c.value, c.label]));
  const areaBbox = areaFeature ? (turfBbox(areaFeature) as [number, number, number, number]) : null;
  const isPolygonLayer = layer.geometry === 'polygon';

  // Strict ID deduplication (handles features split across tiles or duplicated in source)
  const seenIds = new Set<string>();
  const classBuckets = new Map<string, ClassSummaryRow>();
  const matchedIds: string[] = [];
  const items: MatchedFeatureItem[] = [];
  let totalAreaHaSum = 0;

  for (let i = 0; i < features.features.length; i++) {
    const feat = features.features[i];
    if (!feat?.geometry) continue;

    const id = getCanonicalId(feat, i);
    if (seenIds.has(id)) continue;

    const props = (feat.properties || {}) as Record<string, unknown>;
    if (!matchesAttributeFilters(props, fields)) continue;

    const featBbox = turfBbox(feat) as [number, number, number, number];
    if (areaFeature && areaBbox) {
      if (!bboxesOverlap(featBbox, areaBbox)) continue;
      if (!booleanIntersects(feat, areaFeature)) continue;
    }

    seenIds.add(id);
    matchedIds.push(id);

    const rawClass = layer.classField ? props[layer.classField] : null;
    const isNullClass = isNullishValue(rawClass);
    const classKey = isNullClass ? NULL_FILTER_TOKEN : String(rawClass);
    const classLabel = isNullClass
      ? 'Tanpa data'
      : classLabelMap.get(classKey) ?? classKey;

    const clippedHa = isPolygonLayer ? computeClippedAreaHa(feat, areaFeature) : null;
    if (clippedHa !== null) {
      totalAreaHaSum += clippedHa;
    }

    const existing = classBuckets.get(classKey);
    if (existing) {
      existing.count += 1;
      if (clippedHa !== null) {
        existing.areaHa = (existing.areaHa ?? 0) + clippedHa;
      }
    } else {
      classBuckets.set(classKey, {
        value: classKey,
        label: classLabel,
        count: 1,
        areaHa: clippedHa,
        isNull: isNullClass
      });
    }

    items.push({
      id,
      title: formatFeatureTitle(layer, props, id),
      classValue: isNullClass ? null : classKey,
      classLabel,
      areaHa: clippedHa !== null ? Number(clippedHa.toFixed(4)) : null,
      bbox: featBbox,
      center: [
        Number(((featBbox[0] + featBbox[2]) / 2).toFixed(6)),
        Number(((featBbox[1] + featBbox[3]) / 2).toFixed(6))
      ],
      properties: props
    });
  }

  // Order class rows matching catalog order, with "Tanpa data" at end
  const classOrder = new Map(layer.classes.map((c, idx) => [c.value, idx]));
  const byClass = Array.from(classBuckets.values())
    .map((row) => ({
      ...row,
      areaHa: row.areaHa !== null ? Number(row.areaHa.toFixed(2)) : null
    }))
    .sort((a, b) => {
      if (a.isNull !== b.isNull) return a.isNull ? 1 : -1;
      const oa = classOrder.get(a.value) ?? 9999;
      const ob = classOrder.get(b.value) ?? 9999;
      if (oa !== ob) return oa - ob;
      return b.count - a.count;
    });

  return {
    version,
    layerId: layer.id,
    layerTitle: layer.title,
    geometry: layer.geometry,
    areaId,
    areaName,
    fields,
    predicate: 'intersects',
    countMetricLabel: areaFeature ? 'Jumlah objek bersinggungan' : 'Jumlah objek unik',
    areaMetricLabel: isPolygonLayer
      ? areaFeature
        ? 'Luas di dalam area (ha)'
        : 'Luas total (ha)'
      : null,
    totalCount: matchedIds.length,
    totalAreaHa: isPolygonLayer ? Number(totalAreaHaSum.toFixed(2)) : null,
    byClass,
    matchedIds,
    items
  };
}
