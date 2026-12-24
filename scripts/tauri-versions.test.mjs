import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (file) => readFileSync(new URL(`../desktop/${file}`, import.meta.url), 'utf8');
const minor = (version) => version.split('.').slice(0, 2).join('.');

// `tauri build` stops when these differ, which would otherwise only show up during a release.
test('the JavaScript and Rust halves of Tauri have the same versions', () => {
  const rust = new Map(
    [...read('src-tauri/Cargo.lock').matchAll(/name = "(tauri(?:-plugin-[a-z-]+)?)"\r?\nversion = "([^"]+)"/g)].map((m) => [m[1], m[2]]),
  );
  let compared = 0;
  for (const [path, { version }] of Object.entries(JSON.parse(read('package-lock.json')).packages)) {
    const name = path.match(/^node_modules\/@tauri-apps\/(api|plugin-[a-z-]+)$/)?.[1];
    if (!name) continue;
    const crate = name === 'api' ? 'tauri' : `tauri-${name}`;
    assert.equal(minor(version), minor(rust.get(crate) ?? 'missing'), `@tauri-apps/${name} ${version} does not match ${crate} ${rust.get(crate)}`);
    compared += 1;
  }
  assert.ok(compared > 1);
});
