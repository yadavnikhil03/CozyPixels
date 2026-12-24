/** A small relief renderer: turns a sculpted height function into a lit image of metal and cloth. */
import sharp from 'sharp';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const smin = (a, b, k) => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k);
  return b + (a - b) * h - k * h * (1 - h);
};

/** Smooth curve through [at, value] points. */
export function curve(points) {
  return (at) => {
    let i = 0;
    while (i < points.length - 2 && at > points[i + 1][0]) i++;
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const slope = (a, b) => (points[b][1] - points[a][1]) / (points[b][0] - points[a][0]);
    const m0 = i ? slope(i - 1, i + 1) : slope(0, 1);
    const m1 = i < points.length - 2 ? slope(i, i + 2) : slope(i, i + 1);
    const h = x1 - x0;
    const t = clamp((at - x0) / h);
    return (2 * t ** 3 - 3 * t * t + 1) * y0 + (t ** 3 - 2 * t * t + t) * h * m0 + (3 * t * t - 2 * t ** 3) * y1 + (t ** 3 - t * t) * h * m1;
  };
}

export function lineDistance(points, x, y) {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay] = points[i];
    const dx = points[i + 1][0] - ax;
    const dy = points[i + 1][1] - ay;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy));
    best = Math.min(best, (x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2);
  }
  return Math.sqrt(best);
}

/** Rounds a polygon off by running a smooth curve through its corners. */
export const rounded = (polygon, parts = 6) =>
  polygon.flatMap((p1, i) => {
    const n = polygon.length;
    const [p0, p2, p3] = [polygon[(i + n - 1) % n], polygon[(i + 1) % n], polygon[(i + 2) % n]];
    return Array.from({ length: parts }, (_, k) => {
      const t = k / parts;
      return [0, 1].map(
        (c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t ** 3),
      );
    });
  });

/** Distance to the outline of a polygon: positive inside, negative outside. */
export function inside(polygon, x, y) {
  let odd = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) odd = !odd;
  }
  const d = lineDistance([...polygon, polygon[0]], x, y);
  return odd ? d : -d;
}

const hash = (x, y) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function noise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = smooth(0, 1, x - xi);
  const v = smooth(0, 1, y - yi);
  const top = hash(xi, yi) * (1 - u) + hash(xi + 1, yi) * u;
  const bottom = hash(xi, yi + 1) * (1 - u) + hash(xi + 1, yi + 1) * u;
  return (top * (1 - v) + bottom * v) * 2 - 1;
}
export const cloudy = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 7, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3 + 3) * 0.17;

const panel = (u, v, cx, cy, w, h, soft) =>
  smooth(w + soft, w - soft, Math.abs(u - cx)) * smooth(h + soft, h - soft, Math.abs(v - cy));

/**
 * bounds: [left, top, right, bottom] in drawing units; sculpt(x, y) returns { z, m } or null.
 * materials[m]: { metal, coat, diffuse, soft, grain }; lights(u, v, soft) returns the reflected color.
 */
export async function render({ file, bounds, density, sculpt, materials, lights, key = [-0.45, -0.6, 0.66], rim, quality = 88 }) {
  const ss = 2;
  const k = density * ss;
  const w = Math.round((bounds[2] - bounds[0]) * density) * ss;
  const h = Math.round((bounds[3] - bounds[1]) * density) * ss;
  const z = new Float32Array(w * h).fill(-1e4);
  const mat = new Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const point = sculpt(bounds[0] + (i + 0.5) / k, bounds[1] + (j + 0.5) / k);
      if (point) {
        z[j * w + i] = point.z;
        mat[j * w + i] = point.m;
      }
    }
  }
  const at = (i, j) => z[clamp(j, 0, h - 1) * w + clamp(i, 0, w - 1)];
  const rays = Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * Math.PI * 2 + 0.2), Math.sin((i / 12) * Math.PI * 2 + 0.2)]);
  const out = Buffer.alloc((w / ss) * (h / ss) * 4);
  // Light that arrives from behind the object is mostly blocked, which keeps the outline dark.
  const behind = (u, v) => 0.12 + 0.88 * smooth(2.4, 0.9, Math.hypot(u, v));
  const lit = new Float32Array(w * h * 3);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const n = j * w + i;
      if (!mat[n]) continue;
      const m = materials[mat[n]];
      const x = bounds[0] + i / k;
      const y = bounds[1] + j / k;
      const here = z[n];
      const side = (a, b) => (a < -5e3 ? (b < -5e3 ? 0 : (b - here) * 2) : b < -5e3 ? (here - a) * 2 : b - a);
      let nx = (-side(at(i - 1, j), at(i + 1, j)) * k) / 2;
      let ny = (-side(at(i, j - 1), at(i, j + 1)) * k) / 2;
      if (m.grain) {
        nx += noise(x * 0.9, y * 0.9) * m.grain + noise(x * 0.03, y * 0.05) * m.grain * 1.6;
        ny += noise(x * 0.9 + 50, y * 0.9) * m.grain + noise(x * 0.04 + 9, y * 0.03) * m.grain * 1.6;
      }
      const length = Math.hypot(nx, ny, 1);
      nx /= length;
      ny /= length;
      const nz = 1 / length;

      let hidden = 0;
      for (const [dx, dy] of rays) {
        let slope = 0;
        for (const reach of [3, 7, 15, 32]) {
          const other = at(Math.round(i + dx * reach * k), Math.round(j + dy * reach * k));
          slope = Math.max(slope, (other - here) / reach - 0.12);
        }
        hidden += slope / Math.sqrt(1 + slope * slope);
      }
      const open = clamp(1 - hidden / rays.length) ** 1.5;

      const [rx, ry, rz] = [2 * nz * nx, 2 * nz * ny, 2 * nz * nz - 1];
      const u = rx / (1.001 + rz);
      const v = ry / (1.001 + rz);
      const fresnel = (1 - nz) ** 5 * 0.5;
      const reach = behind(u, v);
      const reflected = lights(u, v, m.soft, panel);
      const glossy = m.coat ? lights(u, v, 0.05, panel) : null;
      const lambert = Math.max(0, nx * key[0] + ny * key[1] + nz * key[2]);
      const edge = rim ? Math.max(0, nx * rim.dir[0] + ny * rim.dir[1]) ** 2 * (1 - nz) : 0;
      for (let c = 0; c < 3; c++) {
        const tint = m.metal ? m.metal[c] + (1 - m.metal[c]) * fresnel : 0;
        let light = tint * reflected[c] * reach + m.diffuse[c] * (lambert * 1.5 + 0.14);
        if (glossy) light += glossy[c] * reach * (0.05 + 0.6 * fresnel) * m.coat;
        light = light * open + (rim ? rim.color[c] * edge * (0.3 + 0.7 * open) * (m.rim ?? 1) : 0);
        lit[n * 3 + c] = light;
      }
    }
  }
  const film = (v) => clamp((v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14)) ** (1 / 2.2);
  for (let j = 0; j < h / ss; j++) {
    for (let i = 0; i < w / ss; i++) {
      const sum = [0, 0, 0];
      let count = 0;
      for (let b = 0; b < ss * ss; b++) {
        const n = (j * ss + (b >> 1)) * w + i * ss + (b & 1);
        if (!mat[n]) continue;
        count++;
        for (let c = 0; c < 3; c++) sum[c] += film(lit[n * 3 + c]);
      }
      const o = (j * (w / ss) + i) * 4;
      for (let c = 0; c < 3; c++) out[o + c] = count ? (sum[c] / count) * 255 : 0;
      out[o + 3] = (count / (ss * ss)) * 255;
    }
  }
  await sharp(out, { raw: { width: w / ss, height: h / ss, channels: 4 } }).webp({ quality, alphaQuality: 95, effort: 6 }).toFile(file);
}
