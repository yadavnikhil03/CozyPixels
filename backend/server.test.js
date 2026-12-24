const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const app = require('./server');
const allWallpapers = require('./wallpapers.json');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server.closeAllConnections) server.closeAllConnections();
  await new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  });
});

test('returns a paginated catalog for valid page and limit values', async () => {
  const response = await fetch(`${baseUrl}/api/wallpapers?page=1&limit=2`);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.page, 1);
  assert.equal(body.limit, 2);
  assert.equal(body.total, allWallpapers.length);
  assert.deepEqual(body.wallpapers, allWallpapers.slice(0, 2));
});

test('rejects incomplete or malformed pagination instead of ignoring it', async () => {
  for (const query of ['page=1', 'limit=2', 'page=1junk&limit=2', 'page=1.5&limit=2', 'page=1&limit=101']) {
    const response = await fetch(`${baseUrl}/api/wallpapers?${query}`);
    assert.equal(response.status, 400, query);
  }
});

test('treats search text literally and preserves punctuation', async () => {
  const expected = allWallpapers.filter(w =>
    w.name.toLowerCase().includes('&') || w.category.toLowerCase().includes('&')
  );
  const response = await fetch(`${baseUrl}/api/wallpapers?search=%26`);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), expected);
});

test('validates the dedicated search endpoint and retains punctuation', async () => {
  const expected = allWallpapers.filter(w =>
    w.name.toLowerCase().includes('&') || w.category.toLowerCase().includes('&')
  );
  const response = await fetch(`${baseUrl}/api/wallpapers/search?q=%26`);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), expected);
  assert.equal((await fetch(`${baseUrl}/api/wallpapers/search?q=${'x'.repeat(101)}`)).status, 400);
  assert.equal((await fetch(`${baseUrl}/api/wallpapers/search?q=one&q=two`)).status, 400);
});

test('rejects repeated search parameters with an explicit client error', async () => {
  const response = await fetch(`${baseUrl}/api/wallpapers?search=one&search=two`);
  assert.equal(response.status, 400);
});

test('allows the configured website and local Astro origins', async () => {
  for (const origin of ['https://cozy-pixels.vercel.app', 'http://localhost:4321']) {
    const response = await fetch(`${baseUrl}/api/categories`, { headers: { Origin: origin } });
    assert.equal(response.headers.get('access-control-allow-origin'), origin);
  }
});
