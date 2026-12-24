import { useEffect, useState } from 'react';
import { imageUrl, isVideo, sourceOf, thumbUrl } from '../lib/catalog.js';
import { fileUrl, invoke, isTauri } from '../lib/tauri.js';

const known = new Map(); // wallpaper path -> URL of its small copy

export const forgetThumbnails = () => known.clear();

/** A small copy for the gallery, or null until it is ready. Falls back to the full file. */
export function useThumbnail(wallpaper) {
  const { path, thumb } = wallpaper;
  const ready = thumb ?? known.get(path) ?? (isVideo(wallpaper) ? imageUrl(wallpaper) : isTauri() ? null : (thumbUrl(wallpaper) ?? imageUrl(wallpaper)));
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
