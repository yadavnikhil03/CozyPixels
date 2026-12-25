import { useState } from 'react';
import { LuMonitor } from 'react-icons/lu';
import { imageUrl, titleOf } from '../lib/catalog.js';
import { useCachedImage } from '../hooks/useCachedImage.js';
import { PixelLoader } from './Brand.jsx';

const today = () => new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

/** The wallpaper of the day: the first and largest picture in the gallery. */
export function Hero({ wallpaper, setting, onSet, onPreview }) {
  const [ready, setReady] = useState(false);
  const src = useCachedImage(imageUrl(wallpaper));
  const title = titleOf(wallpaper);
  return (
    <section className="hero" data-ready={ready} aria-label="Today's pick">
      <button className="hero__open" onClick={() => onPreview(wallpaper)} aria-label={`Look at today's pick, ${title}`}>
        {src && <img src={src} alt="" onLoad={() => setReady(true)} />}
      </button>
      <div className="hero__label">
        <div>
          <h2>{title}</h2>
          <p>Picked for {today()}</p>
        </div>
        <button className="btn btn--primary" onClick={() => onSet(wallpaper)} disabled={setting}>
          {setting ? <PixelLoader /> : <LuMonitor size={16} />}
          Set as wallpaper
        </button>
      </div>
    </section>
  );
}
