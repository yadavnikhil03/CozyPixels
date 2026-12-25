// Shows the wallpaper: a live scene, one of your own files, a link, or a picture.
const Wallpaper = (() => {
  const backdrop = document.getElementById('backdrop');
  const isScene = (entry) => entry?.source === 'scene' && SCENES.some((s) => s.id === entry.id);
  let frame = null; // of a live scene
  let wants = [];
  let shown = null;
  let turn = 0;

  const post = (type, value) => frame?.contentWindow?.postMessage({ type, value }, '*');

  /** Puts an element behind the page and takes the last one away once this one can be seen. */
  function place(element, ready, release) {
    const mine = ++turn;
    element.release = release;
    backdrop.append(element);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => done(new Error('It took too long to load')), 15_000);
      const done = (err) => {
        clearTimeout(timer);
        if (err || mine !== turn) {
          element.remove();
          release?.();
          return err ? reject(err) : resolve();
        }
        element.classList.add('ready');
        for (const old of [...backdrop.children]) {
          if (old === element) continue;
          setTimeout(() => {
            old.remove();
            old.release?.();
          }, 650);
        }
        resolve();
      };
      element.addEventListener(ready, () => done(), { once: true });
      element.addEventListener('error', () => done(new Error('It could not be loaded')), { once: true });
    });
  }

  async function settingsOf(id) {
    const { sceneSettings = {} } = await chrome.storage.local.get('sceneSettings');
    // Scenes that know the time of day keep yours, until you say otherwise.
    const defaults = SCENES.find((s) => s.id === id).settings.map(({ name, value }) => [name, name === 'realTime' ? true : value]);
    return { ...Object.fromEntries(defaults), ...sceneSettings[id] };
  }

  async function showScene({ id }) {
    const element = document.createElement('iframe');
    element.src = `live/${id}.html`;
    element.tabIndex = -1;
    element.title = 'Live scene';
    const settings = await settingsOf(id);
    wants = [];
    await place(element, 'load');
    if (!element.isConnected) return;
    frame = element;
    post('settings', settings);
    post('paused', document.hidden);
  }

  async function showFile(entry) {
    const record = entry.source === 'local' ? await CozyDB.get(entry.id) : entry;
    if (!record) throw new Error('This file is no longer here');
    const own = record.blob ? URL.createObjectURL(record.blob) : null;
    const release = own ? () => URL.revokeObjectURL(own) : undefined;
    const element = document.createElement(record.kind === 'video' ? 'video' : record.kind === 'web' ? 'iframe' : 'img');
    if (record.kind === 'video') Object.assign(element, { muted: true, loop: true, autoplay: true, playsInline: true });
    if (record.kind === 'web') {
      element.setAttribute('sandbox', 'allow-scripts');
      element.referrerPolicy = 'no-referrer';
      element.tabIndex = -1;
      element.title = 'Web page';
    }
    element.src = own ?? record.url;
    if (element.src && element.tagName !== 'VIDEO') element.alt = '';
    await place(element, record.kind === 'video' ? 'loadeddata' : 'load', release);
  }

  async function showPicture({ currentWallpaper }) {
    const record = await CozyDB.get('current-picture');
    if (!record && !currentWallpaper) return showScene({ id: 'cozy-pixel-town' });
    return showFile(record ? { kind: 'picture', blob: record.blob } : { kind: 'picture', url: currentWallpaper });
  }

  /** Shows what the settings say, unless it is on screen already. */
  async function refresh() {
    const state = await chrome.storage.local.get(['toggleLiveWallpaper', 'activeLiveWallpaper', 'currentWallpaper', 'pictureAt']);
    const live = state.toggleLiveWallpaper && state.activeLiveWallpaper;
    const key = JSON.stringify(live ? [live.source, live.id, live.url] : [state.currentWallpaper, state.pictureAt]);
    if (key === shown) return;
    shown = key;
    if (!isScene(live)) frame = null;
    try {
      await (isScene(live) ? showScene(live) : live && live.source !== 'scene' ? showFile(live) : showPicture(state));
    } catch (err) {
      console.error('Could not show the wallpaper:', err);
      shown = null;
      if (live) await chrome.storage.local.set({ toggleLiveWallpaper: false });
      else await showScene({ id: 'cozy-pixel-town' });
      throw err;
    }
  }

  addEventListener('message', (e) => {
    if (frame && e.source === frame.contentWindow && e.data?.type === 'wants') wants = e.data.value;
  });
  // The page lies on top, so tell the scene where the mouse is.
  let at = null;
  addEventListener('pointermove', (e) => {
    if (frame && !at) requestAnimationFrame(() => { post('cursor', at); at = null; });
    at = { x: e.clientX / innerWidth, y: e.clientY / innerHeight };
  });
  const onPage = (target) => target === document.body || target === document.documentElement;
  addEventListener('pointerdown', (e) => {
    if (!onPage(e.target)) return;
    const press = (event, down) => post('press', { x: event.clientX / innerWidth, y: event.clientY / innerHeight, button: event.button, down });
    press(e, true);
    addEventListener('pointerup', (up) => press(up, false), { once: true });
  });
  setInterval(() => {
    const levels = wants.includes('audio') && !document.hidden ? soundLevels() : null;
    if (levels) post('audio', levels);
  }, 33);
  document.addEventListener('visibilitychange', () => {
    post('paused', document.hidden);
    const video = backdrop.querySelector('video');
    if (video) document.hidden ? video.pause() : video.play().catch(() => {});
  });

  return { refresh, settingsOf, post, isScene, onPage };
})();
