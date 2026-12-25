import { useEffect, useRef, useState } from 'react';
import { invoke, subscribe } from '../lib/tauri.js';

const FEEDS = ['audio', 'track', 'system'];

/**
 * Shows a community wallpaper. `sandbox` without `allow-same-origin` gives the page no origin,
 * which keeps it away from the app, its files and its storage. Don't add to that list.
 */
export function WebWallpaper({ page, settings, paused = false, still = false, cursor, press, onReady, ...rest }) {
  const frame = useRef(null);
  const [loaded, setLoaded] = useState(false);
  const [wants, setWants] = useState([]);
  const sent = useRef({});

  const post = (type, value) => frame.current?.contentWindow?.postMessage({ type, value }, '*');

  useEffect(() => {
    if (!loaded) return;
    // Pages often rebuild their scene on every setting, so send only what changed.
    const changed = Object.entries(settings).filter(([name, value]) => sent.current[name] !== value);
    sent.current = settings;
    if (changed.length) post('settings', Object.fromEntries(changed));
  }, [loaded, settings]);

  useEffect(() => {
    if (loaded) post('paused', paused);
  }, [loaded, paused]);

  useEffect(() => (loaded ? cursor?.((value) => post('cursor', value)) : undefined), [loaded, cursor]);
  useEffect(() => (loaded ? press?.((value) => post('press', value)) : undefined), [loaded, press]);

  // The page says which of music, the current song and system data it can use.
  useEffect(() => {
    if (still) return undefined;
    const onMessage = (e) => {
      if (e.source !== frame.current?.contentWindow || e.data?.type !== 'wants' || !Array.isArray(e.data.value)) return;
      setWants(FEEDS.filter((feed) => e.data.value.includes(feed)));
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [still]);

  useEffect(() => {
    if (!wants.length || paused) return undefined;
    const off = wants.map((feed) => subscribe(`feed-${feed}`, (value) => post(feed, value)));
    invoke('live_feeds', { feeds: wants }).catch(console.error);
    return () => {
      off.forEach((stop) => stop());
      invoke('live_feeds', { feeds: [] }).catch(console.error);
    };
  }, [wants, paused]);

  return (
    <iframe
      ref={frame}
      title="Community wallpaper"
      sandbox="allow-scripts"
      allow="autoplay"
      src={page}
      onLoad={() => {
        setLoaded(true);
        onReady?.();
      }}
      // The browser stops drawing a frame that isn't displayed, even if the page ignores "paused".
      hidden={paused}
      {...rest}
    />
  );
}
