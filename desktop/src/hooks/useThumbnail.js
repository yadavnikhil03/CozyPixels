import { useEffect, useState } from 'react';
import { imageUrl, isVideo, sourceOf, thumbUrl } from '../lib/catalog.js';
import { isLively } from '../lib/lively.js';
import { fileUrl, invoke, isTauri } from '../lib/tauri.js';

const known = new Map(); // wallpaper path -> URL of its small copy

/** Imported wallpapers don't always come with a picture. */
const NO_PICTURE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 10'%3E%3Cpath fill='%23262a4d' d='M0 0h16v10H0z'/%3E%3Cpath fill='%23ffb066' d='M7 3h2v1h1v2H9v1H7V6H6V4h1z'/%3E%3Cpath fill='%23161831' d='M0 7h3V6h2v2h5V7h2V5h2v2h2v3H0z'/%3E%3C/svg%3E";

export const forgetThumbnails = () => known.clear();

/** A small copy for the gallery, or null until it is ready. Falls back to the full file. */
export function useThumbnail(wallpaper) {
  const { path, thumb } = wallpaper;
  const ready = thumb ?? (isLively(wallpaper) ? NO_PICTURE : null) ?? known.get(path) ?? (isVideo(wallpaper) ? imageUrl(wallpaper) : isTauri() ? null : (thumbUrl(wallpaper) ?? imageUrl(wallpaper)));
  const [found, setFound] = useState(null);

  useEffect(() => {
    if (ready) return undefined;
    let mounted = true;
    invoke('thumbnail', { source: sourceOf(wallpaper), readyMade: thumbUrl(wallpaper) })
      .then((file) => {
        if (!file) throw new Error('No thumbnail');
        known.set(path, fileUrl(file));
        return fileUrl(file);
      })
      // Not remembered, so the next look tries again.
      .catch(() => imageUrl(wallpaper))
      .then((url) => mounted && setFound(url));
    return () => {
      mounted = false;
    };
  }, [ready, wallpaper, path]);

  return ready ?? found;
}
