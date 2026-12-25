// Keeps the list of wallpapers and one picture ready, so a new tab opens without waiting.
if (typeof CozyDB === 'undefined') importScripts('idb.js');

const API = 'https://cozy-pixels.vercel.app/api/wallpapers';
const IMAGES = 'https://cdn.jsdelivr.net/gh/yadavnikhil03/CozyPixels@main/frontend/public';
const DEFAULT_INTERVAL = 60;
const DAY = 24 * 60 * 60 * 1000;

// Paths in the list are encoded already.
const addressOf = (w) => (w.path.startsWith('http') ? w.path : IMAGES + w.path);

async function schedule(minutes) {
  await chrome.alarms.clear('rotateWallpaper');
  chrome.alarms.create('rotateWallpaper', { periodInMinutes: minutes });
}

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  const { rotationInterval = DEFAULT_INTERVAL } = await chrome.storage.local.get('rotationInterval');
  await chrome.storage.local.set({ rotationInterval });
  // Pictures used to be kept as text in the settings.
  await chrome.storage.local.remove('cachedImage');
  if (reason === 'install') {
    await chrome.storage.local.set({ toggleLiveWallpaper: true, activeLiveWallpaper: { source: 'scene', id: 'cozy-pixel-town', name: 'Pixel Town' } });
  }
  await schedule(rotationInterval);
  await rotate();
});

chrome.alarms.onAlarm.addListener(async ({ name }) => {
  if (name !== 'rotateWallpaper') return;
  // Nobody would see the picture behind a live wallpaper.
  const { toggleLiveWallpaper } = await chrome.storage.local.get('toggleLiveWallpaper');
  if (!toggleLiveWallpaper) rotate().catch(console.error);
});

async function catalog() {
  const { allWallpapers = [], catalogAt = 0 } = await chrome.storage.local.get(['allWallpapers', 'catalogAt']);
  if (allWallpapers.length && Date.now() - catalogAt < DAY) return allWallpapers;
  try {
    const response = await fetch(API);
    if (!response.ok) throw new Error(`The list of wallpapers answered ${response.status}`);
    const list = await response.json();
    if (!Array.isArray(list) || !list.length) throw new Error('The list of wallpapers is empty');
    await chrome.storage.local.set({ allWallpapers: list, catalogAt: Date.now() });
    return list;
  } catch (err) {
    if (allWallpapers.length) return allWallpapers;
    throw err;
  }
}

/** Downloads a picture and shows it. Without one given, picks another at random. */
async function rotate(wanted) {
  const { favoriteWallpapers = [], toggleCycleFavorites, currentMeta } = await chrome.storage.local.get(['favoriteWallpapers', 'toggleCycleFavorites', 'currentMeta']);
  let next = wanted;
  if (!next) {
    const from = toggleCycleFavorites && favoriteWallpapers.length ? favoriteWallpapers : await catalog();
    const others = from.filter((w) => w.path !== currentMeta?.path);
    next = (others.length ? others : from)[Math.floor(Math.random() * (others.length || from.length))];
  }
  const response = await fetch(addressOf(next));
  if (!response.ok) throw new Error(`The picture answered ${response.status}`);
  await CozyDB.put({ id: 'current-picture', kind: 'picture', blob: await response.blob() });
  // Open tabs notice this change and show the new picture.
  await chrome.storage.local.set({ currentMeta: next, currentWallpaper: addressOf(next), pictureAt: Date.now() });
}

const answers = {
  triggerRotation: ({ wallpaper }) => rotate(wallpaper),
  catalog,
  updateTimer: async ({ interval }) => {
    const minutes = parseInt(interval, 10);
    if (!(minutes > 0)) throw new Error('Not a time');
    await chrome.storage.local.set({ rotationInterval: minutes });
    await schedule(minutes);
  },
};

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  // Only the extension's own pages may control it.
  if (sender.id !== chrome.runtime.id || !Object.hasOwn(answers, request.action)) return false;
  answers[request.action](request).then(
    (value) => sendResponse({ success: true, value }),
    (err) => sendResponse({ success: false, error: err.message }),
  );
  return true;
});
