import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import turfBbox from '@turf/bbox';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import {
  clearCachedUrl,
  loadAreas,
  loadLayerGeoJson,
  loadSearchIndex
} from '../catalog/loader';
import type {
  AreaRecord,
  Catalog,
  LayerDataStatus,
  LayerDef,
  SearchIndexItem
} from '../catalog/types';
import {
  MapView,
  type AddressMarker,
  type MapCameraHandle,
  type PickedFeatureCandidate,
  type UserLocationMarker
} from '../map/MapView';
import type { AddressSearchResult } from '../services/geocoder';
import type { ObjectSearchResult } from '../services/searchIndex';
import {
  runSpatialQuery,
  type MatchedFeatureItem,
  type SpatialQueryResult
} from '../services/spatialQuery';
import type { BasemapId } from '../state/basemaps';
import {
  buildThemeSnapshot,
  deserializeMapState,
  serializeMapState,
  type CameraState,
  type FilterCriteria,
  type LayerVisualState,
  type MapViewSnapshot,
  type SelectionState
} from '../state/schema';
import { DetailPanel } from '../ui/DetailPanel';
import { FilterSummaryPanel } from '../ui/FilterSummaryPanel';
import {
  IconArrowLeft,
  IconChevronDown,
  IconChevronUp,
  IconContrast,
  IconExtent,
  IconFilter,
  IconInfo,
  IconLayers,
  IconLocate,
  IconMinus,
  IconPlus,
  IconShare
} from '../ui/Icons';
import { LayerLegendPanel } from '../ui/LayerLegendPanel';
import { SearchBar } from '../ui/SearchBar';
import { ShareModal } from '../ui/ShareModal';

type PanelTab = 'layers' | 'detail' | 'filter';

interface MapPageProps {
  catalog: Catalog;
  activeVersion: string;
  requestedVersion: string | null;
  versionMissing: boolean;
  search: string;
  colorTheme: 'dark' | 'light';
  onToggleColorTheme: () => void;
  onNavigate: (url: string, replace?: boolean) => void;
}

interface GeoNotice {
  kind: 'info' | 'warn' | 'error';
  message: string;
  outOfBounds?: boolean;
}

function isPointInsideBbox(
  lng: number,
  lat: number,
  bbox: [number, number, number, number]
): boolean {
  return lng >= bbox[0] && lng <= bbox[2] && lat >= bbox[1] && lat <= bbox[3];
}

export const MapPage: React.FC<MapPageProps> = ({
  catalog,
  activeVersion,
  requestedVersion,
  versionMissing,
  search,
  colorTheme,
  onToggleColorTheme,
  onNavigate
}) => {
  const initialRestored = useMemo(
    () => deserializeMapState(search, catalog),
    // Restore only when catalog version changes (initial mount or version switch)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [catalog.version]
  );

  const [basemap, setBasemap] = useState<BasemapId>(initialRestored.snapshot.basemap);
  const [activeThemeId, setActiveThemeId] = useState<string | null>(
    initialRestored.snapshot.themeId
  );
  const [layersState, setLayersState] = useState<LayerVisualState[]>(
    initialRestored.snapshot.layers
  );
  const [camera, setCamera] = useState<CameraState | null>(initialRestored.snapshot.camera);
  const [currentZoom, setCurrentZoom] = useState<number>(
    initialRestored.snapshot.camera?.zoom ?? 10.6
  );
  const [filter, setFilter] = useState<FilterCriteria>(initialRestored.snapshot.filter);
  const [selection, setSelection] = useState<SelectionState | null>(
    initialRestored.snapshot.selection
  );
  const [removedLayerIds, setRemovedLayerIds] = useState<string[]>(
    initialRestored.removedLayerIds
  );

  // Panel & mobile bottom sheet state (F07)
  const [activeTab, setActiveTab] = useState<PanelTab>(() => {
    if (initialRestored.snapshot.selection) return 'detail';
    if (initialRestored.snapshot.filter.layerId || initialRestored.snapshot.filter.areaId) {
      return 'filter';
    }
    return 'layers';
  });
  const [sheetExpanded, setSheetExpanded] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.innerWidth > 900 || Boolean(initialRestored.snapshot.selection);
  });
  const [shareOpen, setShareOpen] = useState(false);

  // Data caches per source (F07 per-source loading/error/retry)
  const [displayDataMap, setDisplayDataMap] = useState<Record<string, LayerDataStatus>>({});
  const [analysisDataMap, setAnalysisDataMap] = useState<Record<string, LayerDataStatus>>({});
  const [searchItems, setSearchItems] = useState<SearchIndexItem[]>([]);
  const [searchIndexStatus, setSearchIndexStatus] = useState<
    'idle' | 'loading' | 'loaded' | 'error'
  >('idle');
  const [searchIndexError, setSearchIndexError] = useState<string | undefined>();
  const [searchIndexRetry, setSearchIndexRetry] = useState(0);

  const [areas, setAreas] = useState<AreaRecord[]>([]);
  const [overlapCandidates, setOverlapCandidates] = useState<PickedFeatureCandidate[]>([]);
  const [nonIdentifiableNotices, setNonIdentifiableNotices] = useState<string[]>([]);
  const [addressMarker, setAddressMarker] = useState<AddressMarker | null>(null);
  const [userLocation, setUserLocation] = useState<UserLocationMarker | null>(null);
  const [geoNotice, setGeoNotice] = useState<GeoNotice | null>(null);
  const [geoLocating, setGeoLocating] = useState(false);

  const mapRef = useRef<MapCameraHandle | null>(null);
  const shareTriggerRef = useRef<HTMLButtonElement | null>(null);
  const lastFocusBeforeDetailRef = useRef<HTMLElement | null>(null);

  const layerById = useMemo(
    () => new Map<string, LayerDef>(catalog.layers.map((l) => [l.id, l])),
    [catalog.layers]
  );

  // Load search index & areas once for this catalog version
  useEffect(() => {
    let cancelled = false;
    setSearchIndexStatus('loading');
    setSearchIndexError(undefined);
    loadSearchIndex(catalog.version)
      .then((items) => {
        if (!cancelled) {
          setSearchItems(items);
          setSearchIndexStatus('loaded');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSearchIndexStatus('error');
          setSearchIndexError(err instanceof Error ? err.message : 'Gagal memuat indeks pencarian.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [catalog.version, searchIndexRetry]);

  useEffect(() => {
    let cancelled = false;
    loadAreas(catalog.version)
      .then((list) => {
        if (!cancelled) setAreas(list);
      })
      .catch(() => {
        // Areas list failure is non-fatal; map remains usable
      });
    return () => {
      cancelled = true;
    };
  }, [catalog.version]);

  // Lazy-load display GeoJSON for visible layers (and selected layer)
  const loadDisplayLayer = useCallback(
    (layerId: string, forceRetry = false) => {
      const def = layerById.get(layerId);
      if (!def) return;
      setDisplayDataMap((prev) => {
        const cur = prev[layerId];
        if (!forceRetry && cur && (cur.state === 'loading' || cur.state === 'loaded')) {
          return prev;
        }
        return { ...prev, [layerId]: { state: 'loading' } };
      });
      if (forceRetry) {
        clearCachedUrl(catalog.version, def.displayPath);
      }
      loadLayerGeoJson(catalog.version, def.displayPath, forceRetry)
        .then((fc) => {
          setDisplayDataMap((prev) => ({
            ...prev,
            [layerId]: { state: 'loaded', data: fc }
          }));
        })
        .catch((err) => {
          setDisplayDataMap((prev) => ({
            ...prev,
            [layerId]: {
              state: 'error',
              error: err instanceof Error ? err.message : 'Gagal memuat layer.'
            }
          }));
        });
    },
    [catalog.version, layerById]
  );

  // Lazy-load full validated analysis GeoJSON for F05 queries and area polygon boundaries
  const loadAnalysisLayer = useCallback(
    (layerId: string, forceRetry = false) => {
      const def = layerById.get(layerId);
      if (!def) return;
      setAnalysisDataMap((prev) => {
        const cur = prev[layerId];
        if (!forceRetry && cur && (cur.state === 'loading' || cur.state === 'loaded')) {
          return prev;
        }
        return { ...prev, [layerId]: { state: 'loading' } };
      });
      if (forceRetry) {
        clearCachedUrl(catalog.version, def.analysisPath);
      }
      loadLayerGeoJson(catalog.version, def.analysisPath, forceRetry)
        .then((fc) => {
          setAnalysisDataMap((prev) => ({
            ...prev,
            [layerId]: { state: 'loaded', data: fc }
          }));
        })
        .catch((err) => {
          setAnalysisDataMap((prev) => ({
            ...prev,
            [layerId]: {
              state: 'error',
              error: err instanceof Error ? err.message : 'Gagal memuat geometri analisis.'
            }
          }));
        });
    },
    [catalog.version, layerById]
  );

  // Trigger display loading whenever a layer becomes visible or selected
  useEffect(() => {
    for (const lv of layersState) {
      if (lv.visible) loadDisplayLayer(lv.id);
    }
    if (selection) {
      loadDisplayLayer(selection.layerId);
    }
  }, [layersState, selection, loadDisplayLayer]);

  // Trigger analysis loading when filter layer or area changes
  const selectedAreaRecord = useMemo(
    () => areas.find((a) => a.id === filter.areaId) ?? null,
    [areas, filter.areaId]
  );

  useEffect(() => {
    if (filter.layerId) {
      loadAnalysisLayer(filter.layerId);
    }
  }, [filter.layerId, loadAnalysisLayer]);

  useEffect(() => {
    if (filter.areaId) {
      const areaLayerId = filter.areaId.startsWith('kec:')
        ? 'batas-kecamatan'
        : filter.areaId.startsWith('desa:')
          ? 'wilayah-perencanaan'
          : null;
      if (areaLayerId) {
        loadAnalysisLayer(areaLayerId);
      }
    }
  }, [filter.areaId, loadAnalysisLayer]);

  // Resolve selected administrative area polygon (full validated geometry)
  const areaFeature: Feature<Polygon | MultiPolygon> | null = useMemo(() => {
    if (!filter.areaId) return null;
    const isKec = filter.areaId.startsWith('kec:');
    const isDesa = filter.areaId.startsWith('desa:');
    if (!isKec && !isDesa) return null;
    const layerId = isKec ? 'batas-kecamatan' : 'wilayah-perencanaan';
    const sourceId = filter.areaId.slice(filter.areaId.indexOf(':') + 1);
    const status = analysisDataMap[layerId];
    if (status?.state !== 'loaded' || !status.data) return null;
    const found = status.data.features.find(
      (f) => String((f.properties as Record<string, unknown>)?._id ?? f.id) === sourceId
    );
    if (!found) return null;
    if (found.geometry.type === 'Polygon' || found.geometry.type === 'MultiPolygon') {
      return found as Feature<Polygon | MultiPolygon>;
    }
    return null;
  }, [filter.areaId, analysisDataMap]);

  // Run deterministic F05 spatial query over full validated analysis geometry (never depends on viewport!)
  const { queryStatus, queryError, queryResult, filterHighlightFc } = useMemo(() => {
    if (!filter.layerId) {
      return {
        queryStatus: 'idle' as const,
        queryError: undefined,
        queryResult: null as SpatialQueryResult | null,
        filterHighlightFc: null as FeatureCollection | null
      };
    }

    const layerDef = layerById.get(filter.layerId);
    if (!layerDef) {
      return {
        queryStatus: 'error' as const,
        queryError: 'Layer analisis tidak ditemukan pada katalog.',
        queryResult: null,
        filterHighlightFc: null
      };
    }

    const layerStatus = analysisDataMap[filter.layerId];
    const areaLayerId = filter.areaId
      ? filter.areaId.startsWith('kec:')
        ? 'batas-kecamatan'
        : 'wilayah-perencanaan'
      : null;
    const areaStatus = areaLayerId ? analysisDataMap[areaLayerId] : null;

    if (layerStatus?.state === 'error') {
      return {
        queryStatus: 'error' as const,
        queryError: layerStatus.error,
        queryResult: null,
        filterHighlightFc: null
      };
    }
    if (areaStatus?.state === 'error') {
      return {
        queryStatus: 'error' as const,
        queryError: areaStatus.error,
        queryResult: null,
        filterHighlightFc: null
      };
    }
    if (
      !layerStatus ||
      layerStatus.state !== 'loaded' ||
      !layerStatus.data ||
      (areaLayerId && (!areaStatus || areaStatus.state !== 'loaded'))
    ) {
      return {
        queryStatus: 'loading' as const,
        queryError: undefined,
        queryResult: null,
        filterHighlightFc: null
      };
    }

    const result = runSpatialQuery({
      version: catalog.version,
      layer: layerDef,
      features: layerStatus.data,
      areaId: filter.areaId,
      areaName: selectedAreaRecord?.name ?? filter.areaId,
      areaFeature,
      fields: filter.fields
    });

    const idSet = new Set(result.matchedIds);
    const matchedFeatures = layerStatus.data.features.filter((f) =>
      idSet.has(String((f.properties as Record<string, unknown>)?._id ?? f.id))
    );

    return {
      queryStatus: 'ready' as const,
      queryError: undefined,
      queryResult: result,
      filterHighlightFc: {
        type: 'FeatureCollection' as const,
        features: matchedFeatures
      }
    };
  }, [
    filter,
    layerById,
    analysisDataMap,
    catalog.version,
    selectedAreaRecord,
    areaFeature
  ]);

  // Resolve currently selected GeoJSON feature & PickedFeatureCandidate
  const selectedFeature: Feature | null = useMemo(() => {
    if (!selection) return null;
    const fromAnalysis = analysisDataMap[selection.layerId]?.data;
    const fromDisplay = displayDataMap[selection.layerId]?.data;
    const fc = fromDisplay || fromAnalysis;
    if (!fc) return null;
    return (
      fc.features.find(
        (f) => String((f.properties as Record<string, unknown>)?._id ?? f.id) === selection.featureId
      ) ?? null
    );
  }, [selection, displayDataMap, analysisDataMap]);

  const selectedCandidate: PickedFeatureCandidate | null = useMemo(() => {
    if (!selection) return null;
    const def = layerById.get(selection.layerId);
    if (!def) return null;
    if (selectedFeature) {
      return {
        layerId: selection.layerId,
        layerTitle: def.title,
        featureId: selection.featureId,
        properties: (selectedFeature.properties || {}) as Record<string, unknown>
      };
    }
    const existing = overlapCandidates.find(
      (c) => c.layerId === selection.layerId && c.featureId === selection.featureId
    );
    return existing ?? null;
  }, [selection, selectedFeature, layerById, overlapCandidates]);

  // Current serializable snapshot (F06 — never includes raw GPS)
  const currentSnapshot: MapViewSnapshot = useMemo(
    () => ({
      schemaVersion: 1,
      version: catalog.version,
      themeId: activeThemeId,
      basemap,
      camera,
      layers: layersState,
      filter,
      selection
    }),
    [catalog.version, activeThemeId, basemap, camera, layersState, filter, selection]
  );

  // Sync URL hash quietly when view state changes (GitHub Pages subpath safe!)
  useEffect(() => {
    const qs = serializeMapState(currentSnapshot);
    const nextHash = `#/peta?${qs}`;
    if (window.location.hash !== nextHash) {
      const basePath = window.location.pathname.replace(/\/peta\/?$/i, '/') || '/';
      window.history.replaceState(null, '', `${basePath}${nextHash}`);
    }
  }, [currentSnapshot]);

  // Dynamic map padding so results are never hidden behind side panel or mobile bottom sheet (F02/F07)
  const getPadding = useCallback(() => {
    const isMobile = window.innerWidth <= 900;
    if (isMobile) {
      return {
        top: 64,
        right: 56,
        bottom: sheetExpanded ? Math.round(window.innerHeight * 0.45) : 76,
        left: 20
      };
    }
    return { top: 48, right: 64, bottom: 48, left: 48 };
  }, [sheetExpanded]);

  // Handlers
  const handleToggleLayer = useCallback((layerId: string) => {
    setActiveThemeId(null);
    setLayersState((prev) =>
      prev.map((l) => (l.id === layerId ? { ...l, visible: !l.visible } : l))
    );
    setSelection((prev) => (prev?.layerId === layerId ? null : prev));
  }, []);

  const handleChangeOpacity = useCallback((layerId: string, opacity: number) => {
    setLayersState((prev) =>
      prev.map((l) => (l.id === layerId ? { ...l, opacity } : l))
    );
  }, []);

  const handleMoveLayer = useCallback((layerId: string, direction: 'up' | 'down') => {
    setActiveThemeId(null);
    setLayersState((prev) => {
      const visibleIds = prev.filter((l) => l.visible).map((l) => l.id);
      const pos = visibleIds.indexOf(layerId);
      if (pos === -1) return prev;
      const swapPos = direction === 'up' ? pos - 1 : pos + 1;
      if (swapPos < 0 || swapPos >= visibleIds.length) return prev;
      const otherId = visibleIds[swapPos];

      const idxA = prev.findIndex((l) => l.id === layerId);
      const idxB = prev.findIndex((l) => l.id === otherId);
      const copy = [...prev];
      [copy[idxA], copy[idxB]] = [copy[idxB], copy[idxA]];
      return copy;
    });
  }, []);

  const handleApplyTheme = useCallback(
    (themeId: string) => {
      const snap = buildThemeSnapshot(catalog, themeId);
      setActiveThemeId(snap.themeId);
      setLayersState(snap.layers);
      const theme = catalog.themes.find((t) => t.id === themeId);
      if (theme?.extent) {
        mapRef.current?.fitBounds(theme.extent, 14);
      }
    },
    [catalog]
  );

  const handlePickFeatures = useCallback(
    (candidates: PickedFeatureCandidate[], notices: string[]) => {
      setNonIdentifiableNotices(notices);
      if (candidates.length > 0) {
        setOverlapCandidates(candidates);
        setSelection({
          layerId: candidates[0].layerId,
          featureId: candidates[0].featureId
        });
        setActiveTab('detail');
        setSheetExpanded(true);
      } else if (notices.length > 0) {
        setActiveTab('detail');
        setSheetExpanded(true);
      }
    },
    []
  );

  const handleSelectSearchObject = useCallback(
    (item: ObjectSearchResult) => {
      lastFocusBeforeDetailRef.current = document.activeElement as HTMLElement | null;
      setAddressMarker(null);
      // Ensure layer is visible so user sees highlighted object
      setLayersState((prev) =>
        prev.map((l) => (l.id === item.layerId ? { ...l, visible: true } : l))
      );
      setOverlapCandidates([]);
      setNonIdentifiableNotices([]);
      setSelection({ layerId: item.layerId, featureId: item.id });
      setActiveTab('detail');
      setSheetExpanded(true);

      const isPoint =
        Math.abs(item.bbox[2] - item.bbox[0]) < 0.0002 &&
        Math.abs(item.bbox[3] - item.bbox[1]) < 0.0002;
      if (isPoint) {
        mapRef.current?.flyTo(item.center, 15);
      } else {
        mapRef.current?.fitBounds(item.bbox, 15);
      }
    },
    []
  );

  const handleUseAsArea = useCallback(
    (areaId: string, bbox?: [number, number, number, number]) => {
      setFilter((prev) => ({ ...prev, areaId }));
      setActiveTab('filter');
      setSheetExpanded(true);
      if (bbox) {
        mapRef.current?.fitBounds(bbox, 13.5);
      } else {
        const rec = areas.find((a) => a.id === areaId);
        if (rec?.bbox) mapRef.current?.fitBounds(rec.bbox, 13.5);
      }
    },
    [areas]
  );

  const handleSelectAddress = useCallback((addr: AddressSearchResult) => {
    setAddressMarker({ lng: addr.center[0], lat: addr.center[1], name: addr.name });
    mapRef.current?.flyTo(addr.center, 15.5);
  }, []);

  const handleSelectMatchedFilterItem = useCallback(
    (item: MatchedFeatureItem) => {
      if (!filter.layerId) return;
      setLayersState((prev) =>
        prev.map((l) => (l.id === filter.layerId ? { ...l, visible: true } : l))
      );
      setOverlapCandidates([]);
      setNonIdentifiableNotices([]);
      setSelection({ layerId: filter.layerId, featureId: item.id });
      setActiveTab('detail');
      setSheetExpanded(true);
      const isPoint =
        Math.abs(item.bbox[2] - item.bbox[0]) < 0.0002 &&
        Math.abs(item.bbox[3] - item.bbox[1]) < 0.0002;
      if (isPoint) {
        mapRef.current?.flyTo(item.center, 15);
      } else {
        mapRef.current?.fitBounds(item.bbox, 15);
      }
    },
    [filter.layerId]
  );

  const handleCenterOnSelected = useCallback(() => {
    if (!selectedFeature) return;
    const b = turfBbox(selectedFeature) as [number, number, number, number];
    const isPoint = Math.abs(b[2] - b[0]) < 0.0002 && Math.abs(b[3] - b[1]) < 0.0002;
    if (isPoint) {
      mapRef.current?.flyTo([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], 15);
    } else {
      mapRef.current?.fitBounds(b, 15);
    }
  }, [selectedFeature]);

  // F02: "Lokasi saya" — requested ONLY on user click, handles granted/denied/timeout/out-of-bounds
  const handleLocateMe = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGeoNotice({
        kind: 'warn',
        message: 'Perangkat atau browser ini tidak mendukung geolokasi. Gunakan kotak pencarian di atas.'
      });
      return;
    }

    setGeoLocating(true);
    setGeoNotice(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoLocating(false);
        const lng = pos.coords.longitude;
        const lat = pos.coords.latitude;
        const acc = Math.round(pos.coords.accuracy || 50);
        setUserLocation({ lng, lat, accuracyMeters: acc });

        const inside = isPointInsideBbox(lng, lat, catalog.projectExtent);
        if (inside) {
          mapRef.current?.flyTo([lng, lat], 14.5);
          setGeoNotice({
            kind: 'info',
            message: `Lokasi Anda ditemukan (perkiraan akurasi ±${acc} m).`
          });
        } else {
          mapRef.current?.flyTo([lng, lat], 12);
          setGeoNotice({
            kind: 'warn',
            outOfBounds: true,
            message: `Posisi Anda berada di luar cakupan wilayah layanan ${catalog.site.regionShort} (akurasi ±${acc} m).`
          });
        }
      },
      (err) => {
        setGeoLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoNotice({
            kind: 'warn',
            message:
              'Izin lokasi ditolak. Anda tetap dapat menemukan lokasi lewat kotak pencarian di atas.'
          });
        } else if (err.code === err.TIMEOUT) {
          setGeoNotice({
            kind: 'warn',
            message:
              'Permintaan lokasi kedaluwarsa. Coba lagi di tempat terbuka atau gunakan kotak pencarian.'
          });
        } else {
          setGeoNotice({
            kind: 'warn',
            message: 'Posisi belum dapat ditentukan saat ini. Gunakan kotak pencarian di atas.'
          });
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  }, [catalog.projectExtent, catalog.site.regionShort]);

  const handleZoomProjectExtent = useCallback(() => {
    mapRef.current?.fitBounds(catalog.projectExtent, 12);
  }, [catalog.projectExtent]);

  const selectedTitleForShare = useMemo(() => {
    if (!selectedCandidate) return null;
    const def = layerById.get(selectedCandidate.layerId);
    if (!def) return selectedCandidate.featureId;
    if (def.nameField && selectedCandidate.properties[def.nameField]) {
      return String(selectedCandidate.properties[def.nameField]);
    }
    return `${def.title} #${selectedCandidate.featureId}`;
  }, [selectedCandidate, layerById]);

  const sheetTitle =
    activeTab === 'layers'
      ? `Layer & Legenda (${layersState.filter((l) => l.visible).length} aktif)`
      : activeTab === 'detail'
        ? selectedCandidate
          ? `Detail: ${selectedTitleForShare}`
          : 'Detail objek'
        : queryResult
          ? `Filter (${queryResult.totalCount} hasil)`
          : 'Filter & Ringkasan';

  return (
    <div className="map-workspace" data-theme={colorTheme}>
      {/* Top Bar */}
      <header className="map-topbar">
        <a
          href="#/"
          className="topbar-brand"
          aria-label="Kembali ke beranda Atlas Pesisir Malang"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            onNavigate('#/');
          }}
        >
          <span className="topbar-brand-icon" aria-hidden="true">
            <IconArrowLeft size={16} />
          </span>
          <span className="topbar-brand-text">{catalog.site.title}</span>
        </a>

        <SearchBar
          searchItems={searchItems}
          indexStatus={searchIndexStatus}
          indexError={searchIndexError}
          onRetryIndex={() => setSearchIndexRetry((n) => n + 1)}
          addressCoverage={catalog.site.addressCoverage}
          geocoderViewbox={catalog.site.geocoderViewbox}
          onSelectObject={handleSelectSearchObject}
          onUseAsArea={handleUseAsArea}
          onSelectAddress={handleSelectAddress}
        />

        <div className="topbar-controls">
          <button
            type="button"
            className="btn btn-secondary btn-sm topbar-layers-btn"
            onClick={() => {
              setActiveTab('layers');
              setSheetExpanded((v) => !v);
            }}
          >
            <IconLayers size={15} />
            <span>Layer &amp; legenda</span>
          </button>
          <button
            type="button"
            className="map-theme-toggle-btn"
            aria-label={colorTheme === 'dark' ? 'Beralih ke mode terang' : 'Beralih ke mode gelap'}
            title={colorTheme === 'dark' ? 'Mode terang' : 'Mode gelap'}
            onClick={onToggleColorTheme}
          >
            <IconContrast size={17} />
          </button>
          <button
            ref={shareTriggerRef}
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setShareOpen(true)}
          >
            <IconShare size={15} />
            <span>Bagikan</span>
          </button>
        </div>
      </header>

      <div className="map-body">
        {/* Side panel on desktop, collapsible bottom sheet on mobile (F07) */}
        <aside
          className={`side-panel ${sheetExpanded ? '' : 'sheet-collapsed'}`}
          aria-label="Panel kontrol peta"
        >
          <button
            type="button"
            className="mobile-sheet-toggle"
            aria-expanded={sheetExpanded}
            onClick={() => setSheetExpanded((v) => !v)}
          >
            <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', flex: 1 }}>
              <span className="sheet-grabber" aria-hidden="true" />
              <span>{sheetTitle}</span>
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.8rem', color: 'var(--accent)' }}>
              <span>{sheetExpanded ? 'Ringkas' : 'Buka'}</span>
              {sheetExpanded ? <IconChevronDown size={15} /> : <IconChevronUp size={15} />}
            </span>
          </button>

          <div className="panel-tabs-wrap">
            <div className="panel-tabs" role="tablist" aria-label="Menu panel peta">
              <button
                type="button"
                role="tab"
                className="panel-tab"
                aria-selected={activeTab === 'layers'}
                onClick={() => {
                  setActiveTab('layers');
                  setSheetExpanded(true);
                }}
              >
                <IconLayers size={15} />
                <span>Layer</span>
              </button>
              <button
                type="button"
                role="tab"
                className="panel-tab"
                aria-selected={activeTab === 'filter'}
                onClick={() => {
                  setActiveTab('filter');
                  setSheetExpanded(true);
                }}
              >
                <IconFilter size={15} />
                <span>Filter</span>
                {queryResult && <span className="tab-count">{queryResult.totalCount}</span>}
              </button>
              <button
                type="button"
                role="tab"
                className="panel-tab"
                aria-selected={activeTab === 'detail'}
                onClick={() => {
                  setActiveTab('detail');
                  setSheetExpanded(true);
                }}
              >
                <IconInfo size={15} />
                <span>Detail</span>
                {overlapCandidates.length > 1 && (
                  <span className="tab-count">{overlapCandidates.length}</span>
                )}
              </button>
            </div>
          </div>

          <div className="panel-scroll" role="tabpanel">
            {activeTab === 'layers' && (
              <LayerLegendPanel
                catalog={catalog}
                basemap={basemap}
                activeThemeId={activeThemeId}
                layersState={layersState}
                layerDataMap={displayDataMap}
                currentZoom={currentZoom}
                onChangeBasemap={setBasemap}
                onApplyTheme={handleApplyTheme}
                onToggleLayer={handleToggleLayer}
                onChangeOpacity={handleChangeOpacity}
                onMoveLayer={handleMoveLayer}
                onZoomToLayer={(layer) => mapRef.current?.fitBounds(layer.extent, 15)}
                onRetryLayer={(id) => loadDisplayLayer(id, true)}
              />
            )}

            {activeTab === 'filter' && (
              <FilterSummaryPanel
                catalog={catalog}
                areas={areas}
                filter={filter}
                queryStatus={queryStatus}
                queryError={queryError}
                result={queryResult}
                onChangeFilter={(next) => {
                  setFilter(next);
                  if (next.areaId && next.areaId !== filter.areaId) {
                    const rec = areas.find((a) => a.id === next.areaId);
                    if (rec?.bbox) mapRef.current?.fitBounds(rec.bbox, 13.5);
                  }
                }}
                onRetryQuery={() => {
                  if (filter.layerId) loadAnalysisLayer(filter.layerId, true);
                  if (filter.areaId) {
                    const lid = filter.areaId.startsWith('kec:')
                      ? 'batas-kecamatan'
                      : 'wilayah-perencanaan';
                    loadAnalysisLayer(lid, true);
                  }
                }}
                onSelectMatchedItem={handleSelectMatchedFilterItem}
              />
            )}

            {activeTab === 'detail' && (
              <DetailPanel
                catalog={catalog}
                selected={selectedCandidate}
                overlapCandidates={overlapCandidates}
                nonIdentifiableNotices={nonIdentifiableNotices}
                onSelectCandidate={(cand) =>
                  setSelection({ layerId: cand.layerId, featureId: cand.featureId })
                }
                onCenterOnSelected={handleCenterOnSelected}
                onUseSelectedAsArea={(areaId) => handleUseAsArea(areaId)}
                onClose={() => {
                  setSelection(null);
                  setOverlapCandidates([]);
                  setNonIdentifiableNotices([]);
                  lastFocusBeforeDetailRef.current?.focus?.();
                }}
              />
            )}
          </div>
        </aside>

        {/* Map Canvas Stage */}
        <main className="map-stage">
          {/* Status banners (missing version F06, removed layers, GPS status F02, address marker) */}
          <div className="map-floating-banner">
            {versionMissing && (
              <div className="banner banner-warn" role="alert">
                <span>
                  Versi data <strong>{requestedVersion}</strong> dari tautan sudah tidak tersedia.
                  Saat ini ditampilkan versi terkini (<strong>{activeVersion}</strong>).
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onNavigate(`#/peta?${serializeMapState(currentSnapshot)}`, true)}
                >
                  Gunakan versi terkini
                </button>
              </div>
            )}

            {removedLayerIds.length > 0 && (
              <div className="banner banner-info" role="status">
                <span>
                  Sebagian layer pada tautan sudah tidak ada pada versi ini:{' '}
                  <code>{removedLayerIds.join(', ')}</code>.
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setRemovedLayerIds([])}
                >
                  Tutup
                </button>
              </div>
            )}

            {geoNotice && (
              <div
                className={`banner ${
                  geoNotice.kind === 'error'
                    ? 'banner-error'
                    : geoNotice.kind === 'warn'
                      ? 'banner-warn'
                      : 'banner-info'
                }`}
                role="status"
              >
                <span>{geoNotice.message}</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  {geoNotice.outOfBounds && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        handleZoomProjectExtent();
                        setGeoNotice(null);
                      }}
                    >
                      Kembali ke wilayah layanan
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setGeoNotice(null)}
                  >
                    Tutup
                  </button>
                </div>
              </div>
            )}

            {addressMarker && (
              <div className="banner banner-info" role="status">
                <span>Alamat terpilih: {addressMarker.name}</span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setAddressMarker(null)}
                >
                  Hapus penanda
                </button>
              </div>
            )}
          </div>

          {/* F02 Orientation & Zoom Controls */}
          <div className="map-floating-controls" role="group" aria-label="Kontrol navigasi peta">
            <div className="map-control-group">
              <button
                type="button"
                className="map-control-btn"
                aria-label="Perbesar peta"
                title="Perbesar peta"
                onClick={() => mapRef.current?.zoomIn()}
              >
                <IconPlus size={18} />
              </button>
              <button
                type="button"
                className="map-control-btn"
                aria-label="Perkecil peta"
                title="Perkecil peta"
                onClick={() => mapRef.current?.zoomOut()}
              >
                <IconMinus size={18} />
              </button>
            </div>

            <div className="map-control-group">
              <button
                type="button"
                className="map-control-btn"
                aria-label="Seluruh wilayah layanan"
                title="Kembali ke seluruh wilayah layanan"
                onClick={handleZoomProjectExtent}
              >
                <IconExtent size={17} />
              </button>
              <button
                type="button"
                className={`map-control-btn ${userLocation ? 'active' : ''}`}
                aria-label="Lokasi saya"
                title="Tampilkan lokasi saya (GPS)"
                disabled={geoLocating}
                onClick={handleLocateMe}
              >
                <IconLocate size={18} />
              </button>
            </div>
          </div>

          <div className="map-status-pill" aria-hidden="true">
            Zoom {currentZoom.toFixed(1)} · {catalog.version} · WGS 84
          </div>

          <MapView
            ref={mapRef}
            catalog={catalog}
            basemap={basemap}
            colorTheme={colorTheme}
            initialCamera={initialRestored.snapshot.camera}
            layersState={layersState}
            layerDataMap={displayDataMap}
            areaFeature={areaFeature}
            filterHighlightFc={filterHighlightFc}
            selectedFeature={selectedFeature}
            addressMarker={addressMarker}
            userLocation={userLocation}
            getPadding={getPadding}
            onCameraChange={setCamera}
            onZoomChange={setCurrentZoom}
            onPickFeatures={handlePickFeatures}
          />
        </main>
      </div>

      {shareOpen && (
        <ShareModal
          catalog={catalog}
          snapshot={currentSnapshot}
          areaName={selectedAreaRecord?.name ?? null}
          selectedTitle={selectedTitleForShare}
          onClose={() => {
            setShareOpen(false);
            shareTriggerRef.current?.focus();
          }}
        />
      )}
    </div>
  );
};
