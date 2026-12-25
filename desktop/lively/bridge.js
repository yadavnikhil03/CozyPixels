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
      return true;
    } catch (err) {
      console.error(err);
      return false;
    }
  };
  // The song is told once per change, and some pages aren't ready for it right after loading.
  let song;
  const tell = (track, tries = 8) => {
    song = track;
    if (!call('livelyCurrentTrack', JSON.stringify(track)) && tries) setTimeout(() => song === track && tell(track, tries - 1), 1000);
  };
  // The desktop icons sit on top and get the real mouse, so the app says what it does.
  const mouse = ({ x, y }, pointerType, mouseType, extra) => {
    const at = { clientX: x * innerWidth, clientY: y * innerHeight, bubbles: true, cancelable: true, view: window, ...extra };
    const target = document.elementFromPoint(at.clientX, at.clientY) ?? document.documentElement;
    if (pointerType) target.dispatchEvent(new PointerEvent(pointerType, { ...at, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
    target.dispatchEvent(new MouseEvent(mouseType, at));
  };
  let held = 0;
  const press = ({ button, down, ...at }) => {
    const bit = button === 2 ? 2 : 1;
    held = down ? held | bit : held & ~bit;
    const extra = { button, buttons: held };
    mouse(at, down ? 'pointerdown' : 'pointerup', down ? 'mousedown' : 'mouseup', extra);
    if (!down) mouse(at, null, button === 2 ? 'contextmenu' : 'click', extra);
  };

  // Which of Lively's functions this page has. The app only measures what is asked for.
  const LISTENERS = { audio: 'livelyAudioListener', track: 'livelyCurrentTrack', system: 'livelySystemInformation' };
  let asked = '';
  const ask = () => {
    const wants = Object.keys(LISTENERS).filter((feed) => typeof window[LISTENERS[feed]] === 'function');
    if (wants.join() === asked) return;
    asked = wants.join();
    parent.postMessage({ type: 'wants', value: wants }, '*');
  };
  // Some pages only add them once their models or fonts have loaded.
  addEventListener('load', () => [0, 1000, 4000, 12000].forEach((ms) => setTimeout(ask, ms)));

  addEventListener('message', (event) => {
    if (event.source !== parent) return;
    const { type, value } = event.data ?? {};
    if (type === 'settings') for (const [name, setting] of Object.entries(value)) call('livelyPropertyListener', name, setting);
    if (type === 'paused') call('livelyWallpaperPlaybackChanged', JSON.stringify({ IsPaused: value }));
    if (type === 'cursor') mouse(value, 'pointermove', 'mousemove', { buttons: held });
    if (type === 'press') press(value);
    if (type === 'audio') call(LISTENERS.audio, value);
    // Lively sends the song and system data as text.
    if (type === 'track') tell(value);
    if (type === 'system') call(LISTENERS.system, JSON.stringify(value));
  });
})();
