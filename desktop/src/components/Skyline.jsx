import { useEffect, useRef } from 'react';

const W = 124;
const H = 52;

/** Hour, sky from top to bottom, far hills, near hills, how many windows are lit. */
const DAY = [
  [0, ['#10122e', '#181a42', '#25245a', '#3a2f6c'], '#1c1c48', '#0f1029', 0.5],
  [5, ['#1f2052', '#46347a', '#8f5088', '#e08a86'], '#3b3068', '#191737', 0.6],
  [7, ['#6a8fcf', '#9db6e2', '#f4c3b2', '#ffdfb4'], '#7f7bb0', '#2f3560', 0.1],
  [12, ['#4a97de', '#77b6ec', '#a9d6f3', '#d3ecf3'], '#6f9cc4', '#2d5470', 0],
  [16, ['#5590d2', '#8fb4de', '#efcfa6', '#ffe0a4'], '#8c84ac', '#34406a', 0],
  [18.5, ['#38346f', '#80488e', '#e56e78', '#ffb26c'], '#67407a', '#221d45', 0.7],
  [20, ['#1a1a42', '#3b2d68', '#7f4280', '#d66f74'], '#40306a', '#171636', 1],
  [22, ['#10122e', '#1b1b4a', '#2d2660', '#483372'], '#242050', '#10112b', 0.9],
  [24, ['#10122e', '#181a42', '#25245a', '#3a2f6c'], '#1c1c48', '#0f1029', 0.5],
];
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => `rgb(${rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t)).join(' ')})`;

function at(hour) {
  const i = DAY.findIndex(([h]) => h > hour);
  const [a, b] = [DAY[i - 1], DAY[i]];
  const t = (hour - a[0]) / (b[0] - a[0]);
  return { sky: a[1].map((c, n) => mix(c, b[1][n], t)), far: mix(a[2], b[2], t), near: mix(a[3], b[3], t), lit: a[4] + (b[4] - a[4]) * t };
}

/** The stepped outline of the hills in the app icon: [x, height] from left to right. */
const FAR = [[0, 24], [10, 27], [18, 30], [32, 27], [40, 24], [50, 21], [64, 24], [74, 28], [84, 32], [100, 29], [110, 25]];
const NEAR = [[0, 17], [20, 19], [34, 17], [58, 15], [78, 17], [92, 20], [114, 18]];
const PINES = [[6, 17, 7], [12, 17, 5], [40, 17, 6], [84, 17, 6], [108, 20, 7], [117, 18, 5]];
const STARS = [[9, 4], [21, 11], [30, 3], [41, 8], [55, 5], [63, 13], [72, 3], [88, 9], [97, 4], [111, 7], [119, 14], [48, 16], [14, 18]];

export function paint(g, hour) {
  const { sky, far, near, lit } = at(hour);
  const box = (color, x, y, w, h) => {
    g.fillStyle = color;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  };
  // Four flat bands, woven together where they meet as in old pixel art.
  const band = 10;
  sky.forEach((color, i) => box(color, 0, i * band, W, H));
  sky.slice(1).forEach((color, i) => {
    for (let x = 0; x < W; x += 2) {
      box(color, x, (i + 1) * band - 1, 1, 1);
      if (x % 4 === 0) box(color, x + 1, (i + 1) * band - 3, 1, 1);
    }
  });
  const night = hour < 6 || hour > 19;
  if (night) STARS.forEach(([x, y], i) => box(i % 3 ? '#8f8fc4' : '#e9e6ff', x, y, 1, 1));

  // The sun crosses from six to seven in the evening; the moon has the rest.
  const trip = night ? ((hour + 5) % 24) / 11 : (hour - 6) / 13;
  const x = 12 + trip * (W - 24);
  const y = 25 - Math.sin(Math.PI * Math.min(1, Math.max(0, trip))) * 17;
  const color = night ? '#efeadb' : hour < 8 || hour > 16.5 ? '#ffe2ae' : '#fff6d8';
  for (const [dx, dy, w, h] of [[-2, -4, 4, 8], [-4, -2, 8, 4], [-3, -3, 6, 6]]) box(color, x + dx, y + dy, w, h);
  if (night) box(sky[0], x + 0, y - 3, 4, 4);

  const hills = (steps, fill) => steps.forEach(([from, height], i) => box(fill, from, H - height, (steps[i + 1]?.[0] ?? W) - from, height));
  hills(FAR, far);
  hills(NEAR, near);
  for (const [px, ground, height] of PINES) {
    for (let row = 0; row < height; row++) box(near, px - (row >> 1), H - ground - height + row, 1 + (row >> 1) * 2, 1);
  }
  // Someone lives here, and goes to bed late.
  const house = H - 17;
  box(near, 60, house - 5, 12, 7);
  [0, 1, 2].forEach((i) => box(near, 59 + i * 2, house - 6 - i, 14 - i * 4, 1));
  box(near, 69, house - 10, 2, 4);
  if (lit > 0.3) {
    box('#ffd27a', 62, house - 3, 2, 2);
    box('#ffd27a', 67, house - 3, 2, 2);
  }
}

/** A small landscape that keeps the time of day where you are. */
export function Skyline() {
  const canvas = useRef(null);
  useEffect(() => {
    const g = canvas.current.getContext('2d');
    if (!g) return undefined;
    const draw = () => {
      const now = new Date();
      paint(g, now.getHours() + now.getMinutes() / 60);
    };
    draw();
    const timer = setInterval(draw, 60_000);
    return () => clearInterval(timer);
  }, []);
  return <canvas ref={canvas} className="skyline" width={W} height={H} aria-hidden="true" />;
}
