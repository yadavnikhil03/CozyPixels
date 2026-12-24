import { useEffect, useRef, useState } from 'react';

/**
 * Shows a community wallpaper. `sandbox` without `allow-same-origin` gives the page no origin,
 * which keeps it away from the app, its files and its storage. Don't add to that list.
 */
export function WebWallpaper({ page, settings, paused = false, cursor, onReady, ...rest }) {
  const frame = useRef(null);
  const [loaded, setLoaded] = useState(false);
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
