const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { label, originals, extensionFiles } = require('./lively');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('the app and the website have the latest version of our own wallpapers', () => {
  const files = JSON.parse(read('desktop/lively/files.json'));
  for (const { id, files: [page] } of originals()) {
    assert.equal(files[id].files[0].sha256, page.sha256, `Run node backend/lively.js after changing ${id}`);
    assert.equal(read(`frontend/public/live/${id}.html`).replaceAll('\r\n', '\n'), page.text);
  }
});

test('the extension has the latest version of our own wallpapers', () => {
  for (const [name, text] of extensionFiles(originals())) {
    assert.equal(read(`extension/live/${name}`).replaceAll('\r\n', '\n'), text, `Run node backend/lively.js after changing ${name}`);
  }
});

test('every live wallpaper has a license, a picture and a pinned source', () => {
  const files = JSON.parse(read('desktop/lively/files.json'));
  const catalog = JSON.parse(read('desktop/lively/catalog.json'));
  assert.equal(new Set(catalog.map((w) => w.id)).size, catalog.length);
  for (const { id, license, author, source } of catalog) {
    assert.ok(license && author && source, id);
    assert.ok(files[id].files.every((f) => f.text ?? f.npm ?? /@[0-9a-f]{40}/.test(files[id].base)), id);
    assert.ok(fs.existsSync(path.join(__dirname, '../desktop/lively/thumbs', `${id}.webp`)), id);
    assert.ok(fs.existsSync(path.join(__dirname, '../frontend/public/live', `${id}.webp`)), id);
  }
});

test('labels are shown in English', () => {
  assert.equal(label('Rain \u96e8'), 'Rain');
  assert.equal(label('\u8fd0\u884c\u901f\u5ea6'), 'Speed');
  assert.equal(label(' Speed '), 'Speed');
});
