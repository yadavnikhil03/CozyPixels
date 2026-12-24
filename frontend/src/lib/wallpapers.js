const REPOSITORY = 'https://cdn.jsdelivr.net/gh/yadavnikhil03/CozyPixels@main';
const FILES = import.meta.env.PROD ? `${REPOSITORY}/frontend/public` : '';

export const imageUrl = (w) => `${FILES}${w.path}`;
/** The small copy made by `backend/thumbnails.js`. New ones take a while to reach the CDN, so fall back to `imageUrl`. */
export const thumbUrl = (w) => `${REPOSITORY}/thumbs${w.duplicateOf ?? w.path}.webp`;

const NOISE = /^(ign|od|wallhaven|wallpaperflare(\.com)?|unknown|untitled)\b/i;

/** Readable words from a file name, or the collection's name when there are none. */
export function titleOf(w) {
  const words = w.name
    .replace(/\.[^.]+$/, '')
    .replace(/[-_.+]+/g, ' ')
    .replace(NOISE, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\d{3,5} ?x ?\d{3,5}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const letters = words.replace(/[^a-z]/gi, '').length;
  if (letters < 3 || words.replace(/\D/g, '').length > letters) return `${w.category} wallpaper`;
  return words.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase());
}

/** The catalog lists identical images once per category; show each only once per view. */
export function withoutDuplicates(list) {
  const seen = new Set();
  return list.filter((w) => {
    const key = w.duplicateOf ?? w.path;
    return !seen.has(key) && seen.add(key);
  });
}

/** Takes one from each collection in turn, so the first screen shows the whole range. */
export function mixed(list) {
  const groups = new Map();
  for (const w of list) groups.set(w.category, [...(groups.get(w.category) ?? []), w]);
  const out = [];
  for (let i = 0; out.length < list.length; i++) for (const group of groups.values()) if (group[i]) out.push(group[i]);
  return out;
}

export function search(list, query) {
  const q = query.trim().toLowerCase();
  return q ? list.filter((w) => `${w.name} ${titleOf(w)} ${w.category}`.toLowerCase().includes(q)) : list;
}

/** The CDN is another origin, where browsers ignore the `download` attribute, so fetch the file first. */
export async function saveWallpaper(w) {
  const response = await fetch(imageUrl(w));
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const url = URL.createObjectURL(await response.blob());
  const link = Object.assign(document.createElement('a'), { href: url, download: w.name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
