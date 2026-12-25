import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { LuArrowLeft, LuChevronLeft, LuChevronRight, LuDownload, LuExternalLink, LuHeart, LuLock, LuPackage, LuHardDriveDownload, LuMonitor, LuSlidersHorizontal, LuTrash2 } from 'react-icons/lu';
import { imageUrl, isLive, isVideo, titleOf } from '../lib/catalog.js';
import { isImported, isLively, REACTS, saveSettings, settingsFor } from '../lib/lively.js';
import { errorText, invoke, isWindows, subscribe } from '../lib/tauri.js';
import { useCachedImage } from '../hooks/useCachedImage.js';
import { useFocusTrap } from '../hooks/useFocusTrap.js';
import { PixelLoader } from './Brand.jsx';
import { Customize } from './Customize.jsx';
import { WebWallpaper } from './WebWallpaper.jsx';

const megabytes = (bytes) => (bytes < 1e6 ? 'under 1 MB' : `${Math.round(bytes / 1e6)} MB`);

const credit = ({ author, license }) => [author && `by ${author}`, license].filter(Boolean).join(', ') || 'Imported';

/** Fetches the wallpaper on first use, then runs it. */
function LivelyStage({ wallpaper, settings, onPrepared }) {
  const [page, setPage] = useState(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    const off = subscribe('lively-progress', (p) => mounted && p.id === wallpaper.id && setProgress(p.progress));
    invoke('prepare_lively', { source: wallpaper.path })
      .then((url) => {
        if (!mounted) return;
        setPage(url);
        onPrepared?.();
      })
      .catch((err) => mounted && setError(errorText(err)));
    return () => {
      mounted = false;
      off();
    };
  }, [wallpaper, onPrepared]);

  return (
    <>
      {wallpaper.thumb && <img className="preview__media" data-ready="true" src={wallpaper.thumb} alt="" />}
      {page && <WebWallpaper className="preview__media" data-ready="true" page={page} settings={settings} />}
      {!page && !error && (
        <div className="preview__status">
          <div className="preview__loading">
            <PixelLoader label="Downloading wallpaper" />
            <span>Downloading {megabytes(wallpaper.size)}</span>
            <progress className="progress" value={progress} aria-label="Download progress" />
          </div>
        </div>
      )}
      {error && <div className="preview__status">Couldn't load this wallpaper. {error}</div>}
    </>
  );
}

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
export function Preview({ wallpaper, favorite, busy, downloaded, onClose, onNext, onPrevious, actions }) {
  const ref = useFocusTrap(onClose);
  const title = titleOf(wallpaper);
  const lively = isLively(wallpaper);
  const [customizing, setCustomizing] = useState(false);
  const [changed, setChanged] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `changed` marks a new save
  const settings = useMemo(() => (lively ? settingsFor(wallpaper.path) : null), [lively, wallpaper.path, changed]);
  const save = (changes) => {
    saveSettings(wallpaper.path, changes);
    setChanged((n) => n + 1);
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target.closest?.('input, select')) return;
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
      {lively ? <LivelyStage key={wallpaper.path} wallpaper={wallpaper} settings={settings} onPrepared={actions.prepared} /> : <Stage key={wallpaper.path} wallpaper={wallpaper} />}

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
          <span>
            {lively ? credit(wallpaper) : wallpaper.category}
            {wallpaper.reacts?.length > 0 && `. ${wallpaper.reacts.map((feed) => REACTS[feed]).join(', ')}`}
          </span>
        </div>
        <button className="icon-btn" aria-pressed={favorite} onClick={() => actions.favorite(wallpaper)} aria-label="Favorite" title="Favorite">
          <LuHeart size={18} fill={favorite ? 'currentColor' : 'none'} />
        </button>
        {isImported(wallpaper) && (
          <button className="icon-btn" onClick={() => actions.share(wallpaper)} aria-label="Save as a zip to share" title="Save as a zip to share">
            <LuPackage size={18} />
          </button>
        )}
        {downloaded && !isImported(wallpaper) && (
          <button className="icon-btn" onClick={() => actions.removeDownload(wallpaper)} aria-label="Remove the download" title={`Remove the download (${megabytes(wallpaper.size)})`}>
            <LuHardDriveDownload size={18} />
          </button>
        )}
        {isImported(wallpaper) ? (
          <button className="icon-btn" onClick={() => actions.remove(wallpaper)} aria-label="Remove this wallpaper" title="Remove this wallpaper">
            <LuTrash2 size={18} />
          </button>
        ) : lively ? (
          <button className="icon-btn" onClick={() => actions.openSource(wallpaper)} aria-label="Open the author's page" title="Open the author's page">
            <LuExternalLink size={18} />
          </button>
        ) : (
          <button className="icon-btn" onClick={() => actions.download(wallpaper)} aria-label="Save a copy" title="Save a copy">
            <LuDownload size={18} />
          </button>
        )}
        {lively && wallpaper.settings.length > 0 && (
          <button className="btn" aria-expanded={customizing} onClick={() => setCustomizing(!customizing)}>
            <LuSlidersHorizontal size={15} /> Customize
          </button>
        )}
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
      {customizing && lively && wallpaper.settings.length > 0 && (
        <Customize wallpaper={wallpaper} values={settings} onChange={save} onReset={() => save(null)} onClose={() => setCustomizing(false)} />
      )}
    </motion.div>
  );
}
