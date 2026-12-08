import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { GeoJSONSource, Map as MapLibreMap, MapMouseEvent, StyleSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

// Ensure MapLibre v6 worker URL resolves cleanly in both Vite dev and production builds
maplibregl.setWorkerUrl(workerUrl);
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import type { Catalog, LayerDataStatus, LayerDef } from '../catalog/types';
import { BASEMAPS, type BasemapId } from '../state/basemaps';
import type { CameraState, LayerVisualState } from '../state/schema';
import { buildThematicLayerSpecs, layerSourceId } from './layerSpecs';
import { registerCatalogSymbols } from './sprites';

export interface PickedFeatureCandidate {
  layerId: string;
  layerTitle: string;
  featureId: string;
  properties: Record<string, unknown>;
  bbox?: [number, number, number, number];
}

export interface MapCameraHandle {
  fitBounds: (bbox: [number, number, number, number], maxZoom?: number) => void;
  flyTo: (center: [number, number], zoom?: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  getCamera: () => CameraState | null;
}

export interface UserLocationMarker {
  lng: number;
  lat: number;
  accuracyMeters: number;
}

export interface AddressMarker {
  lng: number;
  lat: number;
  name: string;
}

interface MapViewProps {
  catalog: Catalog;
  basemap: BasemapId;
  colorTheme: 'dark' | 'light';
  initialCamera: CameraState | null;
  layersState: LayerVisualState[];
  layerDataMap: Record<string, LayerDataStatus>;
  areaFeature: Feature<Polygon | MultiPolygon> | null;
  filterHighlightFc: FeatureCollection | null;
  selectedFeature: Feature | null;
  addressMarker: AddressMarker | null;
  userLocation: UserLocationMarker | null;
  getPadding: () => { top: number; right: number; bottom: number; left: number };
  onCameraChange: (camera: CameraState) => void;
  onZoomChange: (zoom: number) => void;
  onPickFeatures: (candidates: PickedFeatureCandidate[], nonIdentifiableNotices: string[]) => void;
  onMapReady?: () => void;
}

const EMPTY_FC: FeatureCollection = { type: 'FeatureCollection', features: [] };

const OVERLAY_SOURCES = {
  area: 'overlay:area',
  filter: 'overlay:filter',
  selection: 'overlay:selection',
  address: 'overlay:address',
  gps: 'overlay:gps',
  gpsAccuracy: 'overlay:gps-accuracy'
} as const;

function createAccuracyCircle(lng: number, lat: number, radiusMeters: number, steps = 48): Feature<Polygon> {
  const coords: [number, number][] = [];
  const km = Math.max(radiusMeters, 10) / 1000;
  const latDeg = km / 110.574;
  const lngDeg = km / (111.32 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    coords.push([lng + lngDeg * Math.cos(theta), lat + latDeg * Math.sin(theta)]);
  }
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: [coords] }
  };
}

function buildBaseStyle(initialBasemap: BasemapId): StyleSpecification {
  const sources: StyleSpecification['sources'] = {};
  const layers: StyleSpecification['layers'] = [
    {
      id: 'bg-fill',
      type: 'background',
      paint: { 'background-color': '#e2edf3' }
    }
  ];

  for (const bm of BASEMAPS) {
    const srcId = `basemap-src:${bm.id}`;
    sources[srcId] = {
      type: 'raster',
      tiles: bm.tiles,
      tileSize: bm.tileSize,
      maxzoom: bm.maxzoom,
      attribution: bm.attribution
    };
    layers.push({
      id: `basemap:${bm.id}`,
      type: 'raster',
      source: srcId,
      layout: {
        visibility: bm.id === initialBasemap ? 'visible' : 'none'
      },
      ...(bm.rasterPaint ? { paint: bm.rasterPaint } : {})
    });
  }

  return {
    version: 8,
    glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
    sources,
    layers
  };
}

export const MapView = React.forwardRef<MapCameraHandle, MapViewProps>(function MapView(
  {
    catalog,
    basemap,
    colorTheme,
    initialCamera,
    layersState,
    layerDataMap,
    areaFeature,
    filterHighlightFc,
    selectedFeature,
    addressMarker,
    userLocation,
    getPadding,
    onCameraChange,
    onZoomChange,
    onPickFeatures,
    onMapReady
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const loadedImagesRef = useRef<Set<string>>(new Set());
  const interactiveLayerIdsRef = useRef<string[]>([]);
  const mountedThematicLayerIdsRef = useRef<string[]>([]);
  const [styleReady, setStyleReady] = useState(false);

  const onCameraChangeRef = useRef(onCameraChange);
  const onZoomChangeRef = useRef(onZoomChange);
  const onPickFeaturesRef = useRef(onPickFeatures);
  const getPaddingRef = useRef(getPadding);
  const catalogRef = useRef(catalog);

  onCameraChangeRef.current = onCameraChange;
  onZoomChangeRef.current = onZoomChange;
  onPickFeaturesRef.current = onPickFeatures;
  getPaddingRef.current = getPadding;
  catalogRef.current = catalog;

  useImperativeHandle(ref, () => ({
    fitBounds(bbox, maxZoom = 16) {
      const map = mapRef.current;
      if (!map) return;
      map.fitBounds(
        [
          [bbox[0], bbox[1]],
          [bbox[2], bbox[3]]
        ],
        { padding: getPaddingRef.current(), maxZoom, duration: 450 }
      );
    },
    flyTo(center, zoom = 14) {
      const map = mapRef.current;
      if (!map) return;
      map.flyTo({
        center,
        zoom,
        padding: getPaddingRef.current(),
        duration: 450
      });
    },
    zoomIn() {
      mapRef.current?.zoomIn({ duration: 200 });
    },
    zoomOut() {
      mapRef.current?.zoomOut({ duration: 200 });
    },
    getCamera() {
      const map = mapRef.current;
      if (!map) return null;
      const c = map.getCenter();
      return { lng: c.lng, lat: c.lat, zoom: map.getZoom() };
    }
  }));

  // Initialize MapLibre instance once
  useEffect(() => {
    if (!containerRef.current) return;
    const [minX, minY, maxX, maxY] = catalog.projectExtent;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildBaseStyle(basemap),
      center: initialCamera
        ? [initialCamera.lng, initialCamera.lat]
        : [(minX + maxX) / 2, (minY + maxY) / 2],
      zoom: initialCamera ? initialCamera.zoom : 10.6,
      attributionControl: { compact: true }
    });

    map.addControl(new maplibregl.ScaleControl({ maxWidth: 120, unit: 'metric' }), 'bottom-left');
    mapRef.current = map;

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            map.resize();
          })
        : null;
    resizeObserver?.observe(containerRef.current);

    map.on('load', async () => {
      // Register symbol images before adding thematic layers
      loadedImagesRef.current = await registerCatalogSymbols(map, catalogRef.current);

      // Mount overlay sources & layers (always above thematic layers)
      for (const srcId of Object.values(OVERLAY_SOURCES)) {
        if (!map.getSource(srcId)) {
          map.addSource(srcId, { type: 'geojson', data: EMPTY_FC });
        }
      }

      map.addLayer({
        id: 'overlay-area-fill',
        type: 'fill',
        source: OVERLAY_SOURCES.area,
        paint: { 'fill-color': '#0284C7', 'fill-opacity': 0.1 }
      });
      map.addLayer({
        id: 'overlay-area-line',
        type: 'line',
        source: OVERLAY_SOURCES.area,
        paint: { 'line-color': '#0369A1', 'line-width': 3, 'line-dasharray': [5, 3] }
      });

      // F05 Filter match highlights
      map.addLayer({
        id: 'overlay-filter-fill',
        type: 'fill',
        source: OVERLAY_SOURCES.filter,
        filter: ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
        paint: { 'fill-color': '#F59E0B', 'fill-opacity': 0.28 }
      });
      map.addLayer({
        id: 'overlay-filter-line',
        type: 'line',
        source: OVERLAY_SOURCES.filter,
        paint: { 'line-color': '#D97706', 'line-width': 3.5 }
      });
      map.addLayer({
        id: 'overlay-filter-point',
        type: 'circle',
        source: OVERLAY_SOURCES.filter,
        filter: ['in', ['geometry-type'], ['literal', ['Point', 'MultiPoint']]],
        paint: {
          'circle-radius': 11,
          'circle-color': '#F59E0B',
          'circle-opacity': 0.35,
          'circle-stroke-color': '#B45309',
          'circle-stroke-width': 2.5
        }
      });

      // F04 Selected feature highlight
      map.addLayer({
        id: 'overlay-sel-fill',
        type: 'fill',
        source: OVERLAY_SOURCES.selection,
        filter: ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
        paint: { 'fill-color': '#0284C7', 'fill-opacity': 0.25 }
      });
      map.addLayer({
        id: 'overlay-sel-line',
        type: 'line',
        source: OVERLAY_SOURCES.selection,
        paint: { 'line-color': '#0284C7', 'line-width': 4.5 }
      });
      map.addLayer({
        id: 'overlay-sel-point',
        type: 'circle',
        source: OVERLAY_SOURCES.selection,
        filter: ['in', ['geometry-type'], ['literal', ['Point', 'MultiPoint']]],
        paint: {
          'circle-radius': 14,
          'circle-color': '#0284C7',
          'circle-opacity': 0.25,
          'circle-stroke-color': '#0369A1',
          'circle-stroke-width': 3
        }
      });

      // F01 Geocoder address pin
      map.addLayer({
        id: 'overlay-address-point',
        type: 'circle',
        source: OVERLAY_SOURCES.address,
        paint: {
          'circle-radius': 8,
          'circle-color': '#DC2626',
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 2.5
        }
      });

      // F02 User GPS accuracy circle + dot
      map.addLayer({
        id: 'overlay-gps-acc-fill',
        type: 'fill',
        source: OVERLAY_SOURCES.gpsAccuracy,
        paint: { 'fill-color': '#2563EB', 'fill-opacity': 0.16 }
      });
      map.addLayer({
        id: 'overlay-gps-acc-line',
        type: 'line',
        source: OVERLAY_SOURCES.gpsAccuracy,
        paint: { 'line-color': '#2563EB', 'line-width': 1.5 }
      });
      map.addLayer({
        id: 'overlay-gps-dot',
        type: 'circle',
        source: OVERLAY_SOURCES.gps,
        paint: {
          'circle-radius': 7,
          'circle-color': '#2563EB',
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 2.5
        }
      });

      if (!initialCamera) {
        map.fitBounds(
          [
            [minX, minY],
            [maxX, maxY]
          ],
          { padding: getPaddingRef.current(), duration: 0 }
        );
      }

      onZoomChangeRef.current(map.getZoom());
      setStyleReady(true);
      onMapReady?.();
    });

    map.on('moveend', () => {
      const c = map.getCenter();
      const z = map.getZoom();
      onZoomChangeRef.current(z);
      onCameraChangeRef.current({ lng: c.lng, lat: c.lat, zoom: z });
    });

    map.on('zoom', () => {
      onZoomChangeRef.current(map.getZoom());
    });

    // Click / tap identify with 10px touch tolerance for overlap picking (F04)
    map.on('click', (ev: MapMouseEvent) => {
      const activeInteractive = interactiveLayerIdsRef.current.filter((id) => Boolean(map.getLayer(id)));
      if (activeInteractive.length === 0) return;

      const tol = 10;
      const bbox: [[number, number], [number, number]] = [
        [ev.point.x - tol, ev.point.y - tol],
        [ev.point.x + tol, ev.point.y + tol]
      ];
      const queried = map.queryRenderedFeatures(bbox, { layers: activeInteractive });
      const layerMap = new Map<string, LayerDef>(catalogRef.current.layers.map((l) => [l.id, l]));
      const seen = new Set<string>();
      const candidates: PickedFeatureCandidate[] = [];
      const nonIdentifiableNotices: string[] = [];
      const noticedLayers = new Set<string>();

      for (const feat of queried) {
        const props = (feat.properties || {}) as Record<string, unknown>;
        const lid = String(props._layerId || feat.layer.id.split('__')[0]);
        const layerDef = layerMap.get(lid);
        if (!layerDef) continue;

        if (!layerDef.capabilities.identifiable) {
          if (!noticedLayers.has(lid)) {
            noticedLayers.add(lid);
            nonIdentifiableNotices.push(
              `${layerDef.title}: ${layerDef.capabilities.identifyReason || 'Identifikasi objek tidak tersedia untuk layer ini.'}`
            );
          }
          continue;
        }

        const fid = String(props._id ?? feat.id ?? '');
        if (!fid) continue;
        const key = `${lid}~${fid}`;
        if (seen.has(key)) continue;
        seen.add(key);

        candidates.push({
          layerId: lid,
          layerTitle: layerDef.title,
          featureId: fid,
          properties: props
        });
      }

      if (candidates.length > 0 || nonIdentifiableNotices.length > 0) {
        onPickFeaturesRef.current(candidates, nonIdentifiableNotices);
      }
    });

    map.on('mousemove', (ev: MapMouseEvent) => {
      const activeInteractive = interactiveLayerIdsRef.current.filter((id) => Boolean(map.getLayer(id)));
      if (activeInteractive.length === 0) {
        map.getCanvas().style.cursor = '';
        return;
      }
      const hits = map.queryRenderedFeatures(ev.point, { layers: activeInteractive });
      map.getCanvas().style.cursor = hits.length > 0 ? 'pointer' : '';
    });

    return () => {
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch basemap & adapt neutral basemap tone for dark/light mode WITHOUT resetting thematic layers (F03)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady) return;
    for (const bm of BASEMAPS) {
      const id = `basemap:${bm.id}`;
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', bm.id === basemap ? 'visible' : 'none');
      }
    }
    if (map.getLayer('bg-fill')) {
      map.setPaintProperty('bg-fill', 'background-color', colorTheme === 'dark' ? '#0b1c28' : '#e2edf3');
    }
    if (map.getLayer('basemap:netral')) {
      if (colorTheme === 'dark') {
        map.setPaintProperty('basemap:netral', 'raster-saturation', -0.92);
        map.setPaintProperty('basemap:netral', 'raster-brightness-min', 0.04);
        map.setPaintProperty('basemap:netral', 'raster-brightness-max', 0.34);
        map.setPaintProperty('basemap:netral', 'raster-contrast', 0.14);
        map.setPaintProperty('basemap:netral', 'raster-opacity', 0.96);
      } else {
        map.setPaintProperty('basemap:netral', 'raster-saturation', -0.92);
        map.setPaintProperty('basemap:netral', 'raster-brightness-min', 0.28);
        map.setPaintProperty('basemap:netral', 'raster-brightness-max', 1);
        map.setPaintProperty('basemap:netral', 'raster-contrast', -0.18);
        map.setPaintProperty('basemap:netral', 'raster-opacity', 0.92);
      }
    }
  }, [basemap, colorTheme, styleReady]);

  // Sync thematic sources, layer ordering, visibility, and opacity (F03)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady) return;

    const layerById = new Map<string, LayerDef>(catalog.layers.map((l) => [l.id, l]));

    // 1. Ensure all loaded GeoJSON sources exist BEFORE layers are added
    for (const lv of layersState) {
      const status = layerDataMap[lv.id];
      const srcId = layerSourceId(lv.id);
      if (status?.state === 'loaded' && status.data) {
        const existing = map.getSource(srcId) as GeoJSONSource | undefined;
        if (!existing) {
          map.addSource(srcId, { type: 'geojson', data: status.data });
        } else {
          // Data is immutable per release version; no need to re-upload every render
        }
      }
    }

    // 2. Rebuild thematic layer stack cleanly in exact bottom-to-top order (layersState[0] is top!)
    for (const oldId of mountedThematicLayerIdsRef.current) {
      if (map.getLayer(oldId)) {
        map.removeLayer(oldId);
      }
    }
    mountedThematicLayerIdsRef.current = [];
    interactiveLayerIdsRef.current = [];

    // Bottom-to-top order: reverse of layersState so index 0 renders ON TOP of all others
    const orderedBottomToTop = [...layersState].reverse();
    const beforeOverlayId = 'overlay-area-fill';

    for (const lv of orderedBottomToTop) {
      const def = layerById.get(lv.id);
      if (!def) continue;
      const srcId = layerSourceId(lv.id);
      if (!map.getSource(srcId)) continue;

      const bundle = buildThematicLayerSpecs(def, lv.visible, lv.opacity, loadedImagesRef.current);
      for (const spec of bundle.specs) {
        map.addLayer(spec, beforeOverlayId);
        mountedThematicLayerIdsRef.current.push(spec.id);
      }
      if (lv.visible) {
        interactiveLayerIdsRef.current.push(...bundle.interactiveIds);
      }
    }
  }, [catalog, layersState, layerDataMap, styleReady]);

  // Sync overlays (area, filter highlight, selection highlight, address pin, user GPS)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady) return;

    const areaSrc = map.getSource(OVERLAY_SOURCES.area) as GeoJSONSource | undefined;
    areaSrc?.setData(
      areaFeature ? { type: 'FeatureCollection', features: [areaFeature] } : EMPTY_FC
    );

    const filterSrc = map.getSource(OVERLAY_SOURCES.filter) as GeoJSONSource | undefined;
    filterSrc?.setData(filterHighlightFc ?? EMPTY_FC);

    const selSrc = map.getSource(OVERLAY_SOURCES.selection) as GeoJSONSource | undefined;
    selSrc?.setData(
      selectedFeature ? { type: 'FeatureCollection', features: [selectedFeature] } : EMPTY_FC
    );

    const addrSrc = map.getSource(OVERLAY_SOURCES.address) as GeoJSONSource | undefined;
    addrSrc?.setData(
      addressMarker
        ? {
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                properties: { name: addressMarker.name },
                geometry: { type: 'Point', coordinates: [addressMarker.lng, addressMarker.lat] }
              }
            ]
          }
        : EMPTY_FC
    );

    const gpsSrc = map.getSource(OVERLAY_SOURCES.gps) as GeoJSONSource | undefined;
    const gpsAccSrc = map.getSource(OVERLAY_SOURCES.gpsAccuracy) as GeoJSONSource | undefined;
    if (userLocation) {
      gpsSrc?.setData({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {},
            geometry: { type: 'Point', coordinates: [userLocation.lng, userLocation.lat] }
          }
        ]
      });
      gpsAccSrc?.setData({
        type: 'FeatureCollection',
        features: [createAccuracyCircle(userLocation.lng, userLocation.lat, userLocation.accuracyMeters)]
      });
    } else {
      gpsSrc?.setData(EMPTY_FC);
      gpsAccSrc?.setData(EMPTY_FC);
    }
  }, [areaFeature, filterHighlightFc, selectedFeature, addressMarker, userLocation, styleReady]);

  return (
    <div
      ref={containerRef}
      className="map-canvas"
      role="region"
      aria-label="Kanvas peta interaktif Atlas Pesisir Malang"
    />
  );
});
