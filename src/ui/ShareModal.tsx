import React, { useEffect, useRef, useState } from 'react';
import type { Catalog } from '../catalog/types';
import {
  buildFullShareUrl,
  describeSharePreview,
  type MapViewSnapshot
} from '../state/schema';
import { IconCheck, IconClose, IconCopy } from './Icons';

interface ShareModalProps {
  catalog: Catalog;
  snapshot: MapViewSnapshot;
  areaName?: string | null;
  selectedTitle?: string | null;
  onClose: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  catalog,
  snapshot,
  areaName,
  selectedTitle,
  onClose
}) => {
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const shareUrl = buildFullShareUrl(snapshot);
  const previewLines = describeSharePreview(snapshot, catalog, areaName, selectedTitle);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      inputRef.current?.select();
      document.execCommand?.('copy');
      setCopied(true);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-head">
          <h2 id="share-modal-title">Bagikan Tampilan Peta</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <IconClose size={15} />
            <span>Tutup</span>
          </button>
        </div>
        <div className="modal-body">
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
            Penerima tautan akan melihat kamera, basemap, urutan &amp; transparansi layer, filter,
            wilayah, serta objek terpilih yang sama tanpa perlu masuk akun.
          </p>

          <div className="card-box">
            <div className="card-box-title">Pratinjau isi yang dibagikan</div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.85rem', color: 'var(--ink-secondary)' }}>
              {previewLines.map((line, i) => (
                <li key={i} style={{ marginBottom: 4 }}>
                  {line}
                </li>
              ))}
            </ul>
          </div>

          <div className="form-field">
            <label htmlFor="share-url-field">Tautan tampilan</label>
            <input
              id="share-url-field"
              ref={inputRef}
              type="text"
              readOnly
              className="share-url-input"
              value={shareUrl}
              onFocus={(e) => e.currentTarget.select()}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Batal
            </button>
            <button type="button" className="btn btn-primary" onClick={handleCopy}>
              {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
              <span>{copied ? 'Tautan tersalin' : 'Salin tautan'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
