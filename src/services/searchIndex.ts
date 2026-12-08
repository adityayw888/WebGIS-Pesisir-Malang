import type { SearchIndexItem } from '../catalog/types';

export interface ObjectSearchResult extends SearchIndexItem {
  score: number;
  matchedBy: string;
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Search local catalog objects across the full dataset extent (independent of viewport and geocoder).
 * Supports name, category/class, parent region, and attribute codes (e.g. KDEPUM, KDCPUM, KODE, KODKWS).
 */
export function searchLocalObjects(
  items: SearchIndexItem[],
  query: string,
  limit = 25
): ObjectSearchResult[] {
  const q = normalize(query);
  if (!q) return [];
  const terms = q.split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];

  const scored: ObjectSearchResult[] = [];

  for (const item of items) {
    const normTitle = normalize(item.title);
    const normTokens = item.tokens.map(normalize);
    const normRegion = normalize(item.parentRegion);
    const normClass = normalize(item.classLabel);
    const normLayer = normalize(item.layerTitle);
    const haystack = `${normTitle} ${normTokens.join(' ')} ${normClass} ${normRegion} ${normLayer}`;
    const compactHaystack = haystack.replace(/\s+/g, '');
    const compactQ = q.replace(/\s+/g, '');

    const allTermsMatch = terms.every((t) => haystack.includes(t));
    const compactMatch = compactQ.length >= 3 && compactHaystack.includes(compactQ);
    if (!allTermsMatch && !compactMatch) continue;

    let score = 0;
    let matchedBy = 'Atribut';

    if (normTitle === q || normTitle.replace(/\s+/g, '') === compactQ) {
      score += 120;
      matchedBy = 'Nama persis';
    } else if (normTokens.some((tok) => tok === q || tok.replace(/\s+/g, '') === compactQ)) {
      score += 110;
      matchedBy = 'Kode / atribut persis';
    } else if (normTitle.startsWith(q) || normTitle.replace(/\s+/g, '').startsWith(compactQ)) {
      score += 85;
      matchedBy = 'Awalan nama';
    } else if (normTokens.some((tok) => tok.startsWith(q))) {
      score += 75;
      matchedBy = 'Awalan kode / atribut';
    } else if (normTitle.includes(q) || normTitle.replace(/\s+/g, '').includes(compactQ)) {
      score += 55;
      matchedBy = 'Nama objek';
    } else if (normTokens.some((tok) => tok.includes(q))) {
      score += 45;
      matchedBy = 'Atribut publik';
    } else if (normClass.includes(q)) {
      score += 30;
      matchedBy = 'Kategori';
    } else {
      score += 20;
      matchedBy = 'Wilayah / layer';
    }

    // Prioritize administrative areas and point facilities slightly over huge polygon lists
    if (item.areaId) score += 18;
    if (item.layerId.startsWith('sr-')) score += 12;

    scored.push({ ...item, score, matchedBy });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const titleCmp = a.title.localeCompare(b.title, 'id');
    if (titleCmp !== 0) return titleCmp;
    return a.parentRegion.localeCompare(b.parentRegion, 'id');
  });

  return scored.slice(0, limit);
}
