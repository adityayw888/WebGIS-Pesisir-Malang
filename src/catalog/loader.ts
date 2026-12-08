import type { FeatureCollection } from 'geojson';
import type { ActiveReleasePointer, AreaRecord, Catalog, SearchIndexItem } from './types';

const BASE_DATA_URL = `${import.meta.env.BASE_URL}data`;

const jsonCache = new Map<string, Promise<unknown>>();

async function fetchJson<T>(url: string, bypassCache = false): Promise<T> {
  if (!bypassCache && jsonCache.has(url)) {
    return jsonCache.get(url) as Promise<T>;
  }
  const promise = fetch(url, { cache: bypassCache ? 'no-cache' : 'default' }).then(async (res) => {
    if (!res.ok) {
      throw new Error(`Gagal memuat ${url} (HTTP ${res.status})`);
    }
    return (await res.json()) as T;
  });
  if (!bypassCache) {
    jsonCache.set(url, promise);
    promise.catch(() => jsonCache.delete(url));
  }
  return promise;
}

export function releaseAssetUrl(version: string, relativePath: string): string {
  const cleanRel = relativePath.replace(/^\/+/, '');
  return `${BASE_DATA_URL}/releases/${encodeURIComponent(version)}/${cleanRel}`;
}

export async function loadActiveRelease(): Promise<ActiveReleasePointer> {
  return fetchJson<ActiveReleasePointer>(`${BASE_DATA_URL}/active.json`, true);
}

export interface LoadedCatalogResult {
  catalog: Catalog;
  activeVersion: string;
  requestedVersion: string | null;
  versionMissing: boolean;
}

/**
 * Load either a specific version (from a shared link F06) or the active release.
 * If the requested version is no longer retained, falls back to active version with `versionMissing: true`.
 */
export async function loadCatalog(requestedVersion?: string | null): Promise<LoadedCatalogResult> {
  const active = await loadActiveRelease();
  if (requestedVersion && requestedVersion !== active.version) {
    try {
      const cat = await fetchJson<Catalog>(releaseAssetUrl(requestedVersion, 'catalog.json'));
      return {
        catalog: cat,
        activeVersion: active.version,
        requestedVersion,
        versionMissing: false
      };
    } catch {
      const activeCat = await fetchJson<Catalog>(releaseAssetUrl(active.version, 'catalog.json'));
      return {
        catalog: activeCat,
        activeVersion: active.version,
        requestedVersion,
        versionMissing: true
      };
    }
  }

  const activeCat = await fetchJson<Catalog>(releaseAssetUrl(active.version, 'catalog.json'));
  return {
    catalog: activeCat,
    activeVersion: active.version,
    requestedVersion: requestedVersion ?? null,
    versionMissing: false
  };
}

export async function loadAreas(version: string): Promise<AreaRecord[]> {
  const res = await fetchJson<{ version: string; areas: AreaRecord[] }>(
    releaseAssetUrl(version, 'areas.json')
  );
  return res.areas;
}

export async function loadSearchIndex(version: string): Promise<SearchIndexItem[]> {
  const res = await fetchJson<{ version: string; items: SearchIndexItem[] }>(
    releaseAssetUrl(version, 'search-index.json')
  );
  return res.items;
}

export async function loadLayerGeoJson(
  version: string,
  relativePath: string,
  bypassCache = false
): Promise<FeatureCollection> {
  return fetchJson<FeatureCollection>(releaseAssetUrl(version, relativePath), bypassCache);
}

export function clearCachedUrl(version: string, relativePath: string): void {
  jsonCache.delete(releaseAssetUrl(version, relativePath));
}
