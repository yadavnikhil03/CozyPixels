import React, { useEffect, useRef, useState } from 'react';
import { LuCheck, LuDownload, LuHeart, LuImageOff, LuMonitor, LuPlay, LuTrash2 } from 'react-icons/lu';
import { imageUrl, isLive, isVideo, titleOf } from '../lib/catalog.js';
import { useThumbnail } from '../hooks/useThumbnail.js';
import { isImported, isLively, REACTS, settingsFor } from '../lib/lively.js';
import { invoke } from '../lib/tauri.js';
import { PixelLoader } from './Brand.jsx';
import { WebWallpaper } from './WebWallpaper.jsx';

const HOVER_MS = 450;

/** The wallpaper itself, small, once you have pointed at its card for a moment. */
function LivePeek({ wallpaper }) {
  const [page, setPage] = useState(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let mounted = true;
    const timer = setTimeout(() => {
      invoke('prepare_lively', { source: wallpaper.path }).then((url) => mounted && setPage(url)).catch(() => {});
    }, HOVER_MS);
    return () => {
      mounted = false;
      clearTimeout(timer);
    };
  }, [wallpaper]);
  if (!page) return null;
  return <WebWallpaper className="card__peek" data-ready={ready} page={page} settings={settingsFor(wallpaper.path)} still tabIndex={-1} onReady={() => setReady(true)} />;
}

export const WallpaperCard = React.memo(function WallpaperCard({
  wallpaper, favorite, setting, selecting, selected, downloaded = false, actions,
}) {
  const [state, setState] = useState('loading');
  const [hovered, setHovered] = useState(false);
  const video = useRef(null);
  const thumb = useThumbnail(wallpaper);
  // GIFs rest on a still until you point at them.
  const playing = hovered && isLive(wallpaper) && !isLively(wallpaper) && !isVideo(wallpaper);
  const src = playing ? imageUrl(wallpaper) : thumb;
  const title = titleOf(wallpaper);
  const media = {
    className: 'card__media',
    src: src ?? undefined,
    onError: () => setState('error'),
  };

  return (
    <article
      className="card"
      data-state={state}
      data-selected={selected || undefined}
      onMouseEnter={() => {
        setHovered(true);
        video.current?.play().catch(() => {});
      }}
      onMouseLeave={() => {
        setHovered(false);
        video.current?.pause();
      }}
    >
      {state === 'error' ? (
        <div className="card__error">
          <LuImageOff size={20} />
          Couldn't load
        </div>
      ) : isVideo(wallpaper) ? (
        <video {...media} ref={video} loop muted playsInline preload="metadata" onLoadedData={() => setState('ready')} />
      ) : (
        <img {...media} alt="" loading="lazy" decoding="async" onLoad={() => setState('ready')} />
      )}

      {hovered && downloaded && !selecting && <LivePeek wallpaper={wallpaper} />}

      <button
        className="card__open"
        onClick={() => (selecting ? actions.select(wallpaper) : actions.preview(wallpaper))}
        aria-label={selecting ? `Select ${title}` : `Preview ${title}`}
        aria-pressed={selecting ? selected : undefined}
      />

      {selecting && <span className="card__check">{selected && <LuCheck size={14} strokeWidth={3} />}</span>}
      {isLive(wallpaper) && !selecting && (
        <span className="card__live">
          {wallpaper.isNew ? (
            'New'
          ) : wallpaper.reacts?.length ? (
            REACTS[wallpaper.reacts[0]]
          ) : isLively(wallpaper) ? null : (
            <>
              <LuPlay size={10} fill="currentColor" /> Live
            </>
          )}
        </span>
      )}

      {!selecting && (
        <>
          <button
            className="card__fav"
            aria-pressed={favorite}
            onClick={() => actions.favorite(wallpaper)}
            aria-label={favorite ? `Remove ${title} from favorites` : `Add ${title} to favorites`}
          >
            <LuHeart size={16} fill={favorite ? 'currentColor' : 'none'} />
          </button>
          <div className="card__bar">
            <span className="card__title">
              {title}
              {wallpaper.author && <small>by {wallpaper.author}</small>}
            </span>
            {isLively(wallpaper) && !isImported(wallpaper) ? null : wallpaper.realPath || isImported(wallpaper) ? (
              <button className="card__btn" onClick={() => actions.remove(wallpaper)} aria-label={`Delete ${title}`} title={isImported(wallpaper) ? 'Remove' : 'Delete file'}>
                <LuTrash2 size={15} />
              </button>
            ) : (
              <button className="card__btn" onClick={() => actions.download(wallpaper)} aria-label={`Download ${title}`} title="Download">
                <LuDownload size={15} />
              </button>
            )}
            <button
              className="card__btn card__btn--set"
              onClick={() => actions.set(wallpaper)}
              disabled={setting}
              aria-label={`Set ${title} as wallpaper`}
              title="Set as wallpaper"
            >
              {setting ? <PixelLoader /> : <LuMonitor size={15} />}
            </button>
          </div>
        </>
      )}
    </article>
  );
});
