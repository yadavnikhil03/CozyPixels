import { useCallback, useEffect, useRef, useState } from 'react';
import { check } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';
import { errorText, isTauri } from '../lib/tauri.js';

const IDLE = { state: 'idle', version: '', notes: '', progress: 0, error: '' };
const CHECK_EVERY = 6 * 60 * 60 * 1000;

/**
 * Looks for updates at startup and a few times a day. A new version only shows a quiet button
 * (`waiting`); the dialog opens when the person asks for it.
 */
export function useUpdater() {
  const [status, setStatus] = useState(IDLE);
  const [waiting, setWaiting] = useState(null);
  const update = useRef(null);
  const installing = useRef(false);

  const show = useCallback(() => {
    if (update.current) setStatus({ ...IDLE, state: 'available', version: update.current.version, notes: update.current.body ?? '' });
  }, []);

  const checkNow = useCallback(
    async (silent = false) => {
      if (installing.current) return;
      if (!silent) setStatus({ ...IDLE, state: 'checking' });
      try {
        const found = await check();
        update.current = found;
        setWaiting(found?.version ?? null);
        if (!silent) {
          if (found) show();
          else setStatus({ ...IDLE, state: 'current' });
        }
      } catch (err) {
        console.error('Update check failed:', err);
        if (!silent) setStatus({ ...IDLE, state: 'error', error: "CozyPixels couldn't reach GitHub. Check your internet connection, then try again." });
      }
    },
    [show],
  );

  useEffect(() => {
    if (!isTauri() || import.meta.env.DEV) return undefined;
    checkNow(true);
    const timer = setInterval(() => checkNow(true), CHECK_EVERY);
    return () => clearInterval(timer);
  }, [checkNow]);

  const install = useCallback(async () => {
    let received = 0;
    let total = 0;
    installing.current = true;
    setStatus((s) => ({ ...s, state: 'installing', progress: 0 }));
    try {
      await update.current.downloadAndInstall(({ event, data }) => {
        if (event === 'Started') total = data.contentLength ?? 0;
        if (event === 'Progress') received += data.chunkLength;
        if (total) setStatus((s) => ({ ...s, progress: Math.min(1, received / total) }));
      });
      await relaunch();
    } catch (err) {
      installing.current = false;
      setStatus({ ...IDLE, state: 'failed', error: errorText(err) });
    }
  }, []);

  const dismiss = useCallback(() => setStatus(IDLE), []);
  return { status, waiting, show, checkNow, install, dismiss };
}
