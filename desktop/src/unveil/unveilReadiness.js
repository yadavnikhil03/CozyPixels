/*
 * WallpaperReadinessManager helpers.
 * Preloads images (with decode()) and waits for the first valid decoded video frame
 * before allowing Unveil to start revealing the new wallpaper.
 * All loaders support cancellation via AbortSignal and bounded timeouts.
 */

const DEFAULT_IMAGE_TIMEOUT_MS = 12000;
const DEFAULT_VIDEO_TIMEOUT_MS = 15000;

function mediaErrorMessage(err) {
  if (!err) return 'Video failed to decode';
  const codes = {
    1: 'MEDIA_ERR_ABORTED',
    2: 'MEDIA_ERR_NETWORK',
    3: 'MEDIA_ERR_DECODE',
    4: 'MEDIA_ERR_SRC_NOT_SUPPORTED',
  };
  return `${codes[err.code] || `CODE_${err.code}`}${err.message ? `: ${err.message}` : ''}`;
}

export function isVideoUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const clean = url.split('?')[0].split('#')[0].toLowerCase();
  return clean.endsWith('.mp4') || clean.endsWith('.webm') || clean.endsWith('.mkv');
}

export function preloadImage(url, { signal, timeoutMs = DEFAULT_IMAGE_TIMEOUT_MS } = {}) {
  return new Promise((resolve, reject) => {
    if (!url) {
      reject(new Error('Image URL is empty'));
      return;
    }
    if (signal?.aborted) {
      reject(new DOMException('Transition cancelled', 'AbortError'));
      return;
    }

    const img = new Image();
    img.decoding = 'async';
    let settled = false;
    let timer = null;

    const cleanup = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      img.onload = null;
      img.onerror = null;
      if (signal) signal.removeEventListener('abort', onAbort);
    };

    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      img.src = '';
      reject(err);
    };

    const onAbort = () => fail(new DOMException('Transition cancelled', 'AbortError'));
    if (signal) signal.addEventListener('abort', onAbort, { once: true });

    timer = setTimeout(() => {
      fail(new Error(`Timed out loading image: ${url}`));
    }, timeoutMs);

    const finalize = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        width: img.naturalWidth || 0,
        height: img.naturalHeight || 0,
        url,
      });
    };

    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(finalize).catch(finalize);
      } else {
        finalize();
      }
    };
    img.onerror = () => fail(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });
}

/**
 * Waits for a mounted HTMLVideoElement to reach a renderable first decoded frame.
 * Prefers `requestVideoFrameCallback` when available, falling back cleanly to
 * `loadeddata` / `canplay` so jsdom and older codecs never hang.
 */
export function waitForVideoFirstFrame(videoEl, { signal, timeoutMs = DEFAULT_VIDEO_TIMEOUT_MS } = {}) {
  return new Promise((resolve, reject) => {
    if (!videoEl) {
      reject(new Error('Video element unavailable'));
      return;
    }
    if (signal?.aborted) {
      reject(new DOMException('Transition cancelled', 'AbortError'));
      return;
    }
    if (videoEl.error) {
      reject(new Error(mediaErrorMessage(videoEl.error)));
      return;
    }
    if (videoEl.readyState >= 2 && (videoEl.videoWidth > 0 || videoEl.videoHeight > 0)) {
      resolve({ width: videoEl.videoWidth || 0, height: videoEl.videoHeight || 0 });
      return;
    }

    let settled = false;
    let timer = null;
    let rvfcId = null;

    const cleanup = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      if (rvfcId !== null && typeof videoEl.cancelVideoFrameCallback === 'function') {
        try { videoEl.cancelVideoFrameCallback(rvfcId); } catch {}
        rvfcId = null;
      }
      videoEl.removeEventListener('loadeddata', onReady);
      videoEl.removeEventListener('canplay', onReady);
      videoEl.removeEventListener('playing', onReady);
      videoEl.removeEventListener('error', onError);
      if (signal) signal.removeEventListener('abort', onAbort);
    };

    const done = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({ width: videoEl.videoWidth || 0, height: videoEl.videoHeight || 0 });
    };

    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const onReady = () => {
      if (videoEl.error) {
        fail(new Error(mediaErrorMessage(videoEl.error)));
        return;
      }
      if (videoEl.readyState >= 2) {
        done();
      }
    };

    const onError = () => {
      fail(new Error(mediaErrorMessage(videoEl.error)));
    };

    const onAbort = () => fail(new DOMException('Transition cancelled', 'AbortError'));
    if (signal) signal.addEventListener('abort', onAbort, { once: true });

    timer = setTimeout(() => {
      fail(new Error('Timed out waiting for first decoded video frame'));
    }, timeoutMs);

    videoEl.addEventListener('loadeddata', onReady);
    videoEl.addEventListener('canplay', onReady);
    videoEl.addEventListener('playing', onReady);
    videoEl.addEventListener('error', onError);

    if (typeof videoEl.requestVideoFrameCallback === 'function') {
      rvfcId = videoEl.requestVideoFrameCallback(() => done());
    }

    try {
      const p = videoEl.play?.();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Ignore autoplay rejection here; loadeddata/error events still fire.
        });
      }
    } catch {}
  });
}

/**
 * Draws the current frame of an HTMLVideoElement onto an offscreen canvas data URL
 * or canvas element for single-decoder Balanced/Performance Live -> Live transitions.
 * Returns null safely if the video is tainted/unready or canvas is unavailable.
 */
export function captureVideoFrameSnapshot(videoEl) {
  try {
    if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth || !videoEl.videoHeight) {
      return null;
    }
    const maxDim = 1920;
    const scale = Math.min(1, maxDim / Math.max(videoEl.videoWidth, videoEl.videoHeight));
    const w = Math.max(1, Math.round(videoEl.videoWidth * scale));
    const h = Math.max(1, Math.round(videoEl.videoHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(videoEl, 0, 0, w, h);
    return canvas;
  } catch {
    return null;
  }
}

export function releaseVideoElement(videoEl) {
  if (!videoEl) return;
  try {
    videoEl.pause?.();
  } catch {}
  try {
    videoEl.removeAttribute('src');
    videoEl.load?.();
  } catch {}
}
