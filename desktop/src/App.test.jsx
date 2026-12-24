import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import App from './App';

const invokeMock = vi.fn();
const listenMock = vi.fn();
const listeners = new Map();

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args) => invokeMock(...args),
  convertFileSrc: vi.fn((url) => url),
}));

vi.mock('@tauri-apps/api/event', () => ({
  listen: (...args) => listenMock(...args),
}));

vi.mock('@tauri-apps/api/app', () => ({
  getVersion: vi.fn(() => Promise.resolve('1.7.6')),
}));

function setTauriInternals(label = 'main') {
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label } },
  };
}

function setMatchMedia(prefersReduced = false, prefersDark = true) {
  window.matchMedia = vi.fn((query) => ({
    matches: query.includes('prefers-reduced-motion')
      ? prefersReduced
      : query.includes('prefers-color-scheme: dark')
        ? prefersDark
        : false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

beforeEach(() => {
  vi.useFakeTimers();
  invokeMock.mockReset();
  listenMock.mockReset();
  listeners.clear();
  localStorage.clear();
  document.documentElement.classList.remove('app-hidden');
  document.documentElement.removeAttribute('data-theme');
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });

  setTauriInternals('main');
  setMatchMedia(false, true);

  invokeMock.mockImplementation((cmd) => {
    if (cmd === 'get_wallpaper_diagnostics') {
      return Promise.resolve({
        geometry_status: 'PASS',
        rendering_status: 'PASS',
        continuous_playback_status: 'PASS',
        formatted_report: 'OK',
        issues: [],
      });
    }
    return Promise.resolve(null);
  });

  listenMock.mockImplementation((event, cb) => {
    const arr = listeners.get(event) || [];
    arr.push(cb);
    listeners.set(event, arr);
    return Promise.resolve(() => {
      const current = listeners.get(event) || [];
      listeners.set(event, current.filter((fn) => fn !== cb));
    });
  });

  global.fetch = vi.fn(() =>
    Promise.resolve({ ok: true, json: () => Promise.resolve([]) }),
  );
  global.IntersectionObserver = class {
    observe() {}
    disconnect() {}
  };
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  delete window.__TAURI_INTERNALS__;
});

describe('App Component', () => {
  it('renders the main shell without crashing', async () => {
    render(<App />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByLabelText('Search wallpapers')).toBeInTheDocument();
    expect(screen.getByText('All Wallpapers')).toBeInTheDocument();
  });

  it('shows the splash screen while the catalog is loading', () => {
    render(<App />);
    expect(screen.getAllByText('CozyPixels').length).toBeGreaterThan(0);
  });

  it('toggles app-hidden class on visibilitychange and main-window-visibility events', async () => {
    render(<App />);
    await act(async () => { await Promise.resolve(); });
    expect(document.documentElement.classList.contains('app-hidden')).toBe(false);

    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(document.documentElement.classList.contains('app-hidden')).toBe(true);

    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(document.documentElement.classList.contains('app-hidden')).toBe(false);

    const visCbs = listeners.get('main-window-visibility') || [];
    expect(visCbs.length).toBe(1);
    act(() => { visCbs[0]({ payload: 'hidden' }); });
    expect(document.documentElement.classList.contains('app-hidden')).toBe(true);
    act(() => { visCbs[0]({ payload: 'visible' }); });
    expect(document.documentElement.classList.contains('app-hidden')).toBe(false);
  });

  it('subscribes to tray listeners only once even when search changes', async () => {
    render(<App />);
    await act(async () => { await Promise.resolve(); });

    const nextCountBefore = listenMock.mock.calls.filter(([e]) => e === 'tray-next-wallpaper').length;
    const toggleCountBefore = listenMock.mock.calls.filter(([e]) => e === 'tray-toggle-rotate').length;
    expect(nextCountBefore).toBe(1);
    expect(toggleCountBefore).toBe(1);

    const search = screen.getByLabelText('Search wallpapers');
    fireEvent.change(search, { target: { value: 'nord' } });
    fireEvent.change(search, { target: { value: 'catppuccin' } });
    await act(async () => { await Promise.resolve(); });

    expect(listenMock.mock.calls.filter(([e]) => e === 'tray-next-wallpaper').length).toBe(1);
    expect(listenMock.mock.calls.filter(([e]) => e === 'tray-toggle-rotate').length).toBe(1);
  });

  it('persists theme immediately, switches crisply without lag, and never interrupts video wallpaper', async () => {
    render(<App />);
    await act(async () => { await Promise.resolve(); });

    const venomBtn = screen.getByRole('button', { name: 'Venom' });
    const lightBtn = screen.getByRole('button', { name: 'Light' });
    const darkBtn = screen.getByRole('button', { name: 'Dark' });

    fireEvent.click(venomBtn);
    expect(localStorage.getItem('cozy_theme')).toBe('venom');
    expect(document.documentElement.getAttribute('data-theme')).toBe('venom');

    fireEvent.click(lightBtn);
    expect(localStorage.getItem('cozy_theme')).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');

    fireEvent.click(darkBtn);
    expect(localStorage.getItem('cozy_theme')).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    // Theme transitions must never call set_video_wallpaper
    expect(invokeMock).not.toHaveBeenCalledWith('set_video_wallpaper', expect.anything());
  });

  it('applies theme immediately without overlay under prefers-reduced-motion', async () => {
    setMatchMedia(true, false);
    render(<App />);
    await act(async () => { await Promise.resolve(); });

    fireEvent.click(screen.getByRole('button', { name: 'Venom' }));
    expect(localStorage.getItem('cozy_theme')).toBe('venom');
    expect(document.documentElement.getAttribute('data-theme')).toBe('venom');
  });

  it('performs sequential non-overlapping fallback polling and stops on resolve', async () => {
    setTauriInternals('video_bg');
    let calls = 0;
    let resolveFirst;
    invokeMock.mockImplementation((cmd) => {
      if (cmd === 'get_video_wallpaper_url') {
        calls += 1;
        if (calls === 1) {
          return new Promise((r) => { resolveFirst = r; });
        }
        return Promise.resolve('https://example.com/live.mp4');
      }
      return Promise.resolve(null);
    });

    render(<App />);
    expect(calls).toBe(1);

    // Advancing time while request #1 is pending must NOT launch overlapping requests.
    await act(async () => { vi.advanceTimersByTime(1500); });
    expect(calls).toBe(1);

    // Resolve #1 with null -> triggers exactly one sequential retry after 300ms.
    await act(async () => {
      resolveFirst(null);
      await Promise.resolve();
    });
    expect(calls).toBe(1);

    await act(async () => {
      vi.advanceTimersByTime(300);
      await Promise.resolve();
    });
    expect(calls).toBe(2);

    // After success, no further polls should fire.
    await act(async () => {
      vi.advanceTimersByTime(3000);
      await Promise.resolve();
    });
    expect(calls).toBe(2);
  });

  it('caps fallback polling at MAX_ATTEMPTS (25) and cancels on unmount', async () => {
    setTauriInternals('video_bg');
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    let calls = 0;
    invokeMock.mockImplementation((cmd) => {
      if (cmd === 'get_video_wallpaper_url') {
        calls += 1;
        return Promise.reject(new Error('not ready'));
      }
      return Promise.resolve(null);
    });

    const { unmount } = render(<App />);
    for (let i = 0; i < 30; i += 1) {
      await act(async () => {
        vi.advanceTimersByTime(300);
        await Promise.resolve();
      });
    }
    expect(calls).toBe(25);
    expect(errSpy).toHaveBeenCalled();

    unmount();
    errSpy.mockRestore();
  });

  it('cancels pending fallback poll retries on unmount', async () => {
    setTauriInternals('video_bg');
    let calls = 0;
    invokeMock.mockImplementation((cmd) => {
      if (cmd === 'get_video_wallpaper_url') {
        calls += 1;
        return Promise.resolve(null);
      }
      return Promise.resolve(null);
    });

    const { unmount } = render(<App />);
    await act(async () => { await Promise.resolve(); });
    expect(calls).toBe(1);

    unmount();
    await act(async () => {
      vi.advanceTimersByTime(5000);
      await Promise.resolve();
    });
    expect(calls).toBe(1);
  });
});
