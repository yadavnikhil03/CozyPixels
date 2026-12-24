import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { LuArrowLeft, LuChevronLeft, LuChevronRight, LuDownload, LuHeart, LuLock, LuMonitor } from 'react-icons/lu';
import { imageUrl, isLive, isVideo, titleOf } from '../lib/catalog.js';
import { isWindows } from '../lib/tauri.js';
import { useCachedImage } from '../hooks/useCachedImage.js';
import { useFocusTrap } from '../hooks/useFocusTrap.js';
import { PixelLoader } from './Brand.jsx';

function Stage({ wallpaper }) {
  const [state, setState] = useState('loading');
  const src = useCachedImage(imageUrl(wallpaper));
  const media = {
    className: 'preview__media',
    'data-ready': state === 'ready',
    src: src ?? undefined,
    onError: () => setState('error'),
  };
  return (
    <>
      {isVideo(wallpaper) ? (
        <video {...media} autoPlay loop muted playsInline onLoadedData={() => setState('ready')} />
      ) : (
        <img {...media} alt={titleOf(wallpaper)} onLoad={() => setState('ready')} />
      )}
      {state === 'loading' && (
        <div className="preview__status">
          <PixelLoader label="Loading wallpaper" />
        </div>
      )}
      {state === 'error' && <div className="preview__status">Couldn't load this wallpaper</div>}
    </>
  );
}

/** Fills the window so the wallpaper is seen the way it will look on the desktop. */
export function Preview({ wallpaper, favorite, busy, onClose, onNext, onPrevious, actions }) {
  const ref = useFocusTrap(onClose);
  const title = titleOf(wallpaper);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'ArrowRight') onNext?.();
      if (e.key === 'ArrowLeft') onPrevious?.();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onNext, onPrevious]);

  return (
    <motion.div
      ref={ref}
      className="preview"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview of ${title}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <Stage key={wallpaper.path} wallpaper={wallpaper} />

      <button className="btn btn--glass preview__back" onClick={onClose}>
        <LuArrowLeft size={16} /> Back
      </button>
      <button className="preview__nav preview__nav--prev" onClick={onPrevious} disabled={!onPrevious} aria-label="Previous wallpaper">
        <LuChevronLeft size={22} />
      </button>
      <button className="preview__nav preview__nav--next" onClick={onNext} disabled={!onNext} aria-label="Next wallpaper">
        <LuChevronRight size={22} />
      </button>

      <div className="preview__bar">
        <div className="preview__meta">
          <strong>{title}</strong>
          <span>{wallpaper.category}</span>
        </div>
        <button className="icon-btn" aria-pressed={favorite} onClick={() => actions.favorite(wallpaper)} aria-label="Favorite" title="Favorite">
          <LuHeart size={18} fill={favorite ? 'currentColor' : 'none'} />
        </button>
        <button className="icon-btn" onClick={() => actions.download(wallpaper)} aria-label="Save a copy" title="Save a copy">
          <LuDownload size={18} />
        </button>
        {isWindows && !isLive(wallpaper) && (
          <button className="btn" onClick={() => actions.setLockScreen(wallpaper)} disabled={Boolean(busy)}>
            {busy === 'lock' ? <PixelLoader /> : <LuLock size={15} />}
            Set lock screen
          </button>
        )}
        <button className="btn btn--primary" data-autofocus onClick={() => actions.set(wallpaper)} disabled={Boolean(busy)}>
          {busy === 'desktop' ? <PixelLoader /> : <LuMonitor size={16} />}
          Set as wallpaper
        </button>
      </div>
    </motion.div>
  );
}
