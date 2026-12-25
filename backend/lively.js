/**
 * Builds the list of live web wallpapers that the desktop app and the website show.
 *
 *   node backend/lively.js <folder for checkouts> [folder with <id>.png screenshots]
 *
 * Community wallpapers stay in their authors' repositories. `sources.json` names each one at a
 * fixed commit; this records which files to fetch and their checksums, so the app only ever runs
 * exactly what was reviewed. Our own (`originals/`) are small pages that ship with the app.
 *
 * Everything listed was tried in the app's sandbox, without internet access, and has a license
 * that allows sharing. Those that react to music, the current song or system load say so.
 */
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const LIVELY = path.join(__dirname, '../desktop/lively');
const WEBSITE = path.join(__dirname, '../frontend');
const EXTENSION = path.join(__dirname, '../extension/live');
const ORIGINALS = path.join(LIVELY, 'originals');
const OURS = 'https://github.com/yadavnikhil03/CozyPixels/tree/main/desktop/lively/originals';
const NPM = { three: 'three@0.134.0/build/three.min.js', p5: 'p5@1.1.9/lib/p5.min.js', vanta: 'vanta@0.5.24/dist' };
const NOT_NEEDED = /(^|\/)(\.git[^/]*|\.nojekyll|readme[^/]*|quick_start[^/]*|source\.md|docs\/.*|screenshots\/.*|[^/]*\.(zip|livelypack|cs|py|psd|csproj|sln|map))$/i;

const read = (file) => fs.readFileSync(path.join(LIVELY, file), 'utf8');
const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');
const LABELS = JSON.parse(read('labels.json'));
/** English only: known translations, and "Rain 雨" becomes "Rain". */
function label(text) {
  const plain = String(text).trim();
  return LABELS[plain] ?? (plain.replace(/\s*[\u3000-\u9fff\uff00-\uffef].*$/u, '') || plain);
}

/** The files of one folder at the commit, read from git because a working copy may change line endings. */
function filesAt(checkout, commit, dir) {
  const git = (args, input) => execFileSync('git', ['-C', checkout, ...args], { input, maxBuffer: 1 << 30 });
  const prefix = dir ? `${dir}/` : '';
  const names = git(['ls-tree', '-r', '--name-only', '-z', commit, ...(dir ? [prefix] : [])]).toString().split('\0').filter(Boolean);
  const out = git(['cat-file', '--batch'], names.map((n) => `${commit}:${n}\n`).join(''));
  const files = new Map();
  let at = 0;
  for (const name of names) {
    const end = out.indexOf(10, at);
    const size = Number(out.toString('utf8', at, end).split(' ').pop());
    files.set(name.slice(prefix.length), out.subarray(end + 1, end + 1 + size));
    at = end + size + 2;
  }
  return files;
}

function checkoutOf({ repo, commit }, root) {
  const folder = path.join(root, repo.replace('/', '+'));
  if (!fs.existsSync(folder)) {
    fs.mkdirSync(folder, { recursive: true });
    const git = (...args) => execFileSync('git', ['-C', folder, ...args], { stdio: 'inherit' });
    git('init', '-q');
    git('fetch', '-q', '--depth', '1', `https://github.com/${repo}`, commit);
  }
  return folder;
}

function fromRepository(source, root, { parse, readSettings }) {
  const { id, repo, commit, dir, skip, entry, ...about } = source;
  const files = filesAt(checkoutOf(source, root), commit, dir);
  const names = [...files.keys()];
  const json = (name) => {
    const found = names.find((f) => f.toLowerCase() === name);
    return found ? parse(files.get(found).toString('utf8')) : {};
  };
  const info = json('livelyinfo.json');
  const kept = [...files]
    .filter(([name]) => !NOT_NEEDED.test(name) && name !== info.Preview && !(skip && new RegExp(skip).test(name)))
    .map(([name, data]) => ({ path: name, size: data.length, sha256: sha256(data) }));
  const text = [...files].filter(([name]) => /\.(html?|m?js)$/i.test(name)).map(([, data]) => data.toString('utf8')).join('\n');
  return { id, ...about, reacts: reactsTo(text), settings: readSettings(json('livelyproperties.json'), names, label), entry: entry ?? info.FileName, base: `${repo}@${commit}${dir ? `/${dir}` : ''}`, files: kept };
}

/** Which of Lively's live data a page has a function for, by the names the app uses. */
function reactsTo(text) {
  const feeds = { audio: 'livelyAudioListener', track: 'livelyCurrentTrack', system: 'livelySystemInformation' };
  return Object.keys(feeds).filter((feed) => new RegExp(`(function\\s+|window\\.|\\b)${feeds[feed]}\\s*(\\(|=[^=])`).test(text));
}

/** `name: [label, value, min, max]` as used in `originals/`. */
const ownSettings = (settings) =>
  Object.entries(settings).map(([name, [text, value, min, max]]) => {
    const base = { name, label: text, value };
    if (typeof value === 'string') return { ...base, type: 'color' };
    if (typeof value === 'boolean') return { ...base, type: 'checkbox' };
    return { ...base, type: 'slider', min, max, step: Number.isInteger(value) && Number.isInteger(min) && max - min > 3 ? 1 : 0.05 };
  });
const TEMPLATES = ['shader.html', 'vanta.html'];
const SPEED = { speed: ['Speed', 1, 0, 3] };
const fill = (template, values) => Object.entries(values).reduce((text, [key, value]) => text.replace(`%${key}%`, () => value), template);
const defaults = (settings) => JSON.stringify(Object.fromEntries(Object.entries(settings).map(([name, [, value]]) => [name, value])));

/** Our own scenes: a fragment shader placed in `shader.html`, or a complete page. */
function originals() {
  return fs
    .readdirSync(ORIGINALS)
    .filter((f) => f.endsWith('.frag') || (f.endsWith('.html') && !TEMPLATES.includes(f)))
    .map((file) => {
      const source = read(`originals/${file}`).replaceAll('\r\n', '\n');
      const about = JSON.parse(source.match(/(?:\/\/|<!--) (\{.*\})/)[1]);
      const settings = { ...about.settings, ...SPEED };
      const page = file.endsWith('.html')
        ? source
        : fill(read('originals/shader.html').replaceAll('\r\n', '\n'), {
            TITLE: about.title,
            SETTINGS: defaults(settings),
            UNIFORMS: Object.entries(about.settings).map(([name, [, value]]) => `uniform ${typeof value === 'string' ? 'vec3' : 'float'} ${name};`).join('\n'),
            SHADER: source.slice(source.indexOf('\n') + 1),
          });
      return { id: `cozy-${path.parse(file).name}`, title: about.title, author: 'CozyPixels', license: 'MIT', category: about.category, source: OURS, reacts: reactsTo(page), settings: ownSettings(settings), entry: 'index.html', files: [inline(page)] };
    });
}
/**
 * The same scenes for new tabs. Extension pages may not contain scripts, so each gets its own
 * file, next to the bridge that passes on settings, the mouse and sound.
 */
function extensionFiles(wallpapers) {
  const files = new Map([['bridge.js', read('bridge.js').replaceAll('\r\n', '\n')]]);
  const scenes = [];
  for (const { id, title, reacts, settings, files: [page] } of wallpapers) {
    const scripts = [...page.text.matchAll(/<script>\n?([\s\S]*?)<\/script>/g)];
    if (scripts.length !== 1) throw new Error(`${id} should have one script`);
    files.set(`${id}.js`, scripts[0][1]);
    files.set(`${id}.html`, page.text.replace(scripts[0][0], () => `<script src="${id}.js"></script>`).replace('</title>', '</title>\n<script src="bridge.js"></script>'));
    scenes.push({ id, title, reacts, settings });
  }
  files.set('scenes.js', `// Written by backend/lively.js\nconst SCENES = ${JSON.stringify(scenes, null, 1)};\n`);
  return files;
}
const inline = (text) => ({ path: 'index.html', size: Buffer.byteLength(text), sha256: sha256(text), text });

const downloads = new Map();
function fromNpm(name, file) {
  if (!downloads.has(file)) {
    downloads.set(file, fetch(`https://cdn.jsdelivr.net/npm/${file}`).then(async (res) => {
      if (!res.ok) throw new Error(`${file}: ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    }));
  }
  return downloads.get(file).then((data) => ({ path: name, size: data.length, sha256: sha256(data), npm: file }));
}

function vanta() {
  const template = read('originals/vanta.html').replaceAll('\r\n', '\n');
  return Promise.all(
    Object.entries(JSON.parse(read('originals/vanta.json'))).map(async ([effect, { title, category, library = 'three', settings }]) => {
      const page = fill(template, { TITLE: title, LIBRARY: `${library}.min.js`, SETTINGS: defaults(settings), EFFECT: effect.toUpperCase() });
      return {
        id: `vanta-${effect}`, title, author: 'Teng Bao (Vanta.js)', license: 'MIT', category, source: 'https://github.com/tengbao/vanta',
        settings: ownSettings(settings), entry: 'index.html',
        files: [inline(page), await fromNpm(`${library}.min.js`, NPM[library]), await fromNpm('vanta.min.js', `${NPM.vanta}/vanta.${effect}.min.js`)],
      };
    }),
  );
}

async function pictures(wallpapers, screenshots) {
  const sharp = require('sharp');
  fs.mkdirSync(path.join(WEBSITE, 'public/live'), { recursive: true });
  for (const { id } of wallpapers) {
    // Pictures of the others stay as they are.
    if (!fs.existsSync(path.join(screenshots, `${id}.png`))) continue;
    const picture = sharp(path.join(screenshots, `${id}.png`));
    await picture.clone().resize(640, 400).webp({ quality: 78 }).toFile(path.join(LIVELY, 'thumbs', `${id}.webp`));
    await picture.clone().resize(480, 300).webp({ quality: 72 }).toFile(path.join(WEBSITE, 'public/live', `${id}.webp`));
  }
}

async function main([root, screenshots]) {
  if (!root) throw new Error('Usage: node backend/lively.js <folder for checkouts> [screenshots]');
  const format = await import('../desktop/src/lib/livelyFormat.js');
  const wallpapers = [...originals(), ...JSON.parse(read('sources.json')).map((source) => fromRepository(source, root, format)), ...(await vanta())];

  const packages = {};
  for (const { id, base, entry, files } of wallpapers) {
    if (packages[id]) throw new Error(`${id} is listed twice`);
    if (!files.some((f) => f.path === entry)) throw new Error(`${id} has no page ${entry}`);
    packages[id] = { version: sha256(JSON.stringify([entry, files])).slice(0, 16), base, entry, files };
  }
  const catalog = wallpapers.map(({ id, title, author, license, category, source, reacts, files, settings }) => ({
    id, title, author, license, category, source, size: files.reduce((sum, f) => sum + f.size, 0), ...(reacts?.length ? { reacts } : {}), settings,
  }));
  fs.writeFileSync(path.join(LIVELY, 'catalog.json'), `${JSON.stringify(catalog, null, 1)}\n`);
  fs.writeFileSync(path.join(LIVELY, 'files.json'), `${JSON.stringify(packages)}\n`);
  if (screenshots) await pictures(wallpapers, screenshots);

  fs.mkdirSync(EXTENSION, { recursive: true });
  const ours = originals();
  for (const [name, text] of extensionFiles(ours)) fs.writeFileSync(path.join(EXTENSION, name), text);
  for (const { id } of ours) fs.copyFileSync(path.join(WEBSITE, 'public/live', `${id}.webp`), path.join(EXTENSION, `${id}.webp`));

  // The website runs our own scenes and shows a picture of the others.
  fs.mkdirSync(path.join(WEBSITE, 'public/live'), { recursive: true });
  for (const { id, base, files } of wallpapers) if (!base && files.length === 1) fs.writeFileSync(path.join(WEBSITE, 'public/live', `${id}.html`), files[0].text);
  fs.mkdirSync(path.join(WEBSITE, 'src/data'), { recursive: true });
  const cards = catalog.map(({ id, title, author, license, category, source }) => ({ id, title, author, license, category, source }));
  fs.writeFileSync(path.join(WEBSITE, 'src/data/live.json'), `${JSON.stringify(cards, null, 1)}\n`);

  const cell = (text) => text.replaceAll('|', '\\|');
  const rows = catalog.filter((w) => w.author !== 'CozyPixels').map((w) => `| [${cell(w.title)}](${w.source}) | ${cell(w.author)} | ${w.license} |`);
  fs.writeFileSync(
    path.join(LIVELY, 'CREDITS.md'),
    [
      '# Community wallpapers',
      '',
      'These wallpapers belong to their authors and keep their own licenses. The app downloads each one,',
      'unchanged, from the repository listed in `sources.json`. Many were found through',
      '[Ringmast4r/Lively-Wallpapers](https://github.com/Ringmast4r/Lively-Wallpapers).',
      'The pictures in `thumbs/` are screenshots of them.',
      '',
      '| Wallpaper | Author | License |',
      '| --- | --- | --- |',
      ...rows,
      '',
    ].join('\n'),
  );
  console.log(`Wrote ${catalog.length} wallpapers, ${Math.round(catalog.reduce((sum, w) => sum + w.size, 0) / 1e6)} MB in total`);
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { label, originals, extensionFiles };
