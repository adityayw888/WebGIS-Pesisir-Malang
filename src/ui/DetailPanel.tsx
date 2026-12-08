import React from 'react';
import type { Catalog, LayerDef } from '../catalog/types';
import type { PickedFeatureCandidate } from '../map/MapView';
import { SymbolSwatch } from './SymbolSwatch';

interface DetailPanelProps {
  catalog: Catalog;
  selected: PickedFeatureCandidate | null;
  overlapCandidates: PickedFeatureCandidate[];
  nonIdentifiableNotices: string[];
  onSelectCandidate: (candidate: PickedFeatureCandidate) => void;
  onCenterOnSelected: () => void;
  onUseSelectedAsArea?: (areaId: string) => void;
  onClose: () => void;
}

function getFeatureTitle(layer: LayerDef, props: Record<string, unknown>, id: string): string {
  if (layer.nameTemplate) {
    const t = layer.nameTemplate.replace(/\{(\w+)\}/g, (_, k) => String(props[k] ?? '')).trim();
    if (t) return t;
  }
  if (layer.nameField && props[layer.nameField] !== null && props[layer.nameField] !== undefined && String(props[layer.nameField]).trim() !== '') {
    return String(props[layer.nameField]);
  }
  if (layer.classField && props[layer.classField] !== null && props[layer.classField] !== undefined && String(props[layer.classField]).trim() !== '') {
    return String(props[layer.classField]);
  }
  return `${layer.title} #${id}`;
}

export const DetailPanel: React.FC<DetailPanelProps> = ({
  catalog,
  selected,
  overlapCandidates,
  nonIdentifiableNotices,
  onSelectCandidate,
  onCenterOnSelected,
  onUseSelectedAsArea,
  onClose
}) => {
  const layerMap = new Map(catalog.layers.map((l) => [l.id, l]));
  const selectedLayer = selected ? layerMap.get(selected.layerId) : undefined;

  if (!selected && nonIdentifiableNotices.length === 0) {
    return (
      <div className="card-box">
        <h3 className="card-box-title">Detail objek</h3>
        <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
          Ketuk atau klik simbol di peta, atau pilih objek dari kotak pencarian maupun daftar
          ringkasan untuk membaca nama, arti kategori, atribut, sumber, dan tanggal datanya.
        </p>
      </div>
    );
  }

  const classVal =
    selected && selectedLayer?.classField
      ? selected.properties[selectedLayer.classField]
      : null;
  const matchedClass = selectedLayer?.classes.find(
    (c) => classVal !== null && classVal !== undefined && c.value === String(classVal)
  );
  const categoryLabel = matchedClass
    ? matchedClass.label
    : classVal !== null && classVal !== undefined && String(classVal).trim() !== ''
      ? String(classVal)
      : 'Tanpa data';

  const rawSourceField =
    selected && selectedLayer?.sourceField
      ? selected.properties[selectedLayer.sourceField]
      : null;
  const sourceText: string =
    (rawSourceField !== null && rawSourceField !== undefined && String(rawSourceField).trim() !== ''
      ? String(rawSourceField)
      : null) ||
    selectedLayer?.metadata.source ||
    'Data belum tersedia';

  const areaIdForSelected =
    selected?.layerId === 'batas-kecamatan'
      ? `kec:${selected.featureId}`
      : selected?.layerId === 'wilayah-perencanaan'
        ? `desa:${selected.featureId}`
        : null;

  return (
    <>
      {nonIdentifiableNotices.length > 0 && (
        <div className="banner banner-info" role="status">
          <div>
            <strong>Catatan identifikasi:</strong>
            {nonIdentifiableNotices.map((msg, i) => (
              <div key={i}>{msg}</div>
            ))}
          </div>
        </div>
      )}

      {overlapCandidates.length > 1 && (
        <div className="card-box">
          <h3 className="card-box-title">
            {overlapCandidates.length} objek bertumpuk di titik ini
          </h3>
          <p style={{ margin: '0 0 8px', fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
            Pilih salah satu objek untuk melihat rinciannya dan menyorotnya di peta:
          </p>
          <div className="overlap-list" role="list">
            {overlapCandidates.map((cand) => {
              const ldef = layerMap.get(cand.layerId);
              const isCurrent =
                selected?.layerId === cand.layerId && selected?.featureId === cand.featureId;
              const title = ldef
                ? getFeatureTitle(ldef, cand.properties, cand.featureId)
                : cand.featureId;
              const cVal = ldef?.classField ? cand.properties[ldef.classField] : null;
              const cCls = ldef?.classes.find((c) => cVal !== null && c.value === String(cVal));

              return (
                <button
                  key={`${cand.layerId}~${cand.featureId}`}
                  type="button"
                  className="overlap-btn"
                  aria-current={isCurrent ? 'true' : undefined}
                  onClick={() => onSelectCandidate(cand)}
                >
                  {ldef && (
                    <SymbolSwatch
                      symbol={cCls?.symbol}
                      geometry={ldef.geometry}
                      version={catalog.version}
                      size={18}
                    />
                  )}
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontWeight: 600, fontSize: '0.88rem' }}>
                      {title}
                    </span>
                    <span style={{ display: 'block', fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                      {cand.layerTitle} · ID {cand.featureId}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {selected && selectedLayer && (
        <article className="card-box" aria-label="Rincian objek terpilih">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: 10,
              marginBottom: 10
            }}
          >
            <div style={{ minWidth: 0 }}>
              <span className="badge-pill badge-muted">{selectedLayer.title}</span>
              <h3 style={{ margin: '6px 0 4px', fontSize: '1.08rem', wordBreak: 'break-word' }}>
                {getFeatureTitle(selectedLayer, selected.properties, selected.featureId)}
              </h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                <SymbolSwatch
                  symbol={matchedClass?.symbol}
                  geometry={selectedLayer.geometry}
                  version={catalog.version}
                  size={18}
                />
                <span>{categoryLabel}</span>
              </div>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
              Tutup
            </button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onCenterOnSelected}>
              Pusatkan di peta
            </button>
            {areaIdForSelected && onUseSelectedAsArea && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onUseSelectedAsArea(areaIdForSelected)}
              >
                Gunakan sebagai area
              </button>
            )}
          </div>

          <dl className="detail-kv-list">
            <div className="detail-kv">
              <dt>ID Objek ({selectedLayer.idField})</dt>
              <dd style={{ fontFamily: 'var(--font-mono)', fontSize: '0.84rem' }}>
                {selected.featureId}
              </dd>
            </div>

            {selectedLayer.displayFields.map((df) => {
              const raw = selected.properties[df.field];
              const isEmpty =
                raw === null || raw === undefined || String(raw).trim() === '';
              return (
                <div key={df.field} className="detail-kv">
                  <dt>{df.label}</dt>
                  <dd>
                    {isEmpty ? (
                      <span className="empty-value">Data belum tersedia</span>
                    ) : (
                      <>
                        {typeof raw === 'number'
                          ? raw.toLocaleString('id-ID', { maximumFractionDigits: 2 })
                          : String(raw)}
                        {df.unit ? ` ${df.unit}` : ''}
                      </>
                    )}
                  </dd>
                </div>
              );
            })}

            <div className="detail-kv">
              <dt>Sumber data</dt>
              <dd>{sourceText}</dd>
            </div>

            <div className="detail-kv">
              <dt>Tanggal pendataan</dt>
              <dd>
                {selectedLayer.metadata.dataDate ? (
                  selectedLayer.metadata.dataDate
                ) : (
                  <span className="empty-value">Tanggal belum tersedia</span>
                )}
              </dd>
            </div>

            <div className="detail-kv">
              <dt>Versi rilis &amp; izin</dt>
              <dd>
                {catalog.version} · {selectedLayer.metadata.license}
              </dd>
            </div>
          </dl>
        </article>
      )}
    </>
  );
};
