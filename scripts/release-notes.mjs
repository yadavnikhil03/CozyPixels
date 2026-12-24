/**
 * Reads the desktop app's version and its changelog section, and checks that every file agrees.
 * In GitHub Actions it sets the outputs `version`, `tag` and `body`; otherwise it prints the notes.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const read = (file) => readFileSync(resolve(root, file), 'utf8').replaceAll('\r\n', '\n');

export function readRelease() {
  const { version } = JSON.parse(read('desktop/package.json'));
  const versions = {
    'desktop/package-lock.json': JSON.parse(read('desktop/package-lock.json')).version,
    'desktop/src-tauri/Cargo.toml': read('desktop/src-tauri/Cargo.toml').match(/^version = "(.+)"/m)?.[1],
    'desktop/src-tauri/Cargo.lock': read('desktop/src-tauri/Cargo.lock').match(/name = "desktop"\nversion = "(.+)"/)?.[1],
    // Without its own version, the app takes the one in Cargo.toml.
    'desktop/src-tauri/tauri.conf.json': JSON.parse(read('desktop/src-tauri/tauri.conf.json')).version ?? version,
  };
  for (const [file, found] of Object.entries(versions)) {
    if (found !== version && found !== '../package.json') throw new Error(`${file} says ${found}, but desktop/package.json says ${version}`);
  }

  const changelog = read('CHANGELOG.md');
  const start = changelog.indexOf(`## [${version}]`);
  if (start === -1) throw new Error(`Missing changelog section for ${version}`);
  const end = changelog.indexOf('\n## [', start + 1);
  // The release title already carries the version, so leave out the heading.
  const body = changelog.slice(changelog.indexOf('\n', start), end === -1 ? undefined : end).trim();
  return { version, tag: `app-v${version}`, body };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { version, tag, body } = readRelease();
  const output = process.env.GITHUB_OUTPUT;
  if (output) appendFileSync(output, `version=${version}\ntag=${tag}\nbody<<RELEASE_NOTES\n${body}\nRELEASE_NOTES\n`);
  else console.log(`${tag}\n\n${body}`);
}
