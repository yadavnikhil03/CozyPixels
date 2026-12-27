import { useEffect, useRef } from 'react';
import { easeOut, random } from './tools.js';

const LIFE_MS = 460;

/** A web splat where you click. */
function splat(ctx, t, size, seed) {
  const rnd = random(seed);
  const reach = size * easeOut(Math.min(1, t * 1.8));
  const strands = Array.from({ length: 9 }, (_, i) => ({ a: ((i + rnd() * 0.6) / 9) * Math.PI * 2, r: 0.65 + rnd() * 0.5 }));
  const at = ({ a, r }, k) => [Math.cos(a) * r * reach * k, Math.sin(a) * r * reach * k];
  ctx.globalAlpha = 1 - t ** 2;
  ctx.strokeStyle = '#f5f8ff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  strands.forEach((strand, i) => {
    ctx.moveTo(0, 0);
    ctx.lineTo(...at(strand, 1));
    const next = strands[(i + 1) % strands.length];
    for (const k of [0.35, 0.62, 0.86]) {
      const [ax, ay] = at(strand, k);
      const [bx, by] = at(next, k);
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo((ax + bx) * 0.36, (ay + by) * 0.36, bx, by);
    }
  });
  ctx.stroke();
}

/** Splinters of lit glass. */
function shards(ctx, t, size, seed) {
  const rnd = random(seed);
  ctx.globalAlpha = 1 - t ** 2;
  for (let i = 0; i < 10; i++) {
    const a = rnd() * Math.PI * 2;
    const far = size * (0.35 + rnd() * 0.9) * easeOut(t);
    const s = 3 + rnd() * size * 0.12;
    ctx.save();
    ctx.translate(Math.cos(a) * far, Math.sin(a) * far + t * t * 26);
    ctx.rotate(a + t * 4 * (rnd() - 0.5));
    ctx.fillStyle = ['#eef6d2', '#9be06a', '#35d84f', '#c9d2cd'][i % 4];
    ctx.beginPath();
    ctx.moveTo(-s, -s * 0.4);
    ctx.lineTo(s * 0.9, -s * 0.2);
    ctx.lineTo(-s * 0.2, s);
    ctx.fill();
    ctx.restore();
  }
}

/** A repulsor blast: a flash, a ring and rays. */
function repulsor(ctx, t, size) {
  const grown = size * easeOut(t);
  ctx.globalCompositeOperation = 'lighter';
  const flash = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
  flash.addColorStop(0, 'rgb(255 255 255 / 0.95)');
  flash.addColorStop(0.25, 'rgb(150 232 255 / 0.6)');
  flash.addColorStop(1, 'rgb(40 130 255 / 0)');
  ctx.globalAlpha = (1 - t) ** 2;
  ctx.fillStyle = flash;
  ctx.fillRect(-size, -size, size * 2, size * 2);
  ctx.globalAlpha = 1 - t;
  ctx.strokeStyle = '#a5ecff';
  ctx.lineWidth = 5 * (1 - t) + 0.5;
  ctx.beginPath();
  ctx.arc(0, 0, grown, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 10; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, grown * 0.72, (i / 10) * Math.PI * 2 + t * 2, (i / 10) * Math.PI * 2 + t * 2 + 0.4);
    ctx.stroke();
  }
}

/** Glossy black symbiote tendril splash with cool silver rims. */
function symbiote(ctx, t, size, seed) {
  const rnd = random(seed);
  const reach = size * easeOut(Math.min(1, t * 1.5));
  ctx.globalAlpha = 1 - t ** 1.8;
  for (let i = 0; i < 8; i++) {
    const a = ((i + rnd() * 0.5) / 8) * Math.PI * 2;
    const len = reach * (0.55 + rnd() * 0.55);
    const wave = Math.sin(t * 9 + i) * 6;
    const ex = Math.cos(a) * len;
    const ey = Math.sin(a) * len;
    const cx = Math.cos(a) * (len * 0.55) - Math.sin(a) * wave;
    const cy = Math.sin(a) * (len * 0.55) + Math.cos(a) * wave;
    ctx.strokeStyle = '#07070a';
    ctx.lineWidth = Math.max(1.2, (1 - t) * 7.5);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(241, 245, 249, 0.72)';
    ctx.lineWidth = Math.max(0.6, (1 - t) * 1.6);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();
  }
}

const EFFECTS = { spiderman: splat, doomsday: shards, ironman: repulsor, venom: symbiote };

export function ClickEffects({ theme }) {
  const canvas = useRef(null);
  useEffect(() => {
    const ctx = canvas.current.getContext('2d');
    const effect = EFFECTS[theme];
    if (!ctx || !effect) return undefined;
    let active = [];
    let frame = 0;
    const tick = () => {
      const now = performance.now();
      active = active.filter((e) => now - e.start < LIFE_MS);
      ctx.clearRect(0, 0, canvas.current.width, canvas.current.height);
      for (const e of active) {
        ctx.save();
        ctx.translate(e.x, e.y);
        effect(ctx, (now - e.start) / LIFE_MS, e.size, e.seed);
        ctx.restore();
      }
      frame = active.length ? requestAnimationFrame(tick) : 0;
    };
    const onPointerDown = (e) => {
      const button = e.target.closest?.('button:not(:disabled)');
      if (!button) return;
      if (!frame) {
        canvas.current.width = window.innerWidth;
        canvas.current.height = window.innerHeight;
      }
      const main = button.matches('.btn--primary, .card__btn--set');
      active.push({ x: e.clientX, y: e.clientY, size: main ? 92 : 40, seed: Math.random() * 1e9, start: performance.now() });
      if (!frame) frame = requestAnimationFrame(tick);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      cancelAnimationFrame(frame);
    };
  }, [theme]);
  return <canvas ref={canvas} className="click-effects" aria-hidden="true" />;
}
