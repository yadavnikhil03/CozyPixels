import { useEffect, useState } from 'react';
import { fileUrl, invoke, subscribe } from '../lib/tauri.js';

const percent = (n) => `${n * 100}%`;

function Layer({ playing, onReady, onError }) {
  const src = fileUrl(playing.path);
  return playing.screens.map((screen, i) => {
    const style = {
      left: percent(screen.x),
      top: percent(screen.y),
      width: percent(screen.width),
      height: percent(screen.height),
    };
    // Every monitor shows the same file, so the first one speaks for all of them.
    const events = i === 0 ? { onError } : {};
    return playing.video ? (
      <video key={i} src={src} style={style} autoPlay loop muted playsInline {...events} onPlaying={i === 0 ? onReady : undefined} />
    ) : (
      <img key={i} src={src} style={style} alt="" {...events} onLoad={i === 0 ? onReady : undefined} />
    );
  });
}

/** Fills the desktop window, drawing the wallpaper once per monitor. */
export function LivePlayer() {
  const [current, setCurrent] = useState(null);
  const [previous, setPrevious] = useState(null);

  useEffect(() => {
    document.documentElement.classList.add('is-player');
    const show = (next) =>
      setCurrent((now) => {
        // A new layout for the same wallpaper must not restart it.
        // Going back to an older id means the newer file failed to load.
        if (now && now.id !== next.id) setPrevious(next.id > now.id ? now : null);
        return next;
      });
    const unsubscribe = subscribe('live-wallpaper', show);
    invoke('live_playing')
      .then((playing) => playing && setCurrent((now) => now ?? playing))
      .catch(console.error);
    return unsubscribe;
  }, []);

  if (!current) return null;
  const layers = previous && previous.id !== current.id ? [previous, current] : [current];
  return layers.map((playing) => (
    <div key={playing.id} className="player__layer">
      <Layer
        playing={playing}
        onReady={() => {
          if (playing.id !== current.id) return;
          setPrevious(null);
          invoke('live_loaded', { id: playing.id }).catch(console.error);
        }}
        onError={() => {
          const message = playing.video
            ? "This video's format isn't supported. Try an H.264 MP4 or a WebM file."
            : 'This GIF could not be read';
          invoke('live_failed', { id: playing.id, message }).catch(console.error);
        }}
      />
    </div>
  ));
}
