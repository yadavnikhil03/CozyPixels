import { useEffect, useRef } from 'react';
import { PixelLoader } from '../components/Brand.jsx';
import { doomsday } from './doomsday.js';
import { ironman } from './ironman.js';
import { spiderman } from './spiderman.js';

const SCENES = {
  doomsday: { paint: doomsday, backdrop: '#050805' },
  spiderman: { paint: spiderman, backdrop: '#060914' },
  // Assembling a suit takes a little longer than spinning a web.
  ironman: { paint: ironman, backdrop: '#020817', buildMs: 1300, leaveMs: 1150, changeHoldMs: 750 },
};
const pixelScale = () => Math.min(window.devicePixelRatio || 1, 1.5);
export const hasScene = (theme) => theme in SCENES;

/**
 * Draws a few frames of each scene out of sight and loads the fonts, because the first
 * time the browser meets them it drops frames. Returns a function that stops the work.
 */
export function warmUpScenes() {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  canvas.className = 'scene-warmup';
  const scale = pixelScale();
  canvas.width = window.innerWidth * scale;
  canvas.height = window.innerHeight * scale;
  document.body.append(canvas);
  for (const font of ["700 italic 30px 'Chakra Petch'", "700 italic 30px 'Barlow Condensed'", "700 30px 'Saira Condensed'"]) document.fonts.load(font);
  // Every stage of a scene uses different brushes, so sample all of them.
  const moments = [
    ...[0.12, 0.26, 0.4, 0.54, 0.7, 0.82, 0.92].map((build) => ({ build, hold: 0, leave: 0 })),
    ...[0.1, 0.25, 0.5].map((hold) => ({ build: 1, hold, leave: 0 })),
    ...[0.05, 0.3, 0.5, 0.75].map((leave) => ({ build: 1, hold: 1, leave })),
  ];
  const jobs = Object.values(SCENES).flatMap(({ paint }) => {
    const draw = paint(window.innerWidth, window.innerHeight);
    return moments.map((moment) => () => draw(ctx, moment));
  });
  let frame = 0;
  const next = () => {
    const job = jobs.shift();
    if (!job) {
      canvas.remove();
      return;
    }
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    job();
    ctx.restore();
    frame = requestAnimationFrame(next);
  };
  frame = requestAnimationFrame(next);
  return () => {
    cancelAnimationFrame(frame);
    canvas.remove();
  };
}

/** A slow frame delays the scene a little instead of making it jump ahead. */
const MAX_FRAME_MS = 34;
const BUILD_MS = 720;
const LEAVE_MS = 760;
const HOLD_MS = { startup: 900, change: 420 };

/**
 * Covers the window, calls `onCovered` while nothing behind it is visible, then opens up again.
 * At startup it stays closed for as long as `waiting` is true.
 */
export function ThemeScene({ kind, startup = false, waiting = false, animate, onCovered, onDone }) {
  const canvas = useRef(null);
  const live = useRef({});
  useEffect(() => {
    live.current = { waiting, onCovered, onDone };
  });

  useEffect(() => {
    const element = canvas.current;
    const ctx = element.getContext('2d');
    const scale = pixelScale();
    const { buildMs = BUILD_MS, leaveMs = LEAVE_MS, changeHoldMs = HOLD_MS.change } = SCENES[kind];
    const holdMs = startup ? HOLD_MS.startup : changeHoldMs;
    let draw = null;
    const resize = () => {
      element.width = window.innerWidth * scale;
      element.height = window.innerHeight * scale;
      if (ctx) draw = SCENES[kind].paint(window.innerWidth, window.innerHeight);
    };
    resize();
    window.addEventListener('resize', resize);

    let frame = 0;
    let covered = false;
    let leaveAt = null;
    let now = 0;
    let last = performance.now();
    const tick = () => {
      const time = performance.now();
      now += animate ? Math.min(MAX_FRAME_MS, time - last) : time - last;
      last = time;
      const build = animate ? Math.min(1, now / buildMs) : 1;
      const held = now - (animate ? buildMs : 0);
      const hold = animate ? Math.min(1, Math.max(0, held / holdMs)) : 1;
      if (build === 1 && !covered) {
        covered = true;
        live.current.onCovered?.();
      }
      if (leaveAt === null && held >= holdMs && !live.current.waiting) leaveAt = now;
      const leave = leaveAt === null ? 0 : animate ? Math.min(1, (now - leaveAt) / leaveMs) : 1;
      if (leave === 1) {
        live.current.onDone();
        return;
      }
      if (draw) {
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        if (startup && !leave) {
          ctx.fillStyle = SCENES[kind].backdrop;
          ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
        }
        draw(ctx, { build, hold, leave });
      }
      element.parentElement.dataset.leaving = leave > 0;
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
    };
  }, [kind, startup, animate]);

  return (
    <div
      className="scene"
      data-scene={kind}
      role={startup ? 'status' : undefined}
      aria-label={startup ? 'Loading CozyPixels' : undefined}
      aria-hidden={startup ? undefined : true}
    >
      <canvas ref={canvas} />
      {startup && (
        <div className="splash__title">
          CozyPixels
          <PixelLoader />
        </div>
      )}
    </div>
  );
}
