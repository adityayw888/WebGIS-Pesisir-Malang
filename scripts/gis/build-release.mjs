import fs from 'node:fs';
import path from 'node:path';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import pointOnFeature from '@turf/point-on-feature';
import {
  ACTIVE_FILE,
  DEFAULT_META,
  RELEASES_DIR,
  SITE,
  STAGING_DIR,
  SYMBOLS_DIR
} from './config.mjs';
import { BASE_LAYERS, DEFAULT_VIEW_LAYERS, GROUPS, LAYERS, THEMES } from './layers.config.mjs';
import {
  computeBbox,
  copyDirRecursive,
  ensureDir,
  generateThemePreviewSvg,
  generateWilayahPerencanaanPreviewSvg,
  mergeBboxes,
  processLayerRecords,
  readLayerFromSource
} from './lib.mjs';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    }
  }
  return args;
}

function defaultVersion() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `v${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function formatFeatureTitle(layer, props) {
  if (layer.nameTemplate) {
    return layer.nameTemplate.replace(/\{(\w+)\}/g, (_, key) => props[key] ?? '').trim();
  }
  if (layer.nameField && props[layer.nameField]) {
    return String(props[layer.nameField]);
  }
  if (layer.classField && props[layer.classField]) {
    return String(props[layer.classField]);
  }
  return `${layer.title} #${props._id}`;
}

function loadPreviousActiveCatalog() {
  if (!fs.existsSync(ACTIVE_FILE)) return null;
  try {
    const active = JSON.parse(fs.readFileSync(ACTIVE_FILE, 'utf8'));
    if (!active?.version) return null;
    const catPath = path.join(RELEASES_DIR, active.version, 'catalog.json');
    if (!fs.existsSync(catPath)) return null;
    return JSON.parse(fs.readFileSync(catPath, 'utf8'));
  } catch {
    return null;
  }
}

function computeParentRegion(feature, desaFeatures, kecFeatures) {
  const props = feature.properties || {};
  if (props.WADMKC && props.NAMOBJ && props._layerId === 'wilayah-perencanaan') {
    return `Kec. ${props.WADMKC}, Kab. Malang`;
  }
  if (props._layerId === 'batas-kecamatan') {
    return `Kab. ${props.WADMKK || 'Malang'}`;
  }
  if (props._layerId === 'batas-kabupaten') {
    return `Prov. ${props.WADMPR || 'Jawa Timur'}`;
  }
  try {
    const pt = feature.geometry.type === 'Point' ? feature : pointOnFeature(feature);
    for (const desa of desaFeatures) {
      if (booleanPointInPolygon(pt, desa)) {
        const dName = desa.properties?.NAMOBJ;
        const kName = desa.properties?.WADMKC;
        return dName && kName ? `Desa ${dName}, Kec. ${kName}` : dName || kName || 'Kab. Malang';
      }
    }
    for (const kec of kecFeatures) {
      if (booleanPointInPolygon(pt, kec)) {
        const kName = kec.properties?.WADMKC;
        return kName ? `Kec. ${kName}, Kab. Malang` : 'Kab. Malang';
      }
    }
  } catch {
    // fallback below
  }
  if (props.WADMKC) return `Kec. ${props.WADMKC}, Kab. Malang`;
  if (String(props._layerId || '').startsWith('pr-laut') || props._layerId === 'batas-laut-12mil') {
    return 'Perairan Selatan Kab. Malang';
  }
  return 'Pesisir Selatan Kab. Malang';
}

export async function buildRelease({ version = defaultVersion(), publisher = 'Tim Pengelola Data', note = '' } = {}) {
  const outDir = path.join(STAGING_DIR, version);
  const displayDir = path.join(outDir, 'display');
  const analysisDir = path.join(outDir, 'analysis');
  const symbolsOutDir = path.join(outDir, 'symbols');
  const previewsDir = path.join(outDir, 'previews');

  ensureDir(displayDir);
  ensureDir(analysisDir);
  ensureDir(previewsDir);
  if (fs.existsSync(SYMBOLS_DIR)) {
    copyDirRecursive(SYMBOLS_DIR, symbolsOutDir);
  }

  const prevCatalog = loadPreviousActiveCatalog();
  const prevLayersById = new Map((prevCatalog?.layers || []).map((l) => [l.id, l]));

  const resultsById = {};
  const layersById = {};
  const displayDataById = {};
  const analysisDataById = {};
  const validationLayers = [];
  let hasBlockingError = false;

  console.log(`Membangun rilis staging ${version}...`);
  for (const layer of LAYERS) {
    layersById[layer.id] = layer;
    process.stdout.write(`  - ${layer.id}... `);
    const readRes = await readLayerFromSource(layer);
    const proc = processLayerRecords(layer, readRes);
    resultsById[layer.id] = proc;

    if (!proc.ok) {
      hasBlockingError = true;
      console.log(`GAGAL: ${proc.errors.join(' | ')}`);
    } else {
      console.log(`OK (${proc.keptCount} fitur)`);
      displayDataById[layer.id] = proc.displayFc;
      analysisDataById[layer.id] = proc.analysisFc;

      const displayPath = path.join(displayDir, `${layer.id}.geojson`);
      const analysisPath = path.join(analysisDir, `${layer.id}.geojson`);
      fs.writeFileSync(displayPath, JSON.stringify(proc.displayFc), 'utf8');
      fs.writeFileSync(analysisPath, JSON.stringify(proc.analysisFc), 'utf8');
    }

    const prev = prevLayersById.get(layer.id);
    const classDiff = {};
    const allClassKeys = new Set([
      ...Object.keys(proc.classCounts || {}),
      ...Object.keys(prev?.classCounts || {})
    ]);
    for (const k of allClassKeys) {
      const before = prev?.classCounts?.[k] ?? 0;
      const after = proc.classCounts?.[k] ?? 0;
      if (before !== after) {
        classDiff[k] = { before, after, delta: after - before };
      }
    }

    validationLayers.push({
      id: layer.id,
      title: layer.title,
      ok: proc.ok,
      errors: proc.errors,
      warnings: proc.warnings,
      crs: proc.crs?.code || 'UNKNOWN',
      crsSource: proc.crs?.source || 'missing',
      encoding: proc.encoding?.encoding || 'utf-8',
      rawCount: proc.rawCount ?? 0,
      keptCount: proc.keptCount ?? 0,
      previousCount: prev?.featureCount ?? null,
      countDelta: prev ? (proc.keptCount ?? 0) - prev.featureCount : null,
      classCounts: proc.classCounts || {},
      nullClassCount: proc.nullClassCount ?? 0,
      classDiff,
      extent: proc.extent || null,
      filterNote: layer.source.filterNote || null
    });
  }

  // Compute coastal project extent (wilayah-perencanaan + batas-laut-12mil + pola ruang)
  const coastalExtent = mergeBboxes([
    resultsById['wilayah-perencanaan']?.extent,
    resultsById['batas-laut-12mil']?.extent,
    resultsById['pr-laut-perikanan']?.extent,
    resultsById['pr-darat']?.extent
  ]) || [112.52, -8.62, 112.82, -8.25];

  // Build administrative areas registry (F05)
  const desaFc = analysisDataById['wilayah-perencanaan'] || { features: [] };
  const kecFc = analysisDataById['batas-kecamatan'] || { features: [] };

  const areas = [
    ...kecFc.features.map((f) => ({
      id: `kec:${f.id}`,
      sourceId: String(f.id),
      layerId: 'batas-kecamatan',
      areaType: 'kecamatan',
      name: `Kecamatan ${f.properties?.WADMKC || f.id}`,
      shortName: f.properties?.WADMKC || String(f.id),
      parentName: `Kabupaten ${f.properties?.WADMKK || 'Malang'}`,
      code: f.properties?.KDCPUM || String(f.id),
      bbox: computeBbox(f.geometry)
    })),
    ...desaFc.features.map((f) => ({
      id: `desa:${f.id}`,
      sourceId: String(f.id),
      layerId: 'wilayah-perencanaan',
      areaType: 'desa',
      name: `Desa ${f.properties?.NAMOBJ || f.id}`,
      shortName: f.properties?.NAMOBJ || String(f.id),
      parentName: `Kecamatan ${f.properties?.WADMKC || ''}`,
      code: f.properties?.KDEPUM || String(f.id),
      bbox: computeBbox(f.geometry)
    }))
  ].sort((a, b) => {
    if (a.areaType !== b.areaType) return a.areaType === 'kecamatan' ? -1 : 1;
    return a.name.localeCompare(b.name, 'id');
  });

  fs.writeFileSync(path.join(outDir, 'areas.json'), JSON.stringify({ version, areas }, null, 2), 'utf8');

  // Build global object search index (F01)
  const searchEntries = [];
  for (const layer of LAYERS) {
    const fc = analysisDataById[layer.id];
    if (!fc || !layer.searchFields || layer.searchFields.length === 0) continue;
    const classLabelMap = new Map((layer.classes || []).map((c) => [c.value, c.label]));
    for (const f of fc.features) {
      const props = f.properties || {};
      const title = formatFeatureTitle(layer, props);
      const classVal = layer.classField ? props[layer.classField] : null;
      const classLabel = (classVal && classLabelMap.get(String(classVal))) || classVal || layer.title;
      const bbox = computeBbox(f.geometry);
      if (!bbox) continue;
      const parentRegion = computeParentRegion(f, desaFc.features, kecFc.features);
      const tokens = layer.searchFields
        .map((field) => props[field])
        .filter((v) => v !== null && v !== undefined && String(v).trim() !== '')
        .map((v) => String(v).trim());
      if (!tokens.includes(title)) tokens.unshift(title);

      searchEntries.push({
        id: String(f.id),
        layerId: layer.id,
        layerTitle: layer.title,
        title,
        classLabel: String(classLabel),
        parentRegion,
        areaId:
          layer.id === 'batas-kecamatan'
            ? `kec:${f.id}`
            : layer.id === 'wilayah-perencanaan'
              ? `desa:${f.id}`
              : null,
        bbox,
        center: [
          Number(((bbox[0] + bbox[2]) / 2).toFixed(6)),
          Number(((bbox[1] + bbox[3]) / 2).toFixed(6))
        ],
        tokens: Array.from(new Set(tokens))
      });
    }
  }
  fs.writeFileSync(path.join(outDir, 'search-index.json'), JSON.stringify({ version, count: searchEntries.length, items: searchEntries }), 'utf8');

  // Generate dedicated Wilayah Perencanaan hero SVG previews (light & dark)
  const heroPreviewPath = 'previews/wilayah-perencanaan.svg';
  const heroPreviewDarkPath = 'previews/wilayah-perencanaan-dark.svg';
  fs.writeFileSync(
    path.join(outDir, heroPreviewPath),
    generateWilayahPerencanaanPreviewSvg(displayDataById, coastalExtent, false),
    'utf8'
  );
  fs.writeFileSync(
    path.join(outDir, heroPreviewDarkPath),
    generateWilayahPerencanaanPreviewSvg(displayDataById, coastalExtent, true),
    'utf8'
  );

  // Generate lightweight cartographic SVG previews per theme — both light & dark (F15)
  const themeCatalog = THEMES.map((theme) => {
    const themeBboxes = theme.layers.map((id) => resultsById[id]?.extent).filter(Boolean);
    const themeExtent = mergeBboxes(themeBboxes) || coastalExtent;
    const svgLight = generateThemePreviewSvg(theme, layersById, displayDataById, coastalExtent, false);
    const svgDark = generateThemePreviewSvg(theme, layersById, displayDataById, coastalExtent, true);
    const previewFile = `previews/${theme.id}.svg`;
    const previewDarkFile = `previews/${theme.id}-dark.svg`;
    fs.writeFileSync(path.join(outDir, previewFile), svgLight, 'utf8');
    fs.writeFileSync(path.join(outDir, previewDarkFile), svgDark, 'utf8');
    return {
      ...theme,
      extent: themeExtent,
      previewPath: previewFile,
      previewDarkPath: previewDarkFile,
      previewAlt: `Cuplikan peta tematik ${theme.title} pada wilayah ${SITE.regionShort}, menampilkan ${theme.description}`
    };
  });

  // Build public catalog.json (following TerriaJS catalog pattern & PRD data contract)
  const catalogLayers = LAYERS.map((layer) => {
    const proc = resultsById[layer.id];
    const meta = proc?.meta || DEFAULT_META;
    const isDownloadable = false; // License: "Tampil saja, untuk keperluan akademik"
    const searchable = Boolean(layer.searchFields && layer.searchFields.length > 0);
    const filterable = Boolean(layer.filterFields && layer.filterFields.length > 0);

    // Distinct filter values per filterField (for F05 multi-criteria UI)
    const filterOptions = {};
    const fc = analysisDataById[layer.id];
    if (fc && filterable) {
      for (const ff of layer.filterFields) {
        const counts = {};
        let nullCount = 0;
        for (const f of fc.features) {
          const val = f.properties?.[ff.field];
          if (val === null || val === undefined || String(val).trim() === '') {
            nullCount += 1;
          } else {
            const s = String(val);
            counts[s] = (counts[s] || 0) + 1;
          }
        }
        filterOptions[ff.field] = {
          values: Object.entries(counts)
            .sort((a, b) => a[0].localeCompare(b[0], 'id'))
            .map(([value, count]) => ({ value, count })),
          nullCount
        };
      }
    }

    const displayBytes = fs.existsSync(path.join(displayDir, `${layer.id}.geojson`))
      ? fs.statSync(path.join(displayDir, `${layer.id}.geojson`)).size
      : 0;
    const analysisBytes = fs.existsSync(path.join(analysisDir, `${layer.id}.geojson`))
      ? fs.statSync(path.join(analysisDir, `${layer.id}.geojson`)).size
      : 0;

    return {
      id: layer.id,
      title: layer.title,
      group: layer.group,
      geometry: layer.geometry,
      role: layer.role || 'thematic',
      areaType: layer.areaType || null,
      minzoom: layer.minzoom ?? null,
      maxzoom: layer.maxzoom ?? null,
      idField: layer.idField,
      idNote: layer.idNote || null,
      classField: layer.classField,
      nameField: layer.nameField,
      nameTemplate: layer.nameTemplate || null,
      label: layer.label || null,
      displayFields: layer.displayFields || [],
      searchFields: layer.searchFields || [],
      filterFields: layer.filterFields || [],
      filterOptions,
      sourceField: layer.sourceField || null,
      classes: layer.classes || [],
      classCounts: proc?.classCounts || {},
      nullClassCount: proc?.nullClassCount ?? 0,
      featureCount: proc?.keptCount ?? 0,
      extent: proc?.extent || coastalExtent,
      displayPath: `display/${layer.id}.geojson`,
      analysisPath: `analysis/${layer.id}.geojson`,
      displayBytes,
      analysisBytes,
      metadata: {
        source: meta.source,
        license: meta.license,
        dataDate: meta.dataDate,
        updatePeriod: meta.updatePeriod,
        sourceFile: layer.source.file,
        crsOriginal: proc?.crs?.code || 'UNKNOWN',
        crsNote: proc?.crs?.crsNote || null,
        filterNote: layer.source.filterNote || null
      },
      capabilities: {
        searchable,
        searchReason: searchable ? null : layer.searchReason || 'Layer ini tidak memiliki kolom nama untuk pencarian.',
        identifiable: true,
        identifyReason: null,
        filterable,
        filterReason: filterable ? null : 'Layer batas referensi ini tidak memiliki kategori filter tematik.',
        summarizable: layer.role !== 'area' && layer.role !== 'context',
        summarizeReason:
          layer.role === 'area' || layer.role === 'context'
            ? 'Layer batas administrasi digunakan sebagai area pemilih, bukan objek ringkasan.'
            : null,
        downloadable: isDownloadable,
        downloadReason: 'Izin data saat ini: Tampil saja, untuk keperluan akademik.',
        printable: false,
        printReason: 'Ekspor cetak A4 dijadwalkan pada Rilis 1.1.'
      }
    };
  });

  const validationReport = {
    version,
    builtAt: new Date().toISOString(),
    publisher,
    note,
    previousVersion: prevCatalog?.version || null,
    passed: !hasBlockingError,
    summary: {
      totalLayers: validationLayers.length,
      passedLayers: validationLayers.filter((l) => l.ok).length,
      failedLayers: validationLayers.filter((l) => !l.ok).length,
      totalFeatures: validationLayers.reduce((s, l) => s + l.keptCount, 0),
      searchEntries: searchEntries.length,
      areasCount: areas.length
    },
    layers: validationLayers
  };

  fs.writeFileSync(path.join(outDir, 'validation-report.json'), JSON.stringify(validationReport, null, 2), 'utf8');

  const catalog = {
    schemaVersion: 1,
    version,
    builtAt: validationReport.builtAt,
    publisher,
    site: SITE,
    heroPreviewPath,
    heroPreviewDarkPath,
    projectExtent: coastalExtent,
    baseLayers: BASE_LAYERS,
    defaultViewLayers: DEFAULT_VIEW_LAYERS,
    groups: GROUPS,
    themes: themeCatalog,
    layers: catalogLayers,
    validation: {
      passed: validationReport.passed,
      reportPath: 'validation-report.json',
      summary: validationReport.summary
    }
  };

  fs.writeFileSync(path.join(outDir, 'catalog.json'), JSON.stringify(catalog, null, 2), 'utf8');

  console.log(`\nBuild staging ${version} selesai: ${validationReport.passed ? 'LOLOS VALIDASI' : 'TERTAHAN (GAGAL VALIDASI)'}`);
  console.log(`  Total fitur: ${validationReport.summary.totalFeatures}, Indeks cari: ${searchEntries.length}, Wilayah area: ${areas.length}`);
  console.log(`  Lokasi staging: ${outDir}`);

  return { outDir, validationReport, catalog };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('build-release.mjs')) {
  const args = parseArgs(process.argv.slice(2));
  buildRelease({
    version: args.version || defaultVersion(),
    publisher: args.publisher || 'Tim Pengelola Data',
    note: args.note || ''
  })
    .then(({ validationReport }) => {
      if (!validationReport.passed) {
        process.exit(2);
      }
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
