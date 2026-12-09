const { after, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const sharp = require('sharp');
const { optimizeFile } = require('./optimize-wallpapers');

const tempDir = path.join(os.tmpdir(), `cozypixels-optimizer-test-${process.pid}`);

async function writeNoisyPng(file, width, height) {
  const pixels = Buffer.alloc(width * height * 3);
  let state = 0x12345678;
  for (let i = 0; i < pixels.length; i += 1) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    pixels[i] = state & 0xff;
  }
  await sharp(pixels, { raw: { width, height, channels: 3 } }).png().toFile(file);
}

after(async () => {
  await fs.rm(tempDir, { recursive: true, force: true });
});

test('converts an oversized PNG to a smaller WebP without exceeding 4K', async () => {
  await fs.mkdir(tempDir, { recursive: true });
  const source = path.join(tempDir, 'wallpaper.png');
  const stagingDir = path.join(tempDir, 'staging');
  await fs.mkdir(stagingDir, { recursive: true });
  await writeNoisyPng(source, 4200, 2400);

  const before = (await fs.stat(source)).size;
  const result = await optimizeFile(source, { stagingDir });
  const target = path.join(tempDir, 'wallpaper.webp');
  const metadata = await sharp(await fs.readFile(target)).metadata();

  assert.equal(result.sourceBytes, before);
  assert.ok(result.outputBytes < before);
  assert.equal(metadata.format, 'webp');
  assert.ok(metadata.width <= 3840);
  assert.ok(metadata.height <= 3840);
  await assert.rejects(fs.access(source), { code: 'ENOENT' });
});

test('dry-run reports a conversion without changing the source file', async () => {
  const source = path.join(tempDir, 'dry-run.png');
  const stagingDir = path.join(tempDir, 'dry-run-staging');
  await fs.mkdir(stagingDir, { recursive: true });
  await writeNoisyPng(source, 1200, 800);
  const original = await fs.readFile(source);

  const result = await optimizeFile(source, { dryRun: true, stagingDir });

  assert.ok(result.outputBytes < result.sourceBytes);
  assert.deepEqual(await fs.readFile(source), original);
  await assert.rejects(fs.access(path.join(tempDir, 'dry-run.webp')), { code: 'ENOENT' });
});

test('renames a WebP extension using a byte-verified copy', async () => {
  const source = path.join(tempDir, 'legacy.WEB');
  const target = path.join(tempDir, 'legacy.webp');
  const original = await sharp({
    create: { width: 40, height: 30, channels: 3, background: '#7799aa' }
  }).webp().toBuffer();
  await fs.mkdir(tempDir, { recursive: true });
  await fs.writeFile(source, original);

  const result = await optimizeFile(source);

  assert.equal(result.renamed, true);
  assert.deepEqual(await fs.readFile(target), original);
  await assert.rejects(fs.access(source), { code: 'ENOENT' });
});

test('keeps an ICC-tagged wallpaper unchanged when conversion would lose its profile', async () => {
  const fixture = path.join(__dirname, '..', 'frontend', 'public', 'Misc', 'blackoutVaporwave.jpg');
  const source = path.join(tempDir, 'icc-wallpaper.jpg');
  await fs.mkdir(tempDir, { recursive: true });
  await fs.copyFile(fixture, source);
  const original = await fs.readFile(source);

  const result = await optimizeFile(source, { dryRun: true, stagingDir: tempDir });

  assert.equal(result.skipped, true);
  assert.match(result.reason, /ICC metadata/);
  assert.equal(result.outputBytes, original.length);
  assert.deepEqual(await fs.readFile(source), original);
  await assert.rejects(fs.access(path.join(tempDir, 'icc-wallpaper.webp')), { code: 'ENOENT' });
});

test('keeps a truncated wallpaper unchanged and reports its decoder warning', async () => {
  const source = path.join(tempDir, 'truncated-wallpaper.png');
  await fs.mkdir(tempDir, { recursive: true });
  await writeNoisyPng(source, 120, 80);
  const validPng = await fs.readFile(source);
  await fs.writeFile(source, validPng.subarray(0, Math.floor(validPng.length * 0.95)));
  const original = await fs.readFile(source);

  const result = await optimizeFile(source, { dryRun: true, stagingDir: tempDir });

  assert.equal(result.skipped, true);
  assert.match(result.reason, /image decoder warning/i);
  assert.equal(result.outputBytes, original.length);
  assert.deepEqual(await fs.readFile(source), original);
  await assert.rejects(fs.access(path.join(tempDir, 'truncated-wallpaper.webp')), { code: 'ENOENT' });
});
