import React, { useCallback, useEffect, useRef, useState } from 'react';
import { convertFileSrc, invoke as tauriInvoke } from '@tauri-apps/api/core';
import { emit as tauriEmit, listen as tauriListen } from '@tauri-apps/api/event';
import { UnveilWallpaperSurface } from '../unveil/UnveilWallpaperSurface.jsx';
import { DEFAULT_UNVEIL_SETTINGS } from '../unveil/unveilConfig.js';
import { isVideoUrl } from '../unveil/unveilReadiness.js';

const isTauri = () => Boolean(typeof window !== 'undefined' && window.__TAURI_INTERNALS__);
const MAX_RECOVERY_ATTEMPTS = 3;
const STALL_TIMEOUT_MS = 15000;
const MONITOR_INTERVAL_MS = 3000;

function mediaErrorText(err) {
  if (!err) return '';
  const codes = {
    1: 'MEDIA_ERR_ABORTED',
    2: 'MEDIA_ERR_NETWORK',
    3: 'MEDIA_ERR_DECODE',
    4: 'MEDIA_ERR_SRC_NOT_SUPPORTED',
  };
  return `${codes[err.code] || `CODE_${err.code}`}${err.message ? `: ${err.message}` : ''}`;
}

function toDisplayUrl(raw) {
  if (!raw || typeof raw !== 'string') return '';
  if (
    raw.startsWith('http://')
    || raw.startsWith('https://')
    || raw.startsWith('asset://')
    || raw.startsWith('blob:')
    || raw.startsWith('data:')
  ) {
    return raw;
  }
  try {
    return convertFileSrc(raw.replace(/\\/g, '/'));
  } catch {
    return raw;
  }
}

export const VideoBackgroundPlayer = ({ initialUrl = '', unveilMode = false }) => {
  const [error, setError] = useState('');
  const [currentUrl, setCurrentUrl] = useState(initialUrl || '');
  const [activeVideoEl, setActiveVideoEl] = useState(null);

  const containerRef = useRef(null);
  const surfaceRef = useRef(null);
  const lastGenerationRef = useRef(0);
  const powerStateRef = useRef({ paused: false, reason: '', targetFps: 0 });
  const diagStreamRef = useRef(false);
  const currentUrlRef = useRef(initialUrl || '');
  currentUrlRef.current = currentUrl;

  const statsRef = useRef({
    presentedFrames: 0,
    lastPresentedFrames: 0,
    lastCurrentTime: 0,
    lastProgressAt: Date.now(),
    lastPlayingEvent: '',
    lastWaitingEvent: '',
    waitingCount: 0,
    stalledCount: 0,
    recoveryAttempts: 0,
    decoderErrors: 0,
    lastError: '',
    nextRecoveryAt: 0,
  });

  const isGif = Boolean(currentUrl && currentUrl.toLowerCase().endsWith('.gif'));

  useEffect(() => {
    const style = document.createElement('style');
    style.textContent = `
      html, body, #root {
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
        outline: 0 !important;
        overflow: hidden !important;
        background: #000000 !important;
        width: 100% !important;
        height: 100% !important;
      }
      video, img {
        display: block;
        border: 0;
        outline: 0;
        background: #000000;
      }
    `;
    document.head.appendChild(style);
    return () => { document.head.removeChild(style); };
  }, []);

  // Initialize surface when mounted with legacy ?videoUrl=...
  useEffect(() => {
    if (!initialUrl || unveilMode) return;
    setError('');
    setCurrentUrl(initialUrl);
    surfaceRef.current?.setImmediate?.({
      kind: initialUrl.toLowerCase().endsWith('.gif') ? 'static' : 'video',
      url: initialUrl,
    });
  }, [initialUrl, unveilMode]);

  const applyUnveilPayload = useCallback((payload) => {
    if (!payload || !payload.new_url) return;
    const gen = Number(payload.generation) || 0;
    if (gen > 0 && gen <= lastGenerationRef.current) return;
    lastGenerationRef.current = gen;

    const surface = surfaceRef.current;
    if (!surface) return;

    const oldUrl = payload.old_path ? toDisplayUrl(payload.old_path) : '';
    const newUrl = toDisplayUrl(payload.new_url);
    const targetKind = payload.kind === 'static' ? 'static' : (isVideoUrl(newUrl) ? 'video' : 'static');
    const settings = payload.settings || DEFAULT_UNVEIL_SETTINGS;

    setError('');

    // Seed base layer with current static Windows desktop wallpaper on fresh spawn.
    // Keep the Windows host HIDDEN until BOTH the old wallpaper AND the new wallpaper
    // are decoded and painted — eliminating any black/blank flicker before reveal starts.
    const startReveal = async () => {
      const showHost = () => {
        if (isTauri()) {
          tauriInvoke('show_unveil_host', { generation: gen }).catch(() => {});
        }
      };

      const isFreshHost = !surface.getActiveItem();
      let oldDecoded = false;

      if (isFreshHost && oldUrl) {
        if (!isVideoUrl(oldUrl)) {
          oldDecoded = await new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
              if (typeof img.decode === 'function') {
                img.decode().then(() => resolve(true)).catch(() => resolve(img.naturalWidth > 0));
              } else {
                resolve(img.naturalWidth > 0);
              }
            };
            img.onerror = () => resolve(false);
            img.src = oldUrl;
          });
        } else {
          oldDecoded = true;
        }

        if (oldDecoded) {
          surface.setImmediate({
            kind: isVideoUrl(oldUrl) ? 'video' : 'static',
            url: oldUrl,
          });
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        }
      }

      // If old static wallpaper could not be decoded on a fresh Static -> Static host,
      // skip showing a black overlay and commit directly to Windows Explorer.
      if (isFreshHost && targetKind === 'static' && !oldDecoded && payload.local_path) {
        if (isTauri()) {
          tauriInvoke('commit_unveil_static_wallpaper', {
            generation: gen,
            localPath: payload.local_path,
          }).catch(() => {});
          tauriEmit('unveil-status', { ok: true, kind: targetKind, generation: gen }).catch(() => {});
        }
        return;
      }

      surface.transitionTo(
        { kind: targetKind, url: newUrl, generation: gen },
        settings,
        {
          onBeforeAnimate: () => {
            // Host is shown ONLY when both old and new frames are ready on GPU.
            showHost();
          },
          onComplete: () => {
            showHost();
            setCurrentUrl(newUrl);
            if (targetKind === 'static' && payload.local_path && isTauri()) {
              tauriInvoke('commit_unveil_static_wallpaper', {
                generation: gen,
                localPath: payload.local_path,
              }).catch(() => {});
            }
            if (isTauri()) {
              tauriEmit('unveil-status', { ok: true, kind: targetKind, generation: gen }).catch(() => {});
            }
          },
          onError: (err) => {
            const msg = err?.message || String(err);
            statsRef.current.decoderErrors += 1;
            statsRef.current.lastError = msg;
            if (isTauri()) {
              tauriEmit('unveil-status', { ok: false, error: msg, generation: gen }).catch(() => {});
              if (targetKind === 'static') {
                tauriInvoke('cancel_unveil_static_host', { generation: gen }).catch(() => {});
              }
            }
            if (!surface.getActiveItem()) {
              setError(msg);
            }
          },
        },
      );
    };

    startReveal();
  }, []);

  // Listen for live/static Unveil transitions & pull initial pending payload (race-free).
  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    let unlistenApply = null;

    tauriListen('unveil-apply', (event) => {
      if (!disposed) applyUnveilPayload(event?.payload);
    }).then((fn) => {
      if (disposed) fn();
      else unlistenApply = fn;
    }).catch(() => {});

    if (unveilMode) {
      tauriInvoke('get_pending_unveil_payload')
        .then((payload) => {
          if (!disposed && payload) applyUnveilPayload(payload);
        })
        .catch(() => {});
    }

    return () => {
      disposed = true;
      unlistenApply?.();
    };
  }, [applyUnveilPayload, unveilMode]);

  const handleActiveVideoChange = useCallback((el, item) => {
    setActiveVideoEl(el || null);
    if (item?.url) setCurrentUrl(item.url);
  }, []);

  // Attach metrics, stall recovery, and power-state handling to the active <video> element.
  useEffect(() => {
    const stats = statsRef.current;
    stats.presentedFrames = 0;
    stats.lastPresentedFrames = 0;
    stats.lastCurrentTime = 0;
    stats.lastProgressAt = Date.now();
    stats.lastPlayingEvent = '';
    stats.lastWaitingEvent = '';
    stats.waitingCount = 0;
    stats.stalledCount = 0;
    stats.recoveryAttempts = 0;
    stats.decoderErrors = 0;
    stats.lastError = '';
    stats.nextRecoveryAt = 0;

    const el = activeVideoEl;
    let rvfcHandle = null;
    let unlistenResume = null;
    let unlistenPower = null;
    let unlistenDiagStream = null;
    let unlistenMetricsReq = null;
    let disposed = false;

    const reportMetrics = (overrideError) => {
      if (!isTauri() || disposed) return;
      const srcUrl = currentUrlRef.current || '';
      const activeIsGif = Boolean(srcUrl && srcUrl.toLowerCase().endsWith('.gif'));
      const container = containerRef.current;
      const width = el ? (activeIsGif ? (el.naturalWidth || 0) : (el.videoWidth || 0)) : 0;
      const height = el ? (activeIsGif ? (el.naturalHeight || 0) : (el.videoHeight || 0)) : 0;
      const viewportWidth = container?.clientWidth || window.innerWidth || 0;
      const viewportHeight = container?.clientHeight || window.innerHeight || 0;
      const dpr = Number.isFinite(window.devicePixelRatio) && window.devicePixelRatio > 0
        ? window.devicePixelRatio
        : 1;

      let scale = 1;
      let offsetX = 0;
      let offsetY = 0;
      if (width > 0 && height > 0 && viewportWidth > 0 && viewportHeight > 0) {
        scale = Math.max(viewportWidth / width, viewportHeight / height);
        offsetX = (viewportWidth - width * scale) / 2;
        offsetY = (viewportHeight - height * scale) / 2;
      }

      const quality = !activeIsGif && el && typeof el.getVideoPlaybackQuality === 'function'
        ? el.getVideoPlaybackQuality()
        : null;
      const totalVideoFrames = quality?.totalVideoFrames ?? stats.presentedFrames;
      const droppedFrames = quality?.droppedVideoFrames ?? 0;

      const now = Date.now();
      const currentTime = !activeIsGif && el ? (Number.isFinite(el.currentTime) ? el.currentTime : 0) : 0;
      const duration = !activeIsGif && el ? (Number.isFinite(el.duration) ? el.duration : 0) : 0;

      const frameDelta = stats.presentedFrames - stats.lastPresentedFrames;
      const timeDelta = Math.abs(currentTime - stats.lastCurrentTime);
      const recentProgress = (now - stats.lastProgressAt) <= STALL_TIMEOUT_MS;
      const powerPaused = powerStateRef.current.paused;
      const powerReason = powerStateRef.current.reason;
      const targetFps = powerStateRef.current.targetFps;

      const framesProgressing = activeIsGif
        ? (width > 0 && height > 0)
        : (powerPaused || frameDelta > 0 || (stats.presentedFrames > 0 && recentProgress));
      const timeProgressing = activeIsGif
        ? (width > 0 && height > 0)
        : (powerPaused || timeDelta > 0.001 || (currentTime > 0 && recentProgress));

      stats.lastPresentedFrames = stats.presentedFrames;
      stats.lastCurrentTime = currentTime;

      const videoError = overrideError ?? (el?.error ? mediaErrorText(el.error) : stats.lastError);

      tauriInvoke('report_video_metrics', {
        metrics: {
          width,
          height,
          viewport_width: Math.round(viewportWidth),
          viewport_height: Math.round(viewportHeight),
          dpr,
          rendering_mode: 'CENTER_CROP',
          source_url: srcUrl,
          paused: !activeIsGif && el ? Boolean(el.paused) : false,
          ended: !activeIsGif && el ? Boolean(el.ended) : false,
          ready_state: !activeIsGif && el ? (el.readyState || 0) : (width > 0 ? 4 : 0),
          network_state: !activeIsGif && el ? (el.networkState || 0) : 1,
          current_time: currentTime,
          duration,
          playback_rate: !activeIsGif && el ? (el.playbackRate || 1) : 1,
          video_error: videoError || '',
          last_playing_event: stats.lastPlayingEvent,
          last_waiting_event: stats.lastWaitingEvent,
          waiting_count: stats.waitingCount,
          stalled_count: stats.stalledCount,
          recovery_attempts: stats.recoveryAttempts,
          presented_frames: stats.presentedFrames,
          total_video_frames: totalVideoFrames,
          dropped_frames: droppedFrames,
          frames_progressing: framesProgressing,
          time_progressing: timeProgressing,
          is_gif: activeIsGif,
          scale,
          offset_x: offsetX,
          offset_y: offsetY,
          decoder_errors: stats.decoderErrors,
          hw_accel_status: activeIsGif
            ? 'NATIVE_IMAGE_DECODE'
            : (powerPaused
              ? `PAUSED_${(powerReason || 'POWER_POLICY').toUpperCase()}`
              : (targetFps > 0 ? `WEBVIEW2_D3D11_SWAPCHAIN_${targetFps}FPS` : 'WEBVIEW2_D3D11_SWAPCHAIN')),
        },
      }).catch(() => {});
    };

    const attemptPlay = (reason) => {
      if (!el || isGif || disposed || powerStateRef.current.paused) return;
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch((err) => {
          stats.lastError = `play() failed (${reason}): ${err?.message || String(err)}`;
          reportMetrics(stats.lastError);
        });
      }
    };

    const applyPowerState = (payload) => {
      if (!payload || disposed) return;
      const shouldPause = Boolean(payload.effective_paused);
      const targetFps = Number.isFinite(payload.effective_target_fps) ? payload.effective_target_fps : 0;
      const reason = payload.pause_reason || '';
      const changed = shouldPause !== powerStateRef.current.paused;
      powerStateRef.current = { paused: shouldPause, reason, targetFps };
      if (!changed) return;
      if (!isGif && el) {
        if (shouldPause) {
          try { el.pause(); } catch {}
        } else {
          stats.lastProgressAt = Date.now();
          attemptPlay('power-resume');
        }
      }
      reportMetrics();
    };

    const scheduleVideoFrameCallback = () => {
      if (disposed || isGif || !el || typeof el.requestVideoFrameCallback !== 'function') return;
      rvfcHandle = el.requestVideoFrameCallback(() => {
        if (disposed) return;
        stats.presentedFrames += 1;
        stats.lastProgressAt = Date.now();
        if (stats.recoveryAttempts > 0) {
          stats.recoveryAttempts = 0;
          stats.nextRecoveryAt = 0;
        }
        scheduleVideoFrameCallback();
      });
    };

    const onLoadedMetadata = () => {
      stats.lastProgressAt = Date.now();
      reportMetrics();
    };
    const onCanPlay = () => {
      if (!isGif && el && el.paused && !powerStateRef.current.paused) attemptPlay('canplay');
      reportMetrics();
    };
    const onPlaying = () => {
      stats.lastPlayingEvent = new Date().toISOString();
      stats.lastProgressAt = Date.now();
      stats.lastError = '';
      reportMetrics();
    };
    const onPause = () => reportMetrics();
    const onWaiting = () => {
      stats.waitingCount += 1;
      stats.lastWaitingEvent = new Date().toISOString();
      reportMetrics();
    };
    const onStalled = () => {
      stats.stalledCount += 1;
      stats.lastWaitingEvent = new Date().toISOString();
      reportMetrics();
    };
    const onSeeked = () => {
      stats.lastProgressAt = Date.now();
      reportMetrics();
    };
    const onTimeUpdate = () => {
      if (!isGif && el && Math.abs(el.currentTime - stats.lastCurrentTime) > 0.001) {
        stats.lastProgressAt = Date.now();
      }
    };
    const onEnded = () => {
      if (!isGif && el && el.ended && !powerStateRef.current.paused) {
        attemptPlay('ended');
      }
      reportMetrics();
    };
    const onError = () => {
      const msg = el?.error ? mediaErrorText(el.error) : 'Media failed to load';
      stats.decoderErrors += 1;
      stats.lastError = msg;
      setError(`${currentUrlRef.current} (${msg})`);
      reportMetrics(msg);
    };

    if (!isGif && el) {
      el.addEventListener('loadedmetadata', onLoadedMetadata);
      el.addEventListener('canplay', onCanPlay);
      el.addEventListener('playing', onPlaying);
      el.addEventListener('pause', onPause);
      el.addEventListener('waiting', onWaiting);
      el.addEventListener('stalled', onStalled);
      el.addEventListener('seeked', onSeeked);
      el.addEventListener('timeupdate', onTimeUpdate);
      el.addEventListener('ended', onEnded);
      el.addEventListener('error', onError);
      el.addEventListener('resize', onLoadedMetadata);
      scheduleVideoFrameCallback();
      if (el.readyState >= 2 && el.paused && !powerStateRef.current.paused) {
        attemptPlay('mount');
      }
    }

    const handleResize = () => reportMetrics();
    const handleVisibility = () => {
      if (!isGif && el && el.paused && !el.error && !powerStateRef.current.paused && stats.recoveryAttempts < MAX_RECOVERY_ATTEMPTS) {
        attemptPlay('visibilitychange');
      }
      reportMetrics();
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('focus', handleVisibility);
    window.addEventListener('online', handleVisibility);
    document.addEventListener('visibilitychange', handleVisibility);

    let observer;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      observer = new ResizeObserver(() => reportMetrics());
      observer.observe(containerRef.current);
    }

    if (isTauri()) {
      tauriListen('wallpaper-resume', () => {
        if (!disposed) handleVisibility();
      }).then((fn) => {
        if (disposed) fn();
        else unlistenResume = fn;
      }).catch(() => {});

      tauriListen('wallpaper-power-state', (event) => {
        applyPowerState(event?.payload);
      }).then((fn) => {
        if (disposed) fn();
        else unlistenPower = fn;
      }).catch(() => {});

      tauriListen('diagnostics-streaming-changed', (event) => {
        diagStreamRef.current = Boolean(event?.payload);
        if (diagStreamRef.current) reportMetrics();
      }).then((fn) => {
        if (disposed) fn();
        else unlistenDiagStream = fn;
      }).catch(() => {});

      tauriListen('request-video-metrics', () => {
        if (!disposed) reportMetrics();
      }).then((fn) => {
        if (disposed) fn();
        else unlistenMetricsReq = fn;
      }).catch(() => {});

      tauriInvoke('get_power_state')
        .then((ps) => applyPowerState(ps))
        .catch(() => {});
    }

    const monitorId = setInterval(() => {
      if (disposed) return;
      let stateChanged = false;
      if (!isGif && el && !el.error && !powerStateRef.current.paused) {
        const now = Date.now();
        const stalledFor = now - stats.lastProgressAt;
        const needsResume = (el.paused || el.ended)
          && el.readyState >= 2
          && stats.recoveryAttempts < MAX_RECOVERY_ATTEMPTS
          && now >= stats.nextRecoveryAt;

        if (needsResume) {
          stats.recoveryAttempts += 1;
          stats.nextRecoveryAt = now + 3000 * Math.pow(2, stats.recoveryAttempts - 1);
          attemptPlay(`resume#${stats.recoveryAttempts}`);
          stateChanged = true;
        } else if (stalledFor > STALL_TIMEOUT_MS && !stats.lastError) {
          stats.lastError = `Playback stalled for ${Math.round(stalledFor / 1000)}s`;
          stateChanged = true;
        }
      }
      if (diagStreamRef.current || stateChanged) {
        reportMetrics();
      }
    }, MONITOR_INTERVAL_MS);

    if (el) {
      reportMetrics();
    }

    return () => {
      disposed = true;
      clearInterval(monitorId);
      if (rvfcHandle != null && el && typeof el.cancelVideoFrameCallback === 'function') {
        el.cancelVideoFrameCallback(rvfcHandle);
      }
      if (!isGif && el) {
        el.removeEventListener('loadedmetadata', onLoadedMetadata);
        el.removeEventListener('canplay', onCanPlay);
        el.removeEventListener('playing', onPlaying);
        el.removeEventListener('pause', onPause);
        el.removeEventListener('waiting', onWaiting);
        el.removeEventListener('stalled', onStalled);
        el.removeEventListener('seeked', onSeeked);
        el.removeEventListener('timeupdate', onTimeUpdate);
        el.removeEventListener('ended', onEnded);
        el.removeEventListener('error', onError);
        el.removeEventListener('resize', onLoadedMetadata);
      }
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('focus', handleVisibility);
      window.removeEventListener('online', handleVisibility);
      document.removeEventListener('visibilitychange', handleVisibility);
      observer?.disconnect();
      unlistenResume?.();
      unlistenPower?.();
      unlistenDiagStream?.();
      unlistenMetricsReq?.();
    };
  }, [activeVideoEl, isGif]);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        backgroundColor: '#000000',
        margin: 0,
        padding: 0,
        border: 0,
      }}
    >
      <UnveilWallpaperSurface
        ref={surfaceRef}
        scalingMode="center-crop"
        onActiveVideoChange={handleActiveVideoChange}
      />
      {error && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'black', color: '#ff6b6b', fontFamily: 'monospace', fontSize: 13, padding: 16, textAlign: 'center', wordBreak: 'break-all' }}>
          Failed to load: {error}
        </div>
      )}
    </div>
  );
};
