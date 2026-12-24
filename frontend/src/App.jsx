import React, { useState, useEffect, useCallback, useRef, useDeferredValue, useMemo } from 'react';
import { LazyMotion, domAnimation, m, AnimatePresence } from 'motion/react';
import { LuGithub, LuWind, LuRotateCcw, LuChevronRight, LuChevronLeft, LuCopy, LuCheck, LuImage, LuTrees, LuBuilding, LuMoon, LuSun, LuPalette, LuLayoutGrid, LuDownload, LuSearch, LuSparkles } from 'react-icons/lu';
import useEmblaCarousel from 'embla-carousel-react';
import Autoplay from 'embla-carousel-autoplay';
import SanctuaryMode from './components/SanctuaryMode';
import FaqSection from './components/FaqSection';
import FeaturedCollections from './components/FeaturedCollections';
import CraftSection from './components/CraftSection';
import './index.css';

const STATIC_URL = import.meta.env.PROD ? 'https://cdn.jsdelivr.net/gh/yadavnikhil03/CozyPixels@main/frontend/public' : '';
const imageUrl = (path) => `${STATIC_URL}${path.startsWith('/') ? path : `/${path}`}`;

// The CDN is another origin, where browsers ignore the `download` attribute, so fetch the file first.
const saveWallpaper = async (wallpaper) => {
  const response = await fetch(imageUrl(wallpaper.path));
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = wallpaper.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const DownloadButton = ({ wallpaper, onShowToast, className, children }) => {
  const [saving, setSaving] = useState(false);
  const save = async (e) => {
    e.stopPropagation();
    setSaving(true);
    try {
      await saveWallpaper(wallpaper);
      onShowToast('Wallpaper saved', 'download');
    } catch (err) {
      console.error('Download failed:', err);
      onShowToast("Couldn't download this wallpaper. Try again.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <button type="button" className={className} onClick={save} disabled={saving} title="Download" aria-label={`Download ${wallpaper.name}`}>
      {children}
    </button>
  );
};

const detectBrowser = () => {
  const ua = window.navigator.userAgent;
  if (ua.indexOf("Edg") > -1) return { name: 'Edge', url: 'edge://extensions' };
  if (ua.indexOf("OPR") > -1 || ua.indexOf("Opera") > -1) return { name: 'Opera', url: 'opera://extensions' };
  if (ua.indexOf("Brave") > -1 || (navigator.brave && navigator.brave.isBrave)) return { name: 'Brave', url: 'brave://extensions' };
  return { name: 'Chrome', url: 'chrome://extensions' };
};

const promoSectionVariants = {
  hidden: { opacity: 0, y: 40 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.8,
      ease: [0.22, 1, 0.36, 1],
      staggerChildren: 0.12,
      delayChildren: 0.12,
    },
  },
};

const promoItemVariants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, ease: 'easeOut' },
  },
};

const modalBackdropVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.22 } },
  exit: { opacity: 0, transition: { duration: 0.18 } },
};

const modalCardVariants = {
  hidden: { opacity: 0, y: 28, scale: 0.96 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { type: 'spring', stiffness: 220, damping: 22 },
  },
  exit: { opacity: 0, y: 18, scale: 0.98, transition: { duration: 0.16 } },
};

const ExtensionModal = ({ onClose, browser }) => {
  const [copied, setCopied] = useState(false);

  const copyUrl = () => {
    navigator.clipboard.writeText(browser.url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <m.div
      className="lightbox-overlay extension-modal-overlay"
      onClick={onClose}
      variants={modalBackdropVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
    >
      <m.div
        className="extension-modal-content"
        onClick={(e) => e.stopPropagation()}
        variants={modalCardVariants}
      >
        <button type="button" className="lightbox-close" onClick={onClose}>
          <span className="material-symbols-outlined" style={{ fontSize: 18 }}>close</span>
        </button>

        <div className="modal-header">
          <div className="modal-icon">
            <LuDownload />
          </div>
          <h3>Activate for {browser.name}</h3>
          <p>Almost there! Just 2 quick steps to activate your sanctuary.</p>
        </div>

        <div className="installation-steps">
          <div className="step-item">
            <div className="step-num">1</div>
            <div className="step-text">
              <strong>Open Extensions Page</strong>
              <p>Copy this address and paste it into a new tab:</p>
              <button type="button" className="copy-url-bar" style={{ width: '100%', fontFamily: 'inherit', fontSize: 'inherit', textAlign: 'left' }} onClick={copyUrl}>
                <code>{browser.url}</code>
                {copied ? <LuCheck style={{ color: '#27c93f' }} /> : <LuCopy />}
              </button>
            </div>
          </div>

          <div className="step-item">
            <div className="step-num">2</div>
            <div className="step-text">
              <strong>Load Unpacked Sanctuary</strong>
              <p>
                Enable <strong>Developer mode</strong>, click <strong>Load unpacked</strong>,
                and select the folder you just downloaded.
              </p>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="promo-btn primary" style={{ width: '100%' }} onClick={onClose}>
            I've loaded the Engine!
          </button>
        </div>
      </m.div>
    </m.div>
  );
};


const Header = ({ totalCount }) => {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={`header ${scrolled ? 'scrolled' : ''}`}>
      <div className="container flex items-center justify-between w-full">
        <a href="/" className="logo-text">CozyPixels</a>
        <div className="header-actions">
          <a href="/about" className="header-link">About Us</a>
          <a href="/faq" className="header-link">FAQ</a>
          <a href="/contact" className="header-link">Contact</a>
          {totalCount > 0 && (
            <span className="wallpaper-count-header">
              {totalCount} wallpapers
            </span>
          )}
        </div>
      </div>
    </header>
  );
};


const HERO_WALLPAPERS = [
  'Nord/Pixel%20Art/pixelcity.png',
  'Nord/Pixel%20Art/pixelmoon.webp',
  'Catppuccin/Abstract%20%26%20Artistic/galaxy-waves.webp',
  'Catppuccin/Abstract%20%26%20Artistic/cartoon-castle.webp',
  'Catppuccin/Abstract%20%26%20Artistic/dark-waves.webp',
  'Catppuccin/Abstract%20%26%20Artistic/droplets.webp',
  'Nord/Abstract%20%26%20Artistic/ign_FluidifiedST-1.webp',
  'Nord/Abstract%20%26%20Artistic/ign_MaterialMountains-1.webp',
  'Nord/Abstract%20%26%20Artistic/ign_nordic_rose.png',
];

const Hero = () => (
  <div className="hero-wrapper">
    <div className="hero-bg-gradient" />
    <div className="hero-orb hero-orb-1" />
    <div className="hero-orb hero-orb-2" />
    <div className="hero-orb hero-orb-3" />

    <div id="about" className="hero-split-container">
      {/* LEFT: Text content */}
      <m.div
        className="hero-left"
        initial={{ opacity: 0, x: -30 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
      >
        <h1 className="hero-title-split">
          <span className="hero-title-line">Your <span className="hero-title-accent">Serene</span></span>
          <span className="hero-title-line">Space Starts Here</span>
        </h1>
        <h2 className="hero-seo-sub">
          Free 4K Minimalist Wallpapers for PC and Mobile
        </h2>

        <m.p
          className="hero-subtitle-split"
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.7 }}
        >
          Minimalist wallpapers, obsessively curated. Pick your vibe,
          transform your desktop into a place you actually want to look at.
        </m.p>

        <m.div
          className="hero-actions-row"
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6, duration: 0.7 }}
        >
          <a href="#gallery" className="hero-cta-primary">
            Browse Wallpapers <LuChevronRight />
          </a>
          <a
            href="https://github.com/yadavnikhil03"
            target="_blank"
            rel="noopener noreferrer"
            className="creator-pill-badge"
          >
            <img src="https://github.com/yadavnikhil03.png" alt="@yadavnikhil03" className="creator-pill-avatar" />
            <span className="creator-pill-text">by <strong>@yadavnikhil03</strong></span>
            <LuGithub className="creator-pill-icon" />
          </a>
        </m.div>
      </m.div>

      {/* RIGHT: Wallpaper mosaic */}
      <m.div
        className="hero-right"
        initial={{ opacity: 0, x: 30 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
      >
        <div className="hero-mosaic">
          {HERO_WALLPAPERS.slice(0, 9).map((path, i) => (
            <m.div
              key={path}
              className={`mosaic-card mosaic-card-${i}`}
              whileHover={{ scale: 1.04, zIndex: 10 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0, transition: { delay: 0.3 + i * 0.06, duration: 0.6 } }}
            >
              <img
                src={imageUrl(path)}
                alt={`wallpaper ${i + 1}`}
                className="mosaic-img"
                loading="eager"
                decoding="async"
              />
            </m.div>
          ))}
        </div>
        <div className="hero-mosaic-fade-bottom" />
        <div className="hero-mosaic-fade-right" />
      </m.div>
    </div>
  </div>
);

const getCategoryIcon = (cat) => {
  switch (cat.toLowerCase()) {
    case 'all': return <LuLayoutGrid />;
    case 'nature': return <LuTrees />;
    case 'architecture': case 'city': return <LuBuilding />;
    case 'dark': case 'night': return <LuMoon />;
    case 'light': case 'minimal': return <LuSun />;
    case 'art': case 'abstract': return <LuPalette />;
    default: return <LuImage />;
  }
};

const CategoryFilter = ({ categories, selected, onSelect, counts }) => (
  <nav className="container filters" aria-label="Wallpaper categories">
    <button
      type="button"
      className={`filter-btn ${selected === 'All' ? 'active' : ''}`}
      onClick={() => onSelect('All')}
      aria-pressed={selected === 'All'}
    >
      {selected === 'All' && (
        <m.div
          layoutId="activeFilterBg"
          className="active-filter-bg"
          transition={{ type: 'spring', stiffness: 350, damping: 28 }}
        />
      )}
      <span className="filter-icon">{getCategoryIcon('All')}</span>
      <span className="filter-text">All Wallpapers</span>
      <span className="filter-count">{counts.total}</span>
    </button>
    {categories.map((cat) => (
      <button
        type="button"
        key={cat}
        className={`filter-btn ${selected === cat ? 'active' : ''}`}
        onClick={() => onSelect(cat)}
        aria-pressed={selected === cat}
      >
        {selected === cat && (
          <m.div
            layoutId="activeFilterBg"
            className="active-filter-bg"
            transition={{ type: 'spring', stiffness: 350, damping: 28 }}
          />
        )}
        <span className="filter-icon">{getCategoryIcon(cat)}</span>
        <span className="filter-text">{cat}</span>
        <span className="filter-count">{counts[cat] || 0}</span>
      </button>
    ))}
  </nav>
);


const MOCKUP_WALLPAPERS = [
  { path: 'Nord/Pixel%20Art/pixelcity.png', name: 'pixelcity' },
  { path: 'Nord/Pixel%20Art/pixelmoon.webp', name: 'pixelmoon' },
  { path: 'Nord/Anime%20%26%20Gaming/ign_DynamicFry-1.webp', name: 'ign_DynamicFry-1' },
  { path: 'Catppuccin/Abstract%20%26%20Artistic/galaxy-waves.webp', name: 'galaxy-waves' },
  { path: 'Catppuccin/Abstract%20%26%20Artistic/cartoon-castle.webp', name: 'cartoon-castle' },
];

const ExtensionPromo = ({ onOpenModal }) => {
  const [wallpaperIdx, setWallpaperIdx] = useState(0);
  const [fade, setFade] = useState(true);

  useEffect(() => {
    const interval = setInterval(() => {
      setFade(false);
      setTimeout(() => {
        setWallpaperIdx(i => (i + 1) % MOCKUP_WALLPAPERS.length);
        setFade(true);
      }, 250);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const currentWallpaper = MOCKUP_WALLPAPERS[wallpaperIdx];

  return (
  <m.section
    className="container apple-promo-section"
    variants={promoSectionVariants}
    initial="hidden"
    whileInView="visible"
    viewport={{ once: true, amount: 0.2 }}
  >
    <div className="apple-promo-container">
      <div className="apple-promo-bg-glow"></div>
      
      <div className="apple-promo-header">
        <m.div className="apple-promo-eyebrow" variants={promoItemVariants}>
          Apps & Extensions
        </m.div>
        <m.h2 className="apple-promo-title" variants={promoItemVariants}>
          Cozy up your<br/>workspace.
        </m.h2>
        <m.p className="apple-promo-subtitle" variants={promoItemVariants}>
          Keep the calm aesthetic going. Download our free desktop app and browser extension for a serene environment wherever you work.
        </m.p>
        <m.div className="apple-promo-actions" variants={promoItemVariants}>
          <m.button 
            className="apple-promo-btn" 
            onClick={onOpenModal}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            Install Extension
          </m.button>
          <m.a 
            className="apple-promo-btn apple-promo-btn-secondary" 
            href="https://github.com/yadavnikhil03/CozyPixels/releases/latest"
            whileHover={{ scale: 1.05, backgroundColor: 'rgba(255, 255, 255, 0.1)', borderColor: '#ffffff' }}
            whileTap={{ scale: 0.95 }}
          >
            Download Desktop App
          </m.a>
        </m.div>

        <m.div className="apple-promo-features" variants={promoItemVariants}>
          <div className="apple-feature-card">
            <LuDownload className="feature-icon" />
            <span>Fast install & startup</span>
          </div>
          <div className="apple-feature-card">
            <LuWind className="feature-icon" />
            <span>Focused new-tab layout</span>
          </div>
          <div className="apple-feature-card">
            <LuRotateCcw className="feature-icon" />
            <span>Wallpaper rotation controls</span>
          </div>
        </m.div>
      </div>

      <m.div 
        className="apple-promo-visual"
        variants={promoItemVariants}
      >
        <div className="apple-browser-mockup">
          <div className="apple-browser-header">
            <div className="apple-browser-dots">
              <span className="dot red"></span>
              <span className="dot yellow"></span>
              <span className="dot green"></span>
            </div>
            <div className="apple-browser-bar"></div>
          </div>
          <div className="apple-browser-body">
            <div 
              className="apple-browser-bg-layer"
              style={{
                backgroundImage: `url('${imageUrl(currentWallpaper.path)}')`,
                opacity: fade ? 1 : 0,
              }}
            />
            <div className="apple-browser-overlay-dark" />

            <div className="new-tab-content">
              <h1 className="new-tab-clock">17:36</h1>
              <p className="new-tab-quote">“Breathe in, breathe out.”</p>
              
              <div className="new-tab-search-mockup">
                <LuSearch style={{ fontSize: '13px', opacity: 0.8 }} />
                <span>Search the web...</span>
              </div>

              <div className="new-tab-shortcuts">
                <span className="shortcut-dot"><LuLayoutGrid /></span>
                <span className="shortcut-dot"><LuImage /></span>
                <span className="shortcut-dot"><LuWind /></span>
                <span className="shortcut-dot"><LuRotateCcw /></span>
              </div>
            </div>
            
            <div className="new-tab-footer">
              <span className="new-tab-credit">wallpaper: {currentWallpaper.name}</span>
              <span className="new-tab-brand">crafted with care</span>
            </div>
          </div>
        </div>
      </m.div>

    </div>
  </m.section>
  );
};


const EMPTY_WALLPAPERS = [];

const HorizontalShowcase = ({ wallpapers = EMPTY_WALLPAPERS, onPreview }) => {
  const showcaseWallpapers = useMemo(() => {
    return wallpapers.slice(0, 12);
  }, [wallpapers]);

  const [emblaRef, emblaApi] = useEmblaCarousel(
    { loop: true, slidesToScroll: 1 },
    [
      Autoplay({
        delay: 1300,
        stopOnInteraction: false,
        stopOnMouseEnter: false,
      }),
    ]
  );
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (!emblaApi) return;
    emblaApi.on("select", () => {
      setCurrent(emblaApi.selectedScrollSnap());
    });
  }, [emblaApi]);

  const scrollPrev = useCallback(() => emblaApi && emblaApi.scrollPrev(), [emblaApi]);
  const scrollNext = useCallback(() => emblaApi && emblaApi.scrollNext(), [emblaApi]);
  const scrollTo = useCallback((index) => emblaApi && emblaApi.scrollTo(index), [emblaApi]);

  if (!showcaseWallpapers.length) return null;

  return (
    <section className="showcase-section-drag">
      <div className="showcase-intro-block">
        <m.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="showcase-intro-label"
        >
          Curated Collection
        </m.div>
        <m.h2
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.1 }}
          className="showcase-intro-title"
        >
          The Serene Gallery
        </m.h2>
        <m.p
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.2 }}
          className="showcase-intro-desc"
        >
          Discover our hand-picked selection of minimalist artworks, perfectly framed for your digital space. Swipe to explore.
        </m.p>
      </div>

      <div className="carousel-wrapper">
        <div className="carousel-viewport" ref={emblaRef}>
          <div className="carousel-container">
            {showcaseWallpapers.map((wp, index) => (
              <div key={`${wp.path}-${index}`} className="carousel-slide">
                <m.div
                  initial={false}
                  animate={{
                    clipPath:
                      current !== index
                        ? "inset(6% 0 6% 0 round 24px)"
                        : "inset(0% 0 0% 0 round 24px)",
                  }}
                  transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                  className="carousel-card-inner"
                  onClick={() => onPreview(wp)}
                >
                  <img
                    src={`${STATIC_URL}${wp.path}`}
                    alt={wp.name}
                    className="carousel-img"
                    draggable="false"
                    loading="lazy"
                    decoding="async"
                  />
                  <div className="carousel-overlay" />
                  <div className="carousel-slide-content">
                    <p className="carousel-slide-cat">{wp.category}</p>
                    <p className="carousel-slide-title">
                      {wp.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                    </p>
                  </div>
                </m.div>
              </div>
            ))}
          </div>
        </div>

        <div className="carousel-controls">
          <button className="carousel-btn prev" aria-label="Previous slide" onClick={scrollPrev}>
            <LuChevronLeft />
          </button>
          <div className="carousel-dots">
            {showcaseWallpapers.map((_, index) => (
              <button
                key={index}
                onClick={() => scrollTo(index)}
                className={`carousel-dot ${current === index ? 'active' : ''}`}
                aria-label={`Go to slide ${index + 1}`}
              />
            ))}
          </div>
          <button className="carousel-btn next" aria-label="Next slide" onClick={scrollNext}>
            <LuChevronRight />
          </button>
        </div>
      </div>
    </section>
  );
};


const WallpaperCard = React.memo(({ wallpaper, onPreview, onShowToast }) => {
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const imageUrl = `${STATIC_URL}${wallpaper.path}`;

  const displayName = wallpaper.name
    .replace(/\.[^/.]+$/, '')
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <m.div
      layout
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className={`wallpaper-card ${isLoaded ? 'loaded' : 'loading'}`}
      onClick={() => isLoaded && onPreview(wallpaper)}
    >
      {!isLoaded && !hasError && (
        <div className="skeleton-card" style={{ position: 'absolute', inset: 0, zIndex: 1 }} />
      )}

      {hasError ? (
        <div className="wallpaper-error">
          <span className="material-symbols-outlined">broken_image</span>
          <p>Failed to load</p>
        </div>
      ) : (
        <img
          src={imageUrl}
          alt={displayName}
          loading="lazy"
          decoding="async"
          onLoad={() => setIsLoaded(true)}
          onError={() => setHasError(true)}
          style={{ opacity: isLoaded ? 1 : 0, transition: 'opacity 0.6s ease' }}
        />
      )}

      {isLoaded && (
        <div className="overlay">
          <div className="card-info">
            <span className="card-title">{wallpaper.category}</span>
            <span className="card-name">{displayName}</span>
          </div>
          <div className="card-actions">
            <DownloadButton wallpaper={wallpaper} onShowToast={onShowToast} className="download-btn">
              <span className="material-symbols-outlined">download</span>
            </DownloadButton>
          </div>
        </div>
      )}
    </m.div>
  );
});


const Lightbox = ({ wallpaper, onClose, onSanctuary, onShowToast }) => {
  const imageUrl = wallpaper ? `${STATIC_URL}${wallpaper.path}` : '';

  const displayName = wallpaper
    ? wallpaper.name
        .replace(/\.[^/.]+$/, '')
        .replace(/[-_]/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase())
    : '';

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!wallpaper) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [wallpaper]);

  if (!wallpaper) return null;

  return (
    <div className="lightbox-overlay">
      <button 
        type="button" 
        className="lightbox-backdrop-btn" 
        onClick={onClose} 
        aria-label="Close lightbox"
      />
      <img src={imageUrl} alt="" className="lightbox-ambient-bg" />
      <div className="lightbox-content" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="lightbox-close" onClick={onClose}>
          <span className="material-symbols-outlined" style={{ fontSize: 18 }}>close</span>
        </button>
        <img src={imageUrl} alt={displayName} className="lightbox-main-img" />
        <div className="lightbox-footer">
          <div className="lightbox-info">
            <span className="lightbox-title" title={displayName}>{displayName}</span>
            <span className="lightbox-category">{wallpaper.category}</span>
          </div>
          <DownloadButton wallpaper={wallpaper} onShowToast={onShowToast} className="lightbox-download">
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>download</span>
            Download
          </DownloadButton>
          <button
            type="button"
            className="lightbox-sanctuary-btn"
            onClick={() => onSanctuary(wallpaper)}
            title="Enter Focus Sanctuary"
          >
            <LuWind />
            Sanctuary
          </button>
        </div>

      </div>
    </div>
  );
};

const scrollUp = () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

const Footer = () => (
  <footer className="site-footer">
    <div className="footer-brand">
      <a href="/" className="logo-text" style={{ fontSize: '2rem' }}>CozyPixels</a>
      <p className="footer-tagline">
        Curating the most serene 4K wallpapers for your aesthetic workspace.
      </p>
    </div>
    
    <div className="footer-seo-block">
      <p>
        CozyPixels is your ultimate destination for high-resolution <strong>4K wallpapers for PC</strong>, mobile, and tablets. Explore our carefully curated collections of <strong>minimalist desktop backgrounds</strong>, <strong>aesthetic mobile wallpapers</strong>, and exclusive developer themes like Catppuccin, Nord, and One Dark. Whether you are searching for a serene landscape for your Windows setup, a sleek dark mode wallpaper for macOS, or an aesthetic lock screen for your iPhone or Android device, CozyPixels provides the perfect visual sanctuary.
      </p>
    </div>
    
    <div className="footer-links">
      <a href="/about" className="footer-link">About Us</a>
      <a href="/faq" className="footer-link">FAQ</a>
      <a href="/privacy" className="footer-link">Privacy Policy</a>
      <a href="/terms" className="footer-link">Terms & Conditions</a>
      <a href="/contact" className="footer-link">Contact</a>
    </div>
    
    <div className="footer-divider"></div>
    
    <p className="footer-copyright">
      © 2026 CozyPixels. Crafted for serenity.
    </p>
  </footer>
);


const ScrollToTop = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 400);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <button
      type="button"
      className={`scroll-top-btn ${visible ? 'visible' : ''}`}
      onClick={scrollUp}
      aria-label="Scroll to top"
      title="Back to top"
    >
      <span className="material-symbols-outlined">arrow_upward</span>
    </button>
  );
};


// The catalog lists identical images once per category; show each only once per view.
const withoutDuplicates = (list) => {
  const seen = new Set();
  return list.filter((w) => {
    const key = w.duplicateOf ?? w.path;
    return !seen.has(key) && seen.add(key);
  });
};

function getWallpapers(callback) {
  fetch('/wallpapers.json')
    .then(res => {
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
      return res.json();
    })
    .then(data => {
      if (Array.isArray(data)) {
        callback(data);
      } else {
        console.error('Data is not an array:', data);
      }
    })
    .catch((err) => {
      console.error('Error fetching wallpapers:', err);
    });
}

function App() {
  const [wallpapers, setWallpapers] = useState([]);
  const [category, setCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);

  const [uiState, setUiState] = useState({
    previewWallpaper: null,
    sanctuaryWallpaper: null,
    showExtensionModal: false,
    browserInfo: { name: 'Chrome', url: 'chrome://extensions' },
    toast: null,
    displayCount: 30
  });
  const { previewWallpaper, sanctuaryWallpaper, showExtensionModal, browserInfo, toast, displayCount } = uiState;
  const setPreviewWallpaper = useCallback((val) => setUiState(prev => ({ ...prev, previewWallpaper: val })), []);
  const setSanctuaryWallpaper = useCallback((val) => setUiState(prev => ({ ...prev, sanctuaryWallpaper: val })), []);
  const setShowExtensionModal = useCallback((val) => setUiState(prev => ({ ...prev, showExtensionModal: val })), []);
  const setBrowserInfo = useCallback((val) => setUiState(prev => ({ ...prev, browserInfo: val })), []);
  const setToast = useCallback((val) => setUiState(prev => ({ ...prev, toast: typeof val === 'function' ? val(prev.toast) : val })), []);
  const setDisplayCount = useCallback((val) => setUiState(prev => ({ ...prev, displayCount: typeof val === 'function' ? val(prev.displayCount) : val })), []);
  const loaderRef = useRef(null);

  const toastTimeoutRef = useRef(null);

  const showToast = useCallback((msg, type = 'default') => {
    setToast({ message: msg, type });
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = setTimeout(() => setToast(null), 3000);
  }, [setToast]);

  const handleSearchChange = useCallback((val) => {
    setSearchQuery(val);
    setDisplayCount(30);
  }, [setSearchQuery, setDisplayCount]);

  const handleCategoryChange = useCallback((cat) => {
    setCategory(cat);
    setDisplayCount(30);
  }, [setCategory, setDisplayCount]);

  const enterSanctuary = (wallpaper) => {
    setPreviewWallpaper(null);
    setSanctuaryWallpaper(`${STATIC_URL}${wallpaper.path}`);
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(e => console.log(e));
    }
    showToast("Entering Sanctuary Mode", "sanctuary");
  };

  const handleExtensionInstall = () => {
    const browser = detectBrowser();
    setBrowserInfo(browser);

    const downloadUrl = '/cozy-engine.zip';
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = 'cozy-engine.zip';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setShowExtensionModal(true);
  };

  useEffect(() => {
    // Search engines link here with ?q=, as declared in the page's structured data.
    const query = new URLSearchParams(window.location.search).get('q');
    let applied = false;
    getWallpapers((list) => {
      setWallpapers(list);
      if (!query || applied) return;
      applied = true;
      handleSearchChange(query);
      document.getElementById('gallery')?.scrollIntoView();
    });
  }, [handleSearchChange]);


  const categories = Array.isArray(wallpapers) ? [...new Set(wallpapers.map((w) => w.category))] : [];

  const counts = useMemo(() => {
    const result = { total: withoutDuplicates(wallpapers).length };
    for (const cat of new Set(wallpapers.map((w) => w.category))) {
      result[cat] = withoutDuplicates(wallpapers.filter((w) => w.category === cat)).length;
    }
    return result;
  }, [wallpapers]);

  const inCategory = useMemo(
    () => withoutDuplicates(category === 'All' ? wallpapers : wallpapers.filter((w) => w.category === category)),
    [wallpapers, category],
  );
  const filteredWallpapers = inCategory.filter((w) => {
    if (!deferredSearchQuery.trim()) return true;
    const q = deferredSearchQuery.toLowerCase();
    return (
      w.name.toLowerCase().includes(q) ||
      w.category.toLowerCase().includes(q)
    );
  });

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        setDisplayCount(prev => prev + 30);
      }
    }, { threshold: 0.1, rootMargin: '400px' });

    const currentRef = loaderRef.current;
    if (currentRef) observer.observe(currentRef);

    return () => {
      if (currentRef) observer.unobserve(currentRef);
    };
  }, [filteredWallpapers.length, setDisplayCount]);

  const closeLightbox = useCallback(() => setPreviewWallpaper(null), [setPreviewWallpaper]);


  return (
    <LazyMotion features={domAnimation}>
      <div>
      <Header totalCount={counts.total} />
      <main>
        <Hero />

        <HorizontalShowcase
          wallpapers={wallpapers}
          onPreview={setPreviewWallpaper}
        />
        <CraftSection />
        <FeaturedCollections />
        <ExtensionPromo onOpenModal={handleExtensionInstall} />

        <div id="gallery" className="container" style={{ paddingTop: '8px', paddingBottom: '16px' }}>
          <m.div
            className="search-wrapper"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.3, duration: 0.5 }}
          >
            <span className="material-symbols-outlined search-icon">search</span>
            <input
              type="text"
              aria-label="Search wallpapers"
              placeholder="Search wallpapers..."
              className="search-input"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
            />
          </m.div>
        </div>

        <CategoryFilter
          categories={categories}
          selected={category}
          onSelect={handleCategoryChange}
          counts={counts}
        />
        <section className="container gallery" aria-label="Wallpapers collection">
          <h2 className="sr-only">High Resolution Wallpaper Gallery</h2>
          <AnimatePresence mode="popLayout">
            {filteredWallpapers.slice(0, displayCount).map((w) => (
              <WallpaperCard
                key={w.path}
                wallpaper={w}
                onPreview={setPreviewWallpaper}
                onShowToast={showToast}
              />
            ))}
          </AnimatePresence>
          {filteredWallpapers.length > displayCount && (
            <div ref={loaderRef} className="loader" style={{ gridColumn: '1 / -1', height: '100px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span className="material-symbols-outlined spin" style={{ animation: 'spin 1s linear infinite' }}>sync</span>
              <span style={{ marginLeft: '12px' }}>Loading more wallpapers...</span>
            </div>
          )}
          {filteredWallpapers.length === 0 && (
            <div className="loader" style={{ gridColumn: '1 / -1' }}>
              No wallpapers found — try a different search or category.
            </div>
          )}
        </section>
        <FaqSection />
      </main>
      <Footer />
      <ScrollToTop />
      <AnimatePresence>
        {previewWallpaper && (
          <Lightbox
            wallpaper={previewWallpaper}
            onClose={closeLightbox}
            onSanctuary={enterSanctuary}
            onShowToast={showToast}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {sanctuaryWallpaper && (
          <SanctuaryMode
            wallpaper={sanctuaryWallpaper}
            onClose={() => {
              setSanctuaryWallpaper(null);
              if (document.exitFullscreen && document.fullscreenElement) {
                document.exitFullscreen().catch(e => console.log(e));
              }
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showExtensionModal && (
          <ExtensionModal
            browser={browserInfo}
            onClose={() => setShowExtensionModal(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <m.div
            className="dynamic-island-toast"
            initial={{ opacity: 0, x: "-50%", y: -40, scale: 0.8, filter: 'blur(10px)' }}
            animate={{ opacity: 1, x: "-50%", y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, x: "-50%", y: -40, scale: 0.8, filter: 'blur(10px)' }}
            transition={{ type: 'spring', stiffness: 400, damping: 25 }}
          >
            <div className="dynamic-island-content">
              <span className="dynamic-island-icon">
                {toast.type === 'download' ? <LuCheck /> : <LuSparkles />}
              </span>
              <span className="dynamic-island-text">{toast.message}</span>
            </div>
          </m.div>
        )}
      </AnimatePresence>

      </div>
    </LazyMotion>
  );
}

export default App;
