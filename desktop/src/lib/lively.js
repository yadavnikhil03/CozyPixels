import catalog from '../../lively/catalog.json';
import { parse, readSettings } from './livelyFormat.js';
import { invoke } from './tauri.js';

const thumbs = import.meta.glob('../../lively/thumbs/*.webp', { eager: true, query: '?url', import: 'default' });

export const isLively = (w) => w.path.startsWith('lively:');
export const isImported = (w) => w.path.startsWith('lively:my-');

/** Live web wallpapers in the same shape as the rest of the library. */
export const LIVELY = catalog.map((w) => ({
  ...w,
  name: w.title,
  path: `lively:${w.id}`,
  thumb: thumbs[`../../lively/thumbs/${w.id}.webp`],
}));
const byPath = new Map(LIVELY.map((w) => [w.path, w]));
export const livelyFor = (path) => byPath.get(path);

export const IMPORTED = 'Imported';
/** Imported ones first, then the kinds with the most to choose from. */
export function kindsIn(list) {
  const counts = new Map();
  for (const w of list) counts.set(w.category, (counts.get(w.category) ?? 0) + 1);
  return [...counts.keys()].sort((a, b) => (b === IMPORTED) - (a === IMPORTED) || counts.get(b) - counts.get(a));
}

function settingsOf({ properties, files }) {
  try {
    return properties ? readSettings(parse(properties), files) : [];
  } catch (err) {
    console.error('LivelyProperties.json could not be read', err);
    return [];
  }
}

/** Reads what this person has imported. Each window that shows wallpapers does this once. */
export async function loadImported() {
  const list = (await invoke('imported_lively')) ?? [];
  return list.map((w) => {
    const wallpaper = {
      id: w.id, name: w.title, title: w.title, author: w.author ?? undefined, license: w.license ?? undefined,
      category: IMPORTED, size: w.size, thumb: w.thumb ?? undefined, path: `lively:${w.id}`, settings: settingsOf(w),
    };
    byPath.set(wallpaper.path, wallpaper);
    return wallpaper;
  });
}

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
