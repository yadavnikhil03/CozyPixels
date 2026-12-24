import { useEffect, useRef, useState } from 'react';
import { useInView, wantsStill } from './useInView.js';

/** Our Pixel Town wallpaper, running for real. `hour` moves its sun and moon. */
export function Town({ hour, from = hour }) {
  const [view, inView] = useInView('100px');
  const frame = useRef(null);
  const [start] = useState(from);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!loaded || !inView) return;
    frame.current?.contentWindow.postMessage({ type: 'settings', value: { hour: ((hour % 24) + 24) % 24, speed: wantsStill() ? 0.4 : 1 } }, location.origin);
  }, [hour, loaded, inView]);

  return (
    <div className="town" ref={view}>
      {inView && <iframe ref={frame} src={`/live/cozy-pixel-town.html#${start}`} title="Pixel Town, a live wallpaper" tabIndex={-1} onLoad={() => setLoaded(true)} />}
    </div>
  );
}
