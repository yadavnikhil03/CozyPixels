const fs = require('node:fs/promises');
const fsConstants = require('node:fs').constants;
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const sharp = require('sharp');

const PUBLIC_DIR = path.join(__dirname, '..', 'frontend', 'public');
const MAX_DIMENSION = 3840;
const WEBP_QUALITY = 88;
sharp.concurrency(1);

async function collectImages(dir) {
  const files = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });

  for (const entry of entries) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...await collectImages(file));
    } else if (/\.(png|jpe?g|web)$/i.test(entry.name)) {
      files.push(file);
    }
  }

  return files;
}

async function pathExists(file) {
  try {
    await fs.access(file);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

async function availableWebpPath(source) {
  const parsed = path.parse(source);
  const preferred = path.join(parsed.dir, `${parsed.name}.webp`);
  if (!(await pathExists(preferred))) return preferred;

  let suffix = 1;
  while (await pathExists(path.join(parsed.dir, `${parsed.name}-optimized-${suffix}.webp`))) {
    suffix += 1;
  }
  return path.join(parsed.dir, `${parsed.name}-optimized-${suffix}.webp`);
}

function missingMetadata(input, output) {
  return ['exif', 'iptc', 'xmp', 'icc']
    .filter(key => input[key] && !output[key]);
}

async function moveVerified(source, target) {
  await fs.copyFile(source, target, fsConstants.COPYFILE_EXCL);
  try {
    const [original, copied] = await Promise.all([
      fs.readFile(source),
      fs.readFile(target)
    ]);
    if (!original.equals(copied)) {
      throw new Error(`Copied file failed byte-for-byte verification: ${source}`);
    }
    await fs.unlink(source);
  } catch (error) {
    await fs.rm(target, { force: true });
    throw error;
  }
}

async function optimizeFile(source, { dryRun = false, stagingDir = path.dirname(source) } = {}) {
  const extension = path.extname(source).toLowerCase();
  const sourceBytes = (await fs.stat(source)).size;

  if (extension === '.web') {
    const header = await fs.open(source, 'r');
    let signature;
    try {
      signature = Buffer.alloc(12);
      await header.read(signature, 0, signature.length, 0);
    } finally {
      await header.close();
    }
    if (signature.toString('ascii', 0, 4) !== 'RIFF' ||
        signature.toString('ascii', 8, 12) !== 'WEBP') {
      throw new Error(`Expected a WebP image with a .web extension: ${source}`);
    }
    const target = await availableWebpPath(source);
    if (!dryRun) await moveVerified(source, target);
    return { sourceBytes, outputBytes: sourceBytes, renamed: true };
  }

  const input = await sharp(source).metadata();
  const preserveIptc = Boolean(input.iptc);
  if (preserveIptc && extension === '.png') {
    return {
      sourceBytes,
      outputBytes: sourceBytes,
      skipped: true,
      reason: 'PNG IPTC metadata cannot be retained by the encoder'
    };
  }
  const target = await availableWebpPath(source);
  const stageId = crypto.createHash('sha1').update(source).digest('hex');
  const stagedFile = path.join(stagingDir, `${stageId}-${process.pid}.tmp`);

  const decodeWarnings = new Set();
  let pipeline = sharp(source, { failOn: 'none' })
    .rotate()
    .resize({
      width: MAX_DIMENSION,
      height: MAX_DIMENSION,
      fit: 'inside',
      withoutEnlargement: true
    });

  pipeline.on('warning', warning => decodeWarnings.add(String(warning)));

  pipeline = pipeline.webp({
    quality: WEBP_QUALITY,
    effort: 4,
    smartSubsample: true
  });

  const outputBuffer = await pipeline.keepMetadata().toBuffer();
  if (decodeWarnings.size) {
    return {
      sourceBytes,
      outputBytes: sourceBytes,
      skipped: true,
      reason: `image decoder warning: ${Array.from(decodeWarnings).join('; ')}`
    };
  }

  const output = await sharp(outputBuffer).metadata();
  const lostMetadata = missingMetadata(input, output);
  if (lostMetadata.length) {
    return {
      sourceBytes,
      outputBytes: sourceBytes,
      skipped: true,
      reason: `conversion would discard ${lostMetadata.map(key => key.toUpperCase()).join(', ')} metadata`
    };
  }

  if (output.format !== 'webp') {
    throw new Error(`Unexpected output format for ${source}: ${output.format}`);
  }

  if (outputBuffer.length >= sourceBytes) {
    return {
      sourceBytes,
      outputBytes: sourceBytes,
      skipped: true
    };
  }

  if (dryRun) {
    return { sourceBytes, outputBytes: outputBuffer.length };
  }

  await fs.writeFile(stagedFile, outputBuffer, { flag: 'wx' });
  try {
    await fs.rename(stagedFile, target);
    await fs.unlink(source);
  } catch (error) {
    await fs.rm(stagedFile, { force: true });
    throw error;
  }

  return { sourceBytes, outputBytes: outputBuffer.length };
}

async function run() {
  const dryRun = process.argv.includes('--dry-run');
  const files = await collectImages(PUBLIC_DIR);
  const results = new Array(files.length);
  const errors = [];
  let nextIndex = 0;
  let completed = 0;
  const workerCount = Math.min(4, Math.max(1, Math.floor(os.availableParallelism() / 2)));

  async function worker() {
    while (nextIndex < files.length) {
      const index = nextIndex;
      nextIndex += 1;
      try {
        results[index] = await optimizeFile(files[index], { dryRun });
      } catch (error) {
        errors.push({ file: files[index], error });
      }
      completed += 1;
      if (completed % 100 === 0 || completed === files.length) {
        console.log(`${dryRun ? 'Scanned' : 'Optimized'} ${completed}/${files.length} images`);
      }
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  let sourceBytes = 0;
  let outputBytes = 0;
  let converted = 0;
  let renamed = 0;
  let skipped = 0;
  let keptForIptc = 0;
  let keptForMetadata = 0;
  let keptForDecodeWarnings = 0;
  const metadataWarnings = [];
  const decodeWarningFiles = [];
  for (const result of results) {
    if (!result) continue;
    sourceBytes += result.sourceBytes;
    outputBytes += result.outputBytes;
    if (result.renamed) renamed += 1;
    else if (result.skipped) {
      skipped += 1;
      if (result.reason && result.reason.includes('IPTC')) keptForIptc += 1;
      if (result.reason && result.reason.includes('would discard')) keptForMetadata += 1;
      if (result.reason && result.reason.includes('image decoder warning')) keptForDecodeWarnings += 1;
    } else if (result.outputBytes < result.sourceBytes) {
      converted += 1;
    }
  }

  for (let index = 0; index < results.length; index += 1) {
    const result = results[index];
    if (result && result.reason && result.reason.includes('would discard')) {
      metadataWarnings.push(files[index]);
    }
    if (result && result.reason && result.reason.includes('image decoder warning')) {
      decodeWarningFiles.push({ file: files[index], reason: result.reason });
    }
  }

  const savedBytes = sourceBytes - outputBytes;
  console.log(
    `${dryRun ? 'Estimated' : 'Saved'} ${(savedBytes / 1024 / 1024).toFixed(1)} MB ` +
    `(${sourceBytes ? (savedBytes / sourceBytes * 100).toFixed(1) : 0}%); ` +
    `${converted} compressed, ${renamed} corrected WebP extensions, ${skipped} kept unchanged ` +
    `(${keptForIptc} retained for IPTC metadata, ${keptForMetadata} retained because other metadata could not be preserved, ` +
    `${keptForDecodeWarnings} retained because of decoder warnings).`
  );
  for (const file of metadataWarnings) {
    console.warn(`Retained unchanged because metadata would be lost: ${file}`);
  }
  for (const { file, reason } of decodeWarningFiles) {
    console.warn(`Retained unchanged (${reason}): ${file}`);
  }

  if (!dryRun) {
    execFileSync(process.execPath, [path.join(__dirname, 'generate.js')], { stdio: 'inherit' });
    execFileSync(process.execPath, [path.join(__dirname, 'generate-sitemap.js')], { stdio: 'inherit' });
  }

  if (errors.length) {
    for (const { file, error } of errors) {
      console.error(`Could not optimize ${file}:`, error);
    }
    throw new Error(`${errors.length} wallpaper image(s) could not be optimized`);
  }
}

if (require.main === module) {
  run().catch(error => {
    console.error('Wallpaper optimization failed:', error);
    process.exitCode = 1;
  });
}

module.exports = { collectImages, optimizeFile };
