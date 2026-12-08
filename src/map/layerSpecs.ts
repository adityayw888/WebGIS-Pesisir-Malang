import type { ExpressionSpecification, FilterSpecification, LayerSpecification } from 'maplibre-gl';
import type { LayerClass, LayerDef } from '../catalog/types';
import { symbolImageId } from './sprites';

export const SOURCE_PREFIX = 'src:';

export function layerSourceId(layerId: string): string {
  return `${SOURCE_PREFIX}${layerId}`;
}

export function buildMatchExpr<T extends string | number>(
  classField: string | null,
  pairs: Array<[string, T]>,
  fallback: T
): ExpressionSpecification | T {
  if (!classField || pairs.length === 0) return fallback;
  const expr: unknown[] = ['match', ['coalesce', ['to-string', ['get', classField]], '__NULL__']];
  for (const [val, out] of pairs) {
    expr.push(val, out);
  }
  expr.push(fallback);
  return expr as ExpressionSpecification;
}

export interface ThematicSublayerBundle {
  layerId: string;
  specs: LayerSpecification[];
  interactiveIds: string[];
}

/**
 * Build all MapLibre sublayers representing ONE logical thematic layer (fill, pattern, outline, badge, label, lines, icons).
 */
export function buildThematicLayerSpecs(
  layer: LayerDef,
  visible: boolean,
  opacity: number,
  loadedImages: Set<string>
): ThematicSublayerBundle {
  const source = layerSourceId(layer.id);
  const visibility: 'visible' | 'none' = visible ? 'visible' : 'none';
  const specs: LayerSpecification[] = [];
  const interactiveIds: string[] = [];
  const minzoom = layer.minzoom ?? undefined;
  const maxzoom = layer.maxzoom ?? undefined;

  if (layer.geometry === 'polygon') {
    const fillClasses = layer.classes.filter((c) => c.symbol.fill);
    if (fillClasses.length > 0) {
      const colorPairs = fillClasses.map((c) => [c.value, c.symbol.fill!.color] as [string, string]);
      const opPairs = fillClasses.map(
        (c) => [c.value, Number((c.symbol.fill!.opacity * opacity).toFixed(3))] as [string, number]
      );
      const fillId = `${layer.id}__fill`;
      specs.push({
        id: fillId,
        type: 'fill',
        source,
        ...(minzoom !== undefined ? { minzoom } : {}),
        ...(maxzoom !== undefined ? { maxzoom } : {}),
        layout: { visibility },
        paint: {
          'fill-color': buildMatchExpr(layer.classField, colorPairs, '#94A3B8'),
          'fill-opacity': buildMatchExpr(
            layer.classField,
            opPairs,
            Number((0.45 * opacity).toFixed(3))
          )
        }
      });
      interactiveIds.push(fillId);
    } else {
      // Transparent hit-target fill for outline-only polygon layers (e.g. batas kecamatan / desa)
      const hitId = `${layer.id}__hit`;
      specs.push({
        id: hitId,
        type: 'fill',
        source,
        ...(minzoom !== undefined ? { minzoom } : {}),
        ...(maxzoom !== undefined ? { maxzoom } : {}),
        layout: { visibility },
        paint: {
          'fill-color': '#000000',
          'fill-opacity': 0.001
        }
      });
      interactiveIds.push(hitId);
    }

    // Pattern overlay for polygon classes with pattern image
    const patternClasses = layer.classes.filter(
      (c) => c.symbol.pattern?.image && loadedImages.has(symbolImageId(c.symbol.pattern.image))
    );
    for (let i = 0; i < patternClasses.length; i++) {
      const cls = patternClasses[i];
      const patId = `${layer.id}__pat_${i}`;
      const filter: FilterSpecification | undefined = layer.classField
        ? ['==', ['to-string', ['get', layer.classField]], cls.value]
        : undefined;
      specs.push({
        id: patId,
        type: 'fill',
        source,
        ...(minzoom !== undefined ? { minzoom } : {}),
        ...(maxzoom !== undefined ? { maxzoom } : {}),
        ...(filter ? { filter } : {}),
        layout: { visibility },
        paint: {
          'fill-pattern': symbolImageId(cls.symbol.pattern!.image),
          'fill-opacity': Number((0.85 * opacity).toFixed(3))
        }
      });
    }

    // Polygon outline(s), grouped by dasharray since MapLibre doesn't support match in line-dasharray
    const outlineGroups = groupByDash(layer.classes);
    outlineGroups.forEach((group, idx) => {
      const outlineId = `${layer.id}__outline_${idx}`;
      const colorPairs = group.classes.map(
        (c) => [c.value, c.symbol.stroke?.color ?? '#334155'] as [string, string]
      );
      const widthPairs = group.classes.map(
        (c) => [c.value, c.symbol.stroke?.width ?? 1.2] as [string, number]
      );
      const filter: FilterSpecification | undefined =
        outlineGroups.length > 1 && layer.classField
          ? ['in', ['to-string', ['get', layer.classField]], ['literal', group.classes.map((c) => c.value)]]
          : undefined;
      specs.push({
        id: outlineId,
        type: 'line',
        source,
        ...(minzoom !== undefined ? { minzoom } : {}),
        ...(maxzoom !== undefined ? { maxzoom } : {}),
        ...(filter ? { filter } : {}),
        layout: { visibility, 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': buildMatchExpr(layer.classField, colorPairs, '#475569'),
          'line-width': buildMatchExpr(layer.classField, widthPairs, 1.2),
          'line-opacity': Number(opacity.toFixed(3)),
          ...(group.dash ? { 'line-dasharray': group.dash } : {})
        }
      });
    });

    // Badge symbol for polygon classes (e.g. Alur Migrasi Penyu / Tuna)
    const badgeClasses = layer.classes.filter(
      (c) => c.symbol.badge?.image && loadedImages.has(symbolImageId(c.symbol.badge.image))
    );
    if (badgeClasses.length > 0 && layer.classField) {
      const imgPairs = badgeClasses.map(
        (c) => [c.value, symbolImageId(c.symbol.badge!.image)] as [string, string]
      );
      specs.push({
        id: `${layer.id}__badge`,
        type: 'symbol',
        source,
        ...(minzoom !== undefined ? { minzoom } : {}),
        layout: {
          visibility,
          'icon-image': buildMatchExpr(layer.classField, imgPairs, imgPairs[0][1]),
          'icon-size': 0.85,
          'icon-allow-overlap': true
        },
        paint: {
          'icon-opacity': Number(opacity.toFixed(3))
        }
      });
    }

    // Optional label layer (e.g. Wilayah Perencanaan desa names)
    if (layer.label) {
      specs.push({
        id: `${layer.id}__label`,
        type: 'symbol',
        source,
        minzoom: layer.label.minzoom ?? 11,
        layout: {
          visibility,
          'text-field': ['get', layer.label.field],
          'text-size': 11,
          'text-anchor': 'center',
          'text-max-width': 10,
          'text-allow-overlap': false
        },
        paint: {
          'text-color': layer.classes[0]?.symbol.labelColor ?? '#1E293B',
          'text-halo-color': '#FFFFFF',
          'text-halo-width': 1.5,
          'text-opacity': Number(opacity.toFixed(3))
        }
      });
    }
  } else if (layer.geometry === 'line') {
    const groups = groupByDash(layer.classes);
    groups.forEach((group, idx) => {
      const lineId = `${layer.id}__line_${idx}`;
      const colorPairs = group.classes.map(
        (c) => [c.value, c.symbol.stroke?.color ?? '#334155'] as [string, string]
      );
      const widthPairs = group.classes.map(
        (c) => [c.value, c.symbol.stroke?.width ?? 1.8] as [string, number]
      );
      const filter: FilterSpecification | undefined =
        groups.length > 1 && layer.classField
          ? ['in', ['to-string', ['get', layer.classField]], ['literal', group.classes.map((c) => c.value)]]
          : undefined;
      specs.push({
        id: lineId,
        type: 'line',
        source,
        ...(minzoom !== undefined ? { minzoom } : {}),
        ...(maxzoom !== undefined ? { maxzoom } : {}),
        ...(filter ? { filter } : {}),
        layout: { visibility, 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': buildMatchExpr(layer.classField, colorPairs, '#475569'),
          'line-width': buildMatchExpr(layer.classField, widthPairs, 1.8),
          'line-opacity': Number(opacity.toFixed(3)),
          ...(group.dash ? { 'line-dasharray': group.dash } : {})
        }
      });
      interactiveIds.push(lineId);
    });
  } else if (layer.geometry === 'point') {
    const iconClasses = layer.classes.filter(
      (c) => c.symbol.icon?.image && loadedImages.has(symbolImageId(c.symbol.icon.image))
    );
    if (iconClasses.length > 0) {
      const imgPairs = iconClasses.map(
        (c) => [c.value, symbolImageId(c.symbol.icon!.image)] as [string, string]
      );
      const iconId = `${layer.id}__icon`;
      specs.push({
        id: iconId,
        type: 'symbol',
        source,
        ...(minzoom !== undefined ? { minzoom } : {}),
        ...(maxzoom !== undefined ? { maxzoom } : {}),
        layout: {
          visibility,
          'icon-image': buildMatchExpr(layer.classField, imgPairs, imgPairs[0][1]),
          'icon-size': 0.92,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true
        },
        paint: {
          'icon-opacity': Number(opacity.toFixed(3))
        }
      });
      interactiveIds.push(iconId);
    } else {
      const circleId = `${layer.id}__circle`;
      specs.push({
        id: circleId,
        type: 'circle',
        source,
        ...(minzoom !== undefined ? { minzoom } : {}),
        ...(maxzoom !== undefined ? { maxzoom } : {}),
        layout: { visibility },
        paint: {
          'circle-radius': 7,
          'circle-color': '#0B4F6C',
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 2,
          'circle-opacity': Number(opacity.toFixed(3))
        }
      });
      interactiveIds.push(circleId);
    }
  }

  return { layerId: layer.id, specs, interactiveIds };
}

function groupByDash(classes: LayerClass[]): Array<{ dash: number[] | null; classes: LayerClass[] }> {
  const map = new Map<string, { dash: number[] | null; classes: LayerClass[] }>();
  for (const cls of classes) {
    const dash = cls.symbol.stroke?.dash ?? null;
    const key = dash ? dash.join(',') : 'solid';
    if (!map.has(key)) {
      map.set(key, { dash, classes: [] });
    }
    map.get(key)!.classes.push(cls);
  }
  return Array.from(map.values());
}
