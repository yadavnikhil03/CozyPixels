const $ = (id) => document.getElementById(id);
const store = chrome.storage.local;
let picture = null;

async function render() {
  const { toggleLiveWallpaper, activeLiveWallpaper: live, currentMeta, rotationInterval = 60 } = await store.get(['toggleLiveWallpaper', 'activeLiveWallpaper', 'currentMeta', 'rotationInterval']);
  $('interval').value = rotationInterval;
  if (picture) URL.revokeObjectURL(picture);
  picture = null;
  if (toggleLiveWallpaper && live) {
    const file = live.source === 'local' ? await CozyDB.get(live.id) : null;
    $('title').textContent = live.name ?? 'Yours';
    $('picture').src = live.source === 'scene' ? `live/${live.id}.webp` : file?.thumbnailDataUrl ?? 'icons/icon128.png';
    return;
  }
  const record = await CozyDB.get('current-picture');
  $('title').textContent = currentMeta?.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ') ?? 'Cozy Engine';
  if (record) picture = URL.createObjectURL(record.blob);
  $('picture').src = picture ?? 'icons/icon128.png';
}

async function ask(action, extra) {
  $('problem').hidden = true;
  const answer = await chrome.runtime.sendMessage({ action, ...extra });
  if (answer?.success) return;
  $('problem').textContent = answer?.error ?? 'That did not work. Try again.';
  $('problem').hidden = false;
  throw new Error($('problem').textContent);
}

$('next').addEventListener('click', async () => {
  $('next').disabled = true;
  try {
    const { toggleLiveWallpaper, activeLiveWallpaper: live } = await store.get(['toggleLiveWallpaper', 'activeLiveWallpaper']);
    if (toggleLiveWallpaper && live?.source === 'scene') {
      const others = SCENES.filter((s) => s.id !== live.id);
      const next = others[Math.floor(Math.random() * others.length)];
      await store.set({ activeLiveWallpaper: { source: 'scene', id: next.id, name: next.title } });
    } else {
      await ask('triggerRotation');
      await store.set({ toggleLiveWallpaper: false });
    }
  } catch (err) {
    console.error(err);
  }
  $('next').disabled = false;
});
$('interval').addEventListener('change', (e) => ask('updateTimer', { interval: e.target.value }).catch(console.error));
chrome.storage.onChanged.addListener(render);
render();
