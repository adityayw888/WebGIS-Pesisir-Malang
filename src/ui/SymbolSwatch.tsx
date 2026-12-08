import React from 'react';
import { releaseAssetUrl } from '../catalog/loader';
import type { ClassSymbol, GeometryKind } from '../catalog/types';

interface SymbolSwatchProps {
  symbol?: ClassSymbol;
  geometry: GeometryKind;
  version: string;
  size?: number;
}

/**
 * Renders the exact catalog symbol (icon, polygon fill/stroke/pattern, or line dash)
 * so Landing Page, Legend, Detail Panel, and Map stay visually identical.
 */
export const SymbolSwatch: React.FC<SymbolSwatchProps> = ({
  symbol,
  geometry,
  version,
  size = 20
}) => {
  if (!symbol) {
    return (
      <span
        aria-hidden="true"
        style={{
          display: 'inline-block',
          width: size,
          height: size,
          borderRadius: 4,
          background: '#CBD5E1',
          border: '1px solid #64748B',
          flexShrink: 0
        }}
      />
    );
  }

  if (geometry === 'point' && symbol.icon?.image) {
    const url = releaseAssetUrl(version, `symbols/${symbol.icon.image}`);
    return (
      <img
        src={url}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        style={{ display: 'inline-block', objectFit: 'contain', flexShrink: 0 }}
      />
    );
  }

  if (geometry === 'line') {
    const color = symbol.stroke?.color ?? '#334155';
    const width = Math.max(1.5, Math.min(4, symbol.stroke?.width ?? 2));
    const dash = symbol.stroke?.dash?.join(',');
    return (
      <svg
        width={size + 6}
        height={size}
        viewBox="0 0 26 16"
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        <line
          x1="1"
          y1="8"
          x2="25"
          y2="8"
          stroke={color}
          strokeWidth={width}
          strokeDasharray={dash}
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // Polygon swatch (fill + optional pattern/badge + stroke)
  const fill = symbol.fill?.color ?? 'transparent';
  const fillOpacity = symbol.fill?.opacity ?? 0;
  const stroke = symbol.stroke?.color ?? '#475569';
  const strokeWidth = Math.max(1, Math.min(2.6, symbol.stroke?.width ?? 1.2));
  const dash = symbol.stroke?.dash ? 'dashed' : 'solid';
  const patternUrl = symbol.pattern?.image
    ? releaseAssetUrl(version, `symbols/${symbol.pattern.image}`)
    : null;
  const badgeUrl = symbol.badge?.image
    ? releaseAssetUrl(version, `symbols/${symbol.badge.image}`)
    : null;

  return (
    <span
      aria-hidden="true"
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size + 4,
        height: size - 2,
        borderRadius: 3,
        border: `${strokeWidth}px ${dash} ${stroke}`,
        overflow: 'hidden',
        flexShrink: 0,
        backgroundColor: '#FFFFFF'
      }}
    >
      <span
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: fill,
          opacity: fillOpacity
        }}
      />
      {patternUrl && (
        <span
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: `url("${patternUrl}")`,
            backgroundSize: '12px 12px',
            backgroundRepeat: 'repeat',
            opacity: 0.85
          }}
        />
      )}
      {badgeUrl && (
        <img
          src={badgeUrl}
          alt=""
          width={size - 6}
          height={size - 6}
          style={{ position: 'relative', zIndex: 1, objectFit: 'contain' }}
        />
      )}
    </span>
  );
};
