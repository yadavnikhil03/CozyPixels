/** Renders the helmets used by the desktop themes: `npm run art`. */
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { doom } from './doom.mjs';
import { ironman } from './ironman.mjs';

const folder = process.argv[2] ?? fileURLToPath(new URL('../../desktop/src/assets', import.meta.url));
await Promise.all([ironman(folder), doom(folder)]);

// Small versions for the sidebar logo.
const helmet = await sharp(`${folder}/iron-shell.webp`).composite([{ input: `${folder}/iron-face.webp` }]).png().toBuffer();
await sharp(helmet).resize({ height: 144 }).sharpen().webp({ quality: 90 }).toFile(`${folder}/iron-mark.webp`);
const scale = 1.1;
const mask = await sharp(`${folder}/doom-mask.webp`).resize(Math.round(252 * scale)).png().toBuffer();
const hooded = await sharp(`${folder}/doom-cloak.webp`)
  .composite([{ input: mask, left: Math.round((700 - 126) * scale), top: Math.round((264 - 170) * scale) }])
  .png()
  .toBuffer();
await sharp(hooded)
  .extract({ left: Math.round(480 * scale), top: 0, width: Math.round(440 * scale), height: Math.round(500 * scale) })
  .resize({ height: 144 })
  .sharpen()
  .webp({ quality: 90 })
  .toFile(`${folder}/doom-mark.webp`);
