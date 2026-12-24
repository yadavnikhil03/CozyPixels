import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  canKeepDualVideoDecoders,
  detectWebGL2Support,
  getDurationMs,
  getObjectFit,
  isReducedMotionPreferred,
  normalizeUnveilSettings,
  resolveEffectiveStyle,
} from './unveilConfig.js';
import {
  isVideoUrl,
  preloadImage,
  releaseVideoElement,
  waitForVideoFirstFrame,
} from './unveilReadiness.js';
import { computeLiquidClipPolygon, computeTransitionFrame } from './unveilStyles.js';
import { UnveilLiquidCanvas } from './UnveilLiquidCanvas.jsx';
import './unveil.css';

/*
 * UnveilWallpaperSurface — True Ping-Pong Double-Buffered Transition Host.
 *
 * Anti-flicker architecture:
 * - Two permanent slots (`slots[0]` and `slots[1]`).
 * - The incoming wallpaper loads and decodes into the INACTIVE slot while it sits
 *   at `z-index: 2; visibility: hidden`.
 * - During the transition, the incoming slot sweeps over the active slot (`z-index: 1`).
 * - On completion, the winning slot is simply PROMOTED in-place (`z-index: 1`,
 *   `clipPath: none`, `opacity: 1`) — its <video> or <img> is NEVER unmounted,
 *   NEVER changes React `key`, and NEVER re-decodes. Zero end-of-transition flicker!
 * - The old slot is demoted (`z-index: 0; visibility: hidden`) and released only
 *   after 2 painted frames.
 */

function makeLayerKey(kind, url, seq) {
  return `${kind}:${seq}:${url}`;
}

function waitTwoFrames(signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(false);
      return;
    }
    requestAnimationFrame(() => {
      if (signal?.aborted) {
        resolve(false);
        return;
      }
      requestAnimationFrame(() => resolve(!signal?.aborted));
    });
  });
}

function decodeMountedImage(imgEl, signal, timeoutMs = 1200) {
  return new Promise((resolve) => {
    if (!imgEl || signal?.aborted) {
      resolve(false);
      return;
    }
    let done = false;
    let timer = null;
    const finish = () => {
      if (done) return;
      done = true;
      if (timer !== null) clearTimeout(timer);
      imgEl.removeEventListener('load', onLoad);
      imgEl.removeEventListener('error', onErr);
      resolve(!signal?.aborted);
    };
    const onLoad = () => {
      if (typeof imgEl.decode === 'function') {
        imgEl.decode().then(finish).catch(finish);
      } else {
        finish();
      }
    };
    const onErr = finish;
    if (imgEl.complete && imgEl.naturalWidth > 0) {
      onLoad();
      return;
    }
    timer = setTimeout(finish, timeoutMs);
    imgEl.addEventListener('load', onLoad, { once: true });
    imgEl.addEventListener('error', onErr, { once: true });
  });
}

function resetLayerStyle(layerEl, { zIndex, visible }) {
  if (!layerEl) return;
  layerEl.style.zIndex = String(zIndex);
  layerEl.style.visibility = visible ? 'visible' : 'hidden';
  layerEl.style.opacity = visible ? '1' : '0';
  layerEl.style.clipPath = 'none';
  layerEl.style.transform = 'translate3d(0, 0, 0)';
  layerEl.style.pointerEvents = 'none';
}

export const UnveilWallpaperSurface = forwardRef(function UnveilWallpaperSurface(
  {
    initialItem = null,
    scalingMode = 'center-crop',
    onActiveVideoChange,
    onActiveItemChange,
    onTransitionStateChange,
    className = '',
    style,
  },
  ref,
) {
  const [slots, setSlots] = useState(() => [initialItem, null]);
  const [activeSlot, setActiveSlot] = useState(0);

  const slotsRef = useRef([initialItem, null]);
  const activeSlotRef = useRef(0);
  const seqRef = useRef(1);
  const transitionIdRef = useRef(0);
  const rafRef = useRef(null);
  const cleanupTimerRef = useRef(null);
  const abortRef = useRef(null);

  const layerRefs = useRef([null, null]);
  const videoRefs = useRef([null, null]);
  const imgRefs = useRef([null, null]);
  const edgeRef = useRef(null);
  const liquidCanvasRef = useRef(null);
  const webgl2Ref = useRef(null);

  const onActiveVideoChangeRef = useRef(onActiveVideoChange);
  const onActiveItemChangeRef = useRef(onActiveItemChange);
  const onTransitionStateChangeRef = useRef(onTransitionStateChange);

  useEffect(() => { onActiveVideoChangeRef.current = onActiveVideoChange; }, [onActiveVideoChange]);
  useEffect(() => { onActiveItemChangeRef.current = onActiveItemChange; }, [onActiveItemChange]);
  useEffect(() => { onTransitionStateChangeRef.current = onTransitionStateChange; }, [onTransitionStateChange]);

  const objectFit = getObjectFit(scalingMode);

  // Sync DOM z-index/visibility on initial mount.
  useEffect(() => {
    resetLayerStyle(layerRefs.current[0], { zIndex: 1, visible: Boolean(slotsRef.current[0]?.url) });
    resetLayerStyle(layerRefs.current[1], { zIndex: 0, visible: false });
  }, []);

  // Notify parent when active slot or its item changes.
  useEffect(() => {
    const idx = activeSlot;
    const item = slots[idx];
    const vEl = item?.kind === 'video' ? videoRefs.current[idx] : null;
    onActiveVideoChangeRef.current?.(vEl, item);
    onActiveItemChangeRef.current?.(item);
  }, [activeSlot, slots]);

  const hideEdgeAndLiquid = useCallback(() => {
    if (edgeRef.current) edgeRef.current.style.opacity = '0';
    liquidCanvasRef.current?.end?.();
  }, []);

  const clearSlotSoon = useCallback((slotIdx, expectedKey) => {
    if (cleanupTimerRef.current !== null) {
      clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }
    const vEl = videoRefs.current[slotIdx];
    if (vEl) {
      try { vEl.pause?.(); } catch {}
    }
    cleanupTimerRef.current = setTimeout(() => {
      cleanupTimerRef.current = null;
      if (activeSlotRef.current === slotIdx) return;
      if (slotsRef.current[slotIdx]?.key !== expectedKey) return;
      if (videoRefs.current[slotIdx]) {
        releaseVideoElement(videoRefs.current[slotIdx]);
        videoRefs.current[slotIdx] = null;
      }
      imgRefs.current[slotIdx] = null;
      const next = [...slotsRef.current];
      next[slotIdx] = null;
      slotsRef.current = next;
      setSlots(next);
    }, 64);
  }, []);

  const cancelInFlight = useCallback(() => {
    transitionIdRef.current += 1;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (cleanupTimerRef.current !== null) {
      clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    const cur = activeSlotRef.current;
    const other = 1 - cur;
    if (videoRefs.current[other]) {
      releaseVideoElement(videoRefs.current[other]);
      videoRefs.current[other] = null;
    }
    imgRefs.current[other] = null;
    resetLayerStyle(layerRefs.current[cur], { zIndex: 1, visible: Boolean(slotsRef.current[cur]?.url) });
    resetLayerStyle(layerRefs.current[other], { zIndex: 0, visible: false });
    hideEdgeAndLiquid();
    const next = [...slotsRef.current];
    next[other] = null;
    slotsRef.current = next;
    setSlots(next);
    onTransitionStateChangeRef.current?.({ phase: 'idle' });
  }, [hideEdgeAndLiquid]);

  const applyFrameToDOM = useCallback((baseIdx, revealIdx, styleId, direction, rawProgress, useLiquidCanvas) => {
    const baseEl = layerRefs.current[baseIdx];
    const revealEl = layerRefs.current[revealIdx];
    const frame = computeTransitionFrame(styleId, direction, rawProgress);

    if (styleId === 'liquid') {
      const poly = computeLiquidClipPolygon(direction, rawProgress);
      if (revealEl) {
        revealEl.style.opacity = '1';
        revealEl.style.clipPath = poly;
        revealEl.style.transform = 'translate3d(0, 0, 0)';
      }
      if (baseEl) {
        baseEl.style.opacity = '1';
        baseEl.style.transform = 'translate3d(0, 0, 0)';
      }
      if (edgeRef.current) edgeRef.current.style.opacity = '0';
      if (useLiquidCanvas) liquidCanvasRef.current?.render?.(rawProgress);
      return;
    }

    if (baseEl) {
      baseEl.style.opacity = String(frame.baseStyle.opacity ?? 1);
      baseEl.style.transform = frame.baseStyle.transform || 'translate3d(0, 0, 0)';
    }
    if (revealEl) {
      revealEl.style.opacity = String(frame.revealStyle.opacity ?? 1);
      revealEl.style.clipPath = frame.revealStyle.clipPath || 'none';
      revealEl.style.transform = frame.revealStyle.transform || 'translate3d(0, 0, 0)';
    }
    if (edgeRef.current) {
      const es = frame.edgeStyle || {};
      edgeRef.current.style.opacity = String(es.opacity ?? 0);
      edgeRef.current.style.top = es.top ?? 'auto';
      edgeRef.current.style.bottom = es.bottom ?? 'auto';
      edgeRef.current.style.left = es.left ?? 'auto';
      edgeRef.current.style.right = es.right ?? 'auto';
      edgeRef.current.style.width = es.width ?? 'auto';
      edgeRef.current.style.height = es.height ?? 'auto';
      edgeRef.current.style.borderRadius = es.borderRadius ?? '0';
      edgeRef.current.style.background = es.background ?? 'transparent';
      edgeRef.current.style.boxShadow = es.boxShadow ?? 'none';
      edgeRef.current.style.transform = es.transform ?? 'none';
    }
  }, []);

  const waitForSlotRef = useCallback((slotIdx, kind, targetKey, signal) => (
    new Promise((resolve, reject) => {
      let tries = 0;
      const check = () => {
        if (signal.aborted) {
          reject(new DOMException('Transition cancelled', 'AbortError'));
          return;
        }
        const el = kind === 'video' ? videoRefs.current[slotIdx] : imgRefs.current[slotIdx];
        if (el && el.dataset.unveilKey === targetKey) {
          resolve(el);
          return;
        }
        tries += 1;
        if (tries > 60) {
          reject(new Error('Incoming media element failed to mount'));
          return;
        }
        requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    })
  ), []);

  const handleLiquidContextLost = useCallback(() => {
    webgl2Ref.current = false;
    liquidCanvasRef.current?.end?.();
  }, []);

  const runTransition = useCallback(async (rawItem, rawSettings, hooks = {}) => {
    if (!rawItem?.url) {
      hooks.onError?.(new Error('Wallpaper URL is empty'));
      return false;
    }

    const kind = rawItem.kind || (isVideoUrl(rawItem.url) ? 'video' : 'static');
    const settings = normalizeUnveilSettings(rawSettings);

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (cleanupTimerRef.current !== null) {
      clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    hideEdgeAndLiquid();

    const myId = transitionIdRef.current + 1;
    transitionIdRef.current = myId;
    const isStale = () => transitionIdRef.current !== myId;

    const controller = new AbortController();
    abortRef.current = controller;

    const baseIdx = activeSlotRef.current;
    const revealIdx = 1 - baseIdx;
    const prevItem = slotsRef.current[baseIdx];
    const hasExisting = Boolean(prevItem?.url);

    const seq = ++seqRef.current;
    const nextItem = {
      ...rawItem,
      kind,
      key: makeLayerKey(kind, rawItem.url, seq),
    };

    const reduceMotion = isReducedMotionPreferred();
    const shouldAnimate = settings.enabled && !reduceMotion && hasExisting;

    if (webgl2Ref.current === null) {
      webgl2Ref.current = detectWebGL2Support();
    }
    const effectiveStyle = resolveEffectiveStyle(
      settings.style,
      settings.performanceMode,
      webgl2Ref.current,
    );
    const durationMs = shouldAnimate ? getDurationMs(settings.duration) : 0;

    onTransitionStateChangeRef.current?.({
      phase: 'preparing',
      style: effectiveStyle,
      direction: settings.direction,
      durationMs,
    });

    const promoteWinner = () => {
      // Promote revealIdx IN PLACE — zero React remount, zero re-decode, zero flicker!
      resetLayerStyle(layerRefs.current[revealIdx], { zIndex: 1, visible: true });
      resetLayerStyle(layerRefs.current[baseIdx], { zIndex: 0, visible: false });
      hideEdgeAndLiquid();
      activeSlotRef.current = revealIdx;
      setActiveSlot(revealIdx);
      if (prevItem?.key) {
        clearSlotSoon(baseIdx, prevItem.key);
      }
    };

    try {
      const isVideoToVideo = prevItem?.kind === 'video' && kind === 'video';
      const keepDualDecoders = canKeepDualVideoDecoders(settings.performanceMode);

      if (shouldAnimate && isVideoToVideo && !keepDualDecoders && videoRefs.current[baseIdx]) {
        try { videoRefs.current[baseIdx].pause?.(); } catch {}
      }

      if (kind === 'static') {
        await preloadImage(nextItem.url, { signal: controller.signal });
        if (isStale()) return false;
      }

      // Mount incoming wallpaper into the INACTIVE slot while completely hidden.
      resetLayerStyle(layerRefs.current[revealIdx], { zIndex: 2, visible: false });
      const withIncoming = [...slotsRef.current];
      withIncoming[revealIdx] = nextItem;
      slotsRef.current = withIncoming;
      setSlots(withIncoming);

      if (kind === 'video') {
        const vEl = await waitForSlotRef(revealIdx, 'video', nextItem.key, controller.signal);
        if (isStale()) return false;
        await waitForVideoFirstFrame(vEl, { signal: controller.signal });
        if (isStale()) return false;
      } else if (shouldAnimate) {
        const imgEl = await waitForSlotRef(revealIdx, 'static', nextItem.key, controller.signal);
        if (isStale()) return false;
        await decodeMountedImage(imgEl, controller.signal);
        if (isStale()) return false;
      }

      if (!shouldAnimate) {
        promoteWinner();
        hooks.onBeforeAnimate?.();
        onTransitionStateChangeRef.current?.({ phase: 'idle' });
        hooks.onComplete?.(nextItem);
        return true;
      }

      // Pre-apply exact frame-0 geometry while hidden, wait 2 rAFs, then unveil smoothly.
      let useLiquidCanvas = false;
      if (effectiveStyle === 'liquid' && webgl2Ref.current) {
        useLiquidCanvas = Boolean(liquidCanvasRef.current?.begin?.(settings.direction));
      }
      applyFrameToDOM(baseIdx, revealIdx, effectiveStyle, settings.direction, 0, useLiquidCanvas);
      hooks.onBeforeAnimate?.();

      const okFrames = await waitTwoFrames(controller.signal);
      if (!okFrames || isStale()) return false;

      if (layerRefs.current[revealIdx]) {
        layerRefs.current[revealIdx].style.visibility = 'visible';
      }

      onTransitionStateChangeRef.current?.({
        phase: 'animating',
        style: effectiveStyle,
        direction: settings.direction,
        durationMs,
      });

      await new Promise((resolve) => {
        let startTime = null;
        const tick = (now) => {
          if (isStale()) {
            resolve(false);
            return;
          }
          if (startTime === null) startTime = now;
          const progress = durationMs > 0 ? Math.min(1, (now - startTime) / durationMs) : 1;
          applyFrameToDOM(baseIdx, revealIdx, effectiveStyle, settings.direction, progress, useLiquidCanvas);
          if (progress < 1) {
            rafRef.current = requestAnimationFrame(tick);
          } else {
            rafRef.current = null;
            resolve(true);
          }
        };
        rafRef.current = requestAnimationFrame(tick);
      });

      if (isStale()) return false;

      promoteWinner();
      onTransitionStateChangeRef.current?.({ phase: 'idle' });
      hooks.onComplete?.(nextItem);
      return true;
    } catch (err) {
      if (err?.name === 'AbortError' || isStale()) {
        return false;
      }
      if (videoRefs.current[revealIdx]) {
        releaseVideoElement(videoRefs.current[revealIdx]);
        videoRefs.current[revealIdx] = null;
      }
      imgRefs.current[revealIdx] = null;
      resetLayerStyle(layerRefs.current[revealIdx], { zIndex: 0, visible: false });
      resetLayerStyle(layerRefs.current[baseIdx], { zIndex: 1, visible: Boolean(prevItem?.url) });
      hideEdgeAndLiquid();
      const restored = [...slotsRef.current];
      restored[revealIdx] = null;
      slotsRef.current = restored;
      setSlots(restored);
      // Resume old video if we paused it for Balanced/Performance mode.
      if (videoRefs.current[baseIdx] && videoRefs.current[baseIdx].paused) {
        try { videoRefs.current[baseIdx].play?.()?.catch?.(() => {}); } catch {}
      }
      onTransitionStateChangeRef.current?.({ phase: 'error', error: err });
      hooks.onError?.(err);
      return false;
    } finally {
      if (transitionIdRef.current === myId) {
        abortRef.current = null;
      }
    }
  }, [applyFrameToDOM, clearSlotSoon, hideEdgeAndLiquid, waitForSlotRef]);

  useImperativeHandle(ref, () => ({
    setImmediate(item) {
      cancelInFlight();
      const idx = activeSlotRef.current;
      const other = 1 - idx;
      if (!item?.url) {
        if (videoRefs.current[idx]) releaseVideoElement(videoRefs.current[idx]);
        slotsRef.current = [null, null];
        setSlots([null, null]);
        resetLayerStyle(layerRefs.current[idx], { zIndex: 1, visible: false });
        resetLayerStyle(layerRefs.current[other], { zIndex: 0, visible: false });
        return;
      }
      const kind = item.kind || (isVideoUrl(item.url) ? 'video' : 'static');
      const next = { ...item, kind, key: makeLayerKey(kind, item.url, ++seqRef.current) };
      const arr = [null, null];
      arr[idx] = next;
      slotsRef.current = arr;
      setSlots(arr);
      resetLayerStyle(layerRefs.current[idx], { zIndex: 1, visible: true });
      resetLayerStyle(layerRefs.current[other], { zIndex: 0, visible: false });
    },
    transitionTo: runTransition,
    cancel: cancelInFlight,
    getActiveVideo: () => videoRefs.current[activeSlotRef.current],
    getActiveItem: () => slotsRef.current[activeSlotRef.current],
  }));

  useEffect(() => () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    if (cleanupTimerRef.current !== null) clearTimeout(cleanupTimerRef.current);
    abortRef.current?.abort();
    releaseVideoElement(videoRefs.current[0]);
    releaseVideoElement(videoRefs.current[1]);
  }, []);

  const mediaStyle = { objectFit, objectPosition: 'center center' };

  const renderSlot = (slotIdx) => {
    const item = slots[slotIdx];
    const isBase = slotIdx === activeSlot;
    return (
      <div
        key={slotIdx}
        ref={(el) => { layerRefs.current[slotIdx] = el; }}
        className={`unveil-layer ${isBase ? 'unveil-layer--base' : 'unveil-layer--reveal'}`}
        style={{
          zIndex: isBase ? 1 : 0,
          visibility: isBase && item?.url ? 'visible' : 'hidden',
          opacity: isBase && item?.url ? 1 : 0,
          pointerEvents: 'none',
        }}
      >
        {item?.url && (
          item.kind === 'video' ? (
            <video
              key={item.key}
              ref={(el) => { videoRefs.current[slotIdx] = el; }}
              data-unveil-key={item.key}
              src={item.url}
              autoPlay
              loop
              muted
              playsInline
              preload="auto"
              disablePictureInPicture
              className="unveil-media"
              style={mediaStyle}
            />
          ) : (
            <img
              key={item.key}
              ref={(el) => { imgRefs.current[slotIdx] = el; }}
              data-unveil-key={item.key}
              src={item.url}
              alt=""
              className="unveil-media"
              style={mediaStyle}
              decoding="sync"
            />
          )
        )}
      </div>
    );
  };

  return (
    <div className={`unveil-stage ${className}`.trim()} style={style}>
      {renderSlot(0)}
      {renderSlot(1)}

      {/* Permanently mounted boundary accent element (zero React re-render at frame 0) */}
      <div
        ref={edgeRef}
        className="unveil-edge"
        aria-hidden="true"
        style={{ opacity: 0 }}
      />

      {/* Lightweight single-pass WebGL2 wave meniscus (Liquid mode only; 0% idle GPU) */}
      <UnveilLiquidCanvas
        ref={liquidCanvasRef}
        onContextLost={handleLiquidContextLost}
      />
    </div>
  );
});
