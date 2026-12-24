/**
 * Writes a small WebP for every catalog wallpaper to thumbs/, so galleries
 * don't have to load full-size images. Only missing or outdated ones are made.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const sharp = require('sharp');

const PUBLIC = path.join(__dirname, '../frontend/public');
const THUMBS = path.join(__dirname, '../thumbs');
// The app builds the same address: /Nord/a.webp -> thumbs/Nord/a.webp.webp
const thumbFile = (source) => path.join(THUMBS, `${source}.webp`);
const WIDTH = 640;
const HEIGHT = 400;

async function main() {
  const catalog = JSON.parse(fs.readFileSync(path.join(PUBLIC, 'wallpapers.json'), 'utf8'));
  const sources = [...new Set(catalog.map((w) => w.duplicateOf ?? w.path))].map(decodeURIComponent);
  const wanted = new Set();
  const jobs = [];
  for (const source of sources) {
    const from = path.join(PUBLIC, source);
    const to = thumbFile(source);
    wanted.add(path.normalize(to));
    if (!fs.existsSync(to) || fs.statSync(to).mtimeMs < fs.statSync(from).mtimeMs) jobs.push([from, to]);
  }

  // Remove thumbnails whose wallpaper is gone.
  for (const entry of fs.existsSync(THUMBS) ? fs.readdirSync(THUMBS, { recursive: true, withFileTypes: true }) : []) {
    const file = path.join(entry.parentPath, entry.name);
    if (entry.isFile() && !wanted.has(file)) fs.rmSync(file);
  }

  const failed = [];
  const total = jobs.length;
  const work = async () => {
    for (let job = jobs.pop(); job; job = jobs.pop()) {
      const [from, to] = job;
      try {
        fs.mkdirSync(path.dirname(to), { recursive: true });
        await sharp(from, { failOn: 'none' }).resize(WIDTH, HEIGHT, { fit: 'cover', withoutEnlargement: true }).webp({ quality: 72, effort: 5 }).toFile(to);
      } catch (err) {
        failed.push(`${from}: ${err.message}`);
      }
    }
  };
  sharp.concurrency(1);
  await Promise.all(Array.from({ length: Math.max(2, os.availableParallelism() - 2) }, work));
  console.log(`Made ${total - failed.length} thumbnails for ${sources.length} wallpapers`);
  if (failed.length) {
    console.error(failed.join('\n'));
    process.exitCode = 1;
  }
}

if (require.main === module) main();

module.exports = { thumbFile };
