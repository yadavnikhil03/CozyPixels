const fs = require('fs');
const path = require('path');

const BASE_URL = 'https://cozy-pixels.vercel.app';
const CDN_URL = 'https://cdn.jsdelivr.net/gh/yadavnikhil03/CozyPixels@main/frontend/public';
const PAGES = ['/', '/about', '/faq', '/contact', '/privacy', '/terms'];
const MAX_IMAGES_PER_PAGE = 1000; // Limit set by the image sitemap format.

const escapeXml = (text) =>
  text.replace(/[&<>'"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&apos;', '"': '&quot;' })[c]);

function buildSitemap(wallpapers) {
  // Every wallpaper lives in the gallery on the homepage.
  const images = wallpapers
    .filter((w) => !w.duplicateOf && !/\.(mp4|webm)$/i.test(w.path))
    .slice(0, MAX_IMAGES_PER_PAGE)
    .map((w) => `    <image:image><image:loc>${escapeXml(CDN_URL + w.path)}</image:loc></image:image>\n`)
    .join('');
  const urls = PAGES.map(
    (page) => `  <url>\n    <loc>${BASE_URL}${page}</loc>\n${page === '/' ? images : ''}  </url>\n`,
  ).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls}</urlset>
`;
}

if (require.main === module) {
  const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, 'wallpapers.json'), 'utf8'));
  fs.writeFileSync(path.join(__dirname, '..', 'frontend', 'public', 'sitemap.xml'), buildSitemap(catalog));
  console.log('Wrote sitemap.xml');
}

module.exports = { buildSitemap };
