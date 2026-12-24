import React, { useState, useMemo, useRef, useEffect } from 'react';
import { LuImage, LuRefreshCw, LuMonitor, LuDownload, LuStar, LuTrash, LuPlay } from 'react-icons/lu';
import { formatWallpaperName } from '../utils.js';
import { useCachedImage } from '../useCachedImage.js';
import { STATIC_URL } from '../constants.js';

export const WallpaperCard = React.memo(({ wallpaper, onSetWallpaper, onPreview, onDownload, setting, isFavorite, onToggleFavorite, onDelete, selectionMode, isSelected, onToggleSelect }) => {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [imageFallback, setImageFallback] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [inView, setInView] = useState(() => typeof IntersectionObserver === 'undefined');
  const cardRef = useRef(null);
  const videoRef = useRef(null);

  const baseImageUrl = useMemo(() =>
    wallpaper.path.startsWith('http') || wallpaper.path.startsWith('asset://')
      ? wallpaper.path
      : `${STATIC_URL}${wallpaper.path}`,
    [wallpaper.path]
  );

  const cachedImageUrl = useCachedImage(baseImageUrl, wallpaper.realPath || null);
  const imageUrl = imageFallback ? baseImageUrl : cachedImageUrl;

  const handleImageError = () => {
    if (!imageFallback && cachedImageUrl && cachedImageUrl !== baseImageUrl) {
      setImageFallback(true);
      setLoaded(false);
    } else {
      setError(true);
    }
  };

  const displayName = useMemo(() => formatWallpaperName(wallpaper.name), [wallpaper.name]);

  const isVideo = useMemo(() => {
    const p = wallpaper.path.toLowerCase();
    return p.endsWith('.mp4') || p.endsWith('.webm') || p.endsWith('.mkv');
  }, [wallpaper.path]);

  // Append #t=0.1 media fragment so WebView2 decodes a crisp thumbnail frame instead of staying black.
  const videoThumbUrl = useMemo(() => {
    if (!isVideo || !imageUrl) return imageUrl;
    if (imageUrl.includes('#')) return imageUrl;
    return `${imageUrl}#t=0.1`;
  }, [isVideo, imageUrl]);

  // Gate video decoder creation to cards near the viewport to keep folders snappy.
  useEffect(() => {
    if (!isVideo || inView) return undefined;
    const node = cardRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: '250px' },
    );
    io.observe(node);
    return () => io.disconnect();
  }, [isVideo, inView]);

  const shouldMountVideo = inView || isHovered;

  useEffect(() => {
    const syncPlayback = () => {
      if (!videoRef.current) return;
      if (isHovered && !document.hidden) {
        videoRef.current.play().catch(() => {});
      } else {
        videoRef.current.pause();
      }
    };
    syncPlayback();
    document.addEventListener('visibilitychange', syncPlayback);
    return () => document.removeEventListener('visibilitychange', syncPlayback);
  }, [isHovered, shouldMountVideo]);

  return (
    <div
      ref={cardRef}
      className={`card ${selectionMode ? 'selection-mode' : ''} ${isSelected ? 'selected' : ''}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={() => {
        if (selectionMode) {
          onToggleSelect(wallpaper);
        } else if (loaded || isVideo) {
          onPreview(wallpaper);
        }
      }}
      onDoubleClick={() => !selectionMode && (loaded || isVideo) && onSetWallpaper(wallpaper)}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); (loaded || isVideo) && onPreview(wallpaper); } }}
      role="button"
      tabIndex={0}
      aria-label={`${displayName} — ${wallpaper.category}`}
    >
      {selectionMode && (
        <div className="card__checkbox">
          <div className={`checkbox__inner ${isSelected ? 'checked' : ''}`}></div>
        </div>
      )}
      {!loaded && !error && <div className="card__skeleton" />}
      {error ? (
        <div className="card__error"><LuImage size={22} /><span>Failed to load</span></div>
      ) : isVideo ? (
        shouldMountVideo ? (
          <video
            ref={videoRef}
            src={videoThumbUrl}
            className="card__img"
            loop
            muted
            playsInline
            preload="metadata"
            onLoadedMetadata={() => setLoaded(true)}
            onLoadedData={() => setLoaded(true)}
            onError={handleImageError}
          />
        ) : null
      ) : imageUrl ? (
        <img
          src={imageUrl}
          alt={displayName}
          onLoad={() => setLoaded(true)}
          onError={handleImageError}
          className="card__img"
          loading="lazy"
          decoding="async"
        />
      ) : null}

      {isVideo && (
        <div style={{ position: 'absolute', top: '10px', left: '10px', background: 'rgba(0,0,0,0.6)', padding: '4px 8px', borderRadius: '12px', zIndex: 5 }}>
          <LuPlay size={14} color="#fff" />
        </div>
      )}
      {loaded && (
        <div className="card__overlay">
          <div className="card__meta">
            <span className="card__cat">{wallpaper.category}</span>
            <span className="card__name">{displayName}</span>
          </div>
          <div className="card__actions">
            <button
              className={`card__btn card__btn--set ${isFavorite ? 'active-star' : ''}`}
              onClick={e => { e.stopPropagation(); onToggleFavorite(wallpaper); }}
              title="Toggle Favorite"
            >
              <LuStar size={15} fill={isFavorite ? 'currentColor' : 'none'} />
            </button>
            <button
              className={`card__btn card__btn--set ${setting ? 'loading' : ''}`}
              onClick={e => { e.stopPropagation(); onSetWallpaper(wallpaper); }}
              title="Set as Wallpaper (Double-click card)"
              disabled={setting}
            >
              {setting ? <LuRefreshCw size={15} className="spin" /> : <LuMonitor size={15} />}
            </button>
            {wallpaper.category.startsWith('Local:') ? (
              <button
                className="card__btn card__btn--danger"
                onClick={e => { e.stopPropagation(); onDelete && onDelete(wallpaper); }}
                title="Delete local wallpaper"
              >
                <LuTrash size={15} />
              </button>
            ) : cachedImageUrl && cachedImageUrl.startsWith('asset://') ? (
              <button
                className="card__btn card__btn--danger"
                onClick={e => { e.stopPropagation(); onDelete && onDelete(wallpaper, true); }}
                title="Remove from Cache"
              >
                <LuTrash size={15} />
              </button>
            ) : (
              <button
                className="card__btn"
                onClick={e => { e.stopPropagation(); onDownload(wallpaper); }}
                title="Download"
              >
                <LuDownload size={15} />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
});
