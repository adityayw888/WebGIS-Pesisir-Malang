import type { Map as MapLibreMap } from 'maplibre-gl';
import { releaseAssetUrl } from '../catalog/loader';
import type { Catalog } from '../catalog/types';

export function symbolImageId(filename: string): string {
  return `sym:${filename}`;
}

function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Gagal memuat simbol ${url}`));
    img.src = url;
  });
}

function rasterizeImage(
  img: HTMLImageElement,
  targetSize: number
): { width: number; height: number; data: Uint8ClampedArray } {
  const natW = img.naturalWidth || targetSize;
  const natH = img.naturalHeight || targetSize;
  const isSvg = img.src.toLowerCase().endsWith('.svg');
  const width = isSvg ? targetSize : Math.max(16, Math.min(128, natW));
  const height = isSvg ? targetSize : Math.max(16, Math.min(128, natH));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { width: 1, height: 1, data: new Uint8ClampedArray([0, 0, 0, 0]) };
  }
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  const imgData = ctx.getImageData(0, 0, width, height);
  return { width, height, data: imgData.data };
}

/**
 * Register all unique SVG/PNG symbol images referenced by the catalog into a MapLibre map instance.
 */
export async function registerCatalogSymbols(
  map: MapLibreMap,
  catalog: Catalog
): Promise<Set<string>> {
  const needed = new Map<string, { isPattern: boolean; size: number }>();

  for (const layer of catalog.layers) {
    for (const cls of layer.classes) {
      const sym = cls.symbol;
      if (sym.icon?.image) {
        needed.set(sym.icon.image, { isPattern: false, size: (sym.icon.size || 26) * 2 });
      }
      if (sym.badge?.image) {
        needed.set(sym.badge.image, { isPattern: false, size: (sym.badge.size || 32) * 2 });
      }
      if (sym.pattern?.image) {
        needed.set(sym.pattern.image, { isPattern: true, size: 32 });
      }
    }
  }

  const loadedIds = new Set<string>();

  await Promise.all(
    Array.from(needed.entries()).map(async ([filename, meta]) => {
      const id = symbolImageId(filename);
      if (map.hasImage(id)) {
        loadedIds.add(id);
        return;
      }
      try {
        const url = releaseAssetUrl(catalog.version, `symbols/${filename}`);
        const img = await loadHtmlImage(url);
        const raster = rasterizeImage(img, meta.size);
        if (!map.hasImage(id)) {
          map.addImage(
            id,
            { width: raster.width, height: raster.height, data: raster.data },
            { pixelRatio: meta.isPattern ? 1 : 2 }
          );
        }
        loadedIds.add(id);
      } catch {
        // Fallback styling handles missing images gracefully
      }
    })
  );

  return loadedIds;
}
