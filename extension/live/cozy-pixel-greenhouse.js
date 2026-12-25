// CozyPixels original wallpaper. MIT License.
// Four plants that grow with the computer: processor, graphics, memory and network.
const settings = { glass: '#2f4a5c', labels: true, speed: 1 };
const canvas = document.getElementById('c');
const g = canvas.getContext('2d', { alpha: false });
const PLANTS = [
  { name: 'CPU', leaf: '#6fae5b', dark: '#3f7a48', bloom: '#ff8f6b', pot: '#b3573a' },
  { name: 'GPU', leaf: '#4fa28a', dark: '#2c6b62', bloom: '#ffd36b', pot: '#4b6a8f' },
  { name: 'RAM', leaf: '#97b84e', dark: '#5b7d36', bloom: '#f0a2c4', pot: '#8c5a7a' },
  { name: 'NET', leaf: '#5c9c4f', dark: '#33663f', bloom: '#bfe3ff', pot: '#a3803f' },
].map((p) => ({ ...p, load: 0.3, target: 0.3, text: '' }));
// 3 by 5 pixel letters, one octal digit per row
const LETTERS = { 0: '75557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717', C: '74447', P: '75744', U: '55557', G: '74557', R: '75765', A: '75755', M: '57755', N: '65555', E: '74747', T: '72222', K: '55655', B: '65656', '%': '51245', '.': '00002', ' ': '00000' };
let W, H, floor, time = 0, paused = false, told = false, motes = [];
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const shade = (c, k) => `rgb(${hex(c).map((v) => Math.min(255, Math.round(v * k))).join(' ')})`;
const box = (color, x, y, w, h) => { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };

function write(text, x, y, color, size) {
  for (const letter of text) {
    [...(LETTERS[letter] ?? LETTERS[' '])].forEach((row, r) => { for (let c = 0; c < 3; c++) if (row & (4 >> c)) box(color, x + c * size, y + r * size, size, size); });
    x += 4 * size;
  }
}

function build() {
  const size = Math.max(2, Math.round(innerHeight / 210));
  W = canvas.width = Math.ceil(innerWidth / size);
  H = canvas.height = Math.ceil(innerHeight / size);
  floor = Math.round(H * 0.8);
  motes = Array.from({ length: 26 }, (_, i) => ({ x: (i * 97) % W, y: (i * 53) % floor, v: 1 + (i % 5) }));
}

window.livelySystemInformation = (data) => {
  const s = JSON.parse(data);
  told = true;
  const used = s.TotalRam ? 1 - s.CurrentRamAvail / s.TotalRam : 0;
  const traffic = (s.CurrentNetDown || 0) + (s.CurrentNetUp || 0);
  const speed = traffic >= 1e6 ? `${(traffic / 1e6).toFixed(1)} MB` : `${Math.round(traffic / 1e3)} KB`;
  [[s.CurrentCpu / 100], [s.CurrentGpu3D / 100], [used], [Math.log10(1 + traffic / 1e3) / 4.7, speed]].forEach(([load, text], i) => {
    PLANTS[i].target = Math.min(1, Math.max(0, load || 0));
    PLANTS[i].text = text ?? `${Math.round(PLANTS[i].target * 100)}%`;
  });
};

function plant(p, x, i) {
  const height = 16 + p.load * floor * 0.62;
  const top = floor - 22;
  let lean = 0;
  for (let y = 0; y < height; y += 2) {
    const t = y / height;
    lean = Math.sin(time * 0.8 + i * 2 + t * 2.4) * t * t * (3 + p.load * 5) + Math.sin(t * 5 + i * 1.7) * 3 * t;
    box(p.dark, x + lean, top - y, 2, 2);
    const n = y / 8;
    if (y > 5 && Number.isInteger(n)) {
      const side = n % 2 ? 1 : -1;
      const length = Math.round((13 - t * 8) * Math.min(1, (height - y) / 14));
      for (let l = 0; l < length; l++) {
        const rise = Math.round(Math.sin((l / length) * Math.PI) * 4);
        const thick = Math.max(1, Math.round(Math.sin(((l + 1) / (length + 1)) * Math.PI) * 4));
        box(p.leaf, x + lean + side * (l + 1), top - y - rise, 1, thick);
        box(p.dark, x + lean + side * (l + 1), top - y - rise + thick - 1, 1, 1);
      }
    }
  }
  // It flowers when there is a lot to do.
  const open = Math.max(1, Math.round(p.load * 6));
  const [fx, fy] = [x + lean + 1, top - height];
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) box(p.bloom, fx + dx * open - open / 2, fy + dy * open - open / 2, open, open);
  box('#fff3cf', fx - open / 2, fy - open / 2, open, open);

  box(shade(p.pot, 1.15), x - 13, top, 28, 5);
  for (let r = 0; r < 17; r++) box(p.pot, x - 11 + (r >> 2), top + 5 + r, 24 - (r >> 2) * 2, 1);
  box(shade(p.pot, 0.75), x + 7, top + 5, 3, 16);
}

function draw(dt) {
  const hour = new Date().getHours() + new Date().getMinutes() / 60;
  const day = 0.6 + 0.95 * Math.max(0, Math.sin(((hour - 5.5) / 14) * Math.PI));
  [0.8, 0.95, 1.15, 1.4].forEach((k, i) => box(shade(settings.glass, k * day), 0, (i * floor) / 4, W, floor / 4 + 1));
  const pane = Math.round(W / 9);
  for (let x = pane; x < W; x += pane) box(shade(settings.glass, 0.45), x, 0, 2, floor);
  for (const y of [0.18, 0.52]) box(shade(settings.glass, 0.45), 0, floor * y, W, 2);
  for (const m of motes) {
    m.x = (m.x + dt * m.v) % W;
    box(shade(settings.glass, 2.3 * day), m.x, m.y + Math.sin(time * 0.6 + m.v * 9) * 4, 1, 1);
  }
  box('#7a5235', 0, floor, W, 5);
  box('#5d3c27', 0, floor + 5, W, H - floor);
  for (let x = 12; x < W; x += 58) box('#4a2f1f', x, floor + 5, 2, H - floor);
  PLANTS.forEach((p, i) => {
    // Without system data they just enjoy the weather.
    if (!told) p.target = 0.42 + 0.2 * Math.sin(time * 0.15 + i * 1.8);
    p.load += (p.target - p.load) * Math.min(1, dt * 0.9);
    const x = Math.round(W * (0.17 + i * 0.22));
    plant(p, x, i);
    if (!settings.labels || !told) return;
    write(p.name, x - 5, floor + 11, '#d9bd97', 1);
    write(p.text, x + 1 - p.text.length * 4, floor + 19, '#fff3dc', 2);
  });
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  if (paused || now - last < 48) return;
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
