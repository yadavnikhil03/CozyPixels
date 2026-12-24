import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import { open, save } from '@tauri-apps/plugin-dialog';
import { openUrl } from '@tauri-apps/plugin-opener';
import { LuFileArchive, LuFolderInput, LuMousePointerClick, LuSearch, LuX } from 'react-icons/lu';
import './styles/app.css';
import './styles/scenes.css';
import './styles/doomsday.css';
import './styles/spiderman.css';
import './styles/ironman.css';
import { PixelLoader } from './components/Brand.jsx';
import { ConfirmDialog, UpdateDialog } from './components/Dialog.jsx';
import { Hero } from './components/Hero.jsx';
import { Preview } from './components/Preview.jsx';
import { Settings } from './components/Settings.jsx';
import { Sidebar } from './components/Sidebar.jsx';
import { Splash } from './components/Splash.jsx';
import { Toast } from './components/Toast.jsx';
import { WallpaperCard } from './components/WallpaperCard.jsx';
import { useAnimations } from './hooks/useAnimations.js';
import { useAutoRotate } from './hooks/useAutoRotate.js';
import { useCatalog } from './hooks/useCatalog.js';
import { useImported } from './hooks/useImported.js';
import { useLocalFolders } from './hooks/useLocalFolders.js';
import { useOfflineLibrary } from './hooks/useOfflineLibrary.js';
import { useStoredState } from './hooks/useStoredState.js';
import { useTheme } from './hooks/useTheme.js';
import { useToasts } from './hooks/useToasts.js';
import { useUpdater } from './hooks/useUpdater.js';
import { pickOfTheDay, searchWallpapers, sourceOf, titleOf, viewTitle, wallpapersInView } from './lib/catalog.js';
import { IMPORTED, isImported, kindsIn, LIVELY } from './lib/lively.js';
import { errorText, invoke, isTauri, subscribe } from './lib/tauri.js';
import { ClickEffects } from './scenes/ClickEffects.jsx';
import { hasScene, ThemeScene } from './scenes/ThemeScene.jsx';

const PAGE = 48;
/** Long enough for the sunrise to read as an intro rather than a flicker. */
const SPLASH_MS = 800;

const EMPTY_MESSAGES = {
  favorites: ['No favorites yet', 'Press the heart on any wallpaper to keep it here.'],
  live: ['No live wallpapers yet', 'Add a folder with GIF, MP4 or WebM files to play them on your desktop.'],
  folder: ['This folder has no wallpapers', 'Images, GIFs, MP4 and WebM files show up here.'],
};

function emptyMessage(view, query) {
  if (query.trim()) return [`Nothing matches "${query.trim()}"`, 'Try a different word or another collection.'];
  return EMPTY_MESSAGES[view.split(':')[0]] ?? ['Nothing here yet', 'Pick another collection from the sidebar.'];
}

export default function App() {
  const [toast, notify] = useToasts();
  const [theme, setTheme] = useTheme();
  const [animations, setAnimations] = useAnimations();
  // Plays over the window at startup and while changing theme: { kind, startup } or { kind, next }.
  const [scene, setScene] = useState(() => (hasScene(theme) ? { kind: theme, startup: true } : null));
  const { catalog, status: catalogStatus, retry } = useCatalog();
  const { folders, local, addFolder, removeFolder, deleteFiles } = useLocalFolders(notify);
  const { imported, importZip, importFolder, remove: removeImported } = useImported(notify);
  const [favoriteList, setFavorites] = useStoredState('cozy_favorites', []);
  const [downloadFolder, setDownloadFolder] = useStoredState('cozy_download_path', '');
  const updater = useUpdater();
  const offline = useOfflineLibrary(catalog);

  const [view, setView] = useState('all');
  const [kind, setKind] = useState(null); // narrows the live web wallpapers down
  const [search, setSearch] = useState('');
  const query = useDeferredValue(search);
  const [limit, setLimit] = useState(PAGE);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(null); // { path, target: 'desktop' | 'lock' }
  const [live, setLive] = useState(null);
  const [selection, setSelection] = useState(null); // Set of paths while selecting
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [introDone, setIntroDone] = useState(false);
  const scroller = useRef(null);
  const searchInput = useRef(null);

  const favorites = useMemo(() => new Set(favoriteList), [favoriteList]);
  const lively = useMemo(() => [...imported, ...LIVELY], [imported]);
  const kinds = useMemo(() => kindsIn(lively), [lively]);
  const library = useMemo(() => ({ catalog, local, lively, favorites }), [catalog, local, lively, favorites]);
  const rotate = useAutoRotate(library, notify);

  const categories = useMemo(() => [...new Set(catalog.map((w) => w.category))], [catalog]);
  const views = useMemo(
    () => ['all', 'favorites', 'live', 'lively', ...folders.map((f) => `folder:${f}`), ...categories.map((c) => `category:${c}`)],
    [folders, categories],
  );
  const counts = useMemo(
    () => Object.fromEntries(views.map((v) => [v, wallpapersInView(v, library).length])),
    [views, library],
  );
  const visible = useMemo(() => {
    const list = searchWallpapers(wallpapersInView(view, library), query);
    return view === 'lively' && kind ? list.filter((w) => w.category === kind) : list;
  }, [view, library, query, kind]);
  const pick = useMemo(() => pickOfTheDay(catalog), [catalog]);

  useEffect(() => {
    const timer = setTimeout(() => setIntroDone(true), SPLASH_MS);
    return () => clearTimeout(timer);
  }, []);

  const changeTheme = (next) => {
    if (next === theme || scene) return;
    // The theme with a scene plays it, whether you are entering or leaving it.
    const kind = [next, theme].find(hasScene);
    if (kind && animations) setScene({ kind, next });
    else setTheme(next);
  };

  const openView = useCallback((next) => {
    setView(next);
    setSearch('');
    setKind(null);
    setSelection(null);
    setLimit(PAGE);
    scroller.current?.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      const typing = e.target.closest?.('input, select');
      if ((e.key === '/' && !typing) || (e.key === 'f' && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        searchInput.current?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  // Grow the list as the end of it comes into view.
  const observer = useRef(null);
  const sentinel = useCallback((node) => {
    observer.current?.disconnect();
    if (!node) return;
    observer.current = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && setLimit((n) => n + PAGE),
      { root: scroller.current, rootMargin: '800px' },
    );
    observer.current.observe(node);
  }, []);

  useEffect(() => {
    invoke('live_playing').then((p) => setLive(p?.source ?? null)).catch(() => {});
    return subscribe('live-wallpaper-status', setLive);
  }, []);

  const run = useCallback(
    async (wallpaper, target, command, done) => {
      setBusy({ path: wallpaper.path, target });
      try {
        await invoke(command, { source: sourceOf(wallpaper) });
        notify(done);
      } catch (err) {
        notify(errorText(err), 'error');
      } finally {
        setBusy(null);
      }
    },
    [notify],
  );

  const setWallpaper = useCallback((w) => run(w, 'desktop', 'set_wallpaper', 'Wallpaper set'), [run]);

  const download = useCallback(
    async (wallpaper) => {
      try {
        const dest = downloadFolder
          ? `${downloadFolder}${downloadFolder.includes('\\') ? '\\' : '/'}${wallpaper.name}`
          : await save({
              defaultPath: wallpaper.name,
              filters: [{ name: 'Wallpaper', extensions: [wallpaper.name.split('.').pop()] }],
            });
        if (!dest) return;
        notify('Saving wallpaper', 'busy');
        await invoke('save_wallpaper', { source: sourceOf(wallpaper), dest });
        notify(`Saved ${wallpaper.name}`);
      } catch (err) {
        notify(errorText(err), 'error');
      }
    },
    [downloadFolder, notify],
  );

  const confirmDelete = useCallback(
    (wallpapers) => {
      const many = wallpapers.length > 1;
      setConfirm({
        title: many ? `Delete ${wallpapers.length} wallpapers?` : `Delete ${titleOf(wallpapers[0])}?`,
        message: `This permanently deletes the ${many ? 'files' : 'file'} from your computer.`,
        confirmLabel: 'Delete',
        onConfirm: async () => {
          setConfirm(null);
          try {
            await deleteFiles(wallpapers);
            const gone = new Set(wallpapers.map((w) => w.path));
            setFavorites((all) => all.filter((p) => !gone.has(p)));
            setSelection(null);
            notify(many ? `Deleted ${wallpapers.length} wallpapers` : 'Wallpaper deleted');
          } catch (err) {
            notify(errorText(err), 'error');
          }
        },
      });
    },
    [deleteFiles, notify, setFavorites],
  );

  const confirmRemoval = useCallback(
    (wallpaper) =>
      setConfirm({
        title: `Remove ${titleOf(wallpaper)}?`,
        message: 'This deletes the copy CozyPixels made. The original you imported stays where it is.',
        confirmLabel: 'Remove',
        onConfirm: async () => {
          setConfirm(null);
          try {
            if (live === wallpaper.path) await invoke('stop_live_wallpaper');
            await removeImported(wallpaper);
            setFavorites((all) => all.filter((p) => p !== wallpaper.path));
            setPreview(null);
            setKind(null);
            notify('Wallpaper removed');
          } catch (err) {
            notify(errorText(err), 'error');
          }
        },
      }),
    [live, removeImported, setFavorites, notify],
  );

  const actions = useMemo(
    () => ({
      set: setWallpaper,
      setLockScreen: (w) => run(w, 'lock', 'set_lock_screen', 'Lock screen set'),
      preview: setPreview,
      download,
      openSource: (w) => openUrl(w.source).catch((err) => notify(errorText(err), 'error')),
      remove: (w) => (isImported(w) ? confirmRemoval(w) : confirmDelete([w])),
      favorite: (w) =>
        setFavorites((all) => (all.includes(w.path) ? all.filter((p) => p !== w.path) : [...all, w.path])),
      select: (w) =>
        setSelection((set) => {
          const next = new Set(set);
          if (!next.delete(w.path)) next.add(w.path);
          return next;
        }),
    }),
    [setWallpaper, run, download, confirmDelete, confirmRemoval, setFavorites, notify],
  );

  const pickFolder = async (onPick) => {
    if (!isTauri()) return;
    const folder = await open({ directory: true });
    if (folder) onPick(folder);
  };

  const toggleRotate = rotate.toggle;
  useEffect(() => {
    const unsubscribe = [
      subscribe('tray-next-wallpaper', () => {
        if (visible.length) setWallpaper(visible[Math.floor(Math.random() * visible.length)]);
      }),
      subscribe('tray-toggle-rotate', toggleRotate),
    ];
    return () => unsubscribe.forEach((off) => off());
  }, [visible, setWallpaper, toggleRotate]);

  const previewIndex = preview ? visible.findIndex((w) => w.path === preview.path) : -1;
  const step = (by) => {
    const next = previewIndex === -1 ? null : visible[previewIndex + by];
    return next ? () => setPreview(next) : undefined;
  };

  const loading = catalogStatus === 'loading' && !local.length;
  const showHero = view === 'all' && !query.trim() && pick;
  const [emptyTitle, emptyHint] = emptyMessage(view, query);

  return (
    <MotionConfig reducedMotion={animations ? 'never' : 'always'}>
      <div className="app">
        <Sidebar
          theme={theme}
          view={view}
          onView={openView}
          counts={counts}
          categories={categories}
          folders={folders}
          onAddFolder={() =>
            pickFolder((folder) => {
              addFolder(folder);
              openView(`folder:${folder}`);
            })
          }
          onRemoveFolder={(folder) => {
            removeFolder(folder);
            if (view === `folder:${folder}`) openView('all');
          }}
          live={live}
          onStopLive={() => invoke('stop_live_wallpaper').catch((err) => notify(errorText(err), 'error'))}
          onSettings={() => setSettingsOpen(true)}
          updateVersion={updater.waiting}
          onUpdate={updater.show}
        />

        <main className="main">
          <header className="topbar">
            <h1>{viewTitle(view)}</h1>
            <span className="topbar__count">{visible.length.toLocaleString()}</span>
            {view.startsWith('folder:') && visible.length > 0 && (
              <div className="topbar__select">
                {selection ? (
                  <>
                    <button className="btn btn--small" onClick={() => setSelection(null)}>
                      Cancel
                    </button>
                    <button
                      className="btn btn--small btn--danger"
                      disabled={!selection.size}
                      onClick={() => confirmDelete(visible.filter((w) => selection.has(w.path)))}
                    >
                      Delete {selection.size || ''}
                    </button>
                  </>
                ) : (
                  <button className="btn btn--small" onClick={() => setSelection(new Set())}>
                    <LuMousePointerClick size={14} /> Select
                  </button>
                )}
              </div>
            )}
            <div className="search">
              <LuSearch size={16} />
              <input
                ref={searchInput}
                type="text"
                placeholder="Search"
                aria-label="Search wallpapers"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setLimit(PAGE);
                }}
                onKeyDown={(e) => e.key === 'Escape' && setSearch('')}
              />
              {search && (
                <button className="icon-btn" onClick={() => setSearch('')} aria-label="Clear search">
                  <LuX size={14} />
                </button>
              )}
            </div>
          </header>

          <div className="scroller" ref={scroller}>
            {showHero && (
              <Hero key={pick.path} wallpaper={pick} setting={busy?.path === pick.path} onSet={setWallpaper} onPreview={setPreview} />
            )}
            {view === 'lively' && (
              <div className="shelf">
                <div className="shelf__kinds" role="group" aria-label="Kind">
                  {[null, ...kinds].map((k) => (
                    <button
                      key={k ?? 'all'}
                      className="chip"
                      aria-pressed={kind === k}
                      onClick={() => {
                        setKind(k);
                        setLimit(PAGE);
                      }}
                    >
                      {k ?? 'Everything'}
                    </button>
                  ))}
                </div>
                <div className="shelf__import">
                  <button className="btn btn--small" onClick={() => importFolder().then((ok) => ok && setKind(IMPORTED))}>
                    <LuFolderInput size={14} /> Import from Lively
                  </button>
                  <button className="btn btn--small" onClick={() => importZip().then((ok) => ok && setKind(IMPORTED))}>
                    <LuFileArchive size={14} /> Import a zip
                  </button>
                </div>
                <p className="note">
                  Community wallpapers belong to their authors and download when you first open them. None can reach your files or the
                  internet.
                </p>
              </div>
            )}
            {catalogStatus === 'error' && view !== 'lively' && !view.startsWith('folder:') && visible.length > 0 && (
              <div className="notice" role="status">
                <span>Couldn't reach the online collection. Check your internet connection.</span>
                <button className="btn btn--small" onClick={retry}>
                  Try again
                </button>
              </div>
            )}
            {visible.length > 0 ? (
              <div className="grid">
                {visible.slice(0, limit).map((w) => (
                  <WallpaperCard
                    key={w.path}
                    wallpaper={w}
                    favorite={favorites.has(w.path)}
                    setting={busy?.path === w.path}
                    selecting={selection !== null}
                    selected={selection?.has(w.path) ?? false}
                    actions={actions}
                  />
                ))}
                {visible.length > limit && <div key={limit} ref={sentinel} className="grid__more" />}
              </div>
            ) : catalogStatus === 'error' && !view.startsWith('folder:') ? (
              <div className="empty">
                <h2>Couldn't reach the collection</h2>
                <p>Check your internet connection, then try again. Your own folders still work offline.</p>
                <button className="btn btn--primary" onClick={retry}>
                  Try again
                </button>
              </div>
            ) : loading ? (
              <div className="empty">
                <PixelLoader label="Loading wallpapers" />
              </div>
            ) : (
              <div className="empty">
                <h2>{emptyTitle}</h2>
                <p>{emptyHint}</p>
              </div>
            )}
          </div>
        </main>

        <AnimatePresence>
          {preview && (
            <Preview
              key="preview"
              wallpaper={preview}
              favorite={favorites.has(preview.path)}
              busy={busy?.path === preview.path ? busy.target : null}
              onClose={() => setPreview(null)}
              onNext={step(1)}
              onPrevious={step(-1)}
              actions={actions}
            />
          )}
          {settingsOpen && (
            <Settings
              key="settings"
              theme={theme}
              setTheme={changeTheme}
              animations={animations}
              setAnimations={setAnimations}
              rotate={rotate}
              rotateViews={views}
              downloadFolder={downloadFolder}
              onPickDownloadFolder={() => pickFolder(setDownloadFolder)}
              onClearDownloadFolder={() => setDownloadFolder('')}
              offline={offline}
              onCheckUpdates={() => updater.checkNow()}
              notify={notify}
              onClose={() => setSettingsOpen(false)}
            />
          )}
          {confirm && <ConfirmDialog key="confirm" {...confirm} onCancel={() => setConfirm(null)} />}
          {updater.status.state !== 'idle' && (
            <UpdateDialog key="update" status={updater.status} onInstall={updater.install} onClose={updater.dismiss} />
          )}
        </AnimatePresence>

        <Toast toast={toast} />
        <AnimatePresence>
          {(loading || !introDone) && !hasScene(theme) && !scene && <Splash key="splash" />}
        </AnimatePresence>
        {animations && hasScene(theme) && <ClickEffects theme={theme} />}
        {scene && (
          <ThemeScene
            {...scene}
            waiting={scene.startup && loading}
            animate={animations}
            onCovered={() => scene.next && setTheme(scene.next)}
            onDone={() => setScene(null)}
          />
        )}
      </div>
    </MotionConfig>
  );
}
