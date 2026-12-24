import catalog from '../../lively/catalog.json';

const thumbs = import.meta.glob('../../lively/thumbs/*.webp', { eager: true, query: '?url', import: 'default' });

export const isLively = (w) => w.path.startsWith('lively:');

/** Community wallpapers in the same shape as the rest of the library. */
export const LIVELY = catalog.map((w) => ({
  ...w,
  name: w.title,
  path: `lively:${w.id}`,
  thumb: thumbs[`../../lively/thumbs/${w.id}.webp`],
}));
const byPath = new Map(LIVELY.map((w) => [w.path, w]));
export const livelyFor = (path) => byPath.get(path);

const STORAGE_KEY = 'cozy_lively_settings';

function readAll() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {};
  } catch {
    return {};
  }
}

/** The wallpaper's own defaults with this person's changes on top. */
export function settingsFor(path) {
  const defaults = Object.fromEntries((livelyFor(path)?.settings ?? []).map((s) => [s.name, s.value]));
  return { ...defaults, ...readAll()[path] };
}

/** Saves changes; `null` goes back to the defaults. The desktop player picks them up by itself. */
export function saveSettings(path, changes) {
  const all = readAll();
  if (changes) all[path] = { ...all[path], ...changes };
  else delete all[path];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
}

/** Calls back when another window changes the settings. */
export function onSettingsChange(callback) {
  const listener = (e) => e.key === STORAGE_KEY && callback();
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}
