/**
 * Builds the list of Lively community wallpapers that the desktop app offers.
 *
 *   node backend/lively.js <checkout of Ringmast4r/Lively-Wallpapers> [folder with <id>.png screenshots]
 *
 * The wallpapers stay in that repository. This records which files to fetch at the checked-out
 * commit and their checksums, so the app only ever runs exactly what was reviewed.
 */
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const OUTPUT = path.join(__dirname, '../desktop/lively');
// Tried in the app's sandbox without sound, system data or internet access. Freely licensed only.
const PICKS = [
  'nerdless-between-planets', 'bzvzn-universe', 'rocksdanister-snow', 'rocksdanister-misty-ridges-depth',
  'rocksdanister-clouds', 'mezum-anthrofox', 'hamidtech-my-dear-panda', 'sukundev-white-oak', 'boris-sehovac-ribbon',
  'vanta-waves', 'meokisama-lantern', 'meokisama-rocket-launch', 'meokisama-sunset-birds', 'meokisama-first-light',
  'crisiswastaken-iris', 'mcshoothy-particles', 'meokisama-attractor-dark', 'meokisama-attractor', 'meokisama-sparks',
  'meokisama-otter', 'meokisama-paranoid-birds', 'meokisama-chill-the-lion', 'meokisama-detour', 'meokisama-zombie-ball',
  'projectsoft-clock', 'ob-julian-text-clock', 'civermau-2b-or-not-2b', 'ottozumkeller-10-print', 'realcyguy-lively-dots',
  'toughboli-comets',
];
const NOT_NEEDED = /(^|\/)(\.git[^/]*|readme[^/]*|source\.md|[^/]*\.(zip|cs|py|psd|csproj|sln))$/i;

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const named = (folder, name) => {
  const found = fs.readdirSync(folder).find((f) => f.toLowerCase() === name.toLowerCase());
  return found && path.join(folder, found);
};

/** Keeps the settings a person can change, in one simple shape. */
function readSettings(folder) {
  const file = named(folder, 'LivelyProperties.json');
  if (!file) return [];
  return Object.entries(readJson(file)).flatMap(([name, p]) => {
    const base = { name, label: String(p.text ?? name).trim(), value: p.value };
    switch (p.type) {
      case 'slider':
        return { ...base, type: 'slider', min: p.min, max: p.max, step: p.step ?? (Number.isInteger(p.value) && p.max - p.min > 2 ? 1 : (p.max - p.min) / 100) };
      case 'checkbox':
      case 'color':
      case 'textbox':
        return { ...base, type: p.type };
      case 'dropdown':
        return { ...base, type: 'dropdown', options: p.items.map((label, value) => ({ label: String(label), value })) };
      case 'folderDropdown': {
        const allowed = (p.filter ?? '*').split('|').map((f) => f.replace('*', '').toLowerCase());
        const source = path.join(folder, p.folder);
        const files = fs.existsSync(source) ? fs.readdirSync(source).filter((f) => allowed.some((ext) => f.toLowerCase().endsWith(ext))) : [];
        return { ...base, type: 'dropdown', value: `${p.folder}/${p.value}`, options: files.map((f) => ({ label: f, value: `${p.folder}/${f}` })) };
      }
      default:
        return [];
    }
  });
}

async function main([checkout, screenshots]) {
  if (!checkout) throw new Error('Usage: node backend/lively.js <checkout> [screenshots]');
  const git = (...args) => execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const commit = git('rev-parse', 'HEAD').trim();
  const index = new Map(readJson(path.join(checkout, 'community/community.json')).map((w) => [w.id, w]));

  const catalog = [];
  const downloads = {};
  for (const id of PICKS) {
    const about = index.get(id);
    if (!about?.in_repo || /no licen[cs]e/i.test(about.license)) throw new Error(`${id} may not be shared`);
    const folder = path.join(checkout, 'community', id);
    const info = readJson(named(folder, 'LivelyInfo.json'));
    // Read from git rather than the working copy, where line endings may have been changed.
    const files = git('ls-tree', '-r', '--name-only', '-z', 'HEAD', `community/${id}/`)
      .split('\0')
      .filter(Boolean)
      .map((f) => f.slice(`community/${id}/`.length))
      .filter((f) => !NOT_NEEDED.test(f) && f !== info.Preview)
      .map((f) => {
        const data = execFileSync('git', ['-C', checkout, 'cat-file', 'blob', `HEAD:community/${id}/${f}`], { maxBuffer: 1 << 28 });
        return { path: f, size: data.length, sha256: crypto.createHash('sha256').update(data).digest('hex') };
      });
    downloads[id] = { entry: info.FileName, files };
    catalog.push({
      id,
      title: about.title,
      author: about.author,
      license: about.license,
      category: about.category,
      source: about.source,
      size: files.reduce((sum, f) => sum + f.size, 0),
      settings: readSettings(folder),
    });
    if (screenshots) {
      const sharp = require('sharp');
      await sharp(path.join(screenshots, `${id}.png`)).resize(640, 400).webp({ quality: 78 }).toFile(path.join(OUTPUT, 'thumbs', `${id}.webp`));
    }
  }
  fs.writeFileSync(path.join(OUTPUT, 'catalog.json'), `${JSON.stringify(catalog, null, 1)}\n`);
  fs.writeFileSync(path.join(OUTPUT, 'files.json'), `${JSON.stringify({ commit, wallpapers: downloads })}\n`);
  const cell = (text) => text.replaceAll('|', '\\|');
  const rows = catalog.map((w) => `| [${cell(w.title)}](${w.source}) | ${cell(w.author)} | ${w.license} |`);
  fs.writeFileSync(
    path.join(OUTPUT, 'CREDITS.md'),
    [
      '# Lively community wallpapers',
      '',
      'These wallpapers belong to their authors. The app downloads them from',
      `[Ringmast4r/Lively-Wallpapers](https://github.com/Ringmast4r/Lively-Wallpapers/tree/${commit}/community),`,
      'which keeps each one with its license. The pictures in `thumbs/` are screenshots of them.',
      '',
      '| Wallpaper | Author | License |',
      '| --- | --- | --- |',
      ...rows,
      '',
    ].join('\n'),
  );
  const size = catalog.reduce((sum, w) => sum + w.size, 0);
  console.log(`Wrote ${catalog.length} wallpapers, ${Math.round(size / 1e6)} MB in total`);
}

main(process.argv.slice(2));
