import React, { useMemo } from 'react';
import type { AreaRecord, Catalog, LayerDef } from '../catalog/types';
import type { MatchedFeatureItem, SpatialQueryResult } from '../services/spatialQuery';
import { NULL_FILTER_TOKEN, type FilterCriteria } from '../state/schema';
import { SymbolSwatch } from './SymbolSwatch';

interface FilterSummaryPanelProps {
  catalog: Catalog;
  areas: AreaRecord[];
  filter: FilterCriteria;
  queryStatus: 'idle' | 'loading' | 'ready' | 'error';
  queryError?: string;
  result: SpatialQueryResult | null;
  onChangeFilter: (next: FilterCriteria) => void;
  onRetryQuery: () => void;
  onSelectMatchedItem: (item: MatchedFeatureItem) => void;
}

export const FilterSummaryPanel: React.FC<FilterSummaryPanelProps> = ({
  catalog,
  areas,
  filter,
  queryStatus,
  queryError,
  result,
  onChangeFilter,
  onRetryQuery,
  onSelectMatchedItem
}) => {
  const summarizableLayers = useMemo(
    () => catalog.layers.filter((l) => l.capabilities.summarizable),
    [catalog.layers]
  );

  const selectedLayer: LayerDef | undefined = catalog.layers.find(
    (l) => l.id === filter.layerId
  );

  const selectedArea = areas.find((a) => a.id === filter.areaId) ?? null;

  const kecAreas = useMemo(
    () => areas.filter((a) => a.areaType === 'kecamatan'),
    [areas]
  );
  const desaAreas = useMemo(
    () => areas.filter((a) => a.areaType === 'desa'),
    [areas]
  );

  const activeFieldEntries = useMemo(() => {
    const entries: Array<{ field: string; fieldLabel: string; value: string; valueLabel: string }> =
      [];
    if (!selectedLayer) return entries;
    for (const ff of selectedLayer.filterFields) {
      const vals = filter.fields[ff.field] ?? [];
      for (const v of vals) {
        entries.push({
          field: ff.field,
          fieldLabel: ff.label,
          value: v,
          valueLabel: v === NULL_FILTER_TOKEN ? 'Tanpa data' : v
        });
      }
    }
    return entries;
  }, [selectedLayer, filter.fields]);

  const toggleFieldValue = (field: string, value: string) => {
    const current = filter.fields[field] ?? [];
    const nextVals = current.includes(value)
      ? current.filter((v) => v !== value)
      : [...current, value];
    const nextFields = { ...filter.fields };
    if (nextVals.length === 0) {
      delete nextFields[field];
    } else {
      nextFields[field] = nextVals;
    }
    onChangeFilter({ ...filter, fields: nextFields });
  };

  const removeSingleFilter = (field: string, value: string) => {
    toggleFieldValue(field, value);
  };

  const resetAllFilters = () => {
    onChangeFilter({ ...filter, fields: {} });
  };

  const clearAreaAndFilters = () => {
    onChangeFilter({ layerId: filter.layerId, areaId: null, fields: {} });
  };

  return (
    <>
      <div className="card-box" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3 className="card-box-title" style={{ marginBottom: 0 }}>
          Filter &amp; Ringkasan Area (F05)
        </h3>
        <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
          Ringkasan dihitung dari geometri penuh tervalidasi dan tidak berubah saat peta digeser
          atau diperbesar. Pilihan dalam satu atribut bersifat <strong>ATAU (OR)</strong>, antar
          atribut bersifat <strong>DAN (AND)</strong>.
        </p>

        {/* 1. Pilih layer analisis */}
        <div className="form-field">
          <label htmlFor="filter-layer-select">1. Layer analisis</label>
          <select
            id="filter-layer-select"
            className="select-input"
            value={filter.layerId ?? ''}
            onChange={(e) =>
              onChangeFilter({
                layerId: e.target.value || null,
                areaId: filter.areaId,
                fields: {}
              })
            }
          >
            <option value="">— Pilih layer untuk dianalisis —</option>
            {summarizableLayers.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title} ({l.featureCount.toLocaleString('id-ID')})
              </option>
            ))}
          </select>
        </div>

        {/* 2. Pilih wilayah administrasi */}
        <div className="form-field">
          <label htmlFor="filter-area-select">2. Wilayah administrasi (area)</label>
          <select
            id="filter-area-select"
            className="select-input"
            value={filter.areaId ?? ''}
            onChange={(e) =>
              onChangeFilter({
                ...filter,
                areaId: e.target.value || null
              })
            }
          >
            <option value="">Seluruh wilayah proyek</option>
            {kecAreas.length > 0 && (
              <optgroup label="Kecamatan">
                {kecAreas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.code})
                  </option>
                ))}
              </optgroup>
            )}
            {desaAreas.length > 0 && (
              <optgroup label="Desa Wilayah Perencanaan">
                {desaAreas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} — {a.parentName}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>

        {/* 3. Filter nilai atribut */}
        {selectedLayer && selectedLayer.filterFields.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--ink-secondary)' }}>
              3. Kriteria atribut
            </div>
            {selectedLayer.filterFields.map((ff) => {
              const opts = selectedLayer.filterOptions[ff.field];
              const chosen = filter.fields[ff.field] ?? [];
              if (!opts) return null;
              return (
                <div key={ff.field} className="form-field">
                  <label>{ff.label}</label>
                  <div className="chip-wrap" role="group" aria-label={`Filter ${ff.label}`}>
                    {opts.values.map((v) => {
                      const pressed = chosen.includes(v.value);
                      return (
                        <button
                          key={v.value}
                          type="button"
                          className="filter-chip"
                          aria-pressed={pressed}
                          onClick={() => toggleFieldValue(ff.field, v.value)}
                        >
                          <span>{v.value}</span>
                          <span style={{ opacity: 0.75, fontSize: '0.74rem' }}>({v.count})</span>
                        </button>
                      );
                    })}
                    {opts.nullCount > 0 && (
                      <button
                        type="button"
                        className="filter-chip"
                        aria-pressed={chosen.includes(NULL_FILTER_TOKEN)}
                        onClick={() => toggleFieldValue(ff.field, NULL_FILTER_TOKEN)}
                      >
                        <span>Tanpa data</span>
                        <span style={{ opacity: 0.75, fontSize: '0.74rem' }}>
                          ({opts.nullCount})
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Active filter chips & Reset */}
        {(activeFieldEntries.length > 0 || filter.areaId) && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 4 }}>
            <div className="chip-wrap">
              {selectedArea && (
                <span className="active-filter-chip">
                  <span>Area: {selectedArea.name}</span>
                  <button
                    type="button"
                    aria-label="Hapus pilihan area"
                    style={{ border: 'none', background: 'transparent', padding: '0 2px' }}
                    onClick={() => onChangeFilter({ ...filter, areaId: null })}
                  >
                    ✕
                  </button>
                </span>
              )}
              {activeFieldEntries.map((e) => (
                <span key={`${e.field}~${e.value}`} className="active-filter-chip">
                  <span>
                    {e.fieldLabel}: {e.valueLabel}
                  </span>
                  <button
                    type="button"
                    aria-label={`Hapus filter ${e.fieldLabel} ${e.valueLabel}`}
                    style={{ border: 'none', background: 'transparent', padding: '0 2px' }}
                    onClick={() => removeSingleFilter(e.field, e.value)}
                  >
                    ✕
                  </button>
                </span>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {activeFieldEntries.length > 0 && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={resetAllFilters}>
                  Reset filter atribut
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={clearAreaAndFilters}
              >
                Reset area &amp; filter
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Results section */}
      {!filter.layerId && (
        <div className="banner banner-info">
          <span>
            Pilih satu <strong>Layer analisis</strong> di atas untuk melihat jumlah objek unik per
            kelas dan daftar ID objeknya.
          </span>
        </div>
      )}

      {queryStatus === 'loading' && (
        <div className="card-box" role="status">
          Menghitung ringkasan dari geometri penuh tervalidasi…
        </div>
      )}

      {queryStatus === 'error' && (
        <div className="banner banner-error" role="alert">
          <div>
            <strong>Hasil belum lengkap — kueri gagal</strong>
            <div>{queryError || 'Data geometri analisis gagal dimuat.'}</div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onRetryQuery}>
            Coba lagi
          </button>
        </div>
      )}

      {queryStatus === 'ready' && result && selectedLayer && (
        <div className="card-box" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--ink-muted)' }}>
              Ringkasan hasil · Versi {result.version}
            </div>
            <h4 style={{ margin: '4px 0 2px', fontSize: '0.98rem' }}>
              {result.layerTitle} · {result.areaName ?? 'Seluruh wilayah proyek'}
            </h4>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
              Filter:{' '}
              {activeFieldEntries.length > 0
                ? activeFieldEntries.map((e) => `${e.fieldLabel}=${e.valueLabel}`).join(', ')
                : 'Semua nilai'}{' '}
              · Predikat spasial: <code>intersects</code> (termasuk objek di batas)
            </div>
          </div>

          <div className="summary-kpi-grid">
            <div className="summary-kpi">
              <div className="summary-kpi-label">{result.countMetricLabel}</div>
              <div className="summary-kpi-val">{result.totalCount.toLocaleString('id-ID')}</div>
            </div>
            {result.areaMetricLabel && result.totalAreaHa !== null && (
              <div className="summary-kpi">
                <div className="summary-kpi-label">{result.areaMetricLabel}</div>
                <div className="summary-kpi-val">
                  {result.totalAreaHa.toLocaleString('id-ID', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2
                  })}{' '}
                  <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>ha</span>
                </div>
              </div>
            )}
          </div>

          {result.totalCount === 0 ? (
            <div className="banner banner-warn">
              <div>
                <strong>Tidak ada objek yang memenuhi seluruh kriteria ini.</strong>
                <div style={{ marginTop: 4 }}>
                  Coba hapus salah satu kriteria filter atau perluas pilihan wilayah administrasi.
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {activeFieldEntries.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      const last = activeFieldEntries[activeFieldEntries.length - 1];
                      removeSingleFilter(last.field, last.value);
                    }}
                  >
                    Hapus satu filter
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={clearAreaAndFilters}
                >
                  Reset filter
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Summary by class */}
              <div>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: 6 }}>
                  Rincian per kelas
                </div>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Kelas</th>
                      <th style={{ textAlign: 'right' }}>Jumlah</th>
                      {result.areaMetricLabel && (
                        <th style={{ textAlign: 'right' }}>Luas (ha)</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {result.byClass.map((row) => {
                      const cls = selectedLayer.classes.find((c) => c.value === row.value);
                      return (
                        <tr key={row.value}>
                          <td>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <SymbolSwatch
                                symbol={cls?.symbol}
                                geometry={selectedLayer.geometry}
                                version={catalog.version}
                                size={15}
                              />
                              <span>{row.label}</span>
                            </span>
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>
                            {row.count.toLocaleString('id-ID')}
                          </td>
                          {result.areaMetricLabel && (
                            <td style={{ textAlign: 'right' }}>
                              {row.areaHa !== null
                                ? row.areaHa.toLocaleString('id-ID', {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2
                                  })
                                : '-'}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Matched object list */}
              <div>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: 6 }}>
                  Daftar objek ({result.items.length.toLocaleString('id-ID')} ID unik)
                </div>
                <div
                  style={{
                    maxHeight: 260,
                    overflowY: 'auto',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-sm)'
                  }}
                >
                  {result.items.slice(0, 100).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="search-item-btn"
                      onClick={() => onSelectMatchedItem(item)}
                    >
                      <span className="search-item-title">{item.title}</span>
                      <span className="search-item-meta">
                        <span>ID: {item.id}</span>
                        <span>· {item.classLabel}</span>
                        {item.areaHa !== null && (
                          <span>
                            ·{' '}
                            {item.areaHa.toLocaleString('id-ID', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2
                            })}{' '}
                            ha
                          </span>
                        )}
                      </span>
                    </button>
                  ))}
                  {result.items.length > 100 && (
                    <div
                      style={{
                        padding: '8px 12px',
                        fontSize: '0.78rem',
                        color: 'var(--ink-muted)',
                        background: 'var(--bg)'
                      }}
                    >
                      Menampilkan 100 objek pertama dari {result.items.length.toLocaleString('id-ID')}{' '}
                      objek unik. Persempit filter untuk menelusuri lebih spesifik.
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
};
