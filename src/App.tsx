import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { loadCatalog, type LoadedCatalogResult } from './catalog/loader';
import { parseRequestedVersion } from './state/schema';
import { LandingPage } from './pages/LandingPage';

// Lazy-loaded so MapLibre GL JS and map tiles are NEVER loaded on landing page `/` (F15)
const MapPage = lazy(() =>
  import('./pages/MapPage').then((m) => ({ default: m.MapPage }))
);

interface RouteState {
  page: 'landing' | 'map';
  search: string;
}

function readLocation(): RouteState {
  const hash = window.location.hash || '';
  if (hash.startsWith('#/peta')) {
    const qIdx = hash.indexOf('?');
    return {
      page: 'map',
      search: qIdx >= 0 ? hash.slice(qIdx) : ''
    };
  }
  // Backwards compatibility for direct /peta?... paths during local dev
  if (/\/peta\/?$/i.test(window.location.pathname)) {
    return {
      page: 'map',
      search: window.location.search || ''
    };
  }
  return {
    page: 'landing',
    search: ''
  };
}

export type ColorTheme = 'dark' | 'light';

function readStoredTheme(): ColorTheme {
  try {
    const saved = window.localStorage.getItem('atlas-lp-theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  return 'dark';
}

export const App: React.FC = () => {
  const [route, setRoute] = useState<RouteState>(readLocation);
  const [colorTheme, setColorTheme] = useState<ColorTheme>(readStoredTheme);
  const [loaded, setLoaded] = useState<LoadedCatalogResult | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', colorTheme);
  }, [colorTheme]);

  const toggleColorTheme = useCallback(() => {
    setColorTheme((prev) => {
      const next: ColorTheme = prev === 'dark' ? 'light' : 'dark';
      try {
        window.localStorage.setItem('atlas-lp-theme', next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const isMapRoute = route.page === 'map';
  const requestedVersion = isMapRoute ? parseRequestedVersion(route.search) : null;

  useEffect(() => {
    const onRouteChange = () => setRoute(readLocation());
    window.addEventListener('popstate', onRouteChange);
    window.addEventListener('hashchange', onRouteChange);
    return () => {
      window.removeEventListener('popstate', onRouteChange);
      window.removeEventListener('hashchange', onRouteChange);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoadError(null);

    loadCatalog(requestedVersion)
      .then((res) => {
        if (!cancelled) setLoaded(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : 'Gagal memuat katalog peta publik.'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [requestedVersion, reloadNonce]);

  const navigate = useCallback((url: string, replace = false) => {
    let targetHash = url;
    if (url === '/' || url === './') {
      targetHash = '#/';
    } else if (url.startsWith('/peta')) {
      targetHash = `#${url}`;
    } else if (!url.startsWith('#')) {
      targetHash = `#/${url.replace(/^\/+/, '')}`;
    }
    const basePath = window.location.pathname.replace(/\/peta\/?$/i, '/') || '/';
    const fullUrl = `${basePath}${targetHash}`;
    if (replace) {
      window.history.replaceState(null, '', fullUrl);
    } else {
      window.history.pushState(null, '', fullUrl);
    }
    setRoute(readLocation());
    if (targetHash === '#/') {
      window.scrollTo({ top: 0 });
    }
  }, []);

  if (loadError) {
    return (
      <main
        style={{
          maxWidth: 560,
          margin: '48px auto',
          padding: 20
        }}
      >
        <div className="banner banner-error" role="alert">
          <div>
            <strong>Katalog peta gagal dimuat</strong>
            <div style={{ marginTop: 4 }}>{loadError}</div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setReloadNonce((n) => n + 1)}
          >
            Coba lagi
          </button>
        </div>
      </main>
    );
  }

  if (!loaded) {
    return (
      <main
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--ink-secondary)'
        }}
      >
        <p role="status">Memuat katalog Atlas Pesisir Malang…</p>
      </main>
    );
  }

  if (isMapRoute) {
    return (
      <Suspense
        fallback={
          <main
            style={{
              minHeight: '100vh',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--ink-secondary)'
            }}
          >
            <p role="status">Menyiapkan peta interaktif…</p>
          </main>
        }
      >
        <MapPage
          catalog={loaded.catalog}
          activeVersion={loaded.activeVersion}
          requestedVersion={loaded.requestedVersion}
          versionMissing={loaded.versionMissing}
          search={route.search}
          colorTheme={colorTheme}
          onToggleColorTheme={toggleColorTheme}
          onNavigate={navigate}
        />
      </Suspense>
    );
  }

  return (
    <LandingPage
      catalog={loaded.catalog}
      colorTheme={colorTheme}
      onToggleColorTheme={toggleColorTheme}
      onNavigate={navigate}
    />
  );
};
