import fs from 'node:fs';
import path from 'node:path';
import * as shapefile from 'shapefile';
import proj4 from 'proj4';
import * as polyclip from 'polyclip-ts';
import {
  CACHE_DIR,
  DEFAULT_META,
  RAW_DIR,
  SANITY_EXTENT,
  UNCLEAR_LICENSE_VALUES
} from './config.mjs';

export const UTM49S_PROJ = '+proj=utm +zone=49 +south +datum=WGS84 +units=m +no_defs';
export const WGS84_PROJ = 'EPSG:4326';

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

export function copyDirRecursive(src, dest) {
  ensureDir(dest);
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

export function roundCoord(val, digits = 6) {
  const factor = 10 ** digits;
  return Math.round(val * factor) / factor;
}

/** Detect CRS from .prj text or explicit layer config override. */
export function resolveCrs(shpFullPath, layerSource) {
  const base = shpFullPath.replace(/\.shp$/i, '');
  const prjPath = `${base}.prj`;
  const hasPrj = fs.existsSync(prjPath);
  const prjText = hasPrj ? fs.readFileSync(prjPath, 'utf8').trim() : '';

  if (prjText) {
    if (/WGS_1984_UTM_Zone_49S|UTM_Zone_49S/i.test(prjText)) {
      return { code: 'EPSG:32749', name: 'WGS 84 / UTM Zone 49S', proj: UTM49S_PROJ, source: '.prj', needsTransform: true, prjText };
    }
    if (/GEOGCS\["GCS_WGS_1984"/i.test(prjText) && !/PROJECTION\[/i.test(prjText)) {
      return { code: 'EPSG:4326', name: 'WGS 84 (Geografis)', proj: WGS84_PROJ, source: '.prj', needsTransform: false, prjText };
    }
    // Try proj4 WKT parsing (strip VERTCS if present since proj4 doesn't parse compound VERTCS)
    const stripped = prjText.replace(/,VERTCS\[[\s\S]*$/i, '');
    try {
      proj4(stripped, WGS84_PROJ, [0, 0]);
      const isProjected = /PROJECTION\[/i.test(stripped);
      return {
        code: isProjected ? 'WKT-PROJECTED' : 'EPSG:4326',
        name: isProjected ? 'Proyeksi WKT (.prj)' : 'Geografis WKT (.prj)',
        proj: stripped,
        source: '.prj',
        needsTransform: isProjected,
        prjText
      };
    } catch {
      return { code: 'UNKNOWN', name: 'CRS .prj tidak dikenali', proj: null, source: '.prj', needsTransform: false, prjText };
    }
  }

  if (layerSource?.crs) {
    const code = String(layerSource.crs).toUpperCase();
    if (code === 'EPSG:32749') {
      return {
        code: 'EPSG:32749',
        name: 'WGS 84 / UTM Zone 49S (dikonfirmasi)',
        proj: UTM49S_PROJ,
        source: 'confirmed',
        needsTransform: true,
        crsNote: layerSource.crsNote || null
      };
    }
    if (code === 'EPSG:4326') {
      return {
        code: 'EPSG:4326',
        name: 'WGS 84 (dikonfirmasi)',
        proj: WGS84_PROJ,
        source: 'confirmed',
        needsTransform: false,
        crsNote: layerSource.crsNote || null
      };
    }
  }

  return { code: 'UNKNOWN', name: 'CRS belum diketahui (tidak ada .prj)', proj: null, source: 'missing', needsTransform: false };
}

export function resolveEncoding(shpFullPath) {
  const cpgPath = shpFullPath.replace(/\.shp$/i, '.cpg');
  if (!fs.existsSync(cpgPath)) return { encoding: 'utf-8', source: 'default' };
  const raw = fs.readFileSync(cpgPath, 'utf8').trim();
  if (/1252|latin1/i.test(raw)) return { encoding: 'windows-1252', source: '.cpg' };
  return { encoding: 'utf-8', source: '.cpg' };
}

export function checkShapefileBundle(shpFullPath) {
  const base = shpFullPath.replace(/\.shp$/i, '');
  const files = {
    shp: fs.existsSync(`${base}.shp`),
    shx: fs.existsSync(`${base}.shx`),
    dbf: fs.existsSync(`${base}.dbf`),
    prj: fs.existsSync(`${base}.prj`),
    cpg: fs.existsSync(`${base}.cpg`)
  };
  return files;
}

// --- Douglas-Peucker simplification ---
function sqSegDist(p, p1, p2) {
  let x = p1[0];
  let y = p1[1];
  let dx = p2[0] - x;
  let dy = p2[1] - y;
  if (dx !== 0 || dy !== 0) {
    const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) {
      x = p2[0];
      y = p2[1];
    } else if (t > 0) {
      x += dx * t;
      y += dy * t;
    }
  }
  dx = p[0] - x;
  dy = p[1] - y;
  return dx * dx + dy * dy;
}

function simplifyDPStep(points, first, last, sqTolerance, simplified) {
  let maxSqDist = sqTolerance;
  let index = -1;
  for (let i = first + 1; i < last; i++) {
    const sqDist = sqSegDist(points[i], points[first], points[last]);
    if (sqDist > maxSqDist) {
      index = i;
      maxSqDist = sqDist;
    }
  }
  if (maxSqDist > sqTolerance && index !== -1) {
    if (index - first > 1) simplifyDPStep(points, first, index, sqTolerance, simplified);
    simplified.push(points[index]);
    if (last - index > 1) simplifyDPStep(points, index, last, sqTolerance, simplified);
  }
}

function simplifyLine(coords, tolerance) {
  if (!tolerance || coords.length <= 3) return coords;
  const lastIdx = coords.length - 1;
  const out = [coords[0]];
  simplifyDPStep(coords, 0, lastIdx, tolerance * tolerance, out);
  out.push(coords[lastIdx]);
  return out.length >= 2 ? out : coords;
}

function ringSignedArea(ring) {
  let area = 0;
  for (let i = 0, len = ring.length - 1; i < len; i++) {
    area += (ring[i + 1][0] - ring[i][0]) * (ring[i + 1][1] + ring[i][1]);
  }
  return area / 2;
}

/** RFC 7946 right-hand rule: exterior rings CCW (signedArea < 0 in shoelace above), holes CW (signedArea > 0). */
function normalizeRing(ring, isHole) {
  if (ring.length < 4) return ring;
  const closed =
    ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
      ? ring
      : [...ring, ring[0]];
  const area = ringSignedArea(closed);
  // In formula sum((x2-x1)*(y2+y1))/2: CW gives positive, CCW gives negative.
  const isClockwise = area > 0;
  if (isHole && !isClockwise) return [...closed].reverse();
  if (!isHole && isClockwise) return [...closed].reverse();
  return closed;
}

function simplifyRing(ring, tolerance, isHole) {
  let pts = ring;
  if (tolerance && ring.length > 6) {
    const lastIdx = ring.length - 1;
    const out = [ring[0]];
    simplifyDPStep(ring, 0, lastIdx, tolerance * tolerance, out);
    out.push(ring[lastIdx]);
    if (out.length >= 4) pts = out;
  }
  return normalizeRing(pts, isHole);
}

function transformPoint(pt, crs, digits) {
  const [x, y] = crs.needsTransform ? proj4(crs.proj, WGS84_PROJ, [pt[0], pt[1]]) : [pt[0], pt[1]];
  return [roundCoord(x, digits), roundCoord(y, digits)];
}

export function transformGeometry(geom, crs, simplifyTol = 0, digits = 6) {
  if (!geom) return null;
  switch (geom.type) {
    case 'Point':
      return { type: 'Point', coordinates: transformPoint(geom.coordinates, crs, digits) };
    case 'MultiPoint':
      return { type: 'MultiPoint', coordinates: geom.coordinates.map((pt) => transformPoint(pt, crs, digits)) };
    case 'LineString':
      return {
        type: 'LineString',
        coordinates: simplifyLine(geom.coordinates.map((pt) => transformPoint(pt, crs, digits)), simplifyTol)
      };
    case 'MultiLineString':
      return {
        type: 'MultiLineString',
        coordinates: geom.coordinates.map((l) => simplifyLine(l.map((pt) => transformPoint(pt, crs, digits)), simplifyTol))
      };
    case 'Polygon':
      return {
        type: 'Polygon',
        coordinates: geom.coordinates.map((r, idx) =>
          simplifyRing(r.map((pt) => transformPoint(pt, crs, digits)), simplifyTol, idx > 0)
        )
      };
    case 'MultiPolygon':
      return {
        type: 'MultiPolygon',
        coordinates: geom.coordinates.map((poly) =>
          poly.map((r, idx) => simplifyRing(r.map((pt) => transformPoint(pt, crs, digits)), simplifyTol, idx > 0))
        )
      };
    default:
      return geom;
  }
}

export function simplifyExistingGeometry(geom, simplifyTol, digits = 5) {
  if (!geom) return null;
  const roundPt = (pt) => [roundCoord(pt[0], digits), roundCoord(pt[1], digits)];
  switch (geom.type) {
    case 'Point':
      return { type: 'Point', coordinates: roundPt(geom.coordinates) };
    case 'MultiPoint':
      return { type: 'MultiPoint', coordinates: geom.coordinates.map(roundPt) };
    case 'LineString':
      return { type: 'LineString', coordinates: simplifyLine(geom.coordinates.map(roundPt), simplifyTol) };
    case 'MultiLineString':
      return {
        type: 'MultiLineString',
        coordinates: geom.coordinates.map((l) => simplifyLine(l.map(roundPt), simplifyTol))
      };
    case 'Polygon':
      return {
        type: 'Polygon',
        coordinates: geom.coordinates.map((r, idx) => simplifyRing(r.map(roundPt), simplifyTol, idx > 0))
      };
    case 'MultiPolygon':
      return {
        type: 'MultiPolygon',
        coordinates: geom.coordinates.map((poly) =>
          poly.map((r, idx) => simplifyRing(r.map(roundPt), simplifyTol, idx > 0))
        )
      };
    default:
      return geom;
  }
}

export function computeBbox(geometry) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  function visit(coords) {
    if (typeof coords[0] === 'number') {
      if (coords[0] < minX) minX = coords[0];
      if (coords[1] < minY) minY = coords[1];
      if (coords[0] > maxX) maxX = coords[0];
      if (coords[1] > maxY) maxY = coords[1];
    } else {
      for (const c of coords) visit(c);
    }
  }
  if (geometry?.coordinates) visit(geometry.coordinates);
  if (!Number.isFinite(minX)) return null;
  return [roundCoord(minX, 6), roundCoord(minY, 6), roundCoord(maxX, 6), roundCoord(maxY, 6)];
}

export function mergeBboxes(bboxes) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const b of bboxes) {
    if (!b) continue;
    if (b[0] < minX) minX = b[0];
    if (b[1] < minY) minY = b[1];
    if (b[2] > maxX) maxX = b[2];
    if (b[3] > maxY) maxY = b[3];
  }
  if (!Number.isFinite(minX)) return null;
  return [roundCoord(minX, 6), roundCoord(minY, 6), roundCoord(maxX, 6), roundCoord(maxY, 6)];
}

export function isWithinSanityExtent(bbox) {
  if (!bbox) return false;
  return (
    bbox[0] >= SANITY_EXTENT.west &&
    bbox[1] >= SANITY_EXTENT.south &&
    bbox[2] <= SANITY_EXTENT.east &&
    bbox[3] <= SANITY_EXTENT.north
  );
}

/**
 * Read raw records from a shapefile (with optional cache for huge national files).
 * Returns { rawCount, keptCount, records: [{ fid, properties, geometry }] } in WGS 84 (analysis precision).
 */
export async function readLayerFromSource(layer) {
  const shpFullPath = path.resolve(RAW_DIR, layer.source.file);
  const dbfFullPath = shpFullPath.replace(/\.shp$/i, '.dbf');
  const bundle = checkShapefileBundle(shpFullPath);
  const crs = resolveCrs(shpFullPath, layer.source);
  const enc = resolveEncoding(shpFullPath);

  if (!bundle.shp || !bundle.shx || !bundle.dbf) {
    return {
      bundle,
      crs,
      enc,
      error: `Berkas shapefile tidak lengkap (${Object.entries(bundle)
        .filter(([k, v]) => ['shp', 'shx', 'dbf'].includes(k) && !v)
        .map(([k]) => `.${k}`)
        .join(', ')} tidak ditemukan).`
    };
  }
  if (!crs.proj) {
    return {
      bundle,
      crs,
      enc,
      error: `CRS belum diketahui untuk ${layer.source.file} (tidak ada .prj dan belum dikonfirmasi).`
    };
  }

  // Check cache for large files (e.g. BatasAdministrasiKabupaten.shp 435 MB)
  const stat = fs.statSync(shpFullPath);
  const cacheSignature = `${stat.size}-${Math.floor(stat.mtimeMs)}`;
  const cacheFile = path.join(CACHE_DIR, `${layer.id}.cache.json`);
  if (layer.source.cache && fs.existsSync(cacheFile)) {
    try {
      const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      if (cached.signature === cacheSignature) {
        return { bundle, crs, enc, ...cached.payload, fromCache: true };
      }
    } catch {
      // ignore corrupted cache
    }
  }

  const src = await shapefile.open(shpFullPath, dbfFullPath, { encoding: enc.encoding });
  const records = [];
  let rawCount = 0;
  let nullGeomCount = 0;
  let fid = 0;
  const rawFieldSet = new Set();

  while (true) {
    const res = await src.read();
    if (res.done) break;
    rawCount += 1;
    fid += 1;
    const raw = res.value;
    const props = raw.properties || {};
    if (rawCount <= 5) {
      for (const k of Object.keys(props)) rawFieldSet.add(k);
    }
    if (layer.source.filter && !layer.source.filter(props)) continue;
    if (!raw.geometry) {
      nullGeomCount += 1;
      continue;
    }
    const geometry = transformGeometry(raw.geometry, crs, 0, 6);
    if (!geometry) {
      nullGeomCount += 1;
      continue;
    }
    records.push({ fid, rawProperties: props, geometry });
  }

  const payload = {
    rawCount,
    keptCount: records.length,
    nullGeomCount,
    rawFields: Array.from(rawFieldSet),
    records
  };

  if (layer.source.cache) {
    ensureDir(CACHE_DIR);
    fs.writeFileSync(cacheFile, JSON.stringify({ signature: cacheSignature, payload }), 'utf8');
  }

  return { bundle, crs, enc, ...payload, fromCache: false };
}

/** Validate license clarity per F08 */
export function validateLicense(meta) {
  const lic = String(meta?.license ?? '').trim().toLowerCase();
  if (UNCLEAR_LICENSE_VALUES.includes(lic)) {
    return { valid: false, reason: 'Hak publikasi / lisensi belum jelas.' };
  }
  return { valid: true };
}

/** Derive canonical feature ID string from idField & raw properties */
export function resolveFeatureId(layer, rec) {
  if (layer.idField === 'FID') return `${layer.id}:${rec.fid}`;
  const rawVal = rec.rawProperties?.[layer.idField];
  if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') {
    return null;
  }
  return String(rawVal).trim();
}

function dissolvePolygonGeometries(geometries) {
  const polyInputs = [];
  for (const g of geometries) {
    if (!g) continue;
    if (g.type === 'Polygon') polyInputs.push(g.coordinates);
    else if (g.type === 'MultiPolygon') {
      for (const p of g.coordinates) polyInputs.push(p);
    }
  }
  if (polyInputs.length === 0) return null;
  if (polyInputs.length === 1) return { type: 'Polygon', coordinates: polyInputs[0] };
  const dissolved = polyclip.union(polyInputs[0], ...polyInputs.slice(1));
  if (!dissolved || dissolved.length === 0) return { type: 'MultiPolygon', coordinates: polyInputs };
  const normalized = dissolved.map((poly) =>
    poly.map((ring, idx) => normalizeRing(ring.map((pt) => [roundCoord(pt[0], 6), roundCoord(pt[1], 6)]), idx > 0))
  );
  return normalized.length === 1
    ? { type: 'Polygon', coordinates: normalized[0] }
    : { type: 'MultiPolygon', coordinates: normalized };
}

/** Validate and transform a layer into analysis + display FeatureCollections and validation metadata */
export function processLayerRecords(layer, readResult, metaOverride = {}) {
  const meta = { ...DEFAULT_META, ...(layer.meta || {}), ...metaOverride };
  const errors = [];
  const warnings = [];

  if (readResult.error) {
    errors.push(readResult.error);
    return { ok: false, errors, warnings, meta };
  }

  const licCheck = validateLicense(meta);
  if (!licCheck.valid) {
    errors.push(licCheck.reason);
  }

  const seenIds = new Set();
  const duplicateIds = [];
  const missingIds = [];
  let analysisFeatures = [];
  let displayFeatures = [];
  const classCounts = {};
  let nullClassCount = 0;
  const unmatchedClasses = new Set();
  const knownClassValues = new Set((layer.classes || []).map((c) => c.value));
  const bboxes = [];

  for (const rec of readResult.records) {
    const id = resolveFeatureId(layer, rec);
    if (!id) {
      missingIds.push(rec.fid);
      continue;
    }
    if (seenIds.has(id)) {
      duplicateIds.push(id);
      continue;
    }
    seenIds.add(id);

    const mapped = layer.mapProps ? layer.mapProps(rec.rawProperties) : { ...rec.rawProperties };
    const props = {
      ...mapped,
      _id: id,
      _layerId: layer.id
    };

    analysisFeatures.push({
      type: 'Feature',
      id,
      properties: props,
      geometry: rec.geometry
    });
  }

  // Optional topological dissolve for specified class values (e.g. merging Pelagis polygons into 1 ID)
  if (layer.source?.dissolveValues && layer.source.dissolveValues.length > 0 && layer.classField) {
    const targetVals = new Set(layer.source.dissolveValues);
    const grouped = new Map();
    const untouched = [];
    for (const f of analysisFeatures) {
      const val = f.properties?.[layer.classField];
      if (val && targetVals.has(String(val))) {
        const key = String(val);
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(f);
      } else {
        untouched.push(f);
      }
    }
    const merged = [];
    for (const list of grouped.values()) {
      if (list.length <= 1) {
        merged.push(...list);
        continue;
      }
      // Keep the first (largest/primary) feature's ID & metadata, dissolve geometry & sum LUAS_HA if present
      const primary = list[0];
      const geom = dissolvePolygonGeometries(list.map((f) => f.geometry));
      const props = { ...primary.properties };
      if (typeof props.LUAS_HA === 'number') {
        const sumHa = list.reduce((s, f) => s + (Number(f.properties?.LUAS_HA) || 0), 0);
        props.LUAS_HA = Number(sumHa.toFixed(2));
      }
      merged.push({
        type: 'Feature',
        id: primary.id,
        properties: props,
        geometry: geom || primary.geometry
      });
    }
    analysisFeatures = [...untouched, ...merged];
  }

  for (const f of analysisFeatures) {
    const classVal = layer.classField ? f.properties?.[layer.classField] : null;
    if (classVal === null || classVal === undefined || String(classVal).trim() === '') {
      nullClassCount += 1;
    } else {
      const k = String(classVal);
      classCounts[k] = (classCounts[k] || 0) + 1;
      if (knownClassValues.size > 0 && !knownClassValues.has(k)) {
        unmatchedClasses.add(k);
      }
    }

    const bbox = computeBbox(f.geometry);
    if (bbox) bboxes.push(bbox);

    const dispGeom = layer.simplify
      ? simplifyExistingGeometry(f.geometry, layer.simplify, 5)
      : simplifyExistingGeometry(f.geometry, 0, 5);
    displayFeatures.push({
      type: 'Feature',
      id: f.id,
      properties: f.properties,
      geometry: dispGeom
    });
  }

  if (missingIds.length > 0) {
    errors.push(`${missingIds.length} fitur tidak memiliki nilai ID pada kolom "${layer.idField}" (FID: ${missingIds.slice(0, 5).join(', ')}).`);
  }
  if (duplicateIds.length > 0) {
    errors.push(`Ditemukan ${duplicateIds.length} ID ganda pada kolom "${layer.idField}" (contoh: ${duplicateIds.slice(0, 5).join(', ')}).`);
  }
  if (unmatchedClasses.size > 0) {
    warnings.push(`Nilai kelas belum terdaftar di simbologi: ${Array.from(unmatchedClasses).join(', ')}.`);
  }
  if (readResult.nullGeomCount > 0) {
    warnings.push(`${readResult.nullGeomCount} rekaman dilewati karena geometri kosong.`);
  }

  const extent = mergeBboxes(bboxes);
  if (extent && !isWithinSanityExtent(extent)) {
    errors.push(`Extent [${extent.join(', ')}] berada di luar batas kewajaran proyek.`);
  }
  if (analysisFeatures.length === 0) {
    errors.push('Tidak ada fitur valid yang dapat diterbitkan.');
  }

  const ok = errors.length === 0;
  return {
    ok,
    errors,
    warnings,
    meta,
    crs: readResult.crs,
    encoding: readResult.enc,
    rawCount: readResult.rawCount,
    keptCount: analysisFeatures.length,
    extent,
    classCounts,
    nullClassCount,
    unmatchedClasses: Array.from(unmatchedClasses),
    analysisFc: { type: 'FeatureCollection', features: analysisFeatures },
    displayFc: { type: 'FeatureCollection', features: displayFeatures }
  };
}

/** Generate a crisp lightweight cartographic SVG preview for a theme from real GeoJSON + real symbols (F15) */
export function generateThemePreviewSvg(theme, layersById, displayDataById, projectExtent, dark = false) {
  const width = 640;
  const height = 400;
  const pad = 20;

  const extent = projectExtent || [112.52, -8.62, 112.82, -8.25];
  const [minX, minY, maxX, maxY] = extent;
  const spanX = Math.max(maxX - minX, 0.001);
  const spanY = Math.max(maxY - minY, 0.001);
  const cosLat = Math.cos(((minY + maxY) / 2) * (Math.PI / 180));
  const dataW = spanX * cosLat;
  const dataH = spanY;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const scale = Math.min(innerW / dataW, innerH / dataH);
  const offsetX = pad + (innerW - dataW * scale) / 2;
  const offsetY = pad + (innerH - dataH * scale) / 2;

  const proj = ([x, y]) => [
    Math.round(offsetX + (x - minX) * cosLat * scale),
    Math.round(offsetY + (maxY - y) * scale)
  ];

  // Exact pixel-deduplicated projection — never drops corners or endpoints!
  const geomToPath = (geom) => {
    if (!geom) return '';
    const ringStr = (ring) => {
      if (!ring || ring.length < 4) return '';
      const parts = [];
      let prevX = null;
      let prevY = null;
      let minPx = Infinity, maxPx = -Infinity, minPy = Infinity, maxPy = -Infinity;
      for (let i = 0; i < ring.length; i++) {
        const [px, py] = proj(ring[i]);
        if (px === prevX && py === prevY) continue;
        prevX = px;
        prevY = py;
        if (px < minPx) minPx = px;
        if (px > maxPx) maxPx = px;
        if (py < minPy) minPy = py;
        if (py > maxPy) maxPy = py;
        parts.push(`${parts.length === 0 ? 'M' : 'L'}${px},${py}`);
      }
      if (parts.length < 3 || (maxPx - minPx < 1 && maxPy - minPy < 1)) return '';
      parts.push('Z');
      return parts.join('');
    };
    const lineStr = (line) => {
      if (!line || line.length < 2) return '';
      const parts = [];
      let prevX = null;
      let prevY = null;
      for (let i = 0; i < line.length; i++) {
        const [px, py] = proj(line[i]);
        if (i < line.length - 1 && px === prevX && py === prevY) continue;
        prevX = px;
        prevY = py;
        parts.push(`${parts.length === 0 ? 'M' : 'L'}${px},${py}`);
      }
      return parts.length >= 2 ? parts.join('') : '';
    };

    if (geom.type === 'Polygon') return geom.coordinates.map(ringStr).filter(Boolean).join(' ');
    if (geom.type === 'MultiPolygon') {
      return geom.coordinates
        .map((p) => p.map(ringStr).filter(Boolean).join(' '))
        .filter(Boolean)
        .join(' ');
    }
    if (geom.type === 'LineString') return lineStr(geom.coordinates);
    if (geom.type === 'MultiLineString') return geom.coordinates.map(lineStr).filter(Boolean).join(' ');
    return '';
  };

  const pal = dark
    ? {
        bgTop: '#0E2332',
        bgBot: '#091824',
        otherFill: '#182C3A',
        otherStroke: '#2A4354',
        wpFill: '#1B3647',
        wpStroke: '#588BA6',
        kecStroke: '#7DD3FC',
        coastStroke: '#BAE6FD',
        sea12Stroke: '#60A5FA',
        capBg: '#0B1D2A',
        capStroke: '#234154',
        capText: '#D6E8F2'
      }
    : {
        bgTop: '#E7F1F7',
        bgBot: '#CDE1EE',
        otherFill: '#F2F5F7',
        otherStroke: '#CBD8E1',
        wpFill: '#F7FAF8',
        wpStroke: '#64748B',
        kecStroke: '#475569',
        coastStroke: '#0F3B57',
        sea12Stroke: '#1E3A8A',
        capBg: '#FFFFFF',
        capStroke: '#D5E0E8',
        capText: '#1E3A5F'
      };

  const svgLayers = [];
  const TARGET_KEC = new Set(['Gedangan', 'Sumbermanjing Wetan']);

  // 1. Subtle context land (neighboring Malang districts + WP base)
  const kecFc = displayDataById['batas-kecamatan'];
  if (kecFc) {
    const otherPaths = kecFc.features
      .filter((f) => !TARGET_KEC.has(String(f.properties?.WADMKC || '').trim()))
      .map((f) => geomToPath(f.geometry))
      .filter(Boolean)
      .join(' ');
    if (otherPaths) {
      svgLayers.push(
        `<path d="${otherPaths}" fill="${pal.otherFill}" stroke="${pal.otherStroke}" stroke-width="0.8" stroke-dasharray="4,3" fill-rule="evenodd"/>`
      );
    }
  }
  const wpFc = displayDataById['wilayah-perencanaan'];
  if (wpFc) {
    const landPaths = wpFc.features.map((f) => geomToPath(f.geometry)).filter(Boolean).join(' ');
    if (landPaths) {
      svgLayers.push(`<path d="${landPaths}" fill="${pal.wpFill}" stroke="none" fill-rule="evenodd"/>`);
    }
  }

  // 2. Thematic polygon layers in explicit catalog order (Pelagis before Pelayaran, Darat & Sea zones)
  const polyThemeIds = theme.layers.filter((id) => layersById[id]?.geometry === 'polygon');
  for (const layerId of polyThemeIds) {
    const layer = layersById[layerId];
    const fc = displayDataById[layerId];
    if (!layer || !fc) continue;
    const classOrder = (layer.classes || []).map((c) => c.value);
    const classMap = new Map((layer.classes || []).map((c) => [c.value, c]));
    const grouped = new Map();
    for (const f of fc.features) {
      const val = layer.classField ? f.properties?.[layer.classField] : null;
      const key = val ?? '__null__';
      if (!grouped.has(key)) grouped.set(key, []);
      const d = geomToPath(f.geometry);
      if (d) grouped.get(key).push(d);
    }
    // Render classes in exact catalog order so Pelagis draws beneath Pelayaran
    const orderedKeys = [
      ...classOrder.filter((k) => grouped.has(k)),
      ...Array.from(grouped.keys()).filter((k) => !classOrder.includes(k))
    ];
    for (const val of orderedKeys) {
      const paths = grouped.get(val);
      const cls = classMap.get(val) || layer.classes?.[0];
      const sym = cls?.symbol || {};
      const fill = sym.fill?.color || 'none';
      const fillOpacity = sym.fill?.opacity ?? 0;
      const stroke = sym.stroke?.color || 'none';
      const strokeWidth = Math.max(0.55, (sym.stroke?.width ?? 0.8) * 0.7);
      const dash = sym.stroke?.dash ? ` stroke-dasharray="${sym.stroke.dash.join(',')}"` : '';
      svgLayers.push(
        `<path d="${paths.join(' ')}" fill="${fill}" fill-opacity="${fillOpacity}" fill-rule="evenodd" stroke="${stroke}" stroke-width="${strokeWidth}"${dash}/>`
      );
    }
  }

  // 3. Clean reference boundaries (WP desa, Kec. Gedangan & Sumbermanjing Wetan, Garis Pantai, Batas Laut 12 Mil)
  if (wpFc) {
    const wpPaths = wpFc.features.map((f) => geomToPath(f.geometry)).filter(Boolean).join(' ');
    if (wpPaths) {
      svgLayers.push(
        `<path d="${wpPaths}" fill="none" stroke="${pal.wpStroke}" stroke-opacity="0.55" stroke-width="0.7" stroke-dasharray="1.5,2.5"/>`
      );
    }
  }
  if (kecFc) {
    const targetPaths = kecFc.features
      .filter((f) => TARGET_KEC.has(String(f.properties?.WADMKC || '').trim()))
      .map((f) => geomToPath(f.geometry))
      .filter(Boolean)
      .join(' ');
    if (targetPaths) {
      svgLayers.push(
        `<path d="${targetPaths}" fill="none" stroke="${pal.kecStroke}" stroke-opacity="0.8" stroke-width="1.35" stroke-dasharray="6,3.5"/>`
      );
    }
  }
  const coastFc = displayDataById['garis-pantai'];
  if (coastFc) {
    const coastPaths = coastFc.features.map((f) => geomToPath(f.geometry)).filter(Boolean).join(' ');
    if (coastPaths) {
      svgLayers.push(`<path d="${coastPaths}" fill="none" stroke="${pal.coastStroke}" stroke-width="1.25" stroke-linecap="round"/>`);
    }
  }
  const sea12Fc = displayDataById['batas-laut-12mil'];
  if (sea12Fc) {
    const seaPaths = sea12Fc.features.map((f) => geomToPath(f.geometry)).filter(Boolean).join(' ');
    if (seaPaths) {
      svgLayers.push(
        `<path d="${seaPaths}" fill="none" stroke="${pal.sea12Stroke}" stroke-width="1.9" stroke-dasharray="7,4.5" stroke-linecap="round"/>`
      );
    }
  }

  // 4. Thematic line layers (Jalan, Listrik SUTR, SDA)
  const lineThemeIds = theme.layers.filter((id) => layersById[id]?.geometry === 'line');
  for (const layerId of lineThemeIds) {
    const layer = layersById[layerId];
    const fc = displayDataById[layerId];
    if (!layer || !fc) continue;
    const classMap = new Map((layer.classes || []).map((c) => [c.value, c]));
    const grouped = new Map();
    for (const f of fc.features) {
      const val = layer.classField ? f.properties?.[layer.classField] : null;
      const key = val ?? '__null__';
      if (!grouped.has(key)) grouped.set(key, []);
      const d = geomToPath(f.geometry);
      if (d) grouped.get(key).push(d);
    }
    for (const [val, paths] of grouped.entries()) {
      const cls = classMap.get(val) || layer.classes?.[0];
      const sym = cls?.symbol || {};
      const stroke = sym.stroke?.color || '#38BDF8';
      const strokeWidth = Math.max(0.7, (sym.stroke?.width ?? 1.2) * 0.72);
      const dash = sym.stroke?.dash ? ` stroke-dasharray="${sym.stroke.dash.join(',')}"` : '';
      svgLayers.push(
        `<path d="${paths.join(' ')}" fill="none" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linecap="round"${dash}/>`
      );
    }
  }

  // 5. Thematic point layers (Industri Perikanan, KNMP, Pariwisata, Pergaraman, BTS)
  const pointThemeIds = theme.layers.filter((id) => layersById[id]?.geometry === 'point');
  const pointColors = {
    'sr-industri-perikanan': '#0EA5E9',
    'sr-knmp': '#EF4444',
    'sr-pariwisata': '#F43F5E',
    'sr-pergaraman': '#3B82F6',
    'sr-telekomunikasi': '#A855F7'
  };
  for (const layerId of pointThemeIds) {
    const fc = displayDataById[layerId];
    if (!fc) continue;
    const color = pointColors[layerId] || '#0B4F6C';
    const dots = [];
    for (const f of fc.features) {
      if (f.geometry?.type === 'Point') {
        const [px, py] = proj(f.geometry.coordinates);
        dots.push(`<circle cx="${px}" cy="${py}" r="4.5" fill="${color}" stroke="#FFFFFF" stroke-width="1.4"/>`);
      }
    }
    svgLayers.push(`<g data-layer="${layerId}">${dots.join('')}</g>`);
  }

  const gradId = dark ? 'theme-sea-dark' : 'theme-sea-light';
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Cuplikan peta tematik ${theme.title} — Kecamatan Gedangan dan Sumbermanjing Wetan, Kabupaten Malang">
  <defs>
    <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${pal.bgTop}"/>
      <stop offset="100%" stop-color="${pal.bgBot}"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#${gradId})"/>
  ${svgLayers.join('\n  ')}
  <g font-family="system-ui, -apple-system, sans-serif" font-size="10.5" fill="${pal.capText}">
    <rect x="14" y="${height - 34}" width="276" height="22" rx="6" fill="${pal.capBg}" fill-opacity="0.92" stroke="${pal.capStroke}" stroke-width="1"/>
    <text x="23" y="${height - 19.5}" font-weight="600">Gedangan – Sumbermanjing Wetan, Kab. Malang</text>
  </g>
</svg>`;
}

/**
 * Generate dedicated clean cartographic SVG preview of Wilayah Perencanaan:
 * 23 desa + batas Kecamatan Gedangan & Sumbermanjing Wetan + garis pantai + batas kawasan laut 12 mil.
 */
export function generateWilayahPerencanaanPreviewSvg(displayDataById, projectExtent, dark = false) {
  const width = 640;
  const height = 400;
  const pad = 22;

  const extent = projectExtent || [112.52, -8.62, 112.82, -8.25];
  const [minX, minY, maxX, maxY] = extent;
  const spanX = Math.max(maxX - minX, 0.001);
  const spanY = Math.max(maxY - minY, 0.001);
  const cosLat = Math.cos(((minY + maxY) / 2) * (Math.PI / 180));
  const dataW = spanX * cosLat;
  const dataH = spanY;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const scale = Math.min(innerW / dataW, innerH / dataH);
  const offsetX = pad + (innerW - dataW * scale) / 2;
  const offsetY = pad + (innerH - dataH * scale) / 2;

  const proj = ([x, y]) => [
    Math.round(offsetX + (x - minX) * cosLat * scale),
    Math.round(offsetY + (maxY - y) * scale)
  ];

  const geomToPath = (geom) => {
    if (!geom) return '';
    const ringStr = (ring) => {
      const step = ring.length > 80 ? Math.ceil(ring.length / 70) : 1;
      const parts = [];
      let prevX = null;
      let prevY = null;
      for (let i = 0; i < ring.length; i += step) {
        const [px, py] = proj(ring[i]);
        if (px === prevX && py === prevY) continue;
        prevX = px;
        prevY = py;
        parts.push(`${parts.length === 0 ? 'M' : 'L'}${px},${py}`);
      }
      if (parts.length < 3) return '';
      parts.push('Z');
      return parts.join('');
    };
    const lineStr = (line) => {
      const step = line.length > 60 ? Math.ceil(line.length / 50) : 1;
      const parts = [];
      let prevX = null;
      let prevY = null;
      for (let i = 0; i < line.length; i += step) {
        const [px, py] = proj(line[i]);
        if (px === prevX && py === prevY) continue;
        prevX = px;
        prevY = py;
        parts.push(`${parts.length === 0 ? 'M' : 'L'}${px},${py}`);
      }
      return parts.length >= 2 ? parts.join('') : '';
    };
    if (geom.type === 'Polygon') return geom.coordinates.map(ringStr).join(' ');
    if (geom.type === 'MultiPolygon') return geom.coordinates.map((p) => p.map(ringStr).join(' ')).join(' ');
    if (geom.type === 'LineString') return lineStr(geom.coordinates);
    if (geom.type === 'MultiLineString') return geom.coordinates.map(lineStr).join(' ');
    return '';
  };

  const palette = dark
    ? {
        bgTop: '#0E2332',
        bgBot: '#091824',
        otherFill: '#182C3A',
        otherStroke: '#2A4354',
        gedFill: '#1B5E63',
        gedStroke: '#4FB8BD',
        sumFill: '#1A4B6E',
        sumStroke: '#61B2E4',
        kecStroke: '#7DD3FC',
        coastStroke: '#BAE6FD',
        seaFill: '#38BDF8',
        seaFillOp: '0.1',
        seaStroke: '#60A5FA',
        labelBg: '#0B1D2A',
        labelStroke: '#6EC6E6',
        labelText: '#E8F3F9',
        seaLabelText: '#93C5FD',
        leaderColor: '#7DD3FC',
        legendBg: '#0B1D2A',
        legendStroke: '#234154',
        legendText: '#D6E8F2'
      }
    : {
        bgTop: '#E7F1F7',
        bgBot: '#CDE1EE',
        otherFill: '#F2F5F7',
        otherStroke: '#CBD8E1',
        gedFill: '#CFE7DF',
        gedStroke: '#5A8C7D',
        sumFill: '#C4DFEC',
        sumStroke: '#4B8099',
        kecStroke: '#0A4D68',
        coastStroke: '#0F3B57',
        seaFill: '#0A4D68',
        seaFillOp: '0.06',
        seaStroke: '#1E3A8A',
        labelBg: '#FFFFFF',
        labelStroke: '#0A4D68',
        labelText: '#0C1F2C',
        seaLabelText: '#1E3A8A',
        leaderColor: '#0A4D68',
        legendBg: '#FFFFFF',
        legendStroke: '#D5E0E8',
        legendText: '#233B4D'
      };

  const parts = [];
  const TARGET_KEC = new Set(['Gedangan', 'Sumbermanjing Wetan']);

  const kecFc = displayDataById['batas-kecamatan'];
  if (kecFc) {
    const otherPaths = kecFc.features
      .filter((f) => !TARGET_KEC.has(String(f.properties?.WADMKC || '').trim()))
      .map((f) => geomToPath(f.geometry))
      .filter(Boolean)
      .join(' ');
    if (otherPaths) {
      parts.push(`<path d="${otherPaths}" fill="${palette.otherFill}" stroke="${palette.otherStroke}" stroke-width="0.9" stroke-dasharray="4,3"/>`);
    }
  }

  const wpFc = displayDataById['wilayah-perencanaan'];
  if (wpFc) {
    const gedanganPaths = [];
    const sumawePaths = [];
    for (const f of wpFc.features) {
      const d = geomToPath(f.geometry);
      if (!d) continue;
      const kec = String(f.properties?.WADMKC || '').trim();
      if (/gedangan/i.test(kec)) gedanganPaths.push(d);
      else sumawePaths.push(d);
    }
    if (gedanganPaths.length) {
      parts.push(`<path d="${gedanganPaths.join(' ')}" fill="${palette.gedFill}" fill-opacity="0.92" stroke="${palette.gedStroke}" stroke-width="0.9" stroke-dasharray="2,2"/>`);
    }
    if (sumawePaths.length) {
      parts.push(`<path d="${sumawePaths.join(' ')}" fill="${palette.sumFill}" fill-opacity="0.92" stroke="${palette.sumStroke}" stroke-width="0.9" stroke-dasharray="2,2"/>`);
    }
  }

  const kecLabels = [];
  if (kecFc) {
    const targetFeats = kecFc.features.filter((f) =>
      TARGET_KEC.has(String(f.properties?.WADMKC || '').trim())
    );
    const targetPaths = targetFeats.map((f) => geomToPath(f.geometry)).filter(Boolean).join(' ');
    if (targetPaths) {
      parts.push(`<path d="${targetPaths}" fill="none" stroke="${palette.kecStroke}" stroke-width="2.1" stroke-dasharray="7,3.5" stroke-linejoin="round"/>`);
    }
    for (const f of targetFeats) {
      const b = computeBbox(f.geometry);
      if (!b) continue;
      const [cx, cy] = proj([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]);
      const name = String(f.properties?.WADMKC || '').trim();
      kecLabels.push({ name: `Kec. ${name}`, cx, cy });
    }
  }

  const coastFc = displayDataById['garis-pantai'];
  if (coastFc) {
    const coastPaths = coastFc.features.map((f) => geomToPath(f.geometry)).filter(Boolean).join(' ');
    if (coastPaths) {
      parts.push(`<path d="${coastPaths}" fill="none" stroke="${palette.coastStroke}" stroke-width="1.4" stroke-linecap="round"/>`);
    }
  }

  const sea12Fc = displayDataById['batas-laut-12mil'];
  let seaLabelPos = null;
  if (sea12Fc) {
    const seaPaths = sea12Fc.features.map((f) => geomToPath(f.geometry)).filter(Boolean).join(' ');
    if (seaPaths) {
      parts.push(`<path d="${seaPaths}" fill="${palette.seaFill}" fill-opacity="${palette.seaFillOp}" stroke="${palette.seaStroke}" stroke-width="2.2" stroke-dasharray="8,5" stroke-linecap="round"/>`);
    }
    const seaBbox = mergeBboxes(sea12Fc.features.map((f) => computeBbox(f.geometry)));
    if (seaBbox) {
      seaLabelPos = proj([(seaBbox[0] + seaBbox[2]) / 2, seaBbox[1] + (seaBbox[3] - seaBbox[1]) * 0.38]);
    }
  }

  const labelEls = [];
  for (const lbl of kecLabels) {
    const isGedangan = /gedangan/i.test(lbl.name);
    const lx = lbl.cx + (isGedangan ? -48 : 54);
    const ly = lbl.cy + (isGedangan ? -24 : 18);
    const w = Math.max(94, lbl.name.length * 6.4 + 16);
    const x = Math.round(lx - w / 2);
    const y = Math.round(ly - 11);
    labelEls.push(
      `<g><line x1="${lbl.cx}" y1="${lbl.cy}" x2="${lx}" y2="${ly}" stroke="${palette.leaderColor}" stroke-opacity="0.55" stroke-width="1"/><circle cx="${lbl.cx}" cy="${lbl.cy}" r="2.6" fill="${palette.leaderColor}"/><rect x="${x}" y="${y}" width="${Math.round(w)}" height="20" rx="10" fill="${palette.labelBg}" fill-opacity="0.93" stroke="${palette.labelStroke}" stroke-opacity="0.38" stroke-width="1"/><text x="${lx}" y="${y + 13.5}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${palette.labelText}">${lbl.name}</text></g>`
    );
  }
  if (seaLabelPos) {
    const [sx, sy] = seaLabelPos;
    labelEls.push(
      `<g><rect x="${sx - 68}" y="${sy - 10}" width="136" height="20" rx="10" fill="${palette.labelBg}" fill-opacity="0.9" stroke="${palette.seaStroke}" stroke-opacity="0.45" stroke-width="1"/><text x="${sx}" y="${sy + 3.5}" text-anchor="middle" font-size="10.5" font-weight="600" fill="${palette.seaLabelText}">Kawasan Laut 12 Mil</text></g>`
    );
  }

  const legendEl = `
  <g font-family="system-ui, -apple-system, sans-serif" font-size="10" fill="${palette.legendText}">
    <rect x="14" y="${height - 80}" width="212" height="66" rx="8" fill="${palette.legendBg}" fill-opacity="0.92" stroke="${palette.legendStroke}" stroke-width="1"/>
    <rect x="24" y="${height - 68}" width="13" height="10" rx="2" fill="${palette.gedFill}" stroke="${palette.gedStroke}" stroke-width="1"/>
    <text x="43" y="${height - 60}" font-weight="600">WP Kec. Gedangan</text>
    <rect x="24" y="${height - 51}" width="13" height="10" rx="2" fill="${palette.sumFill}" stroke="${palette.sumStroke}" stroke-width="1"/>
    <text x="43" y="${height - 43}" font-weight="600">WP Kec. Sumbermanjing Wetan</text>
    <line x1="24" y1="${height - 29}" x2="37" y2="${height - 29}" stroke="${palette.seaStroke}" stroke-width="2" stroke-dasharray="4,2.5"/>
    <text x="43" y="${height - 25}" font-weight="600">Batas Kawasan Laut 12 Mil</text>
  </g>`;

  const gradId = dark ? 'wp-sea-dark' : 'wp-sea-light';
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Peta Wilayah Perencanaan Kecamatan Sumbermanjing Wetan dan Gedangan beserta Batas Kawasan Laut 12 Mil">
  <defs>
    <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${palette.bgTop}"/>
      <stop offset="100%" stop-color="${palette.bgBot}"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#${gradId})"/>
  ${parts.join('\n  ')}
  <g font-family="system-ui, -apple-system, sans-serif">
    ${labelEls.join('\n    ')}
  </g>
  ${legendEl}
</svg>`;
}
