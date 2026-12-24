import { useState } from 'react';
import { LuMonitor } from 'react-icons/lu';
import { imageUrl, titleOf } from '../lib/catalog.js';
import { useCachedImage } from '../hooks/useCachedImage.js';
import { PixelLoader } from './Brand.jsx';
import { DoomWindows } from './Doomsday.jsx';

export function Hero({ doomsday, wallpaper, setting, onSet, onPreview }) {
  const [ready, setReady] = useState(false);
  const src = useCachedImage(imageUrl(wallpaper));
  return (
    <section className="hero" data-ready={ready} aria-label="Today's pick">
      {src && <img src={src} alt="" onLoad={() => setReady(true)} />}
      {doomsday && <DoomWindows />}
      <div className="hero__text">
        <p>Today's pick from {wallpaper.category}</p>
        <h2>{titleOf(wallpaper)}</h2>
        <div className="hero__actions">
          <button className="btn btn--primary" onClick={() => onSet(wallpaper)} disabled={setting}>
            {setting ? <PixelLoader /> : <LuMonitor size={16} />}
            Set as wallpaper
          </button>
          <button className="btn btn--glass" onClick={() => onPreview(wallpaper)}>
            Preview
          </button>
        </div>
      </div>
    </section>
  );
}
