// Everything on the page that isn't the wallpaper itself.
const $ = (id) => document.getElementById(id);
const store = chrome.storage.local;
const IMAGES = 'https://cdn.jsdelivr.net/gh/yadavnikhil03/CozyPixels@main';

/** A small helper to build elements: el('button', { className: 'tile' }, child, 'text') */
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null));
  return node;
}

let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').hidden = true), 4000);
}
/** Runs something that may fail and says so if it does. */
const attempt = (work) => async (...args) => {
  try {
    return await work(...args);
  } catch (err) {
    console.error(err);
    toast(err.message);
  }
};
async function ask(action, extra) {
  const answer = await chrome.runtime.sendMessage({ action, ...extra });
  if (!answer?.success) throw new Error(answer?.error ?? 'The extension did not answer. Try again.');
  return answer.value;
}

function titleOf(w) {
  const words = w.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').replace(/\b(4k|uhd|hd|wallpapers?|nologo|\d{3,4}x\d{3,4})\b/gi, '').replace(/\s+/g, ' ').trim();
  // Some files only have a number or a code for a name.
  if (!/[a-z]{3}/i.test(words) || /^[0-9a-f ]{12,}$/i.test(words)) return w.category ?? 'Wallpaper';
  return words.replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}
// Paths in the list are encoded already.
const thumbOf = (w) => (w.path.startsWith('http') ? w.path : `${IMAGES}/thumbs${w.path}.webp`);

/* ---------- What the settings say ---------- */

let settings = {};
const on = (key) => settings[key] !== false;

async function render() {
  settings = await store.get(null);
  $('clock').hidden = !on('toggleClock');
  $('greeting').hidden = !on('toggleGreeting');
  $('search').hidden = !on('toggleSearch');
  $('goal-form').hidden = !on('toggleFocus') || !!settings.focusGoal;
  $('goal').hidden = !on('toggleFocus') || !settings.focusGoal;
  $('goal-text').textContent = settings.focusGoal ?? '';
  $('goal-done').checked = settings.focusCompleted === true;
  $('dim').style.opacity = (settings.dimmerVal ?? 20) / 100;
  const blur = settings.bgBlurVal ?? 0;
  const live = settings.toggleLiveWallpaper && settings.activeLiveWallpaper;
  $('backdrop').style.filter = blur && !live ? `blur(${blur}px)` : '';
  $('backdrop').style.transform = blur && !live ? `scale(${1 + blur / 200})` : '';

  $('wallpaper-name').textContent = live ? live.name?.replace(/\.[^.]+$/, '') ?? 'Yours' : settings.currentMeta ? titleOf(settings.currentMeta) : '';
  const kept = (settings.favoriteWallpapers ?? []).some((w) => w.path === settings.currentMeta?.path);
  document.querySelector('[data-do="favorite"]').setAttribute('aria-pressed', kept && !live);
  for (const name of ['favorite', 'download']) document.querySelector(`[data-do="${name}"]`).disabled = !!live || !settings.currentMeta;

  for (const box of document.querySelectorAll('[data-key]')) box.checked = 'off' in box.dataset ? settings[box.dataset.key] === true : on(box.dataset.key);
  if (document.activeElement !== $('name')) $('name').value = settings.userName ?? '';
  $('dimmer').value = settings.dimmerVal ?? 20;
  $('blur').value = blur;
  $('interval').value = settings.rotationInterval ?? 60;
  $('volume').value = settings.soundVolume ?? currentVolume;
  setVolume(Number($('volume').value));
  tick();
  renderPlant();
}

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'local') return;
  await render();
  if (changes.toggleLiveWallpaper || changes.activeLiveWallpaper || changes.pictureAt) {
    Wallpaper.refresh().catch((err) => toast(err.message));
    if (open === 'wallpapers') renderWallpapers();
  }
  if (changes.mvPinnedSites || changes.mvHiddenSites || changes.mvRankingMode || changes.mvOften) renderSites();
});

/* ---------- Clock, greeting, goal and focus session ---------- */

function tick() {
  const now = new Date();
  const left = (settings.focusUntil ?? 0) - now;
  const session = left > 0;
  document.body.classList.toggle('focusing', session);
  $('stop').hidden = !session;
  $('lengths').hidden = session;
  if (session) {
    const seconds = Math.ceil(left / 1000);
    const text = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    $('clock').textContent = text;
    $('clock').hidden = false;
    $('timer-label').textContent = text;
    document.title = text;
    return;
  }
  if (settings.focusUntil) finishSession();
  $('timer-label').textContent = 'Focus';
  document.title = 'New tab';
  $('clock').hidden = !on('toggleClock');
  const twelve = on('toggle12h');
  const hour = now.getHours();
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const time = `${twelve ? hour % 12 || 12 : String(hour).padStart(2, '0')}:${minutes}`;
  if ($('clock').dataset.time !== time + twelve || $('clock').textContent.length > 8 || !$('clock').textContent.startsWith(time)) {
    $('clock').dataset.time = time + twelve;
    $('clock').replaceChildren(time, ...(twelve ? [el('small', { textContent: hour < 12 ? 'AM' : 'PM' })] : []));
  }
  const part = hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 17 ? 'Good afternoon' : hour >= 17 && hour < 22 ? 'Good evening' : 'Still up';
  $('greeting').textContent = settings.userName ? `${part}, ${settings.userName}` : part;
}
setInterval(tick, 1000);

/** Only one open tab gets to finish a session, however many are open. */
async function finishSession() {
  const ended = settings.focusUntil;
  settings.focusUntil = null;
  await navigator.locks.request('finish-session', async () => {
    const { focusUntil, focusLength = 25 } = await store.get(['focusUntil', 'focusLength']);
    if (focusUntil !== ended) return;
    await store.remove('focusUntil');
    if (Date.now() - ended > 60_000) return grow(Math.round(focusLength / 5));
    await grow(Math.round(focusLength / 5));
    toast('Session finished. Your plant grew.');
    chime([523, 659, 784, 1047]);
  });
}
$('lengths').addEventListener('click', (e) => {
  const minutes = Number(e.target.dataset.minutes);
  if (!minutes) return;
  store.set({ focusUntil: Date.now() + minutes * 60_000, focusLength: minutes });
  show(null);
});
$('stop').addEventListener('click', () => store.remove('focusUntil'));

$('goal-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const goal = $('goal-input').value.trim();
  if (!goal) return;
  $('goal-input').value = '';
  store.set({ focusGoal: goal, focusCompleted: false, focusRewarded: false });
});
$('goal-done').addEventListener('change', async (e) => {
  const rewarded = settings.focusRewarded;
  await store.set({ focusCompleted: e.target.checked, ...(e.target.checked ? { focusRewarded: true } : {}) });
  if (!e.target.checked || rewarded) return;
  await grow(10);
  chime([659, 880]);
});
$('goal-clear').addEventListener('click', () => store.remove(['focusGoal', 'focusCompleted', 'focusRewarded']));

/* ---------- Plant ---------- */

const grow = async (amount) => {
  const { plantGrowth = 0 } = await store.get('plantGrowth');
  await store.set({ plantGrowth: Math.min(100, plantGrowth + amount) });
};
function renderPlant() {
  const state = plantState(settings);
  drawPlant($('plant'), state);
  $('plant').setAttribute('aria-label', plantText(state));
  $('plant-text').textContent = plantText(state);
  $('water').disabled = !state.thirsty;
}
$('water').addEventListener('click', async () => {
  const state = plantState(await store.get(['plantGrowth', 'lastWateredTime']));
  if (!state.thirsty) return;
  await store.set({ lastWateredTime: Date.now(), plantGrowth: Math.min(100, state.growth + 5) });
  chime([784, 988]);
});

/* ---------- Search and sites ---------- */

$('search').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('query').value.trim();
  if (!text) return;
  // Uses the search engine chosen in the browser.
  const address = /^(https?:\/\/\S+|[\w-]+(\.[\w-]+)*\.[a-z]{2,}(\/\S*)?)$/i.test(text) ? siteAddress(text) : null;
  if (address) location.href = address.href;
  else chrome.search.query({ text, disposition: 'CURRENT_TAB' });
});
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (document.body.classList.contains('bare-page')) document.body.classList.remove('bare-page');
    else if (open) show(null);
    return;
  }
  const typing = e.target.matches?.('input, select, textarea, button, a');
  if (!typing && on('toggleSearch') && e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) $('query').focus();
});
addEventListener('dblclick', (e) => {
  if (Wallpaper.onPage(e.target)) document.body.classList.toggle('bare-page');
});

function siteAddress(text) {
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text.trim()}`);
    return url.hostname.includes('.') ? url : null;
  } catch {
    return null;
  }
}
const hostOf = (url) => url.hostname.toLowerCase().replace(/^(www|m|mobile|amp)\./, '');
const NAMES = { 'github.com': 'GitHub', 'youtube.com': 'YouTube', 'mail.google.com': 'Gmail', 'docs.google.com': 'Docs', 'drive.google.com': 'Drive', 'calendar.google.com': 'Calendar', 'x.com': 'X', 'stackoverflow.com': 'Stack Overflow', 'web.whatsapp.com': 'WhatsApp', 'linkedin.com': 'LinkedIn', 'chatgpt.com': 'ChatGPT', 'notion.so': 'Notion' };
function nameOf(host) {
  const parts = host.split('.');
  const main = parts.length > 2 ? parts.at(-2) : parts[0];
  return NAMES[host] ?? main[0].toUpperCase() + main.slice(1);
}
const SITES = 5;
const historyAllowed = () => chrome.permissions.contains({ permissions: ['history'] });

/** The sites visited most lately. Visits count more than how recent they are. */
async function visitedOften(mode, leaveOut) {
  const period = mode === 'daily' ? 24 * HOUR : 7 * 24 * HOUR;
  const since = Date.now() - period;
  const sites = new Map();
  for (const item of await chrome.history.search({ text: '', startTime: since, maxResults: 3000 })) {
    const url = siteAddress(item.url ?? '');
    if (!url || !/^https?:/.test(item.url)) continue;
    const host = hostOf(url);
    // Search pages would always win.
    if (/^google\.[a-z.]{2,}$/.test(host) || leaveOut.has(host)) continue;
    const site = sites.get(host) ?? { hostname: host, name: nameOf(host), url: `${url.origin}/`, visits: 0, last: 0 };
    site.visits += item.visitCount || 1;
    site.last = Math.max(site.last, item.lastVisitTime);
    sites.set(host, site);
  }
  const most = Math.max(1, ...[...sites.values()].map((s) => s.visits));
  const score = (s) => (s.visits / most) * 0.65 + ((s.last - since) / period) * 0.35;
  return [...sites.values()].sort((a, b) => score(b) - score(a));
}

async function renderSites() {
  const { mvPinnedSites = [], mvHiddenSites = [], mvRankingMode = 'weekly', mvOften = true } = await store.get(['mvPinnedSites', 'mvHiddenSites', 'mvRankingMode', 'mvOften']);
  const allowed = mvOften && (await historyAllowed());
  $('often').checked = allowed;
  $('often-period').hidden = !allowed;
  $('period').value = mvRankingMode;
  const pinned = mvPinnedSites.map((s) => ({ ...s, pinned: true }));
  const often = allowed ? await visitedOften(mvRankingMode, new Set([...mvHiddenSites, ...pinned.map((s) => s.hostname)])) : [];
  $('sites').replaceChildren(...[...pinned, ...often].slice(0, SITES).map((site) => {
    const letter = el('b', { textContent: site.name[0] });
    // Chrome has the icons at hand. Firefox has no such address, so it gets the letter.
    const usesIcons = chrome.runtime.getManifest().permissions.includes('favicon');
    const icon = usesIcons ? el('img', { alt: '', src: chrome.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(site.url)}&size=32`) }) : letter;
    if (usesIcons) icon.addEventListener('error', () => icon.replaceWith(letter));
    const remove = el('button', { textContent: '×', title: 'Remove', onclick: () => removeSite(site) });
    remove.setAttribute('aria-label', `Remove ${site.name}`);
    return el('div', { className: 'site' }, el('a', { href: site.url, title: site.hostname }, icon, el('span', { textContent: site.name })), remove);
  }));
}
async function removeSite({ hostname, pinned }) {
  const { mvPinnedSites = [], mvHiddenSites = [] } = await store.get(['mvPinnedSites', 'mvHiddenSites']);
  await store.set(pinned ? { mvPinnedSites: mvPinnedSites.filter((s) => s.hostname !== hostname) } : { mvHiddenSites: [...mvHiddenSites, hostname] });
}
$('add-site').addEventListener('submit', attempt(async (e) => {
  e.preventDefault();
  const url = siteAddress($('site').value);
  if (!url) throw new Error('That is not the address of a site');
  const { mvPinnedSites = [], mvHiddenSites = [] } = await store.get(['mvPinnedSites', 'mvHiddenSites']);
  const hostname = hostOf(url);
  if (mvPinnedSites.some((s) => s.hostname === hostname)) throw new Error(`${nameOf(hostname)} is there already`);
  if (mvPinnedSites.length >= SITES) throw new Error(`There is room for ${SITES} sites. Remove one first.`);
  await store.set({ mvPinnedSites: [...mvPinnedSites, { hostname, name: nameOf(hostname), url: url.href }], mvHiddenSites: mvHiddenSites.filter((h) => h !== hostname) });
  $('site').value = '';
}));
$('often').addEventListener('change', attempt(async (e) => {
  const wanted = e.target.checked;
  const granted = wanted && (await chrome.permissions.request({ permissions: ['history'] }));
  if (!wanted) await chrome.permissions.remove({ permissions: ['history'] }).catch(() => {});
  await store.set({ mvOften: granted });
  await renderSites();
}));
$('period').addEventListener('change', (e) => store.set({ mvRankingMode: e.target.value }));

/* ---------- Wallpapers ---------- */

const useLive = (entry) => store.set({ toggleLiveWallpaper: true, activeLiveWallpaper: entry });
const usePicture = attempt(async (wallpaper) => {
  await ask('triggerRotation', { wallpaper });
  await store.set({ toggleLiveWallpaper: false });
});

function tile({ title, image, pressed, onclick }) {
  const button = el('button', { className: image ? 'tile' : 'tile bare', title, onclick }, image ? el('img', { src: image, alt: '', loading: 'lazy' }) : null, el('span', { textContent: title }));
  button.setAttribute('aria-pressed', pressed);
  return button;
}

let pictures = [];
let shownPictures = 24;
let previews = [];
async function renderWallpapers() {
  const live = settings.toggleLiveWallpaper ? settings.activeLiveWallpaper : null;
  $('scenes').replaceChildren(...SCENES.map((s) => tile({ title: s.title, image: `live/${s.id}.webp`, pressed: live?.source === 'scene' && live.id === s.id, onclick: () => useLive({ source: 'scene', id: s.id, name: s.title }) })));
  await renderSceneSettings(live);

  const files = (await CozyDB.getAll()).filter((f) => f.id !== 'current-picture').sort((a, b) => b.addedAt - a.addedAt);
  previews.forEach((url) => URL.revokeObjectURL(url));
  previews = [];
  $('yours').replaceChildren(...files.map((f) => {
    let image = f.thumbnailDataUrl ?? null;
    if (f.kind === 'gif' && f.blob) previews.push((image = URL.createObjectURL(f.blob)));
    else if (f.kind === 'gif') image = f.url;
    const entry = { source: 'local', id: f.id, kind: f.kind, name: f.name };
    const remove = el('button', { className: 'button remove', textContent: 'Remove', onclick: attempt(async () => {
      if (live?.id === f.id) await store.set({ toggleLiveWallpaper: false });
      await CozyDB.remove(f.id);
      renderWallpapers();
    }) });
    return el('div', { className: 'holder' }, tile({ title: f.name, image, pressed: live?.id === f.id, onclick: () => useLive(entry) }), remove);
  }));
}

async function renderPictures() {
  if (!pictures.length) {
    pictures = (await ask('catalog')).filter((w) => w.path);
    const names = [...new Set(pictures.map((w) => w.category).filter(Boolean))].sort();
    $('category').append(...names.map((n) => el('option', { value: n, textContent: n })));
  }
  const from = $('category').value ? pictures.filter((w) => w.category === $('category').value) : pictures;
  $('pictures').replaceChildren(...from.slice(0, shownPictures).map((w) => tile({ title: titleOf(w), image: thumbOf(w), pressed: !settings.toggleLiveWallpaper && settings.currentMeta?.path === w.path, onclick: () => usePicture(w) })));
  $('more').hidden = from.length <= shownPictures;
}
$('category').addEventListener('change', attempt(() => { shownPictures = 24; return renderPictures(); }));
$('more').addEventListener('click', attempt(() => { shownPictures += 48; return renderPictures(); }));

/** The settings of the scene on screen, applied while you change them. */
async function renderSceneSettings(live) {
  const scene = live?.source === 'scene' && SCENES.find((s) => s.id === live.id);
  if (!scene) return $('scene-settings').replaceChildren();
  const values = await Wallpaper.settingsOf(scene.id);
  $('scene-settings').replaceChildren(...scene.settings.map((s) => {
    const id = `scene-${s.name}`;
    const input = el('input', { id, type: { slider: 'range', color: 'color' }[s.type] ?? 'checkbox' });
    if (s.type === 'slider') Object.assign(input, { min: s.min, max: s.max, step: s.step });
    if (s.type === 'checkbox') input.checked = values[s.name];
    else input.value = values[s.name];
    const read = () => (s.type === 'checkbox' ? input.checked : s.type === 'slider' ? Number(input.value) : input.value);
    input.addEventListener('input', () => Wallpaper.post('settings', { [s.name]: read() }));
    input.addEventListener('change', async () => {
      const { sceneSettings = {} } = await store.get('sceneSettings');
      await store.set({ sceneSettings: { ...sceneSettings, [scene.id]: { ...sceneSettings[scene.id], [s.name]: read() } } });
    });
    return el('div', { className: 'row' }, el('label', { htmlFor: id, textContent: s.label }), input);
  }));
}

/** A small picture from early in the video, or null if it can't be decoded. */
function frameOf(blob) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const video = el('video', { muted: true, playsInline: true, preload: 'auto' });
    const finish = (image) => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(image);
    };
    const timer = setTimeout(finish, 8000, null);
    video.onerror = () => finish(null);
    video.onloadedmetadata = () => (video.currentTime = Math.min(1, video.duration * 0.1 || 0));
    video.onseeked = () => {
      const canvas = el('canvas', { width: 320, height: 200 });
      const scale = Math.max(320 / video.videoWidth, 200 / video.videoHeight);
      const [w, h] = [video.videoWidth * scale, video.videoHeight * scale];
      canvas.getContext('2d').drawImage(video, (320 - w) / 2, (200 - h) / 2, w, h);
      finish(canvas.toDataURL('image/jpeg', 0.75));
    };
    video.src = url;
  });
}

const addFiles = attempt(async (files) => {
  let last = null;
  for (const file of files) {
    if (!/^(video\/(mp4|webm|ogg)|image\/gif)$/.test(file.type)) throw new Error(`${file.name} isn't an MP4, WebM, OGG or GIF file`);
    if (file.size > 300 * 1024 * 1024) throw new Error(`${file.name} is larger than 300 MB`);
    const kind = file.type === 'image/gif' ? 'gif' : 'video';
    last = { id: CozyDB.makeId(), name: file.name, kind, blob: file, thumbnailDataUrl: kind === 'video' ? await frameOf(file) : null, addedAt: Date.now(), size: file.size };
    try {
      await CozyDB.put(last);
    } catch (err) {
      throw err.name === 'QuotaExceededError' ? new Error('There is no room left in this browser for the file') : err;
    }
  }
  if (last) await useLive({ source: 'local', id: last.id, kind: last.kind, name: last.name });
});
$('add-file').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', async (e) => {
  await addFiles([...e.target.files]);
  e.target.value = '';
});
$('add-link').addEventListener('submit', attempt(async (e) => {
  e.preventDefault();
  const url = new URL($('link').value);
  if (url.protocol !== 'https:') throw new Error('The link has to start with https://');
  const kind = /\.(mp4|webm|ogv|ogg)$/i.test(url.pathname) ? 'video' : /\.gif$/i.test(url.pathname) ? 'gif' : 'web';
  const record = { id: CozyDB.makeId(), name: decodeURIComponent(url.pathname.split('/').pop()) || url.hostname, kind, url: url.href, thumbnailDataUrl: null, addedAt: Date.now(), size: 0 };
  await CozyDB.put(record);
  $('link').value = '';
  await useLive({ source: 'local', id: record.id, kind, name: record.name });
}));

const hasFiles = (e) => e.dataTransfer?.types.includes('Files');
addEventListener('dragover', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  $('drop').hidden = false;
});
addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('drop').hidden = true; });
addEventListener('drop', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  $('drop').hidden = true;
  addFiles([...e.dataTransfer.files]);
});

const actions = {
  /** Another scene while one is playing, another picture otherwise. */
  shuffle: async () => {
    const live = settings.toggleLiveWallpaper && settings.activeLiveWallpaper;
    if (!live || live.source !== 'scene') {
      await ask('triggerRotation');
      return store.set({ toggleLiveWallpaper: false });
    }
    const others = SCENES.filter((s) => s.id !== live.id);
    const next = others[Math.floor(Math.random() * others.length)];
    return useLive({ source: 'scene', id: next.id, name: next.title });
  },
  favorite: async () => {
    const { favoriteWallpapers = [], currentMeta } = await store.get(['favoriteWallpapers', 'currentMeta']);
    const others = favoriteWallpapers.filter((w) => w.path !== currentMeta.path);
    await store.set({ favoriteWallpapers: others.length < favoriteWallpapers.length ? others : [...others, currentMeta] });
  },
  download: async () => {
    const record = await CozyDB.get('current-picture');
    if (!record) throw new Error('The picture is not here yet');
    const url = URL.createObjectURL(record.blob);
    el('a', { href: url, download: settings.currentMeta.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
};
for (const button of document.querySelectorAll('[data-do]')) {
  const work = attempt(actions[button.dataset.do]);
  button.addEventListener('click', async () => {
    button.disabled = true;
    await work();
    button.disabled = false;
    render();
  });
}

/* ---------- Sounds ---------- */

const SOUNDS = [['rain', 'Rain'], ['fire', 'Fireplace'], ['waves', 'Waves'], ['brown', 'Low hum']];
$('sounds').append(...SOUNDS.map(([type, name]) => {
  const button = el('button', { className: 'sound' }, name, el('span', { className: 'bars' }, el('i'), el('i'), el('i')));
  button.setAttribute('aria-pressed', false);
  button.addEventListener('click', () => {
    const playing = type in activeSounds;
    if (playing) stopSound(type);
    else startSound(type);
    button.setAttribute('aria-pressed', !playing);
  });
  return button;
}));
$('volume').addEventListener('input', (e) => setVolume(Number(e.target.value)));
$('volume').addEventListener('change', (e) => store.set({ soundVolume: Number(e.target.value) }));

/* ---------- Panel and settings ---------- */

let open = null;
const TITLES = { wallpapers: 'Wallpapers', sounds: 'Sounds', focus: 'Focus', settings: 'Settings' };
function show(name) {
  const last = open;
  open = name;
  $('panel').hidden = !name;
  for (const button of document.querySelectorAll('[data-panel]')) button.setAttribute('aria-expanded', button.dataset.panel === name);
  if (!name) return document.querySelector(`[data-panel="${last}"]`)?.focus();
  $('panel-title').textContent = TITLES[name];
  for (const page of document.querySelectorAll('[data-page]')) page.hidden = page.dataset.page !== name;
  $('panel').scrollTop = 0;
  if (name === 'wallpapers') {
    attempt(renderWallpapers)();
    attempt(renderPictures)();
  }
}
for (const button of document.querySelectorAll('[data-panel]')) button.addEventListener('click', () => show(open === button.dataset.panel ? null : button.dataset.panel));
$('panel-close').addEventListener('click', () => show(null));
addEventListener('pointerdown', (e) => { if (open && Wallpaper.onPage(e.target)) show(null); });

for (const box of document.querySelectorAll('[data-key]')) box.addEventListener('change', () => store.set({ [box.dataset.key]: box.checked }));
$('name').addEventListener('change', (e) => store.set({ userName: e.target.value.trim() }));
$('dimmer').addEventListener('input', (e) => ($('dim').style.opacity = e.target.value / 100));
$('dimmer').addEventListener('change', (e) => store.set({ dimmerVal: Number(e.target.value) }));
$('blur').addEventListener('change', (e) => store.set({ bgBlurVal: Number(e.target.value) }));
$('interval').addEventListener('change', attempt((e) => ask('updateTimer', { interval: e.target.value })));
$('version').textContent = `Cozy Engine ${chrome.runtime.getManifest().version}`;

render();
renderSites();
Wallpaper.refresh().catch((err) => toast(err.message));
