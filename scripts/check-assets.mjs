// Verifies that the catalog matches the images on disk and that every
// wallpaper or public file referenced by the website still exists.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { createRequire } from 'node:module';

const root = resolve(import.meta.dirname, '..');
const publicDir = join(root, 'frontend/public');
const problems = [];

const { generateCatalog } = createRequire(import.meta.url)('../backend/generate.js');
const thumbnail = (w) => join(root, 'thumbs', `${decodeURIComponent(w.duplicateOf ?? w.path)}.webp`);
const expected = generateCatalog();
for (const w of expected) {
  if (w.duplicateOf && w.duplicateOf !== w.path) {
    problems.push(`${w.path} is a copy of ${w.duplicateOf}. Delete it and list the original in backend/shared-wallpapers.json`);
  }
}
for (const w of expected) {
  if (!existsSync(thumbnail(w))) problems.push(`${w.path} has no thumbnail. Run: npm --prefix backend run catalog`);
}
for (const file of ['backend/wallpapers.json', 'frontend/public/wallpapers.json']) {
  if (!isDeepStrictEqual(JSON.parse(readFileSync(join(root, file), 'utf8')), expected)) {
    problems.push(`${file} is out of date. Run: node backend/generate.js`);
  }
}

const sources = readdirSync(join(root, 'frontend/src'), { recursive: true })
  .filter((f) => ['.jsx', '.astro', '.css'].includes(extname(f)))
  .map((f) => join(root, 'frontend/src', f));
for (const file of sources) {
  const text = readFileSync(file, 'utf8');
  for (const [, ref] of text.matchAll(/['"`}(](\/?[\w%.-][\w%./-]*\.(?:png|jpe?g|webp|svg|gif|ico))['"`)]/g)) {
    if (!existsSync(join(publicDir, decodeURIComponent(ref)))) problems.push(`${file}: missing ${ref}`);
  }
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`Checked ${expected.length} wallpapers and ${sources.length} source files`);
