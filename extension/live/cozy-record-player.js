// CozyPixels original wallpaper. MIT License.
// Plays whatever this computer plays: the cover becomes the label of the record.
const settings = { wood: '#6b3f2a', clock: true, speed: 1 };
const $ = (id) => document.getElementById(id);
const disc = $('disc'), g = disc.getContext('2d');
let angle = 0, playing = false, paused = false, velocity = 0, level = 0, cover = null;

function press() {
  const c = 450;
  g.clearRect(0, 0, 900, 900);
  g.fillStyle = '#131212';
  g.beginPath(); g.arc(c, c, 448, 0, 7); g.fill();
  for (let r = 190; r < 440; r += 4) {
    g.strokeStyle = r % 56 < 6 ? '#0a0909' : `rgb(255 255 255 / ${0.035 + 0.03 * Math.sin(r * 1.7)})`;
    g.lineWidth = 1.5;
    g.beginPath(); g.arc(c, c, r, 0, 7); g.stroke();
  }
  g.save();
  g.beginPath(); g.arc(c, c, 172, 0, 7); g.clip();
  if (cover) {
    const side = Math.min(cover.width, cover.height);
    g.drawImage(cover, (cover.width - side) / 2, (cover.height - side) / 2, side, side, c - 172, c - 172, 344, 344);
  } else {
    g.fillStyle = '#d99a3d'; g.fillRect(0, 0, 900, 900);
    g.fillStyle = '#7a2d1d'; g.fillRect(0, c + 26, 900, 400);
    g.fillStyle = '#f7ecdc'; g.beginPath(); g.arc(c, c + 26, 70, Math.PI, 0); g.fill();
  }
  g.restore();
  g.fillStyle = '#e9dfcd';
  g.beginPath(); g.arc(c, c, 11, 0, 7); g.fill();
}

function table() {
  const canvas = $('grain'), t = canvas.getContext('2d');
  canvas.width = innerWidth; canvas.height = innerHeight;
  let seed = 9;
  const r = () => ((seed = (seed * 16807) % 2147483647) & 0xfffff) / 0x100000;
  t.fillStyle = settings.wood; t.fillRect(0, 0, canvas.width, canvas.height);
  const plank = innerHeight / 5;
  for (let p = 0; p < 5; p++) {
    t.fillStyle = `rgb(0 0 0 / ${r() * 0.12})`; t.fillRect(0, p * plank, canvas.width, plank);
    for (let i = 0; i < 34; i++) {
      const y = p * plank + r() * plank, bend = (r() - 0.5) * 16;
      t.strokeStyle = r() > 0.4 ? `rgb(0 0 0 / ${r() * 0.16})` : `rgb(255 220 180 / ${r() * 0.07})`;
      t.lineWidth = 0.6 + r() * 1.8;
      t.beginPath(); t.moveTo(0, y); t.bezierCurveTo(innerWidth / 3, y + bend, innerWidth / 1.5, y - bend, innerWidth, y); t.stroke();
    }
    t.fillStyle = 'rgb(0 0 0 / 0.4)'; t.fillRect(0, p * plank, canvas.width, 2);
  }
}

function show(track) {
  playing = !!track && track.PlaybackType !== 'Paused';
  $('deck').className = playing ? 'deck playing' : 'deck';
  $('title').textContent = track?.Title || 'Nothing playing';
  $('artist').textContent = track ? track.Artist || '' : 'Start some music and it shows up here';
  $('album').textContent = track && track.AlbumTitle !== track.Title ? track.AlbumTitle || '' : '';
  cover = null;
  press();
  if (!track?.Thumbnail) return;
  const image = new Image();
  image.onload = () => { cover = image; press(); };
  image.src = track.Thumbnail.startsWith('data:') ? track.Thumbnail : `data:image/png;base64,${track.Thumbnail}`;
}
window.livelyCurrentTrack = (data) => show(JSON.parse(data));
window.livelyAudioListener = (bands) => { level = Math.max(level, Math.min(1, bands[0] + bands[1])); };
window.livelyWallpaperPlaybackChanged = (data) => { paused = JSON.parse(data).IsPaused; };
window.livelyPropertyListener = (name, value) => { settings[name] = value; if (name === 'wood') table(); };

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  if (paused) return void (last = now);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  // 33 turns a minute, with the weight of a real platter.
  velocity += ((playing ? 200 * settings.speed : 0) - velocity) * Math.min(1, dt * 1.6);
  angle = (angle + velocity * dt) % 360;
  level *= Math.exp(-dt * 6);
  disc.style.transform = `rotate(${angle}deg) scale(${1 + level * 0.008})`;
  $('time').textContent = settings.clock ? new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
}
addEventListener('resize', table);
table();
show(null);
requestAnimationFrame(frame);
