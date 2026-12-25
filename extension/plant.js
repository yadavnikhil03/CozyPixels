// The potted plant that grows with goals, focus sessions and water.
const HOUR = 60 * 60 * 1000;
const WATER_EVERY = 12 * HOUR;
const DRY_AFTER = 36 * HOUR;

/** How it is right now. Growth lost to dry soil only counts once it is watered again. */
function plantState({ plantGrowth = 0, lastWateredTime }, now = Date.now()) {
  const waited = lastWateredTime === undefined ? Infinity : now - lastWateredTime;
  const dry = Number.isFinite(waited) && waited > DRY_AFTER;
  const lost = dry ? Math.floor(((waited - DRY_AFTER) / HOUR) * 0.5) : 0;
  return { growth: Math.max(0, plantGrowth - lost), dry, thirsty: waited >= WATER_EVERY, next: WATER_EVERY - waited };
}

function plantText({ growth, dry, thirsty, next }) {
  const stage = growth >= 100 ? 'In full bloom' : growth >= 75 ? 'Flowering' : growth >= 45 ? 'Bushy' : growth >= 15 ? 'Growing' : 'A seedling';
  if (dry) return `${stage}, but the soil is dry.`;
  return thirsty ? `${stage}. It could use some water.` : `${stage}. Water it again in ${Math.max(1, Math.ceil(next / HOUR))} h.`;
}

function drawPlant(canvas, { growth, dry }) {
  const g = canvas.getContext('2d');
  const box = (color, x, y, w, h) => {
    g.fillStyle = color;
    g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  const [stem, leaf, shade] = dry ? ['#8a6b3f', '#b8934f', '#8f6d38'] : ['#3f7a48', '#6fae5b', '#4b8a4b'];
  box('#33424d', 0, 0, 96, 80);
  box('#46606e', 8, 6, 80, 54);
  box('#6f93a3', 8, 34, 80, 26);
  box('#33424d', 47, 6, 2, 54);
  box('#33424d', 8, 32, 80, 2);
  box('#7a5235', 0, 66, 96, 14);
  box('#8f6442', 0, 66, 96, 2);

  const height = 5 + (growth / 100) * 36;
  const base = 52;
  for (let y = 0; y < height; y++) {
    const bend = dry ? (y / height) ** 2 * 7 : Math.sin(y / 7) * 1.4;
    box(stem, 47 + bend, base - y, 2, 1);
    if (y > 2 && y % 5 === 0) {
      const side = y % 10 ? 1 : -1;
      const length = Math.min(11, 3 + (height - y) * 0.45);
      for (let l = 1; l <= length; l++) {
        const arch = Math.round(Math.sin((l / length) * Math.PI) * 2) - (dry ? Math.round(l / 2) : 0);
        const thick = l > 1 && l < length - 1 ? 3 : 1;
        box(leaf, 47 + bend + side * l + (side > 0 ? 1 : 0), base - y - arch, 1, thick);
        box(shade, 47 + bend + side * l + (side > 0 ? 1 : 0), base - y - arch + thick - 1, 1, 1);
      }
    }
  }
  if (growth >= 75 && !dry) {
    const flowers = growth >= 100 ? [[0, 0], [-9, 8], [9, 13], [-7, 20]] : [[0, 0]];
    for (const [dx, dy] of flowers) {
      const [x, y] = [48 + dx, base - height + dy];
      box('#f0a2c4', x - 3, y - 1, 7, 3);
      box('#f0a2c4', x - 1, y - 3, 3, 7);
      box('#ffd36b', x - 1, y - 1, 3, 3);
    }
  }
  box('#c8643f', 36, 52, 24, 4);
  for (let r = 0; r < 12; r++) box('#a94e30', 38 + (r >> 2), 56 + r, 20 - (r >> 2) * 2, 1);
  box('#86391f', 53, 56, 2, 11);
}
