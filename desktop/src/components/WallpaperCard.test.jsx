import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { WallpaperCard } from './WallpaperCard.jsx';

vi.mock('../useCachedImage.js', () => ({
  useCachedImage: (url) => url,
}));

beforeEach(() => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
  HTMLMediaElement.prototype.pause = vi.fn();
});

afterEach(() => {
  cleanup();
});

describe('WallpaperCard', () => {
  it('pauses hover video preview when document.hidden becomes true', () => {
    const { container } = render(
      <WallpaperCard
        wallpaper={{ name: 'demo.mp4', path: 'https://example.com/demo.mp4', category: 'Live' }}
        onSetWallpaper={vi.fn()}
        onPreview={vi.fn()}
        onDownload={vi.fn()}
        setting={false}
        isFavorite={false}
        onToggleFavorite={vi.fn()}
      />,
    );
    const card = container.querySelector('.card');
    HTMLMediaElement.prototype.play.mockClear();
    HTMLMediaElement.prototype.pause.mockClear();

    fireEvent.mouseEnter(card);
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();

    HTMLMediaElement.prototype.play.mockClear();
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
  });
});
