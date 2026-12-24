import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act, cleanup } from '@testing-library/react';
import { VideoBackgroundPlayer } from './VideoBackgroundPlayer.jsx';

const invokeMock = vi.fn();
const listenMock = vi.fn();
const listeners = new Map();

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args) => invokeMock(...args),
}));

vi.mock('@tauri-apps/api/event', () => ({
  listen: (...args) => listenMock(...args),
}));

beforeEach(() => {
  vi.useFakeTimers();
  invokeMock.mockReset();
  listenMock.mockReset();
  listeners.clear();
  window.__TAURI_INTERNALS__ = { metadata: { currentWindow: { label: 'video_bg' } } };

  invokeMock.mockImplementation((cmd) => {
    if (cmd === 'get_power_state') {
      return Promise.resolve({ effective_paused: false, effective_target_fps: 30, pause_reason: '' });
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

  HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
  HTMLMediaElement.prototype.pause = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  delete window.__TAURI_INTERNALS__;
});

describe('VideoBackgroundPlayer', () => {
  it('suppresses periodic 3s metrics IPC when diagnostics streaming is disabled', async () => {
    render(<VideoBackgroundPlayer initialUrl="https://example.com/loop.mp4" />);
    await act(async () => { await Promise.resolve(); });

    const initialReports = invokeMock.mock.calls.filter(([c]) => c === 'report_video_metrics').length;
    expect(initialReports).toBe(1);

    // 12s elapsed while diagnostics closed -> zero extra periodic IPC calls
    await act(async () => { vi.advanceTimersByTime(12000); });
    const afterIdle = invokeMock.mock.calls.filter(([c]) => c === 'report_video_metrics').length;
    expect(afterIdle).toBe(initialReports);

    // Enabling diagnostics streaming triggers immediate report + periodic 3s ticks
    const streamCbs = listeners.get('diagnostics-streaming-changed') || [];
    expect(streamCbs.length).toBe(1);
    act(() => { streamCbs[0]({ payload: true }); });
    const afterEnable = invokeMock.mock.calls.filter(([c]) => c === 'report_video_metrics').length;
    expect(afterEnable).toBe(afterIdle + 1);

    await act(async () => { vi.advanceTimersByTime(3000); });
    expect(invokeMock.mock.calls.filter(([c]) => c === 'report_video_metrics').length).toBe(afterEnable + 1);

    // Disabling diagnostics streaming stops periodic pushes again.
    // (Emit 'timeupdate' only? No, advance 12s after simulating a fresh playing event.)
    act(() => { streamCbs[0]({ payload: false }); });
    const afterDisable = invokeMock.mock.calls.filter(([c]) => c === 'report_video_metrics').length;
    await act(async () => { vi.advanceTimersByTime(9000); });
    const afterNineSec = invokeMock.mock.calls.filter(([c]) => c === 'report_video_metrics');
    // At most 1 state-transition report (if STALL_TIMEOUT_MS elapsed), never 3 periodic ticks.
    expect(afterNineSec.length - afterDisable).toBeLessThanOrEqual(1);
    if (afterNineSec.length > afterDisable) {
      const lastPayload = afterNineSec[afterNineSec.length - 1][1].metrics;
      expect(lastPayload.video_error).toContain('Playback stalled');
    }
  });

  it('respects intentional WallpaperPowerManager pause without watchdog auto-resume', async () => {
    const { container } = render(<VideoBackgroundPlayer initialUrl="https://example.com/loop.mp4" />);
    const video = container.querySelector('video');
    Object.defineProperty(video, 'readyState', { configurable: true, get: () => 4 });
    Object.defineProperty(video, 'paused', { configurable: true, get: () => true });

    await act(async () => { await Promise.resolve(); });
    HTMLMediaElement.prototype.play.mockClear();
    HTMLMediaElement.prototype.pause.mockClear();

    const powerCbs = listeners.get('wallpaper-power-state') || [];
    expect(powerCbs.length).toBe(1);

    // Pause due to fullscreen app
    act(() => {
      powerCbs[0]({ payload: { effective_paused: true, effective_target_fps: 0, pause_reason: 'fullscreen_app' } });
    });
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalledTimes(1);

    // Watchdog runs for 15s -> must NOT fight the power pause
    await act(async () => { vi.advanceTimersByTime(15000); });
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();

    // Resuming from power pause calls play()
    act(() => {
      powerCbs[0]({ payload: { effective_paused: false, effective_target_fps: 30, pause_reason: '' } });
    });
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
  });

  it('cleans up all event listeners on unmount', async () => {
    const { unmount } = render(<VideoBackgroundPlayer initialUrl="https://example.com/loop.mp4" />);
    await act(async () => { await Promise.resolve(); });

    expect((listeners.get('wallpaper-power-state') || []).length).toBe(1);
    expect((listeners.get('diagnostics-streaming-changed') || []).length).toBe(1);
    expect((listeners.get('request-video-metrics') || []).length).toBe(1);
    expect((listeners.get('wallpaper-resume') || []).length).toBe(1);

    unmount();
    expect((listeners.get('wallpaper-power-state') || []).length).toBe(0);
    expect((listeners.get('diagnostics-streaming-changed') || []).length).toBe(0);
    expect((listeners.get('request-video-metrics') || []).length).toBe(0);
    expect((listeners.get('wallpaper-resume') || []).length).toBe(0);
  });
});
