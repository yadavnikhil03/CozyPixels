const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PUBLIC_DIR = path.join(__dirname, '..', 'frontend', 'public');
const OUTPUTS = [path.join(__dirname, 'wallpapers.json'), path.join(PUBLIC_DIR, 'wallpapers.json')];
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

const generateCatalog = () =>
  markDuplicates(
    listEntries(PUBLIC_DIR)
      .filter((entry) => entry.isDirectory())
      .flatMap((entry) => findWallpapers(path.join(PUBLIC_DIR, entry.name), entry.name)),
  );

if (require.main === module) {
  const catalog = generateCatalog();
  for (const output of OUTPUTS) fs.writeFileSync(output, JSON.stringify(catalog, null, 2));
  const copies = catalog.filter((w) => w.duplicateOf).length;
  console.log(`Wrote ${catalog.length} wallpapers (${catalog.length - copies} unique) to wallpapers.json`);
}

module.exports = { generateCatalog };
