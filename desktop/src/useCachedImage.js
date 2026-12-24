import { useState, useEffect } from 'react';
import { convertFileSrc, invoke as tauriInvoke } from '@tauri-apps/api/core';

const isTauri = () => Boolean(typeof window !== 'undefined' && window.__TAURI_INTERNALS__);

// In-memory cache eliminates repeated IPC round-trips when switching categories or scrolling.
const resolvedCache = new Map();

// Bounded IPC queue keeps fast scrolling responsive without starving visible thumbnails.
const MAX_CONCURRENT_THUMB_IPC = 8;
let activeIpc = 0;
const ipcQueue = [];

function isAnimatedPath(s) {
  if (!s) return false;
  const clean = s.split('?')[0].toLowerCase();
  return clean.endsWith('.gif') || clean.endsWith('.mp4') || clean.endsWith('.webm') || clean.endsWith('.mkv');
}

function drainQueue() {
  while (activeIpc < MAX_CONCURRENT_THUMB_IPC && ipcQueue.length > 0) {
    // LIFO: prioritize cards the user JUST scrolled to instead of cards already scrolled past!
    const job = ipcQueue.pop();
    if (job.cancelled) continue;
    activeIpc += 1;

    tauriInvoke('get_thumbnail', {
      url: job.url,
      realPath: job.realPath || null,
    })
      .then((thumbPath) => {
        const finalUrl = thumbPath
          ? convertFileSrc(thumbPath)
          : job.url;
        resolvedCache.set(job.cacheKey, finalUrl);
        if (!job.cancelled) job.onResolve(finalUrl);
      })
      .catch(() => {
        resolvedCache.set(job.cacheKey, job.url);
        if (!job.cancelled) job.onResolve(job.url);
      })
      .finally(() => {
        activeIpc -= 1;
        drainQueue();
      });
  }
}

export function useCachedImage(url, realPath = null) {
  const isLocalFile = Boolean(realPath);
  const canThumb = Boolean(url) && !isAnimatedPath(realPath || url);
  const cacheKey = isLocalFile ? `local:${realPath}` : url;

  const [src, setSrc] = useState(() => {
    if (!url) return url;
    if (!canThumb) return url;
    if (resolvedCache.has(cacheKey)) return resolvedCache.get(cacheKey);
    return isTauri() ? '' : url;
  });

  useEffect(() => {
    let isMounted = true;
    let job = null;

    if (!url || !canThumb) {
      setSrc(url);
      return undefined;
    }

    if (resolvedCache.has(cacheKey)) {
      setSrc(resolvedCache.get(cacheKey));
    } else if (!isTauri()) {
      setSrc(url);
      return undefined;
    } else {
      // Request tiny cached 560x360 JPEG thumbnail via LIFO queue so scrolling feels instant.
      setSrc('');
      job = {
        url,
        realPath,
        cacheKey,
        cancelled: false,
        onResolve: (finalUrl) => {
          if (isMounted) setSrc(finalUrl);
        },
      };
      ipcQueue.push(job);
      drainQueue();
    }

    const handleCacheCleared = (event) => {
      if (event.detail === url || event.detail === realPath) {
        resolvedCache.delete(cacheKey);
        if (isMounted) setSrc(url);
      }
    };
    window.addEventListener('cozy-cache-cleared', handleCacheCleared);

    return () => {
      isMounted = false;
      if (job) job.cancelled = true;
      window.removeEventListener('cozy-cache-cleared', handleCacheCleared);
    };
  }, [url, realPath, cacheKey, canThumb]);

  return src;
}
