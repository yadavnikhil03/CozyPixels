import { useEffect, useMemo, useRef, useState } from 'react';
import { livelyFor, loadImported, mergeCommunity, onSettingsChange, settingsFor } from '../lib/lively.js';
import { fileUrl, invoke, subscribe } from '../lib/tauri.js';
import { WebWallpaper } from './WebWallpaper.jsx';

const percent = (n) => `${n * 100}%`;

/** Turns positions on the whole desktop into positions on one screen. */
const cursorOn = (screen) => (move) =>
  subscribe('live-cursor', (at) => {
    if (!at) return;
    const x = (at[0] - screen.x) / screen.width;
    const y = (at[1] - screen.y) / screen.height;
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1) move({ x, y });
  });

/** The same for the mouse buttons. A release is passed on wherever it happens. */
const pressOn = (screen) => (press) =>
  subscribe('live-press', ({ x, y, button, down }) => {
    const at = { x: (x - screen.x) / screen.width, y: (y - screen.y) / screen.height };
    if (!down || (at.x >= 0 && at.x <= 1 && at.y >= 0 && at.y <= 1)) press({ ...at, button, down });
  });

function WebLayer({ playing, screen, style, paused, onReady }) {
  const [settings, setSettings] = useState(() => settingsFor(playing.source));
  useEffect(() => {
    const read = () => setSettings(settingsFor(playing.source));
    // This window doesn't know about imported and newly added wallpapers until it asks.
    if (!livelyFor(playing.source)) {
      loadImported().then(read).catch(console.error);
      invoke('community_updates', { refresh: false }).then((extra) => extra && mergeCommunity(extra)).then(read).catch(console.error);
    }
    return onSettingsChange(read);
  }, [playing.source]);
  const { x, y, width, height } = screen;
  const cursor = useMemo(() => cursorOn({ x, y, width, height }), [x, y, width, height]);
  const press = useMemo(() => pressOn({ x, y, width, height }), [x, y, width, height]);
  return <WebWallpaper page={playing.page} settings={settings} paused={paused} cursor={cursor} press={press} style={style} onReady={onReady} />;
}

function VideoLayer({ paused, ...props }) {
  const video = useRef(null);
  useEffect(() => {
    if (paused) video.current.pause();
    else video.current.play().catch(() => {});
  }, [paused]);
  return <video ref={video} loop muted playsInline {...props} />;
}

function Layer({ playing, paused, onReady, onError }) {
  const src = playing.kind === 'web' ? undefined : fileUrl(playing.path);
  return playing.screens.map((screen, i) => {
    const style = {
      left: percent(screen.x),
      top: percent(screen.y),
      width: percent(screen.width),
      height: percent(screen.height),
    };
    // Every monitor shows the same file, so the first one speaks for all of them.
    const events = i === 0 ? { onError } : {};
    if (playing.kind === 'web') {
      return <WebLayer key={i} playing={playing} screen={screen} style={style} paused={paused} onReady={i === 0 ? onReady : undefined} />;
    }
    return playing.kind === 'video' ? (
      <VideoLayer key={i} src={src} style={style} paused={paused} {...events} onPlaying={i === 0 ? onReady : undefined} />
    ) : (
      <img key={i} src={src} style={style} alt="" hidden={paused} {...events} onLoad={i === 0 ? onReady : undefined} />
    );
  });
}

/** Fills the desktop window, drawing the wallpaper once per monitor. */
export function LivePlayer() {
  const [current, setCurrent] = useState(null);
  const [previous, setPrevious] = useState(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => subscribe('live-paused', setPaused), []);

  useEffect(() => {
    document.documentElement.classList.add('is-player');
    const show = (next) =>
      setCurrent((now) => {
        // A new layout for the same wallpaper must not restart it.
        // Going back to an older id means the newer file failed to load.
        if (now?.id !== next.id) setPaused(false);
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
        paused={paused}
        onReady={() => {
          if (playing.id !== current.id) return;
          setPrevious(null);
          invoke('live_loaded', { id: playing.id }).catch(console.error);
        }}
        onError={() => {
          const message = playing.kind === 'video'
            ? "This video's format isn't supported. Try an H.264 MP4 or a WebM file."
            : 'This GIF could not be read';
          invoke('live_failed', { id: playing.id, message }).catch(console.error);
        }}
      />
    </div>
  ));
}
