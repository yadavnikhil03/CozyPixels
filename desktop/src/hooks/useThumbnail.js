import { useEffect, useState } from 'react';
import { imageUrl, isVideo, sourceOf, thumbUrl } from '../lib/catalog.js';
import { isLively } from '../lib/lively.js';
import { queueImage, queueVideo, stillOfImage, stillOfVideo } from '../lib/still.js';
import { fileUrl, invoke, isTauri } from '../lib/tauri.js';

const known = new Map(); // wallpaper path -> URL of its small copy

/** Imported wallpapers don't always come with a picture. */
const NO_PICTURE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 10'%3E%3Cpath fill='%23262a4d' d='M0 0h16v10H0z'/%3E%3Cpath fill='%23ffb066' d='M7 3h2v1h1v2H9v1H7V6H6V4h1z'/%3E%3Cpath fill='%23161831' d='M0 7h3V6h2v2h5V7h2V5h2v2h2v3H0z'/%3E%3C/svg%3E";

export const forgetThumbnails = () => known.clear();

/** Your own files are read and shrunk on this PC, so they wait for their turn. */
function makeThumbnail(wallpaper) {
  const url = imageUrl(wallpaper);
  if (isVideo(wallpaper)) return queueVideo(() => stillOfVideo(url));
  const small = () =>
    invoke('thumbnail', { source: sourceOf(wallpaper), readyMade: thumbUrl(wallpaper) }).then((file) => {
      if (!file) throw new Error('No thumbnail');
      return fileUrl(file);
    });
  // The backend can't read every format the webview can, such as AVIF.
  return wallpaper.realPath ? queueImage(() => small().catch(() => stillOfImage(url))) : { promise: small(), cancel: () => {} };
}

/**
 * A small copy for the gallery, or null until it is ready. Nothing is loaded before `near` is true.
 * `failed` means that there is no small copy and the full file has to do.
 */
export function useThumbnail(wallpaper, near) {
  const { path, thumb } = wallpaper;
  const ready =
    thumb ??
    (isLively(wallpaper) ? NO_PICTURE : null) ??
    known.get(path) ??
    (isTauri() || isVideo(wallpaper) ? null : (thumbUrl(wallpaper) ?? imageUrl(wallpaper)));
  const [made, setMade] = useState(null); // { path, url }, where a null url means it failed
  const current = made?.path === path ? made : null;
  const needed = !ready && !current && near;

  useEffect(() => {
    if (!needed) return undefined;
    let mounted = true;
    const { promise, cancel } = makeThumbnail(wallpaper);
    promise
      .then((url) => {
        known.set(path, url);
        return url;
      })
      // Not remembered, so the next look tries again.
      .catch(() => null)
      .then((url) => mounted && setMade({ path, url }));
    return () => {
      mounted = false;
      cancel();
    };
  }, [needed, wallpaper, path]);

  return { src: ready ?? current?.url ?? null, failed: !ready && current !== null && !current.url };
}
