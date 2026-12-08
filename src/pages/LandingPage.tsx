import React, { useMemo, useState } from 'react';
import {
  COASTAL_BEACHES,
  COASTAL_STORIES,
  FEATURED_BEACHES
} from '../catalog/coastalHighlights';
import { releaseAssetUrl } from '../catalog/loader';
import type { Catalog, LayerDef, ThemeDef } from '../catalog/types';
import { buildBeachMapUrl, buildThemeMapUrl } from '../state/schema';
import {
  IconArrowRight,
  IconCalendar,
  IconClose,
  IconCompass,
  IconContrast,
  IconDatabase,
  IconLayers,
  IconMap,
  IconShieldCheck
} from '../ui/Icons';
import { SymbolSwatch } from '../ui/SymbolSwatch';

interface LandingPageProps {
  catalog: Catalog;
  colorTheme: 'dark' | 'light';
  onToggleColorTheme: () => void;
  onNavigate: (url: string) => void;
}

function formatDateId(iso?: string | null): string {
  if (!iso) return 'Tanggal belum tersedia';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const LandingPage: React.FC<LandingPageProps> = ({
  catalog,
  colorTheme,
  onToggleColorTheme,
  onNavigate
}) => {
  const landingThemes = useMemo(() => {
    const primary = catalog.themes.filter(
      (t) => t.id === 'pola-ruang' || t.id === 'struktur-ruang'
    );
    return primary.length > 0 ? primary : catalog.themes.slice(0, 2);
  }, [catalog.themes]);

  const [selectedStoryId, setSelectedStoryId] = useState<string>(COASTAL_STORIES[0].id);
  const [beachDistrict, setBeachDistrict] = useState<'Semua' | 'Gedangan' | 'Sumbermanjing Wetan'>('Semua');
  const [selectedThemeId, setSelectedThemeId] = useState<string>(
    landingThemes[0]?.id ?? ''
  );
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [aboutOpen, setAboutOpen] = useState(false);

  const selectedStory =
    COASTAL_STORIES.find((s) => s.id === selectedStoryId) ?? COASTAL_STORIES[0];

  const filteredBeaches = useMemo(() => {
    if (beachDistrict === 'Semua') return COASTAL_BEACHES;
    return COASTAL_BEACHES.filter((b) => b.kecamatan === beachDistrict);
  }, [beachDistrict]);

  const toggleColorTheme = onToggleColorTheme;

  const layerById = useMemo(
    () => new Map<string, LayerDef>(catalog.layers.map((l) => [l.id, l])),
    [catalog.layers]
  );

  const selectedTheme: ThemeDef | undefined =
    landingThemes.find((t) => t.id === selectedThemeId) ?? landingThemes[0];

  const exploreDefaultUrl = buildThemeMapUrl(catalog, null);
  const openSelectedThemeUrl = selectedTheme
    ? buildThemeMapUrl(catalog, selectedTheme.id)
    : exploreDefaultUrl;

  const heroPreviewPath =
    colorTheme === 'dark'
      ? catalog.heroPreviewDarkPath || 'previews/wilayah-perencanaan-dark.svg'
      : catalog.heroPreviewPath || 'previews/wilayah-perencanaan.svg';
  const heroPreviewUrl = releaseAssetUrl(catalog.version, heroPreviewPath);

  const selectedPreviewPath = selectedTheme
    ? colorTheme === 'dark'
      ? selectedTheme.previewDarkPath || selectedTheme.previewPath
      : selectedTheme.previewPath
    : null;
  const selectedPreviewUrl = selectedPreviewPath
    ? releaseAssetUrl(catalog.version, selectedPreviewPath)
    : null;

  const sampleClasses = useMemo(() => {
    if (!selectedTheme) return [];
    const items: Array<{
      layer: LayerDef;
      label: string;
      symbol: LayerDef['classes'][number]['symbol'];
    }> = [];
    for (const lid of selectedTheme.layers) {
      const layer = layerById.get(lid);
      if (!layer) continue;
      for (const cls of layer.classes.slice(0, 3)) {
        items.push({ layer, label: cls.label, symbol: cls.symbol });
        if (items.length >= 6) return items;
      }
    }
    return items;
  }, [selectedTheme, layerById]);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, url: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(url);
  };

  return (
    <div className="landing-shell" data-theme={colorTheme}>
      <header className="landing-header">
        <div className="landing-container landing-nav">
          <a
            href="#/"
            className="brand-mark"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <span className="brand-emblem" aria-hidden="true">
              <IconCompass size={20} />
            </span>
            <span className="brand-text">
              <span className="brand-title">{catalog.site.title}</span>
              <span className="brand-sub">{catalog.site.regionShort}</span>
            </span>
          </a>

          <div className="landing-nav-actions">
            <a href="#kawasan" className="btn btn-ghost btn-sm nav-link-secondary">
              Kawasan &amp; pantai
            </a>
            <a href="#pilih-tema" className="btn btn-ghost btn-sm nav-link-secondary">
              Tema peta
            </a>
            <a href="#cara-pakai" className="btn btn-ghost btn-sm nav-link-secondary">
              Cara pakai
            </a>
            <button
              type="button"
              className="btn btn-ghost btn-sm nav-link-secondary"
              onClick={() => setAboutOpen(true)}
            >
              Tentang data
            </button>
            <button
              type="button"
              className="theme-toggle-btn"
              aria-label={
                colorTheme === 'dark' ? 'Beralih ke mode terang' : 'Beralih ke mode gelap'
              }
              title={colorTheme === 'dark' ? 'Mode terang' : 'Mode gelap'}
              onClick={toggleColorTheme}
            >
              <IconContrast size={17} />
            </button>
            <a
              href={exploreDefaultUrl}
              className="btn btn-primary btn-sm"
              onClick={(e) => handleLinkClick(e, exploreDefaultUrl)}
            >
              <span>Jelajahi peta</span>
            </a>
          </div>
        </div>
      </header>

      <main className="landing-main">
        <div className="landing-container">
          {/* 1. Kenali wilayah (Hero mengikuti anatomi referensi + peta Wilayah Perencanaan) */}
          <section className="hero-surface" aria-labelledby="hero-heading">
            <div>
              <div className="hero-eyebrow">
                <span className="hero-eyebrow-dot" aria-hidden="true" />
                <span>{catalog.site.regionShort}</span>
              </div>

              <h1 id="hero-heading" className="hero-title">
                Ruang pesisir &amp; laut selatan <em>Malang,</em> dalam satu peta
              </h1>

              <p className="hero-benefit">{catalog.site.benefit}</p>

              <div className="hero-cta-row">
                <a
                  href={exploreDefaultUrl}
                  className="btn btn-primary"
                  onClick={(e) => handleLinkClick(e, exploreDefaultUrl)}
                >
                  <span>Jelajahi peta</span>
                </a>
                {landingThemes.length > 0 && (
                  <a href="#pilih-tema" className="btn btn-secondary">
                    <span>Pilih tema</span>
                  </a>
                )}
              </div>

              <div className="hero-footnote">
                <IconLayers size={15} />
                <span>2 peta utama (Pola Ruang &amp; Struktur Ruang) · Versi {catalog.version}</span>
              </div>
            </div>

            <figure className="sheet-card" style={{ margin: 0 }}>
              <div className="sheet-card-head">
                <span className="sheet-card-pill">
                  <span className="sheet-card-pill-dot" aria-hidden="true" />
                  <span>Wilayah Perencanaan Kecamatan Sumbermanjing Wetan &amp; Gedangan</span>
                </span>
                <span className="sheet-card-tag">12 Mil Laut · WGS 84</span>
              </div>

              <div className="preview-frame">
                {!failedImages[`hero-wp-${colorTheme}`] ? (
                  <img
                    key={colorTheme}
                    src={heroPreviewUrl}
                    alt="Peta Wilayah Perencanaan Kecamatan Sumbermanjing Wetan dan Gedangan beserta Batas Kawasan Laut 12 Mil"
                    onError={() =>
                      setFailedImages((p) => ({ ...p, [`hero-wp-${colorTheme}`]: true }))
                    }
                  />
                ) : (
                  <div className="preview-fallback">
                    <strong>Wilayah Perencanaan</strong>
                    <span>Kecamatan Sumbermanjing Wetan &amp; Gedangan, Kab. Malang</span>
                    <small>
                      Pratinjau gambar tidak dapat dimuat. Peta interaktif tetap dapat dibuka.
                    </small>
                  </div>
                )}
              </div>

              <figcaption className="sheet-card-bottom">
                <div>
                  <div className="sheet-card-bottom-title">Wilayah Perencanaan</div>
                  <div className="sheet-card-bottom-sub">
                    Batas Kec. Sumbermanjing Wetan, Kec. Gedangan, dan kawasan laut 12 mil.
                  </div>
                </div>
                <a
                  href={exploreDefaultUrl}
                  className="btn btn-primary btn-sm"
                  onClick={(e) => handleLinkClick(e, exploreDefaultUrl)}
                >
                  <span>Buka peta wilayah</span>
                  <IconArrowRight size={15} />
                </a>
              </figcaption>
            </figure>
          </section>

          {/* 2. Potret Kawasan & Pantai Pesisir (sebelum masuk bagian Peta Utama) */}
          <section id="kawasan" className="section-block" aria-labelledby="kawasan-heading">
            <div className="section-header-row">
              <div>
                <div className="section-kicker">Mengenal Wilayah Pesisir</div>
                <h2 id="kawasan-heading" className="section-heading">
                  Gambaran kawasan &amp; jajaran pantai selatan Malang
                </h2>
                <p className="section-lead">
                  Sebelum membuka peta tematik, kenali tiga karakter utama pesisir Gedangan hingga
                  Sumbermanjing Wetan serta 14 titik pantai yang dapat langsung dituju di peta.
                </p>
              </div>
            </div>

            {/* Part A: 3 Karakteristik Kawasan (Pariwisata, Perikanan, Konservasi) */}
            <div className="coastal-showcase-grid">
              <div className="story-tabs-col" role="group" aria-label="Karakteristik kawasan pesisir">
                {COASTAL_STORIES.map((story) => (
                  <button
                    key={story.id}
                    type="button"
                    className="story-tab-btn"
                    aria-pressed={story.id === selectedStory.id}
                    onClick={() => setSelectedStoryId(story.id)}
                  >
                    <span className="story-tab-topic">{story.topic}</span>
                    <span className="story-tab-title">{story.title}</span>
                    <span className="story-tab-stat">{story.highlightStat}</span>
                  </button>
                ))}
              </div>

              <article className="story-feature-card" aria-live="polite">
                <div className="story-photo-wrap">
                  {!failedImages[`story-${selectedStory.id}`] ? (
                    <img
                      key={selectedStory.id}
                      src={selectedStory.imageUrl}
                      alt={selectedStory.imageAlt}
                      loading="lazy"
                      onError={() =>
                        setFailedImages((p) => ({ ...p, [`story-${selectedStory.id}`]: true }))
                      }
                    />
                  ) : (
                    <div className="preview-fallback">
                      <strong>{selectedStory.title}</strong>
                      <span>{selectedStory.highlightStat}</span>
                    </div>
                  )}
                  <div className="story-photo-scrim">
                    <span className="story-stat-badge">{selectedStory.highlightStat}</span>
                    <span className="story-ref-tag">{selectedStory.sourceRef}</span>
                  </div>
                </div>

                <div className="story-card-body">
                  <h3>{selectedStory.title}</h3>
                  <p>{selectedStory.narrative}</p>
                  <div className="hero-cta-row" style={{ marginTop: 4 }}>
                    <a
                      href={buildThemeMapUrl(catalog, selectedStory.targetThemeId, {
                        lng: selectedStory.focusCenter[0],
                        lat: selectedStory.focusCenter[1],
                        zoom: selectedStory.focusZoom
                      })}
                      className="btn btn-primary btn-sm"
                      onClick={(e) =>
                        handleLinkClick(
                          e,
                          buildThemeMapUrl(catalog, selectedStory.targetThemeId, {
                            lng: selectedStory.focusCenter[0],
                            lat: selectedStory.focusCenter[1],
                            zoom: selectedStory.focusZoom
                          })
                        )
                      }
                    >
                      <span>{selectedStory.targetButtonLabel}</span>
                      <IconArrowRight size={15} />
                    </a>
                  </div>
                </div>
              </article>
            </div>

            {/* Part B: 3 Sorotan Pantai Bergambar */}
            <div className="beach-gallery-head">
              <div>
                <div className="section-kicker" style={{ marginBottom: 4 }}>
                  Koridor Pantai Utama
                </div>
                <h3>Potret pantai di Gedangan &amp; Sumbermanjing Wetan</h3>
              </div>
              <span style={{ fontSize: '0.82rem', color: 'var(--lp-ink-3)' }}>
                Klik kartu atau nama pantai untuk langsung menyorot lokasinya di peta
              </span>
            </div>

            <div className="beach-cards-grid">
              {FEATURED_BEACHES.map((beach) => {
                const beachUrl = buildBeachMapUrl(catalog, beach.featureId, beach.coord);
                return (
                  <a
                    key={beach.id}
                    href={beachUrl}
                    className="beach-photo-card"
                    onClick={(e) => handleLinkClick(e, beachUrl)}
                  >
                    <div className="beach-photo-frame">
                      {!failedImages[`beach-${beach.id}`] ? (
                        <img
                          src={beach.imageUrl}
                          alt={beach.imageAlt}
                          loading="lazy"
                          onError={() =>
                            setFailedImages((p) => ({ ...p, [`beach-${beach.id}`]: true }))
                          }
                        />
                      ) : (
                        <div className="preview-fallback">
                          <strong>{beach.name}</strong>
                          <span>{beach.desa}</span>
                        </div>
                      )}
                      <span className="beach-kec-badge">Kec. {beach.kecamatan}</span>
                    </div>
                    <div className="beach-card-body">
                      <div className="beach-card-name">{beach.name}</div>
                      <div className="beach-card-desa">
                        {beach.desa}, Kec. {beach.kecamatan}
                      </div>
                      <p className="beach-card-desc">{beach.tagline}</p>
                      <span className="beach-card-link">
                        <span>Buka titik pantai di peta</span>
                        <IconArrowRight size={14} />
                      </span>
                    </div>
                  </a>
                );
              })}
            </div>

            {/* Part C: Direktori 14 Pantai dari SHP Pariwisata.shp */}
            <div className="beach-directory-box">
              <div className="beach-dir-top">
                <span className="beach-dir-title">
                  Daftar 14 pantai wilayah perencanaan (barat → timur)
                </span>
                <div className="beach-filter-pills" role="group" aria-label="Saring pantai menurut kecamatan">
                  {(['Semua', 'Gedangan', 'Sumbermanjing Wetan'] as const).map((dist) => (
                    <button
                      key={dist}
                      type="button"
                      className="beach-filter-btn"
                      aria-pressed={beachDistrict === dist}
                      onClick={() => setBeachDistrict(dist)}
                    >
                      {dist === 'Semua'
                        ? `Semua (${COASTAL_BEACHES.length})`
                        : `Kec. ${dist}`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="beach-pills-wrap">
                {filteredBeaches.map((b) => {
                  const url = buildBeachMapUrl(catalog, b.featureId, b.coord);
                  return (
                    <a
                      key={b.featureId}
                      href={url}
                      className="beach-pill-link"
                      onClick={(e) => handleLinkClick(e, url)}
                    >
                      <span>{b.name}</span>
                      <span className="beach-pill-meta">· {b.desa}</span>
                    </a>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 3. Pilih tema utama (hanya Pola Ruang & Struktur Ruang) */}
          {selectedTheme && (
            <section id="pilih-tema" className="section-block" aria-labelledby="tema-heading">
              <div className="section-header-row">
                <div>
                  <div className="section-kicker">Peta Utama</div>
                  <h2 id="tema-heading" className="section-heading">
                    Pola Ruang &amp; Struktur Ruang
                  </h2>
                  <p className="section-lead">
                    Pilih salah satu peta utama untuk melihat pratinjau simbol asli dan pertanyaan
                    yang dijawab, lalu buka langsung pada cakupan wilayah perencanaan.
                  </p>
                </div>
              </div>

              <div className="theme-explorer-grid">
                <div className="theme-primary-stack" role="group" aria-label="Pilihan peta utama">
                  {landingThemes.map((theme) => {
                    const active = theme.id === selectedTheme.id;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        className="theme-card-btn"
                        aria-pressed={active}
                        onClick={() => setSelectedThemeId(theme.id)}
                      >
                        <div>
                          <div className="theme-card-top">
                            <span className="theme-card-group">{theme.group}</span>
                            <span className="theme-card-count">
                              {theme.layers.length} layer tematik
                            </span>
                          </div>
                          <div className="theme-card-title-lg" style={{ marginTop: 8 }}>
                            {theme.title}
                          </div>
                          <p className="theme-card-question-lg">{theme.question}</p>
                        </div>
                        <p className="theme-card-summary">{theme.description}</p>
                      </button>
                    );
                  })}
                </div>

                <article className="theme-detail-card" aria-live="polite">
                  <div className="preview-frame">
                    {selectedPreviewUrl && !failedImages[`${selectedTheme.id}-${colorTheme}`] ? (
                      <img
                        key={`${selectedTheme.id}-${colorTheme}`}
                        src={selectedPreviewUrl}
                        alt={selectedTheme.previewAlt}
                        onError={() =>
                          setFailedImages((p) => ({
                            ...p,
                            [`${selectedTheme.id}-${colorTheme}`]: true
                          }))
                        }
                      />
                    ) : (
                      <div className="preview-fallback">
                        <strong>{selectedTheme.title}</strong>
                        <span>{catalog.site.regionShort}</span>
                        <small>
                          Cuplikan gambar belum tersedia; tombol di bawah tetap membuka tema ini.
                        </small>
                      </div>
                    )}
                  </div>

                  <div className="theme-detail-body">
                    <div className="theme-detail-head">
                      <div>
                        <span className="badge-pill badge-accent">{selectedTheme.group}</span>
                        <h3>{selectedTheme.title}</h3>
                      </div>
                      <span className="version-chip">
                        {selectedTheme.layers.length} + {catalog.baseLayers.length} layer
                      </span>
                    </div>

                    <p className="theme-question">{selectedTheme.question}</p>
                    <p className="theme-desc">{selectedTheme.description}</p>

                    {sampleClasses.length > 0 && (
                      <div>
                        <div className="source-item-label" style={{ marginBottom: 7 }}>
                          Contoh simbol asli pada tema ini
                        </div>
                        <div className="theme-legend-strip">
                          {sampleClasses.map((item, idx) => (
                            <span key={`${item.layer.id}-${idx}`} className="legend-chip">
                              <SymbolSwatch
                                symbol={item.symbol}
                                geometry={item.layer.geometry}
                                version={catalog.version}
                                size={18}
                              />
                              <span>{item.label}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="hero-cta-row" style={{ marginTop: 4 }}>
                      <a
                        href={openSelectedThemeUrl}
                        className="btn btn-primary"
                        onClick={(e) => handleLinkClick(e, openSelectedThemeUrl)}
                      >
                        <span>Buka tema ini</span>
                        <IconArrowRight size={16} />
                      </a>
                      <span style={{ fontSize: '0.82rem', color: 'var(--lp-ink-3)' }}>
                        Membuka layer &amp; cakupan persis seperti pratinjau
                      </span>
                    </div>
                  </div>
                </article>
              </div>
            </section>
          )}

          {/* 3. Cara pakai */}
          <section id="cara-pakai" className="section-block" aria-labelledby="cara-heading">
            <div className="section-header-row">
              <div>
                <div className="section-kicker">Panduan Singkat</div>
                <h2 id="cara-heading" className="section-heading">
                  Cara memakai peta ini
                </h2>
                <p className="section-lead">
                  Dirancang untuk warga di lapangan maupun perencana wilayah — langsung dibuka di HP
                  dan desktop tanpa akun.
                </p>
              </div>
            </div>

            <div className="steps-grid">
              <div className="step-card">
                <span className="step-num">01</span>
                <h3>Kenali wilayah &amp; pilih tema</h3>
                <p>
                  Buka peta wilayah perencanaan atau langsung masuk ke <strong>Pola Ruang</strong>{' '}
                  dan <strong>Struktur Ruang</strong> dengan simbol asli SHP.
                </p>
              </div>
              <div className="step-card">
                <span className="step-num">02</span>
                <h3>Cari lokasi &amp; baca detail</h3>
                <p>
                  Ketik nama desa, jalan, atau fasilitas, lalu ketuk simbol di peta untuk membaca
                  arti kategori, atribut, sumber, dan status tanggal datanya.
                </p>
              </div>
              <div className="step-card">
                <span className="step-num">03</span>
                <h3>Saring area &amp; bagikan tautan</h3>
                <p>
                  Pilih kecamatan atau desa pada tab <strong>Filter</strong> untuk menghitung objek
                  unik per kelas, lalu kirim tautan tampilan yang sama ke rekan rapat.
                </p>
              </div>
            </div>
          </section>

          {/* 4. Periksa sumber */}
          <section className="section-block" aria-labelledby="sumber-heading">
            <div className="section-header-row" style={{ marginBottom: 18 }}>
              <div>
                <div className="section-kicker">Transparansi &amp; Rujukan</div>
                <h2 id="sumber-heading" className="section-heading">
                  Sumber dan keterangan data
                </h2>
                <p className="section-lead">
                  Periksa penyusun, cakupan wilayah, waktu pendataan, dan izin sebelum memakai peta
                  dalam rapat atau pekerjaan lapangan.
                </p>
              </div>
            </div>

            <div className="source-ledger">
              <div className="source-grid">
                <div className="source-cell">
                  <span className="source-icon-badge">
                    <IconDatabase size={17} />
                  </span>
                  <div className="source-item-label">Penyusun</div>
                  <div className="source-item-value">{catalog.site.compiler}</div>
                </div>

                <div className="source-cell">
                  <span className="source-icon-badge">
                    <IconMap size={17} />
                  </span>
                  <div className="source-item-label">Cakupan wilayah</div>
                  <div className="source-item-value">{catalog.site.coverage}</div>
                </div>

                <div className="source-cell">
                  <span className="source-icon-badge">
                    <IconCalendar size={17} />
                  </span>
                  <div className="source-item-label">Waktu pendataan</div>
                  <div className="source-item-value">
                    <span className="empty-value">Tanggal belum tersedia</span>
                  </div>
                </div>

                <div className="source-cell">
                  <span className="source-icon-badge">
                    <IconShieldCheck size={17} />
                  </span>
                  <div className="source-item-label">Versi &amp; tanggal terbit</div>
                  <div className="source-item-value">
                    <strong>{catalog.version}</strong> ·{' '}
                    {formatDateId(catalog.publishedAt ?? catalog.builtAt)}
                  </div>
                </div>
              </div>

              <div className="source-footer-bar">
                <span style={{ fontSize: '0.84rem', color: 'var(--lp-ink-2)' }}>
                  Rujukan: {catalog.site.report}. Hak guna:{' '}
                  <strong>Tampil saja, untuk keperluan akademik</strong>.
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setAboutOpen(true)}
                >
                  Tentang data &amp; daftar layer ({catalog.layers.length})
                </button>
              </div>
            </div>
          </section>
        </div>
      </main>

      {aboutOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="about-data-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAboutOpen(false);
          }}
        >
          <div className="modal-card" style={{ color: 'var(--ink)' }}>
            <div className="modal-head">
              <h2 id="about-data-title">Tentang Data &amp; Keterbatasan Cakupan</h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ color: 'var(--ink-secondary)' }}
                onClick={() => setAboutOpen(false)}
              >
                <IconClose size={15} />
                <span>Tutup</span>
              </button>
            </div>
            <div className="modal-body">
              <div className="banner banner-info">
                <span>
                  Versi katalog: <strong>{catalog.version}</strong> · Diterbitkan{' '}
                  {formatDateId(catalog.publishedAt ?? catalog.builtAt)} oleh{' '}
                  {catalog.publisher}. Validasi F08:{' '}
                  <strong>
                    {catalog.validation.summary.passedLayers}/
                    {catalog.validation.summary.totalLayers} layer valid
                  </strong>{' '}
                  ({catalog.validation.summary.totalFeatures.toLocaleString('id-ID')} fitur).
                </span>
              </div>

              <div style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                <p style={{ margin: '0 0 8px' }}>
                  <strong>Cakupan:</strong> {catalog.site.coverage}. Pencarian alamat eksternal
                  (Nominatim OpenStreetMap) dibatasi pada wilayah {catalog.site.addressCoverage}.
                </p>
                <p style={{ margin: 0 }}>
                  <strong>Waktu pendataan vs tanggal terbit:</strong> Waktu pendataan sumber belum
                  tercatat pada berkas asli sehingga ditampilkan sebagai{' '}
                  <em>Tanggal belum tersedia</em>, terpisah dari tanggal terbit katalog.
                </p>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Layer</th>
                      <th>Fitur</th>
                      <th>CRS Asal</th>
                      <th>Izin &amp; Catatan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {catalog.layers.map((layer) => (
                      <tr key={layer.id}>
                        <td>
                          <strong>{layer.title}</strong>
                          <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                            {layer.metadata.source}
                          </div>
                        </td>
                        <td>{layer.featureCount.toLocaleString('id-ID')}</td>
                        <td>
                          <code>{layer.metadata.crsOriginal}</code>
                        </td>
                        <td>
                          <div>{layer.metadata.license}</div>
                          {layer.metadata.filterNote && (
                            <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                              {layer.metadata.filterNote}
                            </div>
                          )}
                          {layer.metadata.crsNote && (
                            <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                              {layer.metadata.crsNote}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
