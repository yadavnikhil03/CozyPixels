import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LuX, LuPlay } from 'react-icons/lu';
import { STATIC_URL } from '../constants.js';
import { UnveilWallpaperSurface } from '../unveil/UnveilWallpaperSurface.jsx';
import {
  TRANSITION_SYSTEM_NAME,
  UNVEIL_STYLES,
  getDurationMs,
} from '../unveil/unveilConfig.js';
import { isVideoUrl } from '../unveil/unveilReadiness.js';
import '../unveil/unveil.css';

function toPreviewUrl(wp) {
  if (!wp?.path) return '';
  if (wp.path.startsWith('http://') || wp.path.startsWith('https://') || wp.path.startsWith('asset://')) {
    return wp.path;
  }
  return `${STATIC_URL}${wp.path}`;
}

export const UnveilPreviewModal = ({ show, onClose, settings, wallpapers = [] }) => {
  const surfaceRef = useRef(null);
  const indexRef = useRef(0);
  const [status, setStatus] = useState('Ready');

  // Use real static wallpapers already loaded in CozyPixels (never fake generated images).
  const samples = useMemo(() => {
    const valid = wallpapers
      .filter((w) => w?.path && !isVideoUrl(w.path) && !w.path.toLowerCase().endsWith('.gif'))
      .slice(0, 6)
      .map((w) => ({
        name: w.name || 'Wallpaper',
        url: toPreviewUrl(w),
      }))
      .filter((s) => Boolean(s.url));
    return valid;
  }, [wallpapers]);

  const activeStyle = UNVEIL_STYLES.find((s) => s.id === settings.style) || UNVEIL_STYLES[0];
  const durationMs = getDurationMs(settings.duration);

  const playNext = useCallback(() => {
    const surface = surfaceRef.current;
    if (!surface || samples.length < 2) return;
    const nextIdx = (indexRef.current + 1) % samples.length;
    indexRef.current = nextIdx;
    const next = samples[nextIdx];
    setStatus('Loading preview…');
    surface.transitionTo(
      { kind: 'static', url: next.url },
      { ...settings, enabled: true },
      {
        onComplete: () => setStatus(`Revealed · ${next.name}`),
        onError: (err) => setStatus(err?.message || 'Preview failed to load'),
      },
    );
  }, [samples, settings]);

  useEffect(() => {
    if (!show) return undefined;
    indexRef.current = 0;
    const surface = surfaceRef.current;
    if (!surface || samples.length === 0) {
      setStatus('Load wallpapers in your library to preview transitions.');
      return undefined;
    }

    let cancelled = false;
    surface.setImmediate({ kind: 'static', url: samples[0].url });

    // Wait for first sample to finish decoding before sweeping to sample #2 (zero flicker).
    const img = new Image();
    let timer = null;
    const kickOff = () => {
      if (cancelled || samples.length < 2) return;
      timer = setTimeout(() => {
        if (!cancelled) playNext();
      }, 260);
    };
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(kickOff).catch(kickOff);
      } else {
        kickOff();
      }
    };
    img.onerror = kickOff;
    img.src = samples[0].url;

    return () => {
      cancelled = true;
      if (timer !== null) clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      surface.cancel();
    };
  }, [show, samples, playNext]);

  useEffect(() => {
    if (!show) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [show, onClose]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="unveil-preview-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Wallpaper transition preview"
        >
          <motion.div
            className="unveil-preview-modal"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="unveil-preview-modal__header">
              <div>
                <div className="unveil-preview-modal__title">
                  {TRANSITION_SYSTEM_NAME} — {activeStyle.label} Preview
                </div>
                <div className="unveil-preview-modal__sub">
                  Does not change your desktop wallpaper · {durationMs} ms
                </div>
              </div>
              <button
                type="button"
                className="unveil-preview-modal__close"
                onClick={onClose}
                aria-label="Close preview"
              >
                <LuX size={16} />
              </button>
            </div>

            <div className="unveil-preview-modal__stage">
              <UnveilWallpaperSurface
                ref={surfaceRef}
                scalingMode="center-crop"
              />
            </div>

            <div className="unveil-preview-modal__footer">
              <span className="unveil-preview-modal__meta">{status}</span>
              <button
                type="button"
                className="unveil-preview-modal__replay"
                onClick={playNext}
                disabled={samples.length < 2}
              >
                <LuPlay size={13} />
                <span>Replay Transition</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
