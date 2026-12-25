import { isLively } from './lively.js';

const REPOSITORY = 'https://cdn.jsdelivr.net/gh/yadavnikhil03/CozyPixels@main';
const CDN = `${REPOSITORY}/frontend/public`;
export const CATALOG_URL = `${CDN}/wallpapers.json`;

const LIVE_PATTERN = /\.(gif|mp4|webm)$/i;
const VIDEO_PATTERN = /\.(mp4|webm)$/i;

const isAbsolute = (path) => /^(https?|asset|blob|data|lively):/.test(path);

/** URL the webview can load. */
export const imageUrl = (w) => (isAbsolute(w.path) ? w.path : `${CDN}${w.path}`);
/** The small copy kept in the repository (backend/thumbnails.js), or null for a person's own files. */
export const thumbUrl = (w) => (isAbsolute(w.path) ? null : `${REPOSITORY}/thumbs${w.duplicateOf ?? w.path}.webp`);
/** What the backend needs: a real file path for local wallpapers, otherwise the URL. */
export const sourceOf = (w) => w.realPath ?? imageUrl(w);

export const isLive = (w) => LIVE_PATTERN.test(w.name) || isLively(w);
export const isVideo = (w) => VIDEO_PATTERN.test(w.name);

const NOISE = /^(no ?logo|ign|od|wallhaven|wallpaperflare(\.com)?|unknown|untitled)\b/i;

/** Readable words from a file name, or null for camera-style and hashed names. */
function wordsIn(w) {
  const words = w.name
    .replace(/\.[^.]+$/, '')
    .replace(/[-_.+]+/g, ' ')
    .replace(NOISE, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\d{3,5} ?x ?\d{3,5}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const letters = words.replace(/[^a-z]/gi, '').length;
  const digits = words.replace(/\D/g, '').length;
  if (letters < 3 || digits > letters) return null;
  return words.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase());
}

/** Turns a file name into a title, falling back to the category plus a short code. */
const titles = new WeakMap();

export function titleOf(w) {
  if (w.title) return w.title;
  if (!titles.has(w)) titles.set(w, makeTitle(w));
  return titles.get(w);
}

function makeTitle(w) {
  const code = () => {
    const end = w.name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9]/gi, '').slice(-4).toUpperCase();
    // "nologo" would end in "LOGO", so names without a digit get a number that never changes.
    return /\d/.test(end) ? end : 1 + ([...w.path].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 999);
  };
  return wordsIn(w) ?? `${w.category} ${code()}`.trim();
}

/** The catalog lists identical images once per category; show each only once per view. */
export function withoutDuplicates(list) {
  const seen = new Set();
  return list.filter((w) => {
    const key = w.duplicateOf ?? w.path;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Views are plain strings: `all`, `favorites`, `live`, `lively`, `category:<name>` or `folder:<path>`.
 */
export function wallpapersInView(view, { catalog, local, lively = [], favorites }) {
  if (view.startsWith('category:')) {
    const name = view.slice('category:'.length);
    return withoutDuplicates(catalog.filter((w) => w.category === name));
  }
  if (view.startsWith('folder:')) {
    const folder = view.slice('folder:'.length);
    return local.filter((w) => w.folder === folder);
  }
  if (view === 'lively') return lively;
  const all = [...local, ...catalog, ...lively];
  if (view === 'favorites') return withoutDuplicates(all.filter((w) => favorites.has(w.path)));
  if (view === 'live') return withoutDuplicates(all.filter(isLive));
  return withoutDuplicates(all);
}

export function searchWallpapers(list, query) {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter((w) => `${w.name} ${titleOf(w)} ${w.category} ${w.author ?? ''}`.toLowerCase().includes(q));
}

export const folderName = (path) => path.replace(/\\/g, '/').split('/').filter(Boolean).pop() ?? path;

export function viewTitle(view) {
  if (view.startsWith('category:')) return view.slice('category:'.length);
  if (view.startsWith('folder:')) return folderName(view.slice('folder:'.length));
  return { all: 'All wallpapers', favorites: 'Favorites', live: 'Live', lively: 'Community' }[view] ?? 'All wallpapers';
}

const PICK_CATEGORIES = new Set(['Nature', 'Space', 'Japanese', 'Pastel', 'Gruvbox', 'Tokyo Night']);

/** One wallpaper per calendar day, the same for everyone. */
export function pickOfTheDay(catalog, date = new Date()) {
  const pool = catalog.filter(
    (w) => PICK_CATEGORIES.has(w.category) && !isLive(w) && !w.duplicateOf && wordsIn(w),
  );
  if (!pool.length) return null;
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
  // A step that is coprime to most pool sizes keeps neighbouring days apart.
  return pool[(day * 37) % pool.length];
}
