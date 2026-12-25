import faceUrl from '../assets/iron-face.webp';
import plateUrl from '../assets/iron-plate.webp';
import shellUrl from '../assets/iron-shell.webp';
import { clamp, easeIn, easeOut, loaded, picture, random, step } from './tools.js';

const [FACE_ART, SHELL_ART, PLATE_ART] = [faceUrl, shellUrl, plateUrl].map(picture);
const ARC = '143 232 255';
// Where the rendered helmet sits around the center: left, top, width, height.
const ART = [-240, -330, 480, 656];
// Right halves of the outlines in the render (backend/art/ironman.mjs).
const FACE = 'M0-212 58-220 98-200 130-152 142-96 150-44 143 36 122 84 126 128 112 190 84 238 54 262 0 264z';
const EYE = 'M40-26 56-33 135-56 140-50 131-30 112-19 63-15z';

/** The reactor lights up, armor flies in and locks, the faceplate drops and the eyes come on. */
export function ironman(width, height) {
  const rnd = random(42);
  const cx = width / 2;
  const cy = height / 2;
  const reach = Math.hypot(cx, cy);
  const size = height / 860;
  const paths = { FACE: new Path2D(FACE), EYE: new Path2D(EYE) };

  /* Armor plates in chevrons around the center, mirrored left to right. */
  const plates = [];
  const band = Math.max(150, height * 0.2);
  const lean = (y) => Math.abs(y - cy) * 0.42;
  const edge = (k, y) => (k ? k * band - height * 0.17 + lean(y) : 0);
  for (let k = 0; edge(k, cy) < cx; k++) {
    const cuts = [0, height * (0.24 + rnd() * 0.08), cy, height * (0.68 + rnd() * 0.08), height];
    for (let j = 0; j < cuts.length - 1; j++) {
      const [top, bottom] = [cuts[j], cuts[j + 1]];
      const points = [[edge(k, top), top], [edge(k + 1, top), top], [edge(k + 1, bottom), bottom], [edge(k, bottom), bottom]];
      const outward = Math.atan2((top + bottom) / 2 - cy, edge(k, cy) + band * 1.4);
      plates.push({ points, outward, shade: rnd() * 0.42, at: k * 0.05 + rnd() * 0.12, spin: (rnd() - 0.5) * 1.8 });
    }
  }
  const outline = (points) => {
    const path = new Path2D();
    points.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
    path.closePath();
    return path;
  };
  for (const plate of plates) {
    const middle = [0, 1].map((c) => plate.points.reduce((sum, p) => sum + p[c], 0) / plate.points.length);
    Object.assign(plate, { middle, body: outline(plate.points) });
  }
  const sparks = Array.from({ length: 46 }, () => ({ a: rnd() * Math.PI * 2, v: 0.35 + rnd(), w: 1 + rnd() * 2.4 }));

  let paint;
  const prepare = (ctx) => {
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    glow.addColorStop(0, 'rgb(255 255 255 / 1)');
    glow.addColorStop(0.12, 'rgb(214 247 255 / 0.95)');
    glow.addColorStop(0.35, 'rgb(74 176 255 / 0.42)');
    glow.addColorStop(1, 'rgb(20 90 220 / 0)');
    const depth = ctx.createRadialGradient(cx, cy * 0.9, height * 0.3, cx, cy, reach);
    depth.addColorStop(0, 'rgb(2 6 20 / 0.35)');
    depth.addColorStop(1, 'rgb(2 6 20 / 0.82)');
    const glint = ctx.createLinearGradient(-90, 0, 90, 0);
    glint.addColorStop(0, 'rgb(255 240 200 / 0)');
    glint.addColorStop(0.5, 'rgb(255 246 220 / 0.32)');
    glint.addColorStop(1, 'rgb(255 240 200 / 0)');
    return { glow, depth, glint };
  };

  const light = (ctx, x, y, radius, alpha, squash = 1) => {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.scale(radius, radius * squash);
    ctx.fillStyle = paint.glow;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  };

  /** Heads-up display: turning rings, ticks and brackets that close in on the center. */
  const hud = (ctx, turn, alpha, spread) => {
    if (alpha <= 0) return;
    const r = Math.min(width, height) * 0.36 * spread;
    const ring = (radius, line, from, length, speed) => {
      ctx.lineWidth = line;
      ctx.beginPath();
      ctx.arc(0, 0, radius, from + turn * speed, from + turn * speed + length);
      ctx.stroke();
    };
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    ctx.strokeStyle = `rgb(${ARC} / 0.95)`;
    ring(r, 2, 0, Math.PI * 2, 0);
    for (let i = 0; i < 3; i++) ring(r * 1.09, 9, (i * Math.PI * 2) / 3, 1.1, 1.6);
    for (let i = 0; i < 4; i++) ring(r * 0.86, 4, (i * Math.PI) / 2, 0.9, -2.4);
    ring(r * 1.32, 1.5, 0.4, 2.2, -1.1);
    ring(r * 1.32, 1.5, 3.5, 2.2, -1.1);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2 - turn * 0.6;
      const long = i % 6 ? 0.95 : 0.9;
      ctx.moveTo(Math.cos(a) * r * 0.985, Math.sin(a) * r * 0.985);
      ctx.lineTo(Math.cos(a) * r * long, Math.sin(a) * r * long);
    }
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const x of [-1, 1]) {
      for (const y of [-1, 1]) {
        const [px, py] = [x * (cx - 36) * Math.min(spread, 1), y * (cy - 36) * Math.min(spread, 1)];
        ctx.moveTo(px, py - y * 54);
        ctx.lineTo(px, py);
        ctx.lineTo(px - x * 54, py);
      }
    }
    ctx.stroke();
    ctx.restore();
  };

  const reactor = (ctx, power) => {
    if (!power) return;
    const r = height * 0.13;
    light(ctx, cx, cy, height * 0.75 * power, power * 0.9);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((1 - power) * 2.5);
    ctx.scale(0.6 + power * 0.4, 0.6 + power * 0.4);
    ctx.lineWidth = r * 0.34;
    ctx.strokeStyle = 'rgb(225 250 255 / 0.95)';
    for (let i = 0; i < 10; i++) {
      if (i / 10 > power * 1.2) break;
      ctx.beginPath();
      ctx.arc(0, 0, r, (i / 10) * Math.PI * 2, (i / 10) * Math.PI * 2 + 0.46);
      ctx.stroke();
    }
    ctx.restore();
  };

  const drawPlate = (ctx, plate, away) => {
    const [mx, my] = plate.middle;
    const far = away * reach * 1.7;
    ctx.save();
    ctx.translate(Math.cos(plate.outward) * far, Math.sin(plate.outward) * far);
    ctx.translate(mx, my);
    ctx.rotate(plate.spin * away);
    ctx.scale(1 + away * 0.5, 1 + away * 0.5);
    ctx.translate(-mx, -my);
    ctx.save();
    ctx.clip(plate.body);
    // Lay the square render along the slanted right edge of this plate.
    const [a, b, c, d] = plate.points;
    const wide = Math.max(b[0] - a[0], c[0] - d[0]);
    ctx.transform(wide, 0, c[0] - b[0], c[1] - b[1], b[0] - wide, b[1]);
    ctx.fillStyle = '#5c0a0d';
    ctx.fillRect(0, 0, 1, 1);
    if (loaded(PLATE_ART)) ctx.drawImage(PLATE_ART, 0, 0, 1, 1);
    ctx.fillStyle = `rgb(6 0 8 / ${plate.shade})`;
    ctx.fillRect(0, 0, 1, 1);
    ctx.restore();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#05030c';
    ctx.stroke(plate.body);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgb(96 200 255 / 0.6)';
    ctx.stroke(plate.body);
    ctx.restore();
  };

  const eachSide = (ctx, draw) => {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      draw(side);
      ctx.restore();
    }
  };

  const helmet = (ctx, apart, drop, eyes, glint) => {
    if (!loaded(SHELL_ART) || !loaded(FACE_ART)) return;
    const [left, top, w, h] = ART;
    ctx.save();
    ctx.translate(cx, cy + 6 * size);
    // The render is a little too narrow for the helmet in the films.
    ctx.scale(size * 1.07, size * 0.93);
    // The shell closes from both sides. Each half keeps its own lighting, so nothing is mirrored.
    for (const side of [-1, 1]) {
      const half = SHELL_ART.naturalWidth / 2;
      ctx.save();
      ctx.translate(side * apart * (cx / size + 320), 0);
      ctx.rotate(side * apart * 0.35);
      ctx.drawImage(SHELL_ART, side < 0 ? 0 : half, 0, half, SHELL_ART.naturalHeight, side < 0 ? left : 0, top, w / 2, h);
      ctx.restore();
    }
    if (apart === 0 && drop > 0) light(ctx, 0, 10, 230, 0.7 * Math.min(1, drop * 3));
    if (drop < 1) {
      ctx.save();
      // Hinged at the top: the plate swings down towards the viewer and shuts.
      ctx.translate(0, -drop * (cy / size + 330));
      ctx.scale(1 + Math.min(drop, 0.5) * 0.14, 1 - Math.min(drop, 0.6) * 0.3);
      ctx.drawImage(FACE_ART, left, top, w, h);
      if (glint > 0 && glint < 1) {
        // A soft band of light runs across the polished plate.
        const face = new Path2D(paths.FACE);
        face.addPath(paths.FACE, new DOMMatrix([-1, 0, 0, 1, 0, 0]));
        ctx.save();
        ctx.clip(face);
        ctx.globalCompositeOperation = 'lighter';
        ctx.rotate(0.35);
        ctx.translate(-420 + glint * 840, 0);
        ctx.fillStyle = paint.glint;
        ctx.fillRect(-90, -460, 180, 920);
        ctx.restore();
      }
      if (eyes > 0) {
        eachSide(ctx, () => {
          ctx.globalAlpha = eyes;
          ctx.fillStyle = '#eafcff';
          ctx.fill(paths.EYE);
          light(ctx, 94, -36, 110, eyes * 0.5, 0.5);
        });
      }
      ctx.restore();
    }
    ctx.restore();
  };

  return (ctx, { build, hold, leave }) => {
    paint ??= prepare(ctx);
    const landed = step(build, 0.84, 0.16);
    const shake = landed && !hold ? Math.sin(landed * 26) * (1 - landed) * 13 : 0;
    ctx.save();
    ctx.translate(shake * 0.4, shake);

    // Midnight sky behind the assembly, so the plates arrive over darkness.
    ctx.globalAlpha = easeOut(step(build, 0, 0.3)) * 0.9 * (1 - step(leave, 0.3, 0.5));
    ctx.fillStyle = '#041233';
    ctx.fillRect(-20, -20, width + 40, height + 40);
    ctx.globalAlpha = 1;
    if (!leave) {
      hud(ctx, build * 2, step(build, 0.02, 0.16) * (1 - step(build, 0.6, 0.2)), 1.7 - 0.7 * easeOut(step(build, 0, 0.4)));
      reactor(ctx, easeOut(step(build, 0.02, 0.4)));
    }

    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(cx, 0);
      ctx.scale(side, 1);
      for (const plate of plates) {
        const away = leave
          ? easeIn(step(leave, 0.14 + (0.4 - plate.at) * 0.5, 0.46))
          : 1 - easeOut(step(build, 0.2 + plate.at, 0.3));
        if (away < 1) drawPlate(ctx, plate, away);
      }
      ctx.restore();
    }
    const settled = step(build, 0.45, 0.3) * (1 - step(leave, 0, 0.3));
    ctx.globalAlpha = settled;
    ctx.fillStyle = paint.depth;
    ctx.fillRect(-20, -20, width + 40, height + 40);
    ctx.globalAlpha = 1;

    const apart = leave ? easeIn(step(leave, 0.2, 0.42)) : 1 - easeOut(step(build, 0.42, 0.28));
    const drop = leave ? easeIn(step(leave, 0.02, 0.3)) : 1 - easeIn(step(build, 0.62, 0.22));
    // The eyes stutter like a tube before they hold.
    const eyes = leave ? 1 - step(leave, 0, 0.1) : hold < 0.06 ? 0 : hold < 0.12 ? 0.9 : hold < 0.18 ? 0.15 : 1;
    if (apart < 1) helmet(ctx, apart, drop, eyes, step(hold, 0.3, 0.55));
    if (eyes > 0 && hold > 0.18) {
      const flare = 1 - easeOut(step(hold, 0.18, 0.5));
      for (const side of [-1, 1]) light(ctx, cx + side * 94 * size, cy - 30 * size, width * (0.12 + flare * 0.5), eyes * (0.35 + flare * 0.6), 0.05);
    }

    if (landed && landed < 1) {
      const burst = easeOut(landed);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1 - landed;
      ctx.strokeStyle = '#ffd98a';
      ctx.lineCap = 'round';
      for (const { a, v, w } of sparks) {
        const from = (210 + v * 190 * burst) * size;
        const to = from + 46 * v * (1 - landed) * size;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * from * 0.8, cy + Math.sin(a) * from + burst * burst * 40);
        ctx.lineTo(cx + Math.cos(a) * to * 0.8, cy + Math.sin(a) * to + burst * burst * 40);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();

    // The visor view stays on for a moment over the new theme.
    if (leave) hud(ctx, 2 + leave * 2.2, step(leave, 0.25, 0.2) * (1 - step(leave, 0.8, 0.2)), 1 + easeIn(clamp(leave)) * 0.35);
  };
}
