/**
 * Prints latest.json, the file installed apps read to find updates.
 *
 *   node scripts/updater-manifest.mjs <folder with the .sig files and assets.json>
 *
 * Fails if any platform is missing, so an incomplete release is never published.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readRelease } from './release-notes.mjs';

const DOWNLOADS = 'https://github.com/yadavnikhil03/CozyPixels/releases/download';
const PLATFORMS = {
  'windows-x86_64': '-setup.exe',
  'linux-x86_64': '.AppImage',
  'darwin-x86_64': '.app.tar.gz',
  'darwin-aarch64': '.app.tar.gz', // One universal build for both kinds of Mac.
};

export function buildManifest({ version, tag, body }, assets, readSignature, date = new Date()) {
  const platforms = {};
  for (const [platform, suffix] of Object.entries(PLATFORMS)) {
    const [file, ...others] = assets.filter((name) => name.endsWith(suffix));
    if (!file || others.length) throw new Error(`Expected one ${suffix} file for ${platform}, found: ${assets.join(', ')}`);
    if (!assets.includes(`${file}.sig`)) throw new Error(`${file} is not signed`);
    const signature = readSignature(`${file}.sig`).trim();
    if (!signature) throw new Error(`The signature of ${file} is empty`);
    platforms[platform] = { signature, url: `${DOWNLOADS}/${tag}/${encodeURIComponent(file)}` };
  }
  return { version, notes: body, pub_date: date.toISOString(), platforms };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const folder = resolve(process.argv[2]);
  const read = (name) => readFileSync(join(folder, name), 'utf8');
  console.log(JSON.stringify(buildManifest(readRelease(), JSON.parse(read('assets.json')), read), null, 2));
}
