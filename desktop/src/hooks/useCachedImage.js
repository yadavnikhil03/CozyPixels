import { useEffect, useState } from 'react';
import { fileUrl, invoke, isTauri } from '../lib/tauri.js';

const resolved = new Map(); // remote URL -> URL to load
const pending = new Map(); // remote URL -> in-flight lookup

export function forgetCachedImages() {
  resolved.clear();
}

function lookup(url) {
  if (!pending.has(url)) {
    pending.set(
      url,
      invoke('cached_path', { url })
        .then((path) => (path ? fileUrl(path) : url))
        .catch(() => url)
        .then((result) => {
          resolved.set(url, result);
          pending.delete(url);
          return result;
        }),
    );
  }
  return pending.get(url);
}

/**
 * Prefers the offline copy of a remote image. Returns null until that is known,
 * so nothing is fetched from the network only to be thrown away.
 */
export function useCachedImage(url) {
  const local = !isTauri() || !url.startsWith('https://');
  const [entry, setEntry] = useState({ url, src: local ? url : (resolved.get(url) ?? null) });

  useEffect(() => {
    if (local || resolved.has(url)) return undefined;
    let mounted = true;
    lookup(url).then((src) => mounted && setEntry({ url, src }));
    return () => {
      mounted = false;
    };
  }, [url, local]);

  if (local) return url;
  return entry.url === url && entry.src ? entry.src : (resolved.get(url) ?? null);
}
