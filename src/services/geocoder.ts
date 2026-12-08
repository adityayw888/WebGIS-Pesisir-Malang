export interface AddressSearchResult {
  id: string;
  name: string;
  category: string;
  parentRegion: string;
  bbox: [number, number, number, number];
  center: [number, number];
}

export interface GeocoderOptions {
  /** [west, north, east, south] viewbox for Nominatim */
  viewbox: [number, number, number, number];
  signal?: AbortSignal;
  limit?: number;
  endpoint?: string;
}

interface NominatimItem {
  place_id: number;
  display_name: string;
  name?: string;
  type?: string;
  class?: string;
  lat: string;
  lon: string;
  boundingbox?: [string, string, string, string];
  address?: Record<string, string>;
}

const DEFAULT_ENDPOINT = 'https://nominatim.openstreetmap.org/search';

const CATEGORY_LABELS: Record<string, string> = {
  road: 'Jalan',
  highway: 'Jalan',
  village: 'Desa / Dusun',
  hamlet: 'Dusun',
  suburb: 'Lingkungan',
  town: 'Kota',
  municipality: 'Kecamatan',
  county: 'Kabupaten',
  beach: 'Pantai',
  harbour: 'Pelabuhan',
  place: 'Tempat',
  amenity: 'Fasilitas umum',
  tourism: 'Wisata',
  natural: 'Kenampakan alam',
  waterway: 'Sungai / perairan'
};

function formatParentRegion(item: NominatimItem): string {
  const addr = item.address || {};
  const parts = [
    addr.village || addr.hamlet || addr.suburb,
    addr.municipality || addr.city_district || addr.town,
    addr.county || addr.city || 'Kabupaten Malang'
  ].filter(Boolean);
  if (parts.length > 0) return Array.from(new Set(parts)).join(', ');
  const split = item.display_name.split(',').map((s) => s.trim());
  return split.slice(1, 4).join(', ') || 'Kabupaten Malang';
}

/**
 * Search addresses/places via Nominatim bounded to Kabupaten Malang.
 * Supports AbortSignal so stale requests during rapid typing are cancelled cleanly.
 */
export async function searchAddresses(
  query: string,
  options: GeocoderOptions
): Promise<AddressSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const [west, north, east, south] = options.viewbox;
  const params = new URLSearchParams({
    format: 'jsonv2',
    q,
    addressdetails: '1',
    limit: String(options.limit ?? 8),
    countrycodes: 'id',
    'accept-language': 'id',
    viewbox: `${west},${north},${east},${south}`,
    bounded: '1'
  });

  const url = `${options.endpoint ?? DEFAULT_ENDPOINT}?${params.toString()}`;
  const res = await fetch(url, {
    signal: options.signal,
    headers: {
      Accept: 'application/json'
    }
  });

  if (!res.ok) {
    throw new Error(`Layanan pencarian alamat tidak merespons (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as NominatimItem[];
  return data.map((item) => {
    const lon = Number(item.lon);
    const lat = Number(item.lat);
    let bbox: [number, number, number, number] = [lon - 0.004, lat - 0.004, lon + 0.004, lat + 0.004];
    if (item.boundingbox && item.boundingbox.length === 4) {
      const [s, n, w, e] = item.boundingbox.map(Number);
      if ([w, s, e, n].every(Number.isFinite)) {
        bbox = [w, s, e, n];
      }
    }
    const primaryName =
      item.name?.trim() || item.display_name.split(',')[0]?.trim() || 'Lokasi tanpa nama';
    const catKey = item.type || item.class || 'place';
    const category = CATEGORY_LABELS[catKey] || CATEGORY_LABELS[item.class || ''] || 'Alamat / tempat';

    return {
      id: `addr:${item.place_id}`,
      name: primaryName,
      category,
      parentRegion: formatParentRegion(item),
      bbox,
      center: [lon, lat]
    };
  });
}
