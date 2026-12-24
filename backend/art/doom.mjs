import { clamp, cloudy, curve, inside, lineDistance, noise, render, rounded, smin, smooth } from './render.mjs';

const dome = (t, p) => (t <= 0 ? 1 : (1 - clamp(t) ** p) ** (1 / p));
const width = curve([[-60, 119], [0, 118], [50, 111], [100, 98], [140, 80], [160, 66], [174, 40]]);
const BROW = curve([[0, -30], [16, -30], [40, -40], [80, -50], [120, -54]]);
const EYE = [[27, -24], [44, -31], [88, -40], [94, -26], [84, -9], [60, -3], [36, -6]];
const SEAMS = [[[96, -12], [84, 44], [66, 74], [66, 130], [80, 150]], [[119, -62], [66, -86], [0, -92]]];
const RIVETS = [[104, 4], [96, 46], [84, 92], [82, 122], [58, 154], [26, 164], [98, -72], [66, -100], [28, -106], [54, 56]];

function mask(x, y) {
  const a = Math.abs(x);
  if (y < -166 || y > 174) return null;
  const w = y < -60 ? 119 * dome((-60 - y) / 106, 2.3) : width(y);
  if (a >= w) return null;
  let z = (y < -40 ? 128 * dome((-40 - y) / 130, 2.2) : 128) * (1 - (a / w) ** 2.4) ** 0.5;
  z *= 1 - smooth(160, 178, y) * 0.15;
  z = smin(z, 124 - 0.12 * a, 8);
  z = smin(z, 127 - 0.8 * (a - 40), 7);
  // Hollow cheeks under hard cheekbones.
  if (y > 12) z -= 15 * smooth(12, 60, y) * (1 - smooth(74, 128, y)) * smooth(38, 62, a) * (1 - smooth(76, 102, a));
  // Muzzle
  z += 9 * smooth(62, 40, a) * smooth(52, 76, y) * (1 - smooth(120, 146, y));
  z += 9 * smooth(46, 26, a) * smooth(132, 148, y);
  const under = y - BROW(a);
  z += 11 * smooth(-30, -3, under) * (1 - smooth(-3, 5, under));
  z -= smooth(-2, 6, under) * (6 + 18 * smooth(10, 32, a)) * (1 - smooth(26, 64, under)) * (1 - 0.6 * smooth(96, 116, a));
  // Nose: a hard wedge, cut off below.
  if (y > -44 && y < 50) {
    const t = smooth(-44, 38, y);
    const reach = 11 + 13 * t;
    const nose = smooth(-44, -26, y) * (7 + 28 * t) * clamp((reach - a) / (reach * 0.72)) * (1 - smooth(40, 48, y));
    z += nose;
  }
  const eye = inside(EYE, a, y);
  if (eye > 0) return { z: z - 22 * smooth(0, 5, eye), m: eye > 2 ? 'void' : 'steel' };
  // Mouth grille
  const mouth = inside([[-20, 86], [38, 82], [46, 92], [40, 114], [-20, 118]], a, y);
  if (mouth > 0) {
    const bar = Math.abs(((a + 6) % 12) - 6);
    if (bar < 2.6) return { z: z - 5 + Math.sqrt(7 - bar * bar), m: 'steel' };
    return { z: z - 20 * smooth(0, 3, mouth), m: mouth > 1.2 ? 'void' : 'steel' };
  }
  z += 3 * smooth(7, 1, -mouth);
  for (const seam of SEAMS) z -= 5 * Math.exp(-((lineDistance(seam, a, y) / 1.3) ** 2));
  for (const [rx, ry] of RIVETS) {
    const d = Math.hypot(a - rx, y - ry);
    if (d < 4.6) z += Math.sqrt(21.2 - d * d) * 0.8;
    else if (d < 6.4) z -= 1.4;
  }
  // Hammered by hand, with old scratches.
  z += cloudy(x * 0.04, y * 0.04) * 1.1;
  const scratch = noise(x * 0.7 + y * 0.5, (y - x * 0.7) * 0.02);
  z -= 0.5 * smooth(0.72, 0.9, scratch);
  return { z, m: 'steel' };
}

const OPENING = rounded([[-70, -180], [0, -196], [48, -186], [98, -146], [128, -78], [138, 10], [130, 100], [106, 176], [60, 232], [0, 262], [-60, 232]]);
const hood = curve([[-262, 0], [-256, 34], [-236, 82], [-196, 128], [-130, 170], [-50, 196], [50, 206], [130, 200], [190, 206], [226, 246], [262, 330], [310, 440], [400, 548], [560, 640], [760, 700]]);

function cloak(x, y) {
  const a = Math.abs(x);
  if (y < -261) return null;
  const w = hood(y) + noise(y * 0.02, x > 0 ? 3 : 8) * 5;
  if (a >= w) return null;
  const opening = inside(OPENING, a, y);
  if (opening > 0) return { z: 40 - Math.min(opening * 1.4, 70), m: 'shade' };
  const out = -opening;
  const round = (1 - (a / w) ** 2.6) ** 0.5;
  const shoulder = smooth(170, 330, y);
  let z = 40 + 150 * round * (1 - shoulder * 0.25);
  // The hem of the hood rolls inward.
  z -= (1 - smooth(0, 24, out)) ** 2 * 34;
  z -= 5 * Math.exp(-(((out - 17) / 1.6) ** 2)) * (1 - shoulder);
  // Folds hang from the crown and gather at the throat.
  const warp = cloudy(x * 0.006, y * 0.005) * 46;
  const hang = Math.sin((a + warp) * 0.085 + y * 0.012 + (x > 0 ? 0.8 : 0)) * 7 * smooth(20, 70, out) * (1 - shoulder);
  const angle = Math.atan2(a + 26, Math.max(1, y - 150));
  const spread = Math.hypot(a, y - 150);
  const sway = noise(angle * 3 + (x > 0 ? 5 : 0), spread * 0.004) * 1.4;
  // Rounded ridges with tight valleys, the way heavy cloth hangs.
  const drape = Math.sqrt(Math.sin(angle * 9 + sway * 1.6 + 0.6) ** 2 + 0.012) + 0.3 * Math.abs(Math.sin(angle * 21 + sway * 4));
  z += hang + drape * 36 * shoulder * smooth(40, 230, spread);
  z += cloudy(x * 0.02, y * 0.013) * 7 + noise(x * 0.5, y * 0.5) * 0.35;
  const clasp = Math.hypot(a - 112, y - 292);
  if (clasp < 31) {
    const ring = clasp > 24 ? 5 : 0;
    return { z: 215 + ring + Math.sqrt(1 - (clasp / 34) ** 2) * 9 - (Math.abs(clasp - 13) < 1.5 ? 3 : 0), m: 'steel' };
  }
  return { z, m: 'cloth' };
}

const materials = {
  steel: { metal: [0.56, 0.6, 0.57], diffuse: [0.02, 0.026, 0.022], soft: 0.3, grain: 0.035 },
  void: { metal: [0.01, 0.014, 0.01], diffuse: [0, 0, 0], soft: 0.5, rim: 0 },
  shade: { metal: [0, 0, 0], diffuse: [0.0015, 0.004, 0.002], soft: 0.5, rim: 0 },
  cloth: { diffuse: [0.0035, 0.0135, 0.0055], soft: 0.5, rim: 1.5 },
};

/** Cold light from above, the green window behind. */
const cathedral = (u, v, soft, panel) => {
  const box = panel(u, v, -0.42, -0.6, 0.3, 0.26, soft);
  const left = panel(u, v, -0.95, 0.1, 0.12, 0.7, soft);
  const right = panel(u, v, 0.9, 0, 0.13, 0.75, soft);
  const fill = 0.05 + 0.24 * smooth(0.8, -0.9, v) + 0.08 * smooth(0.6, 0, Math.hypot(u, v));
  return [
    box * 2.5 + left * 0.75 + right * 0.7 + fill,
    box * 2.7 + left * 1.15 + right * 1.1 + fill * 1.08,
    box * 2.5 + left * 0.5 + right * 0.45 + fill * 0.98,
  ];
};

export async function doom(folder) {
  const scene = { materials, lights: cathedral, key: [-0.4, -0.7, 0.59] };
  await Promise.all([
    render({ ...scene, bounds: [-126, -170, 126, 178], density: 2, sculpt: mask, file: `${folder}/doom-mask.webp`, rim: { dir: [0.9, -0.2], color: [0.1, 0.3, 0.07] } }),
    render({ ...scene, bounds: [-700, -264, 700, 740], density: 1.1, sculpt: cloak, file: `${folder}/doom-cloak.webp`, rim: { dir: [0.35, -0.9], color: [0.22, 0.46, 0.12] }, quality: 82 }),
  ]);
}
