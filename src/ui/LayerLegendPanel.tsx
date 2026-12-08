import React, { useMemo, useState } from 'react';
import type { Catalog, LayerDataStatus, LayerDef } from '../catalog/types';
import { BASEMAPS, type BasemapId } from '../state/basemaps';
import type { LayerVisualState } from '../state/schema';
import { IconChevronDown, IconChevronUp } from './Icons';
import { SymbolSwatch } from './SymbolSwatch';

interface LayerLegendPanelProps {
  catalog: Catalog;
  basemap: BasemapId;
  activeThemeId: string | null;
  layersState: LayerVisualState[];
  layerDataMap: Record<string, LayerDataStatus>;
  currentZoom: number;
  onChangeBasemap: (id: BasemapId) => void;
  onApplyTheme: (themeId: string) => void;
  onToggleLayer: (layerId: string) => void;
  onChangeOpacity: (layerId: string, opacity: number) => void;
  onMoveLayer: (layerId: string, direction: 'up' | 'down') => void;
  onZoomToLayer: (layer: LayerDef) => void;
  onRetryLayer: (layerId: string) => void;
}

export const LayerLegendPanel: React.FC<LayerLegendPanelProps> = ({
  catalog,
  basemap,
  activeThemeId,
  layersState,
  layerDataMap,
  currentZoom,
  onChangeBasemap,
  onApplyTheme,
  onToggleLayer,
  onChangeOpacity,
  onMoveLayer,
  onZoomToLayer,
  onRetryLayer
}) => {
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [showOrderView, setShowOrderView] = useState(false);

  const layerById = useMemo(
    () => new Map<string, LayerDef>(catalog.layers.map((l) => [l.id, l])),
    [catalog.layers]
  );
  const stateById = useMemo(
    () => new Map<string, LayerVisualState>(layersState.map((l) => [l.id, l])),
    [layersState]
  );

  const activeLayersOrdered = useMemo(
    () => layersState.filter((l) => l.visible),
    [layersState]
  );

  const activeBasemapDef = BASEMAPS.find((b) => b.id === basemap) ?? BASEMAPS[0];

  const renderLayerCard = (layer: LayerDef, orderIndex?: number, totalOrdered?: number) => {
    const lv = stateById.get(layer.id);
    if (!lv) return null;
    const status = layerDataMap[layer.id];
    const belowMinZoom =
      lv.visible && layer.minzoom !== null && currentZoom < layer.minzoom;
    const aboveMaxZoom =
      lv.visible && layer.maxzoom !== null && currentZoom > layer.maxzoom;

    return (
      <div key={layer.id} className={`layer-row ${lv.visible ? 'layer-row-active' : ''}`}>
        <div className="layer-row-top">
          <input
            id={`layer-chk-${layer.id}`}
            type="checkbox"
            className="layer-checkbox"
            checked={lv.visible}
            onChange={() => onToggleLayer(layer.id)}
          />
          <div className="layer-title-wrap">
            <label htmlFor={`layer-chk-${layer.id}`} className="layer-title">
              {layer.title}
            </label>
            <div className="layer-submeta">
              {layer.featureCount.toLocaleString('id-ID')} fitur · {layer.metadata.source}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              {status?.state === 'loading' && (
                <span className="badge-pill badge-muted">Memuat layer…</span>
              )}
              {belowMinZoom && (
                <span className="badge-pill badge-warn">
                  Terlihat mulai zoom {layer.minzoom} (saat ini {currentZoom.toFixed(1)})
                </span>
              )}
              {aboveMaxZoom && (
                <span className="badge-pill badge-warn">
                  Terlihat hingga zoom {layer.maxzoom}
                </span>
              )}
              {!layer.capabilities.identifiable && (
                <span className="badge-pill badge-muted">
                  Detail nonaktif: {layer.capabilities.identifyReason}
                </span>
              )}
            </div>
          </div>

          <div className="layer-actions-mini">
            {orderIndex !== undefined && totalOrdered !== undefined && (
              <>
                <button
                  type="button"
                  className="mini-btn"
                  aria-label={`Naikkan urutan ${layer.title}`}
                  title="Naikkan urutan tampilan"
                  disabled={orderIndex === 0}
                  onClick={() => onMoveLayer(layer.id, 'up')}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="mini-btn"
                  aria-label={`Turunkan urutan ${layer.title}`}
                  title="Turunkan urutan tampilan"
                  disabled={orderIndex === totalOrdered - 1}
                  onClick={() => onMoveLayer(layer.id, 'down')}
                >
                  ↓
                </button>
              </>
            )}
            <button
              type="button"
              className="mini-btn"
              title="Zoom ke cakupan layer ini"
              onClick={() => onZoomToLayer(layer)}
            >
              Ke layer
            </button>
          </div>
        </div>

        {status?.state === 'error' && (
          <div className="banner banner-error" style={{ marginLeft: 30 }}>
            <span>Layer gagal dimuat: {status.error || 'gangguan jaringan'}</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onRetryLayer(layer.id)}
            >
              Coba lagi
            </button>
          </div>
        )}

        {lv.visible && (
          <>
            <div className="opacity-row">
              <label htmlFor={`opacity-${layer.id}`}>Transparansi</label>
              <input
                id={`opacity-${layer.id}`}
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(lv.opacity * 100)}
                onChange={(e) => onChangeOpacity(layer.id, Number(e.target.value) / 100)}
              />
              <span style={{ minWidth: 36, textAlign: 'right' }}>
                {Math.round(lv.opacity * 100)}%
              </span>
            </div>

            <div className="legend-list" aria-label={`Legenda ${layer.title}`}>
              {layer.classes.map((cls) => (
                <div key={cls.value} className="legend-row">
                  <SymbolSwatch
                    symbol={cls.symbol}
                    geometry={layer.geometry}
                    version={catalog.version}
                    size={18}
                  />
                  <span>{cls.label}</span>
                </div>
              ))}
              {layer.nullClassCount > 0 && (
                <div className="legend-row">
                  <SymbolSwatch geometry={layer.geometry} version={catalog.version} size={18} />
                  <span>Tanpa data ({layer.nullClassCount})</span>
                </div>
              )}
              <div style={{ fontSize: '0.73rem', color: 'var(--ink-muted)', marginTop: 2 }}>
                Tanggal data:{' '}
                {layer.metadata.dataDate ? layer.metadata.dataDate : 'Tanggal belum tersedia'} ·
                Izin: {layer.metadata.license}
              </div>
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Theme quick selector */}
      <div className="card-box">
        <div className="form-field">
          <label htmlFor="theme-quick-select">Pilih preset tema peta</label>
          <select
            id="theme-quick-select"
            className="select-input"
            value={activeThemeId ?? ''}
            onChange={(e) => {
              if (e.target.value) onApplyTheme(e.target.value);
            }}
          >
            <option value="">— Tampilan kustom / batas wilayah —</option>
            {catalog.themes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.group}: {t.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Basemap selector (F03) */}
      <div className="card-box">
        <h3 className="card-box-title">Peta dasar (Basemap)</h3>
        <div className="basemap-grid" role="group" aria-label="Pilihan peta dasar">
          {BASEMAPS.map((bm) => (
            <button
              key={bm.id}
              type="button"
              className="basemap-btn"
              aria-pressed={bm.id === basemap}
              onClick={() => onChangeBasemap(bm.id)}
            >
              {bm.label}
            </button>
          ))}
        </div>
        <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', marginTop: 6 }}>
          {activeBasemapDef.licenseNote}
        </div>
      </div>

      {/* Mode switch: Grouped vs Active Layer Order */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <strong style={{ fontSize: '0.88rem' }}>
          Layer &amp; Legenda ({activeLayersOrdered.length} aktif)
        </strong>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setShowOrderView((v) => !v)}
        >
          {showOrderView ? 'Lihat per kategori' : 'Atur urutan layer aktif'}
        </button>
      </div>

      {showOrderView ? (
        <div className="layer-group-block">
          <div className="layer-group-head">
            <span>Urutan layer aktif (atas → bawah)</span>
          </div>
          {activeLayersOrdered.length === 0 ? (
            <div style={{ padding: 12, fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
              Belum ada layer yang diaktifkan. Pilih kategori untuk menyalakan layer.
            </div>
          ) : (
            activeLayersOrdered.map((lv, idx) => {
              const def = layerById.get(lv.id);
              return def ? renderLayerCard(def, idx, activeLayersOrdered.length) : null;
            })
          )}
        </div>
      ) : (
        catalog.groups.map((grp) => {
          const groupLayers = catalog.layers.filter((l) => l.group === grp.id);
          const activeInGroup = groupLayers.filter((l) => stateById.get(l.id)?.visible).length;
          const isCollapsed = Boolean(collapsedGroups[grp.id]);

          return (
            <div key={grp.id} className="layer-group-block">
              <button
                type="button"
                className="layer-group-head"
                aria-expanded={!isCollapsed}
                onClick={() =>
                  setCollapsedGroups((prev) => ({ ...prev, [grp.id]: !prev[grp.id] }))
                }
              >
                <span>
                  {grp.title}{' '}
                  <span className="tab-count" style={{ marginLeft: 4 }}>
                    {activeInGroup}/{groupLayers.length}
                  </span>
                </span>
                <span aria-hidden="true" style={{ display: 'inline-flex', color: 'var(--ink-muted)' }}>
                  {isCollapsed ? <IconChevronDown size={15} /> : <IconChevronUp size={15} />}
                </span>
              </button>
              {!isCollapsed && groupLayers.map((l) => renderLayerCard(l))}
            </div>
          );
        })
      )}
    </>
  );
};
