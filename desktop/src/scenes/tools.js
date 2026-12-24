export const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
/** Progress of a step that starts at `from` and lasts `length`, within a phase running from 0 to 1. */
export const step = (p, from, length) => clamp((p - from) / length);
export const easeOut = (t) => 1 - (1 - t) ** 3;
export const easeIn = (t) => t * t * t;
export const overshoot = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

/** Seeded, so a scene looks the same every time it plays. */
export function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Color along a list of [r, g, b] stops, at `t` from 0 to 1. */
export function ramp(stops, t) {
  const at = clamp(t) * (stops.length - 1);
  const i = Math.min(Math.floor(at), stops.length - 2);
  const mix = stops[i].map((v, c) => Math.round(v + (stops[i + 1][c] - v) * (at - i)));
  return `rgb(${mix.join(' ')})`;
}

/** Starts loading a picture right away and has it decoded before a scene needs it. */
export function picture(url) {
  const image = new Image();
  image.src = url;
  image.decode?.().catch((err) => console.error(`Could not load ${url}:`, err));
  return image;
}
export const loaded = (image) => image.complete && image.naturalWidth > 0;
