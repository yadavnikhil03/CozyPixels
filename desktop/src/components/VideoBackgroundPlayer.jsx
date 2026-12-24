import React, { useEffect, useRef, useState } from 'react';
import { invoke as tauriInvoke } from '@tauri-apps/api/core';
import { listen as tauriListen } from '@tauri-apps/api/event';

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

export const VideoBackgroundPlayer = ({ initialUrl }) => {
  const [error, setError] = useState('');
  const containerRef = useRef(null);
  const mediaRef = useRef(null);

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

  const isGif = Boolean(initialUrl && initialUrl.toLowerCase().endsWith('.gif'));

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

  useEffect(() => {
    if (!initialUrl) return;
    setError('');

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

    const el = mediaRef.current;
    let rvfcHandle = null;
    let unlistenResume = null;
    let unlistenPower = null;
    let unlistenDiagStream = null;
    let unlistenMetricsReq = null;
    let diagnosticsStreaming = false;
    let powerPaused = false;
    let powerReason = '';
    let targetFps = 0;
    let disposed = false;

    const reportMetrics = (overrideError) => {
      if (!isTauri() || disposed) return;
      const container = containerRef.current;
      const width = el ? (isGif ? (el.naturalWidth || 0) : (el.videoWidth || 0)) : 0;
      const height = el ? (isGif ? (el.naturalHeight || 0) : (el.videoHeight || 0)) : 0;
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

      const quality = !isGif && el && typeof el.getVideoPlaybackQuality === 'function'
        ? el.getVideoPlaybackQuality()
        : null;
      const totalVideoFrames = quality?.totalVideoFrames ?? stats.presentedFrames;
      const droppedFrames = quality?.droppedVideoFrames ?? 0;

      const now = Date.now();
      const currentTime = !isGif && el ? (Number.isFinite(el.currentTime) ? el.currentTime : 0) : 0;
      const duration = !isGif && el ? (Number.isFinite(el.duration) ? el.duration : 0) : 0;

      const frameDelta = stats.presentedFrames - stats.lastPresentedFrames;
      const timeDelta = Math.abs(currentTime - stats.lastCurrentTime);
      const recentProgress = (now - stats.lastProgressAt) <= STALL_TIMEOUT_MS;

      const framesProgressing = isGif
        ? (width > 0 && height > 0)
        : (powerPaused || frameDelta > 0 || (stats.presentedFrames > 0 && recentProgress));
      const timeProgressing = isGif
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
          source_url: initialUrl,
          paused: !isGif && el ? Boolean(el.paused) : false,
          ended: !isGif && el ? Boolean(el.ended) : false,
          ready_state: !isGif && el ? (el.readyState || 0) : (width > 0 ? 4 : 0),
          network_state: !isGif && el ? (el.networkState || 0) : 1,
          current_time: currentTime,
          duration,
          playback_rate: !isGif && el ? (el.playbackRate || 1) : 1,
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
          is_gif: isGif,
          scale,
          offset_x: offsetX,
          offset_y: offsetY,
          decoder_errors: stats.decoderErrors,
          hw_accel_status: isGif
            ? 'NATIVE_IMAGE_DECODE'
            : (powerPaused
              ? `PAUSED_${(powerReason || 'POWER_POLICY').toUpperCase()}`
              : (targetFps > 0 ? `WEBVIEW2_D3D11_SWAPCHAIN_${targetFps}FPS` : 'WEBVIEW2_D3D11_SWAPCHAIN')),
        },
      }).catch(() => {});
    };

    const attemptPlay = (reason) => {
      if (!el || isGif || disposed || powerPaused) return;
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
      targetFps = Number.isFinite(payload.effective_target_fps) ? payload.effective_target_fps : 0;
      powerReason = payload.pause_reason || '';
      if (shouldPause === powerPaused) return;
      powerPaused = shouldPause;
      if (!isGif && el) {
        if (powerPaused) {
          try { el.pause(); } catch {}
        } else {
          stats.lastProgressAt = Date.now();
          attemptPlay('power-resume');
        }
      }
      reportMetrics();
    };

    // Track real presented video frames with zero GPU-to-CPU canvas readbacks.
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
      if (!isGif && el && el.paused) attemptPlay('canplay');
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
      // Only intervene if native `loop` actually stopped playback at EOF.
      if (!isGif && el && el.ended) {
        attemptPlay('ended');
      }
      reportMetrics();
    };
    const onError = () => {
      const msg = el?.error ? mediaErrorText(el.error) : 'Media failed to load';
      stats.decoderErrors += 1;
      stats.lastError = msg;
      setError(`${initialUrl} (${msg})`);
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
      if (el.readyState >= 2 && el.paused) {
        attemptPlay('mount');
      }
    }

    const handleResize = () => reportMetrics();
    const handleVisibility = () => {
      if (!isGif && el && el.paused && !el.error && stats.recoveryAttempts < MAX_RECOVERY_ATTEMPTS) {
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
        diagnosticsStreaming = Boolean(event?.payload);
        if (diagnosticsStreaming) reportMetrics();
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

      // Sync initial power state on mount without polling.
      tauriInvoke('get_power_state')
        .then((ps) => applyPowerState(ps))
        .catch(() => {});
    }

    // Demand-driven diagnostics + gentle soft-resume watchdog.
    // Skips periodic IPC pushes when Diagnostics modal is closed and never
    // fights an intentional WallpaperPowerManager pause.
    const monitorId = setInterval(() => {
      if (disposed) return;
      let stateChanged = false;
      if (!isGif && el && !el.error && !powerPaused) {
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
      if (diagnosticsStreaming || stateChanged) {
        reportMetrics();
      }
    }, MONITOR_INTERVAL_MS);

    reportMetrics();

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
        try {
          el.pause();
        } catch {}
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
  }, [initialUrl, isGif]);

  if (!initialUrl) return null;

  const mediaStyle = {
    position: 'absolute',
    inset: 0,
    display: 'block',
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    objectPosition: 'center center',
    margin: 0,
    padding: 0,
    border: 0,
    backgroundColor: '#000000',
  };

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
      {isGif ? (
        <img
          ref={mediaRef}
          src={initialUrl}
          style={mediaStyle}
          alt="Wallpaper"
          onError={() => {
            statsRef.current.decoderErrors += 1;
            statsRef.current.lastError = 'Image failed to load';
            setError(initialUrl);
          }}
        />
      ) : (
        <video
          ref={mediaRef}
          src={initialUrl}
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          disablePictureInPicture
          style={mediaStyle}
        />
      )}
      {error && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'black', color: '#ff6b6b', fontFamily: 'monospace', fontSize: 13, padding: 16, textAlign: 'center', wordBreak: 'break-all' }}>
          Failed to load: {error}
        </div>
      )}
    </div>
  );
};
