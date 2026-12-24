const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PUBLIC_DIR = path.join(__dirname, '..', 'frontend', 'public');
const OUTPUTS = [path.join(__dirname, 'wallpapers.json'), path.join(PUBLIC_DIR, 'wallpapers.json')];
// Images that belong to more than one collection: { collection: [path of the one file] }.
const SHARED = require('./shared-wallpapers.json');
// Folders in public/ that belong to the website itself, not to the collection.
const SITE_FOLDERS = new Set(['live', 'shots']);
const EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.mp4', '.webm']);

// File systems list entries in different orders; sort so every machine
// generates the same catalog.
const byName = (a, b) => {
  const [x, y] = [a.name.toLowerCase(), b.name.toLowerCase()];
  if (x === y) return a.name < b.name ? -1 : 1;
  return x < y ? -1 : 1;
};

const listEntries = (dir) => fs.readdirSync(dir, { withFileTypes: true }).sort(byName);

function findWallpapers(dir, category) {
  return listEntries(dir).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return findWallpapers(file, category);
    if (!EXTENSIONS.has(path.extname(entry.name).toLowerCase())) return [];
    const segments = path.relative(PUBLIC_DIR, file).split(path.sep);
    return [{ name: entry.name, path: `/${segments.map(encodeURIComponent).join('/')}`, category, file }];
  });
}

/** Points byte-identical copies at the first one, so clients can show each image once. */
function markDuplicates(wallpapers) {
  const firstByHash = new Map();
  return wallpapers.map(({ file, ...wallpaper }) => {
    const hash = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    const first = firstByHash.get(hash);
    if (first) return { ...wallpaper, duplicateOf: first };
    firstByHash.set(hash, wallpaper.path);
    return wallpaper;
  });
}

function generateCatalog() {
  const collections = new Map(
    listEntries(PUBLIC_DIR)
      .filter((entry) => entry.isDirectory() && !SITE_FOLDERS.has(entry.name))
      .map(({ name }) => [name, findWallpapers(path.join(PUBLIC_DIR, name), name)]),
  );
  const files = markDuplicates([...collections.values()].flat());
  const byPath = new Map(files.map((w) => [w.path, w]));

  const names = [...new Set([...collections.keys(), ...Object.keys(SHARED)])].map((name) => ({ name })).sort(byName);
  return names.flatMap(({ name: category }) => [
    ...files.filter((w) => w.category === category),
    ...(SHARED[category] ?? []).map((shared) => {
      const original = byPath.get(shared);
      if (!original) throw new Error(`shared-wallpapers.json lists a missing file: ${shared}`);
      return { ...original, category, duplicateOf: shared };
    }),
  ]);
}

if (require.main === module) {
  const catalog = generateCatalog();
  for (const output of OUTPUTS) fs.writeFileSync(output, JSON.stringify(catalog, null, 2));
  const copies = catalog.filter((w) => w.duplicateOf).length;
  console.log(`Wrote ${catalog.length} wallpapers (${catalog.length - copies} unique) to wallpapers.json`);
}

module.exports = { generateCatalog };
