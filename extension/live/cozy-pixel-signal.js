// CozyPixels original wallpaper. MIT License.
// A city across the water whose towers are the music: low notes on the left, high on the right.
const settings = { strength: 1, scheme: '#2a2559', lights: '#ffc45e', speed: 1 };
const canvas = document.getElementById('c');
const g = canvas.getContext('2d', { alpha: false });
let W, H, shore, towers, stars, heard = -9, time = 0, paused = false, beat = 0;
const random = (seed) => () => ((seed = (seed * 16807) % 2147483647) & 0xfffff) / 0x100000;
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const shade = (c, k) => `rgb(${hex(c).map((v) => Math.min(255, Math.round(v * k))).join(' ')})`;

function build() {
  const size = Math.max(2, Math.round(innerHeight / 210));
  W = canvas.width = Math.ceil(innerWidth / size);
  H = canvas.height = Math.ceil(innerHeight / size);
  shore = Math.round(H * 0.74);
  const r = random(77);
  stars = Array.from({ length: Math.round(W / 4) }, () => [Math.round(r() * W), Math.round(r() ** 1.6 * shore * 0.7), r()]);
  towers = [];
  for (let x = 2; x < W - 4; ) {
    const w = 9 + Math.floor(r() * 4) * 2;
    towers.push({ x, w, base: 10 + r() * H * 0.1, level: 0, peak: 0, roof: r(), lit: Array.from({ length: 400 }, () => r()) });
    x += w + 2;
  }
}

let bands = new Float32Array(128);
window.livelyAudioListener = (data) => {
  bands = data;
  if (data.some((v) => v > 0.01)) heard = time;
};

/** The sound at a place across the screen, 0 to 1. Without music the city breathes on its own. */
function soundAt(t, i) {
  if (time - heard < 3) {
    // Low notes get as much room as high ones, as on a piano.
    const from = Math.floor(2 ** (t * 6.2)) - 1, to = Math.max(from + 1, Math.floor(2 ** ((t + 1 / towers.length) * 6.2)) - 1);
    let top = 0;
    for (let b = from; b < to && b < 128; b++) top = Math.max(top, bands[b]);
    return Math.min(1, top * (0.75 + t * 0.9) * settings.strength);
  }
  return 0.17 + 0.12 * Math.sin(time * 0.6 + i * 0.7) + 0.09 * Math.sin(time * 0.37 + i * 1.9);
}

function draw(dt) {
  const sky = [0.32, 0.5, 0.78, 1.25];
  const band = shore / 4;
  sky.forEach((k, i) => {
    g.fillStyle = shade(settings.scheme, k + (i === 3 ? beat * 0.35 : 0));
    g.fillRect(0, Math.round(i * band), W, Math.ceil(band));
    if (i) for (let x = 0; x < W; x += 2) g.fillRect(x + (i & 1), Math.round(i * band) - 1, 1, 1);
  });
  for (const [x, y, s] of stars) {
    if (Math.sin(time * (0.5 + s) + s * 40) < -0.7) continue;
    g.fillStyle = shade(settings.scheme, s > 0.85 ? 6 : 3.2);
    g.fillRect(x, y, 1, 1);
  }
  let low = 0;
  towers.forEach((tower, i) => {
    const target = soundAt(i / towers.length, i);
    tower.level += (target - tower.level) * Math.min(1, dt * (target > tower.level ? 22 : 5));
    tower.peak = Math.max(tower.level, tower.peak - dt * 0.28);
    if (i < towers.length * 0.15) low = Math.max(low, tower.level);
    const reach = shore * 0.68;
    const h = Math.round((tower.base + tower.level * reach) / 5) * 5;
    const { x, w } = tower;
    g.fillStyle = shade(settings.scheme, 0.36);
    g.fillRect(x, shore - h, w, h);
    g.fillStyle = shade(settings.scheme, 0.62);
    g.fillRect(x, shore - h, 1, h);
    g.fillStyle = shade(settings.scheme, 0.36);
    if (tower.roof > 0.6) g.fillRect(x + 2, shore - h - 2, w - 4, 2);
    // The antenna light stays where the last loud note reached.
    const peak = shore - Math.round((tower.base + tower.peak * reach) / 5) * 5 - 6;
    g.fillRect(x + (w >> 1), peak, 1, shore - h - peak);
    g.fillStyle = tower.level > 0.62 ? '#ff6a5e' : shade(settings.lights, 0.85);
    g.fillRect(x + (w >> 1), peak - 1, 1, 1);
    let n = 0;
    for (let y = shore - 5; y > shore - h + 2; y -= 5) {
      for (let wx = x + 2; wx < x + w - 2; wx += 3) {
        const lit = tower.lit[n++ % 400];
        if (lit > 0.68 - tower.level * 0.5) {
          g.fillStyle = shade(settings.lights, lit > 0.93 ? 1.15 : 0.62 + lit * 0.35);
          g.fillRect(wx, y, 2, 2);
        }
      }
    }
  });
  beat += (low - beat) * Math.min(1, dt * 9);

  // The water repeats the city upside down, squeezed and broken into rows.
  const depth = H - shore;
  g.fillStyle = shade(settings.scheme, 0.4);
  g.fillRect(0, shore, W, depth);
  g.globalAlpha = 0.55;
  for (let y = 1; y < depth; y++) {
    const from = shore - Math.round(y * 2.4) - 1;
    if (from < 0) break;
    const slip = Math.round(Math.sin(y * 0.9 + time * 1.7) * (0.6 + y * 0.05));
    g.drawImage(canvas, 0, from, W, 1, slip, shore + y, W, 1);
  }
  g.globalAlpha = 1;
  g.fillStyle = shade(settings.scheme, 0.22);
  g.fillRect(0, shore, W, 1);
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  if (paused || now - last < 30) return;
  const dt = Math.min(0.1, (now - last) / 1000) * settings.speed;
  last = now;
  time += dt;
  draw(dt);
}
window.livelyPropertyListener = (name, value) => { settings[name] = value; };
window.livelyWallpaperPlaybackChanged = (data) => { paused = JSON.parse(data).IsPaused; };
addEventListener('resize', build);
build();
requestAnimationFrame(frame);
