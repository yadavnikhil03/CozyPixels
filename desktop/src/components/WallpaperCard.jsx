import React, { useRef, useState } from 'react';
import { LuCheck, LuDownload, LuHeart, LuImageOff, LuMonitor, LuPlay, LuTrash2 } from 'react-icons/lu';
import { imageUrl, isLive, isVideo, titleOf } from '../lib/catalog.js';
import { useCachedImage } from '../hooks/useCachedImage.js';
import { PixelLoader } from './Brand.jsx';

export const WallpaperCard = React.memo(function WallpaperCard({
  wallpaper, favorite, setting, selecting, selected, actions,
}) {
  const [state, setState] = useState('loading');
  const video = useRef(null);
  const remote = imageUrl(wallpaper);
  const src = useCachedImage(remote);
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
      onMouseEnter={() => video.current?.play().catch(() => {})}
      onMouseLeave={() => video.current?.pause()}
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

      <button
        className="card__open"
        onClick={() => (selecting ? actions.select(wallpaper) : actions.preview(wallpaper))}
        aria-label={selecting ? `Select ${title}` : `Preview ${title}`}
        aria-pressed={selecting ? selected : undefined}
      />

      {selecting && <span className="card__check">{selected && <LuCheck size={14} strokeWidth={3} />}</span>}
      {isLive(wallpaper) && !selecting && (
        <span className="card__live">
          <LuPlay size={10} fill="currentColor" /> Live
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
            <span className="card__title">{title}</span>
            {wallpaper.realPath ? (
              <button className="card__btn" onClick={() => actions.remove(wallpaper)} aria-label={`Delete ${title}`} title="Delete file">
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
