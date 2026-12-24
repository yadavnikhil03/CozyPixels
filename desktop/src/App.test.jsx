import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import App from './App.jsx';

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
  convertFileSrc: (path) => `http://asset.localhost/${encodeURIComponent(path)}`,
}));
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => () => {}) }));
vi.mock('@tauri-apps/api/app', () => ({ getVersion: async () => '1.0.0' }));
vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: () => ({ setTheme: async () => {} }) }));
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn(), save: vi.fn() }));
vi.mock('@tauri-apps/plugin-autostart', () => ({ enable: vi.fn(), disable: vi.fn(), isEnabled: async () => false }));
vi.mock('@tauri-apps/plugin-updater', () => ({ check: async () => null }));

const CATALOG = [
  { name: 'quiet-lake.webp', path: '/Nature/quiet-lake.webp', category: 'Nature' },
  { name: 'trees.gif', path: '/Animated/trees.gif', category: 'Animated' },
];
const CDN = 'https://cdn.jsdelivr.net/gh/yadavnikhil03/CozyPixels@main/frontend/public';
const calls = (command) => invoke.mock.calls.filter(([c]) => c === command).map(([, args]) => args);

beforeEach(() => {
  localStorage.clear();
  window.__TAURI_INTERNALS__ = {};
  invoke.mockReset().mockImplementation(async (command) =>
    command === 'scan_local_directory' ? ['C:\\walls\\loop.mp4'] : null,
  );
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => CATALOG })));
});
afterEach(cleanup);

describe('App', () => {
  it('lists the catalog and filters it by search', async () => {
    render(<App />);
    expect(await screen.findByLabelText('Preview Quiet Lake')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search wallpapers'), { target: { value: 'trees' } });
    await waitFor(() => expect(screen.queryByLabelText('Preview Quiet Lake')).toBeNull());
    expect(screen.getByLabelText('Preview Trees')).toBeInTheDocument();
  });

  it('applies still and animated wallpapers through the same command', async () => {
    render(<App />);
    fireEvent.click(await screen.findByLabelText('Set Trees as wallpaper'));
    await screen.findByText('Wallpaper set');
    expect(calls('set_wallpaper')).toEqual([{ source: `${CDN}/Animated/trees.gif` }]);
  });

  it('deletes local files with the folders they may be deleted from', async () => {
    open.mockResolvedValue('C:\\walls');
    render(<App />);
    fireEvent.click(await screen.findByText('Add folder'));
    fireEvent.click(await screen.findByLabelText('Delete Loop'));
    fireEvent.click(within(await screen.findByRole('dialog')).getByText('Delete'));
    await waitFor(() =>
      expect(calls('delete_local_wallpaper')).toEqual([{ path: 'C:/walls/loop.mp4', allowedFolders: ['C:\\walls'] }]),
    );
    await waitFor(() => expect(screen.queryByLabelText('Delete Loop')).toBeNull());
  });

  it('offers a retry when the catalog cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fetch.mockRejectedValueOnce(new Error('offline'));
    render(<App />);
    fireEvent.click(await screen.findByText('Try again'));
    expect(await screen.findByLabelText('Preview Quiet Lake')).toBeInTheDocument();
  });

  it.each(['Doomsday', 'Spider-Man', 'Iron Man'])('plays the %s scene, changes theme while covered and clears it', async (name) => {
    const { container } = render(<App />);
    await screen.findByLabelText('Preview Quiet Lake');
    const before = document.documentElement.dataset.theme;
    fireEvent.click(screen.getByText('Settings'));
    fireEvent.click(await screen.findByRole('radio', { name }));
    expect(container.querySelector('.scene')).not.toBeNull();
    expect(document.documentElement.dataset.theme).toBe(before);
    const id = name.replace(/[- ]/, '').toLowerCase();
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe(id), { timeout: 4000 });
    await waitFor(() => expect(container.querySelector('.scene')).toBeNull(), { timeout: 4000 });
    expect(localStorage.getItem('cozy_theme')).toContain(id);
  }, 10_000);

  it('changes theme at once when animations are off', async () => {
    localStorage.setItem('cozy_animations', 'false');
    const { container } = render(<App />);
    await screen.findByLabelText('Preview Quiet Lake');
    fireEvent.click(screen.getByText('Settings'));
    fireEvent.click(await screen.findByRole('radio', { name: 'Doomsday' }));
    expect(document.documentElement.dataset.theme).toBe('doomsday');
    expect(container.querySelector('.scene')).toBeNull();
  });

  it('does not download the whole library unless asked to', async () => {
    render(<App />);
    await screen.findByLabelText('Preview Quiet Lake');
    expect(calls('start_library_sync')).toEqual([]);
  });

  it('finds a community wallpaper by author, runs it sandboxed and customizes it', async () => {
    invoke.mockImplementation(async (command) => (command === 'prepare_lively' ? 'http://lively.localhost/snow/index.html' : null));
    render(<App />);
    fireEvent.change(await screen.findByLabelText('Search wallpapers'), { target: { value: 'rocksdanister' } });
    fireEvent.click(await screen.findByLabelText('Preview Snow'));
    const frame = await screen.findByTitle('Community wallpaper');
    // `allow-same-origin` here would let community pages reach the app.
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts');
    expect(screen.getByText('by Rocksdanister, CC BY-NC-SA 3.0')).toBeInTheDocument();

    const send = vi.spyOn(frame.contentWindow, 'postMessage');
    fireEvent.load(frame);
    expect(send).toHaveBeenCalledWith({ type: 'settings', value: expect.objectContaining({ speed: 0.6 }) }, '*');
    fireEvent.click(screen.getByText('Customize'));
    fireEvent.change(screen.getByLabelText('Speed'), { target: { value: '2' } });
    expect(send).toHaveBeenLastCalledWith({ type: 'settings', value: { speed: 2 } }, '*');
    expect(JSON.parse(localStorage.getItem('cozy_lively_settings'))).toEqual({ 'lively:rocksdanister-snow': { speed: 2 } });

    fireEvent.click(screen.getByText('Set as wallpaper'));
    await waitFor(() => expect(calls('set_wallpaper')).toEqual([{ source: 'lively:rocksdanister-snow' }]));
  });

  it('shows small copies in the gallery', async () => {
    invoke.mockImplementation(async (command) => (command === 'thumbnail' ? 'C:\\cache\\small.webp' : null));
    render(<App />);
    const card = await screen.findByLabelText('Preview Quiet Lake');
    await waitFor(() => expect(card.closest('.card').querySelector('img').src).toContain('small.webp'));
    expect(calls('thumbnail')).toContainEqual({
      source: `${CDN}/Nature/quiet-lake.webp`,
      readyMade: 'https://cdn.jsdelivr.net/gh/yadavnikhil03/CozyPixels@main/thumbs/Nature/quiet-lake.webp.webp',
    });
  });
});
