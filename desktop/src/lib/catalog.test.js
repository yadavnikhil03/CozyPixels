import { describe, expect, it } from 'vitest';
import { isLive, pickOfTheDay, sourceOf, titleOf, wallpapersInView } from './catalog.js';

const w = (name, category = 'Nature', extra = {}) => ({ name, category, path: `/${category}/${name}`, ...extra });

describe('titleOf', () => {
  it.each([
    ['quiet-lake.webp', 'Quiet Lake'],
    ['ign_materialMountains-1.png', 'Material Mountains 1'],
    ['0163.webp', 'Nature 0163'],
    ['2695f59d40110de50167c679ee97f072.webp', 'Nature F072'],
    ['aerith-gainsborough-1920x1080.webp', 'Aerith Gainsborough'],
    ["don't-panic.png", "Don't Panic"],
  ])('%s becomes %s', (name, title) => {
    expect(titleOf(w(name))).toBe(title);
  });
});

describe('wallpapersInView', () => {
  const original = w('a.webp', 'Abstract');
  const copy = w('a.webp', 'Misc', { duplicateOf: original.path });
  const library = { catalog: [original, copy], local: [], favorites: new Set([copy.path]) };

  it('shows identical images once overall but still in each collection', () => {
    expect(wallpapersInView('all', library)).toEqual([original]);
    expect(wallpapersInView('category:Misc', library)).toEqual([copy]);
    expect(wallpapersInView('favorites', library)).toEqual([copy]);
  });
});

it('sends real paths for local files and URLs for the catalog', () => {
  expect(sourceOf({ ...w('a.gif'), realPath: 'C:/a.gif' })).toBe('C:/a.gif');
  expect(sourceOf(w('a.gif'))).toMatch(/^https:.*\/Nature\/a\.gif$/);
  expect(isLive(w('a.GIF'))).toBe(true);
});

it('keeps the pick stable for a day and skips live wallpapers and unreadable names', () => {
  const catalog = [w('lake.webp'), w('river.gif'), w('0163.webp')];
  const morning = pickOfTheDay(catalog, new Date(2026, 0, 5, 8));
  expect(pickOfTheDay(catalog, new Date(2026, 0, 5, 23))).toBe(morning);
  for (let day = 1; day <= 10; day++) {
    expect(pickOfTheDay(catalog, new Date(2026, 0, day)).name).toBe('lake.webp');
  }
  expect(pickOfTheDay([])).toBeNull();
});
