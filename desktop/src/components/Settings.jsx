import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { disable, enable, isEnabled } from '@tauri-apps/plugin-autostart';
import { getVersion } from '@tauri-apps/api/app';
import { LuX } from 'react-icons/lu';
import { errorText, invoke, isTauri } from '../lib/tauri.js';
import { viewTitle } from '../lib/catalog.js';
import { forgetCachedImages } from '../hooks/useCachedImage.js';
import { forgetThumbnails } from '../hooks/useThumbnail.js';
import { useFocusTrap } from '../hooks/useFocusTrap.js';
import { ROTATE_INTERVALS } from '../hooks/useAutoRotate.js';
import { warmUpScenes } from '../scenes/ThemeScene.jsx';

const THEMES = [
  { label: 'System', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
  { label: 'Doomsday', value: 'doomsday' },
  { label: 'Spider-Man', value: 'spiderman' },
  { label: 'Iron Man', value: 'ironman' },
  { label: 'Venom', value: 'venom' },
];

function Row({ title, hint, children }) {
  return (
    <div className="setting">
      <div className="setting__text">
        <span>{title}</span>
        {hint && <small>{hint}</small>}
      </div>
      {children}
    </div>
  );
}

function Switch({ label, checked, onChange, disabled }) {
  return (
    <button className="switch" role="switch" aria-checked={checked} aria-label={label} onClick={onChange} disabled={disabled} />
  );
}

function Segments({ label, options, value, onChange }) {
  return (
    <div className="segments" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function ThemePicker({ value, onChange }) {
  return (
    <div className="themes" role="radiogroup" aria-label="Theme">
      {THEMES.map((t) => (
        <button key={t.value} className="theme" data-theme-id={t.value} role="radio" aria-checked={t.value === value} onClick={() => onChange(t.value)}>
          <i />
          {t.label}
        </button>
      ))}
    </div>
  );
}

const megabytes = (bytes) => `${Math.round(bytes / 1e6).toLocaleString()} MB`;

export function Settings({ theme, setTheme, animations, setAnimations, rotate, rotateViews, downloadFolder, onPickDownloadFolder, onClearDownloadFolder, offline, onCheckUpdates, notify, onClose }) {
  const ref = useFocusTrap(onClose);
  const [autostart, setAutostart] = useState(null);
  const [version, setVersion] = useState('');
  const [cacheBytes, setCacheBytes] = useState(null);

  useEffect(() => {
    if (!isTauri()) return;
    isEnabled().then(setAutostart).catch(console.error);
    getVersion().then(setVersion).catch(console.error);
  }, []);

  useEffect(() => (animations ? warmUpScenes() : undefined), [animations]);

  const synced = offline.progress?.done;
  useEffect(() => {
    invoke('cache_size').then(setCacheBytes).catch(() => {});
  }, [synced]);

  const toggleAutostart = async () => {
    try {
      await (autostart ? disable() : enable());
      setAutostart(await isEnabled());
    } catch (err) {
      notify(errorText(err), 'error');
    }
  };

  const clearCache = async () => {
    try {
      offline.setEnabled(false);
      await invoke('clear_cache');
      forgetCachedImages();
      forgetThumbnails();
      setCacheBytes(await invoke('cache_size'));
      notify('Saved files removed');
    } catch (err) {
      notify(errorText(err), 'error');
    }
  };

  const { progress } = offline;
  const syncing = offline.enabled && progress && progress.done < progress.total;
  let offlineHint = 'Downloads the whole collection, about 700 MB';
  if (syncing) offlineHint = `Downloading ${progress.done.toLocaleString()} of ${progress.total.toLocaleString()}`;
  else if (offline.enabled && progress?.failed) offlineHint = `${progress.failed} wallpapers couldn't be downloaded`;
  else if (offline.enabled && progress) offlineHint = 'Everything is available offline';

  return (
    <motion.div
      className="scrim"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      onClick={onClose}
    >
      <motion.div
        ref={ref}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        initial={{ x: 40 }}
        animate={{ x: 0 }}
        exit={{ x: 40 }}
        transition={{ duration: 0.25, ease: [0.2, 0, 0, 1] }}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sheet__header">
          <h2>Settings</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close settings">
            <LuX size={18} />
          </button>
        </header>

        <section>
          <h3>Auto-rotate</h3>
          <Row title="Change wallpaper automatically">
            <Switch label="Change wallpaper automatically" checked={rotate.enabled} onChange={rotate.toggle} />
          </Row>
          <Row title="Every">
            <Segments label="Rotation interval" options={ROTATE_INTERVALS} value={rotate.interval} onChange={rotate.setInterval} />
          </Row>
          <Row title="From">
            <select className="select" aria-label="Rotate from" value={rotate.view} onChange={(e) => rotate.setView(e.target.value)}>
              {rotateViews.map((view) => (
                <option key={view} value={view}>
                  {viewTitle(view)}
                </option>
              ))}
            </select>
          </Row>
        </section>

        <section>
          <h3>Theme</h3>
          <ThemePicker value={theme} onChange={setTheme} />
          <Row title="Animations" hint="Theme scenes, click effects and motion">
            <Switch label="Animations" checked={animations} onChange={() => setAnimations(!animations)} />
          </Row>
        </section>

        <section>
          <h3>App</h3>
          <Row title="Open at login" hint="Starts in the tray and restores your live wallpaper">
            <Switch label="Open at login" checked={autostart === true} onChange={toggleAutostart} disabled={autostart === null} />
          </Row>
          <Row title="Download folder" hint={downloadFolder || 'Asks every time'}>
            {downloadFolder && (
              <button className="btn btn--small" onClick={onClearDownloadFolder}>
                Reset
              </button>
            )}
            <button className="btn btn--small" onClick={onPickDownloadFolder}>
              Choose
            </button>
          </Row>
        </section>

        <section>
          <h3>Storage</h3>
          <Row title="Keep the library offline" hint={offlineHint}>
            <Switch label="Keep the library offline" checked={offline.enabled} onChange={() => offline.setEnabled(!offline.enabled)} />
          </Row>
          {syncing && <progress className="progress" value={progress.done / progress.total} aria-label="Offline download progress" />}
          <Row title="Saved files" hint={cacheBytes === null ? 'Calculating' : megabytes(cacheBytes)}>
            <button className="btn btn--small" onClick={clearCache} disabled={!cacheBytes}>
              Clear
            </button>
          </Row>
        </section>

        <footer className="sheet__footer">
          <span>Version {version}</span>
          <button className="btn btn--small" onClick={onCheckUpdates}>
            Check for updates
          </button>
        </footer>
      </motion.div>
    </motion.div>
  );
}
