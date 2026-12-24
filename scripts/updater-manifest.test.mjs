import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildManifest } from './updater-manifest.mjs';

const release = { version: '1.8.0', tag: 'app-v1.8.0', body: 'Notes' };
const files = ['CozyPixels_1.8.0_x64-setup.exe', 'CozyPixels_1.8.0_amd64.AppImage', 'CozyPixels_universal.app.tar.gz'];
const assets = [...files, ...files.map((f) => `${f}.sig`), 'CozyPixels_1.8.0_amd64.deb', 'CozyPixels_1.8.0_amd64.deb.sig', 'CozyPixels_1.8.0_universal.dmg'];

test('lists every platform with its signature', () => {
  const { version, platforms } = buildManifest(release, assets, (name) => `signature of ${name}\n`);
  assert.equal(version, '1.8.0');
  assert.deepEqual(Object.keys(platforms).sort(), ['darwin-aarch64', 'darwin-x86_64', 'linux-x86_64', 'windows-x86_64']);
  assert.deepEqual(platforms['windows-x86_64'], {
    signature: `signature of ${files[0]}.sig`,
    url: `https://github.com/yadavnikhil03/CozyPixels/releases/download/app-v1.8.0/${files[0]}`,
  });
});

test('refuses an incomplete or unsigned release', () => {
  assert.throws(() => buildManifest(release, assets.filter((a) => !a.includes('.app.tar.gz')), () => 's'), /darwin/);
  assert.throws(() => buildManifest(release, assets.filter((a) => a !== `${files[0]}.sig`), () => 's'), /not signed/);
  assert.throws(() => buildManifest(release, assets, () => ''), /empty/);
});
