import cloakUrl from '../assets/doom-cloak.webp';
import maskUrl from '../assets/doom-mask.webp';
import { easeIn, easeOut, loaded, picture, ramp, random, step } from './tools.js';

const [CLOAK, MASK] = [cloakUrl, maskUrl].map(picture);

const GLASS = [[236, 245, 200], [178, 206, 112], [92, 134, 58], [40, 82, 38], [16, 42, 22], [6, 18, 10]];
// Right eye in the rendered mask (backend/art/doom.mjs).
const EYE = 'M34-20 48-27 86-35 90-25 82-12 60-7 40-9z';

/** Leaded glass lit from behind. A hooded figure steps in front of it, then the glass shatters. */
export function doomsday(width, height) {
  const rnd = random(12);
  const half = Math.max(3, Math.round(width / 230));
  const column = width / (half * 2);
  const reach = Math.hypot(width, height) * 0.56;
  const panes = [];
  const uprights = [];
  const details = new Path2D();

  const addPane = (x, y, w, h, look) => {
    const light = Math.hypot(x + w / 2 - width / 2, (y + h / 2 - height * 0.34) * 1.15) / reach;
    panes.push({ x, y, w, h, color: ramp(GLASS, light + (rnd() - 0.5) * 0.16), on: rnd(), fall: rnd(), spin: rnd() - 0.5 });
    if (look < 0.3) {
      details.moveTo(x, y + w / 2);
      details.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
    } else if (look < 0.55) {
      details.moveTo(x + w / 2, y);
      details.lineTo(x + w / 2, y + h);
    } else if (look < 0.7) {
      details.rect(x + w * 0.25, y + w * 0.25, w * 0.5, Math.max(4, h - w * 0.5));
    }
  };
  // Symmetrical like a cathedral window: each column is mirrored on the other side.
  for (let i = 0; i < half; i++) {
    for (let y = 0; y < height; ) {
      const h = column * [0.5, 0.9, 1.5, 2.3][Math.floor(rnd() * 4)];
      const look = rnd();
      addPane(width / 2 + i * column, y, column, h, look);
      addPane(width / 2 - (i + 1) * column, y, column, h, look);
      y += h;
    }
    uprights.push({ x: width / 2 + (i + 1) * column, at: i / half }, { x: width / 2 - (i + 1) * column, at: i / half });
  }
  uprights.push({ x: width / 2, at: 0 });

  const eye = new Path2D(EYE);

  /** Black lead with a thin lit edge. */
  const lead = (ctx, size, trace) => {
    ctx.lineWidth = size;
    ctx.strokeStyle = '#050805';
    trace();
    ctx.lineWidth = size * 0.16;
    ctx.strokeStyle = 'rgb(214 240 170 / 0.4)';
    ctx.save();
    ctx.translate(-size * 0.3, 0);
    trace();
    ctx.restore();
  };

  const figure = (ctx, build, hold, leave) => {
    const shown = easeOut(step(build, 0.5, 0.36)) * (1 - step(leave, 0, 0.34));
    if (!shown || !loaded(CLOAK) || !loaded(MASK)) return;
    const size = (height / 830) * (1 + easeIn(leave) * 0.5);
    const away = 1 - easeIn(step(build, 0.58, 0.32));
    // Two flickers, then the eyes stay lit.
    const eyes = hold < 0.12 ? 0 : hold < 0.2 ? 1 : hold < 0.28 ? 0.2 : 1;

    ctx.save();
    ctx.globalAlpha = shown;
    ctx.translate(width / 2, height * 0.43 + (1 - shown) * height * 0.12);
    ctx.scale(size, size);
    ctx.drawImage(CLOAK, -700, -264, 1400, 1004);
    // The mask comes out of the dark and is pressed onto the face.
    ctx.scale(1.08 + away * 0.16, 1.08 + away * 0.16);
    ctx.globalAlpha = shown * (1 - away) ** 0.5;
    ctx.drawImage(MASK, -126, -170, 252, 348);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.globalAlpha = shown * eyes;
      ctx.fillStyle = iris;
      ctx.fill(eye);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = halo;
      ctx.fillRect(-20, -110, 170, 170);
      ctx.restore();
    }
    ctx.restore();
  };

  let iris;
  let halo;
  let sheen;
  let murk;
  let glow;
  let vignette;
  const prepare = (ctx) => {
    iris = ctx.createRadialGradient(63, -20, 0, 63, -20, 34);
    iris.addColorStop(0, '#e6ffd9');
    iris.addColorStop(0.35, '#6dff72');
    iris.addColorStop(1, '#0c5a1c');
    halo = ctx.createRadialGradient(63, -21, 0, 63, -21, 80);
    halo.addColorStop(0, 'rgb(90 255 100 / 0.5)');
    halo.addColorStop(0.4, 'rgb(50 210 70 / 0.16)');
    halo.addColorStop(1, 'rgb(30 160 50 / 0)');
    sheen = ctx.createLinearGradient(-0.5, -0.5, 0.5, 0.5);
    sheen.addColorStop(0, 'rgb(240 255 190 / 0.3)');
    sheen.addColorStop(0.5, 'rgb(240 255 190 / 0)');
    sheen.addColorStop(1, 'rgb(0 14 4 / 0.36)');
    murk = ctx.createLinearGradient(0.5, -0.5, -0.4, 0.5);
    murk.addColorStop(0, 'rgb(0 14 4 / 0.42)');
    murk.addColorStop(1, 'rgb(240 255 190 / 0.14)');
    glow = ctx.createRadialGradient(width / 2, height * 0.32, 0, width / 2, height * 0.32, height * 0.62);
    glow.addColorStop(0, 'rgb(232 248 176 / 0.85)');
    glow.addColorStop(0.45, 'rgb(150 196 84 / 0.34)');
    glow.addColorStop(1, 'rgb(60 120 40 / 0)');
    vignette = ctx.createRadialGradient(width / 2, height * 0.36, height * 0.3, width / 2, height * 0.4, reach);
    vignette.addColorStop(0, 'rgb(2 6 3 / 0)');
    vignette.addColorStop(1, 'rgb(2 6 3 / 0.88)');
  };

  return (ctx, { build, hold, leave }) => {
    if (!glow) prepare(ctx);
    for (const pane of panes) {
      const lit = step(build, 0.14 + pane.on * 0.36, 0.14);
      const fall = step(leave, 0.06 + pane.fall * 0.3, 0.64);
      if (!lit || fall === 1) continue;
      ctx.save();
      ctx.globalAlpha = lit * (1 - easeIn(fall));
      ctx.translate(pane.x + pane.w / 2, pane.y + pane.h / 2 + fall * fall * height * 0.9);
      ctx.rotate(pane.spin * fall * 2.4);
      ctx.fillStyle = pane.color;
      ctx.fillRect(-pane.w / 2 - 0.5, -pane.h / 2 - 0.5, pane.w + 1, pane.h + 1);
      ctx.scale(pane.w, pane.h);
      ctx.fillStyle = pane.spin > 0 ? sheen : murk;
      ctx.fillRect(-0.5, -0.5, 1, 1);
      ctx.scale(1 / pane.w, 1 / pane.h);
      if (fall > 0) {
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#050805';
        ctx.strokeRect(-pane.w / 2, -pane.h / 2, pane.w, pane.h);
      }
      ctx.restore();
    }

    const frame = 1 - easeIn(step(leave, 0, 0.4));
    if (frame > 0) {
      ctx.globalAlpha = step(build, 0.45, 0.25) * (leave ? Math.max(0, 1 - leave * 5) : 1);
      lead(ctx, 5, () => ctx.stroke(details));
      ctx.globalAlpha = leave ? Math.max(0, 1 - leave * 5) : 1;
      const across = easeOut(step(build, 0.2, 0.35));
      lead(ctx, 7, () => {
        ctx.beginPath();
        for (const { x, y, w } of panes) {
          ctx.moveTo(x + (w / 2) * (1 - across), y);
          ctx.lineTo(x + w - (w / 2) * (1 - across), y);
        }
        if (across) ctx.stroke();
      });
      ctx.globalAlpha = 1;
      // Uprights slam in from above and below in turn, and pull back out the same way.
      uprights.forEach(({ x, at }, i) => {
        const length = easeOut(step(build, at * 0.16, 0.3)) * frame * height;
        lead(ctx, 13, () => {
          ctx.beginPath();
          ctx.moveTo(x, i % 2 ? height : 0);
          ctx.lineTo(x, i % 2 ? height - length : length);
          if (length) ctx.stroke();
        });
      });
    }
    // Light spills over the lead, and the corners fall into darkness.
    ctx.globalAlpha = step(build, 0.3, 0.4) * (1 - step(leave, 0, 0.45));
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
    figure(ctx, build, hold, leave);
  };
}
