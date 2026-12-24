import { clamp, curve, inside, lineDistance, render, smin, smooth } from './render.mjs';

const FACE = [[-30, -212], [58, -220], [98, -200], [130, -152], [142, -96], [150, -44], [143, 36], [122, 84], [126, 128], [112, 190], [84, 238], [54, 262], [-30, 264]];
const BROW = curve([[0, -28], [26, -30], [44, -38], [100, -52], [152, -68], [230, -80]]);
const EYE = [[36, -25], [54, -36], [136, -60], [144, -52], [134, -28], [114, -16], [62, -12]];
const width = curve([[-130, 186], [-40, 192], [50, 188], [130, 174], [200, 148], [250, 118], [290, 88], [320, 70]]);
const SEAMS = [
  [[60, -216], [66, -262], [54, -330]],
  [[142, -96], [200, -128]],
  [[143, 36], [204, 26]],
  [[126, 128], [190, 160]],
  [[84, 238], [116, 290]],
];
const CHEEK = [[128, -14], [116, 34], [84, 88], [80, 148], [92, 200], [82, 236]];
const OUTER = [...CHEEK, [190, 236], [190, -14]];
const MOUTH = [[0, 184], [54, 184], [76, 189]];
const CHIN = [[-9, 212], [34, 212], [50, 268]];

const dome = (t, p) => (t <= 0 ? 1 : (1 - clamp(t) ** p) ** (1 / p));

function helmet(x, y) {
  const a = Math.abs(x);
  if (y < -322 || y > 316) return null;
  const w = y < -130 ? 186 * dome((-130 - y) / 192, 2.25) : width(y);
  if (a >= w) return null;
  const depth = y < -90 ? 236 * dome((-90 - y) / 234, 2.2) : 236 - smooth(120, 330, y) * 26;
  return depth * (1 - (a / w) ** 2.5) ** 0.5 * (1 - smooth(290, 322, y) * 0.12);
}

function shell(x, y) {
  const a = Math.abs(x);
  let z = helmet(x, y);
  const ear = Math.hypot(a - 188, (y + 26) * 0.9);
  if (ear < 34 && (z === null || z < 62)) return { z: 60 - (ear > 24 ? (ear - 24) * 3 : 0) - (Math.abs(ear - 17) < 2 ? 5 : 0), m: 'steel' };
  if (z === null) return null;
  const face = inside(FACE, a, y);
  if (face > 0) {
    // Inside of the helmet: padded and dark.
    return { z: z - 110 - Math.min(face, 40) * 1.6 + Math.cos(a * 0.16) * 3, m: 'lining' };
  }
  const flat = 250 - 0.62 * (a - 92) - Math.max(0, y - 60) * 0.12;
  z = smin(z, flat, 10);
  if (y > 130) z = smin(z, 236 - 0.75 * (a - 60) - (y - 150) * 0.3, 8);
  if (a < 58 + (y + 330) * 0.06 && y < -200) z += 5 * smooth(0, 5, 58 + (y + 330) * 0.06 - a);
  for (const seam of SEAMS) z -= 8 * Math.exp(-((lineDistance(seam, a, y) / 1.7) ** 2));
  z -= smooth(7, 0, -face) * 7;
  return { z, m: 'red' };
}

function faceplate(x, y) {
  const a = Math.abs(x);
  const face = inside(FACE, a, y);
  if (face < 1.5) return null;
  let z = helmet(x, y);
  z = smin(z, 232 - 0.2 * a, 12);
  // Cheeks fall away on either side of the nose, then the muzzle narrows to the chin.
  z = smin(z, 230 - 0.72 * (a - 58), 5);
  z = smin(z, 229 - 0.95 * (a - 70) - (y - 90) * 0.12, 5);
  z = smin(z, 231 - 0.42 * (a - 26) - (y - 120) * 0.3, 14);
  z -= 6 * smooth(-1, 3, inside(OUTER, a, y));
  const under = y - BROW(a);
  const sides = 1 - smooth(120, 156, a) * 0.5;
  const depth = 9 + 21 * smooth(14, 44, a);
  z -= smooth(-1, 7, under) * depth * (1 - smooth(18, 20 + 72 * smooth(0, 60, a) + 26, under)) * sides;
  // The brow itself is a raised, sharp ledge.
  z += smooth(-34, -2, under) * (1 - smooth(-2, 5, under)) * 7 * smooth(6, 40, a);
  // Shallow channel in the middle of the forehead.
  const channel = 25 + (-40 - y) * 0.09 - a;
  if (y < -30) z -= 4.5 * smooth(0, 5, channel) * smooth(-34, -52, y);
  const eye = inside(EYE, a, y);
  if (eye > 0) return { z: z - 13 * smooth(0, 5, eye), m: eye > 2.4 ? 'void' : 'gold' };
  z -= 7 * Math.exp(-((lineDistance(CHEEK, a, y) / 1.5) ** 2));
  z -= 3.5 * Math.exp(-((lineDistance(CHIN, a, y) / 1.4) ** 2));
  const mouth = lineDistance(MOUTH, a, y);
  const lip = MOUTH[1][1] + Math.max(0, a - 54) * 0.22;
  z += 6 * smooth(0, 12, y - lip) * smooth(100, 80, a) * (y > 150 ? 1 : 0);
  if (mouth < 4) return { z: z - 13 * smooth(4, 1.5, mouth), m: mouth < 2.6 ? 'void' : 'gold' };
  z -= smooth(5, 0, face - 1.5) * 5;
  return { z, m: 'gold' };
}

/** One armor plate; the scene stretches it into place. */
function plate(x, y) {
  const edge = Math.min(200 - Math.abs(x), 200 - Math.abs(y));
  if (edge < 2) return null;
  let z = 40 - ((x + 40) / 200) ** 2 * 26 - ((y - 30) / 200) ** 2 * 18;
  z -= (1 - smooth(0, 12, edge)) * 12;
  const inner = inside([[-150, -150], [96, -150], [150, -96], [150, 150], [-96, 150], [-150, 96]], x, y);
  z -= 6 * Math.exp(-((inner / 2.2) ** 2));
  z += 5 * smooth(0, 7, inner);
  const bolt = Math.hypot(Math.abs(x) - 174, Math.abs(y) - 174);
  if (bolt < 8) return { z: z - 5 + Math.sqrt(64 - bolt * bolt) * 0.7, m: 'steel' };
  return { z, m: 'red' };
}

const materials = {
  gold: { metal: [1.0, 0.54, 0.14], diffuse: [0.07, 0.03, 0.005], soft: 0.17, coat: 0.5, grain: 0.012 },
  red: { metal: [0.66, 0.018, 0.022], diffuse: [0.085, 0.003, 0.004], soft: 0.26, coat: 1, grain: 0.008 },
  steel: { metal: [0.42, 0.46, 0.52], diffuse: [0.01, 0.01, 0.012], soft: 0.25, grain: 0.03 },
  void: { metal: [0.02, 0.02, 0.025], diffuse: [0.002, 0.002, 0.003], soft: 0.4, rim: 0 },
  lining: { metal: [0.03, 0.04, 0.06], diffuse: [0.006, 0.008, 0.014], soft: 0.5, rim: 0.2 },
};

/** Studio: a big softbox up on the left, a strip on the right, blue light from the reactor below. */
export const studio = (u, v, soft, panel) => {
  const box = panel(u, v, -0.5, -0.55, 0.34, 0.3, soft);
  const strip = panel(u, v, 0.78, -0.1, 0.1, 0.62, soft);
  const top = panel(u, v, 0.2, -1.05, 0.7, 0.14, soft);
  const below = panel(u, v, 0, 1.0, 0.8, 0.2, soft + 0.1);
  const fill = 0.07 + 0.26 * smooth(0.7, -0.9, v) + 0.12 * smooth(0.6, 0, Math.hypot(u, v));
  return [
    box * 3.4 + strip * 1.9 + top * 1.6 + below * 0.3 + fill,
    box * 3.2 + strip * 2.1 + top * 1.6 + below * 0.62 + fill,
    box * 2.9 + strip * 2.6 + top * 1.7 + below * 1.2 + fill * 1.12,
  ];
};

export async function ironman(folder) {
  const scene = { materials, lights: studio, density: 1.5, rim: { dir: [0.75, 0.55], color: [0.02, 0.09, 0.22] } };
  const bounds = [-240, -330, 240, 326];
  await Promise.all([
    render({ ...scene, bounds, sculpt: shell, file: `${folder}/iron-shell.webp` }),
    render({ ...scene, bounds, sculpt: faceplate, file: `${folder}/iron-face.webp` }),
    render({ ...scene, bounds: [-200, -200, 200, 200], density: 0.9, sculpt: plate, file: `${folder}/iron-plate.webp` }),
  ]);
}

