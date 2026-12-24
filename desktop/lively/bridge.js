/*
 * Runs before a community wallpaper's own scripts, inside its sandboxed frame.
 * Provides what Lively Wallpaper offers to web wallpapers, driven by messages from the app.
 */
(() => {
  // WebView2 gives every frame a channel to the app. Nothing listens to frames, but close it anyway.
  if (window.chrome) Object.defineProperty(window, 'chrome', { value: undefined });

  // A sandboxed frame has no storage, and many pages expect it to exist.
  for (const name of ['localStorage', 'sessionStorage']) {
    try {
      window[name].getItem('');
    } catch {
      const data = new Map();
      const storage = {
        getItem: (key) => data.get(String(key)) ?? null,
        setItem: (key, value) => void data.set(String(key), String(value)),
        removeItem: (key) => void data.delete(String(key)),
        clear: () => data.clear(),
        key: (i) => [...data.keys()][i] ?? null,
        get length() {
          return data.size;
        },
      };
      Object.defineProperty(window, name, { value: storage });
    }
  }

  // Wallpapers stay silent.
  const { play } = HTMLMediaElement.prototype;
  HTMLMediaElement.prototype.play = function mutedPlay() {
    this.muted = true;
    return play.call(this);
  };

  const call = (name, ...args) => {
    try {
      if (typeof window[name] === 'function') window[name](...args);
    } catch (err) {
      console.error(err);
    }
  };
  const move = ({ x, y }) => {
    const at = { clientX: x * innerWidth, clientY: y * innerHeight, bubbles: true, cancelable: true, view: window };
    const target = document.elementFromPoint(at.clientX, at.clientY) ?? document.documentElement;
    target.dispatchEvent(new PointerEvent('pointermove', { ...at, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
    target.dispatchEvent(new MouseEvent('mousemove', at));
  };

  addEventListener('message', (event) => {
    if (event.source !== parent) return;
    const { type, value } = event.data ?? {};
    if (type === 'settings') for (const [name, setting] of Object.entries(value)) call('livelyPropertyListener', name, setting);
    if (type === 'paused') call('livelyWallpaperPlaybackChanged', JSON.stringify({ IsPaused: value }));
    if (type === 'cursor') move(value);
  });
})();
