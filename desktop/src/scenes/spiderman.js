import { clamp, easeIn, easeOut, overshoot, ramp, random, step } from './tools.js';

const STRANDS = 22;
const RING_GROWTH = 1.42;
const SUIT = [[205, 22, 34], [158, 10, 24], [110, 6, 14], [66, 4, 9]];
const LENS = 'M34 6C70-66 168-118 262-112 272-40 226 44 136 60 88 66 50 44 34 6z';

/** The window turns into the mask: webs shoot out, suit panels fill in, the lenses open. */
export function spiderman(width, height) {
  const rnd = random(8);
  const center = { x: width / 2, y: height * 0.6 };
  const reach = Math.hypot(width / 2, height * 0.6) * 1.1;
  const angles = Array.from({ length: STRANDS }, (_, i) => ((i + (rnd() - 0.5) * 0.35) / STRANDS) * Math.PI * 2);
  const delays = angles.map(() => rnd() * 0.18);
  const rings = [0];
  for (let r = 34; r < reach * RING_GROWTH; r *= RING_GROWTH) rings.push(r);
  const point = (i, r) => {
    const a = angles[i % STRANDS];
    return [center.x + Math.cos(a) * r, center.y + Math.sin(a) * r];
  };
  /** Threads sag towards the center between two strands. */
  const sag = (i, r) => {
    const [ax, ay] = point(i, r);
    const [bx, by] = point(i + 1, r);
    return [center.x + ((ax + bx) / 2 - center.x) * 0.86, center.y + ((ay + by) / 2 - center.y) * 0.86];
  };

  const cells = [];
  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < STRANDS; i++) {
      const panel = new Path2D();
      panel.moveTo(...point(i, rings[k]));
      panel.quadraticCurveTo(...sag(i, rings[k]), ...point(i + 1, rings[k]));
      panel.lineTo(...point(i + 1, rings[k + 1]));
      panel.quadraticCurveTo(...sag(i, rings[k + 1]), ...point(i, rings[k + 1]));
      panel.closePath();
      const thread = new Path2D();
      thread.moveTo(...point(i, rings[k + 1]));
      thread.quadraticCurveTo(...sag(i, rings[k + 1]), ...point(i + 1, rings[k + 1]));
      const [mx, my] = sag(i, rings[k + 1]);
      const light = 0.15 + Math.hypot(mx - width * 0.4, my - height * 0.25) / reach;
      cells.push({ panel, thread, at: k / rings.length, angle: angles[i], color: ramp(SUIT, light * 0.85 + rnd() * 0.1) });
    }
  }
  const lens = new Path2D(LENS);
  const shots = [[0, 0], [width, 0], [0, height], [width, height]];

  /** Raised black webbing with a glint along its upper side. */
  const web = (ctx, path, size) => {
    ctx.lineWidth = size;
    ctx.strokeStyle = '#0b0406';
    ctx.stroke(path);
    ctx.save();
    ctx.translate(-size * 0.22, -size * 0.26);
    ctx.lineWidth = size * 0.2;
    ctx.strokeStyle = 'rgb(255 206 206 / 0.55)';
    ctx.stroke(path);
    ctx.restore();
  };

  return (ctx, { build, hold, leave }) => {
    ctx.lineCap = 'round';
    for (const cell of cells) {
      const shown = step(build, 0.22 + cell.at * 0.45, 0.22);
      const gone = step(leave, cell.at * 0.5, 0.42);
      if (!shown || gone === 1) continue;
      ctx.save();
      ctx.globalAlpha = shown * (1 - easeIn(gone));
      const push = easeIn(gone) * reach * 0.45;
      ctx.translate(Math.cos(cell.angle) * push, Math.sin(cell.angle) * push);
      ctx.fillStyle = cell.color;
      ctx.fill(cell.panel);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = cell.color;
      ctx.stroke(cell.panel);
      web(ctx, cell.thread, 3 + cell.at * 5);
      ctx.restore();
    }

    const inner = easeIn(leave) * reach;
    angles.forEach((_, i) => {
      const outer = easeOut(step(build, delays[i], 0.42)) * reach;
      if (outer <= inner) return;
      const strand = new Path2D();
      strand.moveTo(...point(i, inner));
      strand.lineTo(...point(i, outer));
      web(ctx, strand, 6);
    });

    const shot = 1 - step(build, 0.3, 0.3);
    if (shot > 0) {
      ctx.globalAlpha = shot;
      ctx.strokeStyle = '#f4f7ff';
      for (const [x, y] of shots) {
        const flown = easeOut(step(build, 0, 0.24));
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (center.x - x) * flown, y + (center.y - y) * flown);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // The lenses open, narrow for a moment, then shut as the web tears.
    const open = clamp(overshoot(step(build, 0.72, 0.28)), 0, 1.15) * (1 - easeIn(step(leave, 0, 0.28)));
    if (open <= 0.01) return;
    const squint = Math.sin(step(hold, 0.25, 0.6) * Math.PI) * 0.45;
    const size = Math.min(width / 760, height / 520);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(center.x, center.y - 44 * size);
      ctx.scale(side * size, size * open * (1 - squint));
      ctx.lineJoin = 'round';
      ctx.lineWidth = 40;
      ctx.strokeStyle = '#0a0708';
      ctx.stroke(lens);
      ctx.lineWidth = 25;
      ctx.strokeStyle = '#24262c';
      ctx.stroke(lens);
      ctx.lineWidth = 17;
      ctx.strokeStyle = '#0d0c0f';
      ctx.stroke(lens);
      const shine = ctx.createLinearGradient(60, -110, 190, 60);
      shine.addColorStop(0, '#ffffff');
      shine.addColorStop(0.55, '#dfe8f3');
      shine.addColorStop(1, '#8fa9c6');
      ctx.fillStyle = shine;
      ctx.fill(lens);
      ctx.restore();
    }
  };
}
