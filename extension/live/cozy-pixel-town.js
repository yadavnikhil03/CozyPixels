// CozyPixels original wallpaper. MIT License.
const settings = { hour: 19.2, realTime: false, rain: false, speed: 1 };
const canvas = document.getElementById('c');
const g = canvas.getContext('2d', { alpha: false });
let W, H, ground, layers, stars, clouds, windows, lamps, drops, cars;
// The website may start the day at another hour: pixel-town.html#17
let hour = Number(location.hash.slice(1)) || settings.hour, time = 0, mouse = { x: -99, y: -99 }, sparks = [], meteor = null, drift = 0;

const random = (seed) => () => ((seed = (seed * 16807) % 2147483647) & 0xfffff) / 0x100000;
const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const css = (c, a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`;

// hour, sky from top to bottom, far, middle and near buildings, how lit the windows are
const DAY = [
  [0, ['#0b0e2a', '#141640', '#232056', '#352a68'], ['#1d1c4a', '#15153a', '#0c0d28'], 0.55],
  [5, ['#1a1b4b', '#3b2c6e', '#7a4684', '#d9808a'], ['#3a2f66', '#26224f', '#141434'], 0.3],
  [7, ['#5f86c9', '#93aee0', '#f3b9ae', '#ffdcae'], ['#8d86b8', '#5e5c93', '#35366a'], 0.06],
  [12, ['#3f8fdc', '#6cb0ec', '#a2d3f5', '#d8f0f6'], ['#8fb3d6', '#5f82b4', '#3a4f88'], 0],
  [16.5, ['#4b86cf', '#86aee0', '#f0cda0', '#ffdf9e'], ['#a08fb0', '#6b6397', '#3d3d70'], 0.05],
  [18.6, ['#33306f', '#7b4590', '#e8697b', '#ffb066'], ['#6d3f7c', '#432d66', '#211c47'], 0.5],
  [20, ['#17173f', '#372a66', '#7d3f7e', '#d96a72'], ['#402e66', '#28224f', '#131233'], 0.95],
  [22, ['#0c0f2d', '#181846', '#2b245c', '#46306f'], ['#231f50', '#181740', '#0d0e2a'], 0.85],
  [24, ['#0b0e2a', '#141640', '#232056', '#352a68'], ['#1d1c4a', '#15153a', '#0c0d28'], 0.55],
].map(([h, sky, b, lit]) => ({ h, sky: sky.map(hex), b: b.map(hex), lit }));

function palette(h) {
  let i = DAY.findIndex((k) => k.h > h);
  if (i < 1) i = DAY.length - 1;
  const a = DAY[i - 1], b = DAY[i], t = (h - a.h) / (b.h - a.h);
  return { sky: a.sky.map((c, n) => mix(c, b.sky[n], t)), b: a.b.map((c, n) => mix(c, b.b[n], t)), lit: a.lit + (b.lit - a.lit) * t };
}

function build() {
  // About 200 rows of chunky pixels, whatever the screen.
  const size = Math.max(2, Math.round(innerHeight / 210));
  W = canvas.width = Math.ceil(innerWidth / size);
  H = canvas.height = Math.ceil(innerHeight / size);
  ground = H - 17;
  const r = random(4211);
  stars = Array.from({ length: Math.round(W * 0.45) }, () => ({ x: r() * W, y: r() ** 1.5 * H * 0.6, s: r(), big: r() > 0.93 }));
  clouds = Array.from({ length: 7 }, (_, i) => ({ x: r() * W * 1.3, y: H * (0.1 + 0.36 * r()), v: 0.7 + r() * 1.5, w: 34 + r() * 60, seed: 1 + ((r() * 9999) | 0), deep: i % 2 }));
  windows = [];
  layers = [0, 1, 2].map((n) => {
    const list = [];
    for (let x = -30 - r() * 14; x < W + 30; ) {
      const w = Math.round([17, 20, 25][n] + r() * [16, 20, 22][n]);
      const middle = 1 - Math.min(1, Math.abs((x + w / 2) / W - 0.68) * 2.4);
      const h = Math.round(H * [0.27, 0.17, 0.10][n] + r() * H * [0.15, 0.15, 0.12][n] + middle * H * [0.17, 0.08, 0][n]);
      const b = { x: Math.round(x), w, h, n, roof: (r() * 6) | 0, shade: r() };
      list.push(b);
      const [gx, gy, ww, wh] = [[4, 5, 1, 2], [5, 6, 2, 3], [7, 9, 3, 4]][n];
      const cols = Math.floor((w - 4) / gx), pad = Math.floor((w - (cols - 1) * gx - ww) / 2);
      for (let c = 0; c < cols; c++)
        for (let y = 6; y < h - wh - (n === 2 ? 13 : 4); y += gy)
          windows.push({ x: b.x + pad + c * gx, y: ground - h + y, w: ww, h: wh, n, on: r(), tone: r(), warm: 0, cat: n === 2 && r() > 0.96, blink: r() > 0.985 });
      x += w + (r() > 0.7 ? r() * [7, 9, 13][n] : 0);
    }
    return list;
  });
  lamps = [];
  for (let x = 26; x < W; x += 58) lamps.push(x);
  drops = Array.from({ length: Math.round(W * 0.9) }, () => ({ x: Math.random() * (W + 60), y: Math.random() * H, v: 130 + Math.random() * 90 }));
  cars = [0, 1, 2].map((i) => ({ x: r() * W, v: (i % 2 ? -1 : 1) * (15 + r() * 14), c: ['#e4576a', '#f3c15b', '#5bb7c9'][i] }));
}

const rect = (color, x, y, w, h) => { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
const disc = (color, x, y, r) => {
  g.fillStyle = color;
  for (let j = -r; j <= r; j++) { const w = Math.round(Math.sqrt(r * r + r * 0.6 - j * j)); if (w > 0) g.fillRect(Math.round(x) - w, Math.round(y) + j, w * 2 + 1, 1); }
};

function sky(p, night) {
  // Bands with a dithered edge, like an old console game.
  const horizon = ground - 10, bands = 13;
  for (let i = 0; i < bands; i++) {
    const t = (i / (bands - 1)) * 3, k = Math.min(2, t | 0), color = css(mix(p.sky[k], p.sky[k + 1], t - k));
    const y = Math.round((i / bands) * horizon), next = Math.round(((i + 1) / bands) * horizon);
    rect(color, 0, y, W, next - y + 1);
    if (i) { g.fillStyle = color; for (let x = 0; x < W; x += 2) { g.fillRect(x, y - 1, 1, 1); if (x % 4 === 0) g.fillRect(x + 1, y - 2, 1, 1); } }
  }
  rect(css(p.sky[3]), 0, horizon, W, H);
  if (night > 0.05) for (const s of stars) {
    const a = night * (0.35 + 0.65 * Math.abs(Math.sin(time * (0.4 + s.s) + s.s * 40)));
    rect(`rgba(255,246,224,${a})`, s.x, s.y, 1, 1);
    if (s.big) { rect(`rgba(255,246,224,${a * 0.4})`, s.x - 1, s.y, 3, 1); rect(`rgba(255,246,224,${a * 0.4})`, s.x, s.y - 1, 1, 3); }
  }
}

function sunAndMoon() {
  const spot = (t) => [W * (0.55 + 0.38 * t), ground - 8 - Math.sin(Math.PI * t) * H * 0.68];
  const day = (hour - 5.6) / 14.2;
  if (day > -0.05 && day < 1.05) {
    const [x, y] = spot(day), low = 1 - Math.sin(Math.PI * Math.min(1, Math.max(0, day)));
    const c = mix([255, 244, 196], [255, 190, 104], low), R = Math.round(H * 0.075);
    disc(css(c, 0.10), x, y, R + 13); disc(css(c, 0.14), x, y, R + 6); disc(css(c), x, y, R);
    disc(css(mix(c, [255, 255, 255], 0.45), 0.6), x - R * 0.2, y - R * 0.2, Math.round(R * 0.6));
  }
  const night = ((hour + 24 - 19.4) % 24) / 11;
  if (night < 1) {
    const [x, y] = spot(night), R = Math.round(H * 0.052);
    disc('rgba(214,216,255,0.07)', x, y, R + 10); disc('rgba(214,216,255,0.10)', x, y, R + 4); disc('#f3ecd8', x, y, R);
    disc('#d9d0c4', x - 3, y - 2, 2); disc('#d9d0c4', x + 3, y + 3, 1); disc('#d9d0c4', x + 4, y - 4, 1);
  }
}

function cloud(c, p) {
  const r = random(c.seed), color = css(mix(p.sky[c.deep ? 2 : 3], [255, 255, 255], c.deep ? 0.12 : 0.24), 0.72), under = css(mix(p.sky[2], p.b[0], 0.3), 0.55);
  const x = ((c.x + time * c.v * 0.6) % (W + 160)) - 110;
  for (let i = 0; i < 6; i++) { const w = c.w * (0.35 + r() * 0.45), dx = r() * (c.w - w * 0.6), dy = Math.round(r() * 7); rect(i < 2 ? under : color, x + dx, c.y + (i < 2 ? 4 + dy * 0.4 : dy - 3), w, i < 2 ? 2 : 3); }
}

function building(b, p) {
  const base = p.b[b.n], c = mix(base, p.sky[2], b.shade * 0.10), y = ground - b.h, light = css(mix(c, p.sky[3], 0.28)), dark = css(mix(c, [8, 8, 28], 0.35));
  rect(css(c), b.x, y, b.w, b.h + 4);
  rect(dark, b.x + b.w - 2, y, 2, b.h + 4);
  rect(light, b.x, y, b.w, 1);
  const m = b.x + (b.w >> 1);
  if (b.roof === 0) { rect(css(c), m, y - 11, 1, 11); if (Math.sin(time * 2 + b.x) > 0.2) rect('#ff5d6c', m, y - 12, 1, 1); }
  if (b.roof === 1) { rect(css(c), b.x + 4, y - 6, 8, 5); rect(dark, b.x + 5, y - 1, 1, 1); rect(dark, b.x + 10, y - 1, 1, 1); rect(light, b.x + 4, y - 7, 8, 1); }
  if (b.roof === 2) for (let i = 0; i < b.w / 2 - 1; i++) rect(css(mix(c, [226, 92, 92], b.n === 2 ? 0.32 : 0.12)), b.x + i, y - 1 - Math.floor(i / 1.6), b.w - i * 2, 1);
  if (b.roof === 3) { rect(css(c), b.x + 3, y - 4, b.w - 6, 4); rect(css(c), b.x + 7, y - 8, Math.max(2, b.w - 14), 4); }
  if (b.roof === 4) { rect(dark, b.x + b.w - 8, y - 5, 4, 5); if (b.n === 2) for (let i = 0; i < 4; i++) { const t = (time * 0.35 + i * 0.25) % 1; rect(css(mix(p.sky[3], [255, 255, 255], 0.3), 0.3 * (1 - t)), b.x + b.w - 8 + Math.sin(t * 6 + b.x) * 2 + t * 5, y - 7 - t * 15, 2 + t * 3, 2); } }
  if (b.n === 2 && b.w > 26) {
    const s = ['#e4576a', '#f3a24f', '#4fa9a6', '#7d6ad0'][(b.shade * 4) | 0], day = mix(hex(s), c, 0.35), sy = ground - 10;
    rect(css(mix([255, 206, 122], c, 1 - Math.min(1, p.lit * 1.5))), b.x + 4, sy, b.w - 9, 8);
    for (let i = 0; i < b.w - 7; i++) rect(i % 6 < 3 ? css(day) : css(mix([250, 236, 220], c, 0.35)), b.x + 3 + i, sy - 3, 1, 3);
    rect(css(c), b.x + b.w - 14, sy, 1, 8);
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  if (now - frame.last < 30) return;
  const dt = Math.min(0.1, (now - frame.last) / 1000);
  frame.last = now;
  time += dt * settings.speed;
  const d = new Date(), goal = settings.realTime ? d.getHours() + d.getMinutes() / 60 : Number(settings.hour);
  // The shorter way round the clock, so midnight isn't a whole day away.
  hour = (hour + (((goal - hour + 36) % 24) - 12) * Math.min(1, dt * 5) + 24) % 24;
  const p = palette(hour), night = Math.max(0, Math.min(1, hour < 12 ? (6 - hour) / 1.5 : (hour - 18.8) / 1.6));
  const pan = mouse.x < 0 ? 0 : mouse.x / W - 0.5;
  drift += (pan - drift) * Math.min(1, dt * 3);
  sky(p, night);
  sunAndMoon();
  if (!meteor && night > 0.6 && Math.random() < dt * 0.12) meteor = { x: W * (0.3 + Math.random() * 0.7), y: H * 0.05, t: 0 };
  if (meteor) { meteor.t += dt; for (let i = 0; i < 14; i++) rect(`rgba(255,244,214,${(1 - i / 14) * (1 - meteor.t)})`, meteor.x - meteor.t * 130 + i * 2, meteor.y + meteor.t * 60 - i, 2, 1); if (meteor.t > 1) meteor = null; }
  for (const c of clouds) cloud(c, p);
  for (let i = 0; i < 5; i++) { const x = ((time * 9 + i * 7) % (W + 200)) - 60, y = H * 0.27 + (i % 3) * 5 + Math.sin(time + i) * 2, up = Math.sin(time * 7 + i) > 0; if (night < 0.5) { const c = css(p.b[1], 0.8); rect(c, x, y, 1, 1); rect(c, x - 2, y + (up ? -1 : 1), 2, 1); rect(c, x + 1, y + (up ? -1 : 1), 2, 1); } }

  for (const n of [0, 1, 2]) {
    g.save();
    g.translate(Math.round(-drift * [4, 8, 14][n]), 0);
    for (const b of layers[n]) building(b, p);
    for (const w of windows) {
      if (w.n !== n) continue;
      const mx = mouse.x + drift * [4, 8, 14][n];
      const near = Math.hypot(w.x - mx, w.y - mouse.y) < 24;
      w.warm = near ? Math.min(1, w.warm + dt * 7) : Math.max(0, w.warm - dt * 0.35);
      const lit = w.on < p.lit * [0.5, 0.62, 0.72][n] && !(w.blink && Math.sin(time * 0.7 + w.tone * 30) > 0.3);
      const glow = Math.max(lit ? 1 : 0, w.warm);
      const off = mix(p.b[n], p.sky[1], 0.35 - n * 0.04), on = w.tone > 0.9 ? [152, 214, 255] : w.tone > 0.75 ? [255, 160, 96] : [255, 211, 126];
      rect(css(mix(off, mix(on, p.b[n], [0.38, 0.2, 0.02][n]), glow)), w.x, w.y, w.w, w.h);
      if (w.cat && glow > 0.5) { rect('#1a1636', w.x, w.y + 2, 2, 2); rect('#1a1636', w.x, w.y + 1, 1, 1); }
    }
    if (n < 2) rect(css(p.sky[3], 0.10), -20, 0, W + 40, H);
    g.restore();
  }

  const wet = settings.rain ? 1 : 0, road = mix(p.b[2], [10, 10, 30], 0.35);
  rect(css(mix(p.b[2], p.sky[3], 0.2)), 0, ground, W, 3);
  rect(css(road), 0, ground + 3, W, H);
  for (let x = -(0 | 0); x < W; x += 16) rect(css(mix(road, [255, 226, 170], 0.35)), x, ground + 10, 7, 1);
  for (const x of lamps) {
    const post = css(mix(p.b[2], [5, 5, 20], 0.5));
    rect(post, x, ground - 21, 1, 22); rect(post, x - 1, ground - 22, 6, 1);
    const on = Math.min(1, p.lit * 1.6);
    rect(css(mix(p.b[2], [255, 220, 140], on)), x + 3, ground - 21, 2, 1);
    if (on > 0.2) for (let i = 0; i < 20; i++) rect(`rgba(255,206,120,${0.13 * on * (1 - i / 26)})`, x + 3.5 - i * 0.42, ground - 20 + i, 1 + i * 0.84, 1);
    rect(`rgba(255,206,120,${on * (0.16 + wet * 0.2)})`, x - 5, ground + 1, 18, 2);
    if (wet) for (let i = 0; i < 10; i++) rect(`rgba(255,206,120,${0.24 * on * (1 - i / 10)})`, x + 2 + Math.sin(time * 5 + i) , ground + 4 + i, 4, 1);
  }
  for (const c of cars) {
    c.x += c.v * dt * settings.speed;
    if (c.x > W + 40) c.x = -30; if (c.x < -40) c.x = W + 30;
    const y = ground + (c.v > 0 ? 9 : 4), f = Math.sign(c.v), body = css(mix(hex(c.c), p.b[2], 0.35)), x = Math.round(c.x);
    rect(body, x, y - 3, 15, 4); rect(body, x + 3, y - 6, 8, 3); rect(css(mix(p.sky[2], [255, 255, 255], 0.2)), x + 4, y - 5, 3, 2); rect(css(mix(p.sky[2], [255, 255, 255], 0.2)), x + 8, y - 5, 2, 2);
    rect('#0c0c22', x + 2, y + 1, 3, 2); rect('#0c0c22', x + 10, y + 1, 3, 2);
    rect('#ffe9ae', f > 0 ? x + 14 : x, y - 2, 1, 1); rect('#ff4e5b', f > 0 ? x : x + 14, y - 2, 1, 1);
    if (p.lit > 0.25) for (let i = 0; i < 16; i++) rect(`rgba(255,232,170,${0.17 * (1 - i / 16)})`, f > 0 ? x + 15 + i : x - 1 - i, y - 2 - i * 0.12, 1, 2 + i * 0.2);
  }
  if (wet) { rect('rgba(20,24,60,0.22)', 0, 0, W, H); for (const q of drops) { q.y += q.v * dt; q.x -= q.v * dt * 0.18; if (q.y > ground + 8) { rect('rgba(200,220,255,0.4)', q.x - 1, ground + 7, 3, 1); q.y = -5; q.x = Math.random() * (W + 60); } rect('rgba(190,210,255,0.34)', q.x, q.y, 1, 4); } }
  sparks = sparks.filter((s) => (s.t += dt) < s.life);
  for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 26 * dt; s.vx *= 0.985; rect(css(s.c, 1 - s.t / s.life), s.x, s.y, 1, 1); }
}

const point = (e) => ({ x: (e.clientX / innerWidth) * W, y: (e.clientY / innerHeight) * H });
addEventListener('pointermove', (e) => { mouse = point(e); });
document.addEventListener('pointerleave', () => { mouse = { x: -99, y: -99 }; });
// A click sets off a firework.
addEventListener('pointerdown', (e) => {
  const { x, y } = point(e), c = [[255, 196, 92], [255, 110, 128], [126, 214, 255], [196, 150, 255]][(Math.random() * 4) | 0];
  for (let i = 0; i < 64; i++) { const a = (i / 64) * 6.283, v = 16 + Math.random() * 38; sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 8, t: 0, life: 0.9 + Math.random() * 0.9, c }); }
});
window.livelyPropertyListener = (name, value) => { if (name in settings) settings[name] = value; };
// The website moves the sun with the page.
addEventListener('message', (e) => { if (e.source === parent && e.data?.type === 'settings') for (const [k, v] of Object.entries(e.data.value)) if (k in settings) settings[k] = v; });
addEventListener('resize', build);
build();
frame.last = -100;
frame(performance.now());
