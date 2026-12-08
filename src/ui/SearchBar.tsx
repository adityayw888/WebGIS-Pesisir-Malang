import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { SearchIndexItem } from '../catalog/types';
import { searchAddresses, type AddressSearchResult } from '../services/geocoder';
import { searchLocalObjects, type ObjectSearchResult } from '../services/searchIndex';
import { IconClose, IconSearch } from './Icons';

interface SearchBarProps {
  searchItems: SearchIndexItem[];
  indexStatus: 'idle' | 'loading' | 'loaded' | 'error';
  indexError?: string;
  onRetryIndex: () => void;
  addressCoverage: string;
  geocoderViewbox: [number, number, number, number];
  onSelectObject: (item: ObjectSearchResult) => void;
  onUseAsArea: (areaId: string, bbox: [number, number, number, number]) => void;
  onSelectAddress: (addr: AddressSearchResult) => void;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  searchItems,
  indexStatus,
  indexError,
  onRetryIndex,
  addressCoverage,
  geocoderViewbox,
  onSelectObject,
  onUseAsArea,
  onSelectAddress
}) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [addrState, setAddrState] = useState<'idle' | 'loading' | 'loaded' | 'error'>('idle');
  const [addrError, setAddrError] = useState<string | null>(null);
  const [addrResults, setAddrResults] = useState<AddressSearchResult[]>([]);
  const [addrRetryNonce, setAddrRetryNonce] = useState(0);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const localResults = useMemo(() => {
    if (!query.trim()) return [];
    return searchLocalObjects(searchItems, query, 15);
  }, [searchItems, query]);

  // Close dropdown on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Debounced external address geocoder with AbortController (cancels stale requests!)
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setAddrResults([]);
      setAddrState('idle');
      setAddrError(null);
      return;
    }

    const controller = new AbortController();
    setAddrState('loading');
    setAddrError(null);

    const timer = window.setTimeout(() => {
      searchAddresses(q, { viewbox: geocoderViewbox, signal: controller.signal, limit: 6 })
        .then((res) => {
          if (controller.signal.aborted) return;
          setAddrResults(res);
          setAddrState('loaded');
        })
        .catch((err) => {
          if (controller.signal.aborted) return;
          setAddrResults([]);
          setAddrState('error');
          setAddrError(
            err instanceof Error
              ? err.message
              : 'Pencarian alamat eksternal gagal. Pencarian objek peta tetap dapat digunakan.'
          );
        });
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, geocoderViewbox, addrRetryNonce]);

  const showDropdown = open && query.trim().length > 0;

  return (
    <div className="search-box-wrap" ref={wrapRef}>
      <div className="search-input-row">
        <span className="search-lead-icon" aria-hidden="true">
          <IconSearch size={16} />
        </span>
        <label htmlFor="global-search-input" className="sr-only">
          Cari lokasi, jalan, wilayah, atau objek peta
        </label>
        <input
          id="global-search-input"
          ref={inputRef}
          type="text"
          inputMode="search"
          className="search-input"
          placeholder="Cari lokasi, jalan, atau objek…"
          value={query}
          aria-expanded={showDropdown}
          aria-controls="search-results-dropdown"
          aria-autocomplete="list"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
              inputRef.current?.focus();
            }
          }}
        />
        {query && (
          <button
            type="button"
            className="search-clear-btn"
            aria-label="Hapus kata kunci pencarian"
            onClick={() => {
              setQuery('');
              setOpen(false);
              inputRef.current?.focus();
            }}
          >
            <IconClose size={15} />
          </button>
        )}
      </div>

      {showDropdown && (
        <div
          id="search-results-dropdown"
          className="search-dropdown"
          role="region"
          aria-label="Hasil pencarian"
        >
          {/* Group 1: Objek peta (lokal) */}
          <div className="search-group-header">
            <span>Objek peta ({localResults.length})</span>
            <span>Seluruh cakupan data</span>
          </div>

          {indexStatus === 'loading' && (
            <div style={{ padding: '10px 12px', fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
              Memuat indeks objek peta…
            </div>
          )}

          {indexStatus === 'error' && (
            <div style={{ padding: 10 }}>
              <div className="banner banner-error">
                <span>{indexError || 'Indeks objek gagal dimuat.'}</span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={onRetryIndex}>
                  Coba lagi
                </button>
              </div>
            </div>
          )}

          {indexStatus === 'loaded' && localResults.length === 0 && (
            <div style={{ padding: '10px 12px', fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
              Tidak ada objek peta yang cocok dengan “{query}”.
            </div>
          )}

          {localResults.map((item) => (
            <div
              key={`${item.layerId}~${item.id}`}
              style={{ borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'stretch' }}
            >
              <button
                type="button"
                className="search-item-btn"
                style={{ borderBottom: 'none', flex: 1 }}
                onClick={() => {
                  onSelectObject(item);
                  setOpen(false);
                }}
              >
                <span className="search-item-title">{item.title}</span>
                <span className="search-item-meta">
                  <span>{item.classLabel}</span>
                  <span>· {item.parentRegion}</span>
                </span>
              </button>
              {item.areaId && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{
                    borderLeft: '1px solid var(--border)',
                    borderRadius: 0,
                    fontSize: '0.76rem',
                    whiteSpace: 'nowrap',
                    color: 'var(--accent)'
                  }}
                  onClick={() => {
                    onUseAsArea(item.areaId!, item.bbox);
                    setOpen(false);
                  }}
                >
                  Gunakan area
                </button>
              )}
            </div>
          ))}

          {/* Group 2: Tempat / alamat (Nominatim) */}
          <div className="search-group-header">
            <span>Tempat / alamat ({addrResults.length})</span>
            <span>Cakupan: {addressCoverage}</span>
          </div>

          {query.trim().length < 2 && (
            <div style={{ padding: '10px 12px', fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
              Ketik minimal 2 huruf untuk mencari alamat di {addressCoverage}.
            </div>
          )}

          {addrState === 'loading' && (
            <div style={{ padding: '10px 12px', fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
              Mencari alamat di {addressCoverage}…
            </div>
          )}

          {addrState === 'error' && (
            <div style={{ padding: 10 }}>
              <div className="banner banner-warn">
                <span>
                  {addrError || 'Penyedia alamat tidak dapat dihubungi.'} Hasil “Objek peta” di atas
                  tetap aktif.
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setAddrRetryNonce((n) => n + 1)}
                >
                  Coba lagi
                </button>
              </div>
            </div>
          )}

          {addrState === 'loaded' && addrResults.length === 0 && (
            <div style={{ padding: '10px 12px', fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
              Alamat tidak ditemukan dalam cakupan {addressCoverage}.
            </div>
          )}

          {addrResults.map((addr) => (
            <button
              key={addr.id}
              type="button"
              className="search-item-btn"
              onClick={() => {
                onSelectAddress(addr);
                setOpen(false);
              }}
            >
              <span className="search-item-title">{addr.name}</span>
              <span className="search-item-meta">
                <span>{addr.category}</span>
                <span>· {addr.parentRegion}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
