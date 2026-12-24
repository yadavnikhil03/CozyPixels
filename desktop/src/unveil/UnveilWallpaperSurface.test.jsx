import React, { createRef } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { UnveilWallpaperSurface } from './UnveilWallpaperSurface.jsx';
import { DEFAULT_UNVEIL_SETTINGS } from './unveilConfig.js';

describe('UnveilWallpaperSurface lifecycle', () => {
  const originalImage = globalThis.Image;

  beforeEach(() => {
    vi.useFakeTimers();
    HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
    HTMLMediaElement.prototype.pause = vi.fn();
    HTMLMediaElement.prototype.load = vi.fn();
  });

  afterEach(() => {
    globalThis.Image = originalImage;
    vi.useRealTimers();
  });

  it('retains the existing wallpaper when a new static image fails to load', async () => {
    globalThis.Image = class MockImage {
      set src(_v) {
        setTimeout(() => this.onerror?.(new Error('404')), 0);
      }
    };

    const ref = createRef();
    const { container } = render(
      <UnveilWallpaperSurface
        ref={ref}
        initialItem={{ kind: 'static', url: 'https://example.com/old.jpg', key: 'init' }}
      />,
    );

    const onError = vi.fn();
    const onComplete = vi.fn();
    let ok;

    await act(async () => {
      const p = ref.current.transitionTo(
        { kind: 'static', url: 'https://example.com/missing.jpg' },
        { ...DEFAULT_UNVEIL_SETTINGS, style: 'glide' },
        { onComplete, onError },
      );
      vi.advanceTimersByTime(10);
      ok = await p;
    });

    expect(ok).toBe(false);
    expect(onComplete).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledOnce();
    expect(container.querySelector('.unveil-layer--base img')?.getAttribute('src')).toBe(
      'https://example.com/old.jpg',
    );
  });

  it('applies immediate swap cleanly when transitions are disabled', async () => {
    globalThis.Image = class MockImage {
      naturalWidth = 1920;
      naturalHeight = 1080;
      set src(_v) {
        setTimeout(() => this.onload?.(), 0);
      }
      decode() {
        return Promise.resolve();
      }
    };

    const ref = createRef();
    const { container } = render(
      <UnveilWallpaperSurface
        ref={ref}
        initialItem={{ kind: 'static', url: 'https://example.com/old.jpg', key: 'init' }}
      />,
    );

    const onComplete = vi.fn();
    await act(async () => {
      const p = ref.current.transitionTo(
        { kind: 'static', url: 'https://example.com/new.jpg' },
        { ...DEFAULT_UNVEIL_SETTINGS, enabled: false },
        { onComplete },
      );
      vi.advanceTimersByTime(10);
      await p;
    });

    expect(onComplete).toHaveBeenCalledOnce();
    expect(container.querySelector('.unveil-layer--base img')?.getAttribute('src')).toBe(
      'https://example.com/new.jpg',
    );
  });

  it('cancels an earlier rapid static transition so the latest selection wins', async () => {
    const callbacks = new Map();
    globalThis.Image = class MockImage {
      naturalWidth = 1920;
      naturalHeight = 1080;
      set src(v) {
        callbacks.set(v, () => this.onload?.());
      }
      decode() {
        return Promise.resolve();
      }
    };

    const ref = createRef();
    const { container } = render(
      <UnveilWallpaperSurface
        ref={ref}
        initialItem={{ kind: 'static', url: 'https://example.com/old.jpg', key: 'init' }}
      />,
    );

    const firstComplete = vi.fn();
    const secondComplete = vi.fn();

    await act(async () => {
      const p1 = ref.current.transitionTo(
        { kind: 'static', url: 'https://example.com/first.jpg' },
        { ...DEFAULT_UNVEIL_SETTINGS, enabled: false },
        { onComplete: firstComplete },
      );
      const p2 = ref.current.transitionTo(
        { kind: 'static', url: 'https://example.com/second.jpg' },
        { ...DEFAULT_UNVEIL_SETTINGS, enabled: false },
        { onComplete: secondComplete },
      );
      callbacks.get('https://example.com/second.jpg')?.();
      callbacks.get('https://example.com/first.jpg')?.();
      await Promise.all([p1, p2]);
    });

    expect(firstComplete).not.toHaveBeenCalled();
    expect(secondComplete).toHaveBeenCalledOnce();
    expect(container.querySelector('.unveil-layer--base img')?.getAttribute('src')).toBe(
      'https://example.com/second.jpg',
    );
  });
});
