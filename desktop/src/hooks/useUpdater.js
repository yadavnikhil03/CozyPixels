import { useCallback, useEffect, useRef, useState } from 'react';
import { check } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';
import { errorText, isTauri } from '../lib/tauri.js';

const IDLE = { state: 'idle', version: '', progress: 0, error: '' };

export function useUpdater() {
  const [status, setStatus] = useState(IDLE);
  const update = useRef(null);

  const checkNow = useCallback(async (silent = false) => {
    if (!silent) setStatus({ ...IDLE, state: 'checking' });
    try {
      update.current = await check();
      if (update.current) setStatus({ ...IDLE, state: 'available', version: update.current.version });
      else if (!silent) setStatus({ ...IDLE, state: 'current' });
    } catch (err) {
      if (silent) console.error('Update check failed:', err);
      else setStatus({ ...IDLE, state: 'error', error: errorText(err) });
    }
  }, []);

  useEffect(() => {
    if (isTauri() && !import.meta.env.DEV) checkNow(true);
  }, [checkNow]);

  const install = useCallback(async () => {
    let received = 0;
    let total = 0;
    setStatus((s) => ({ ...s, state: 'installing', progress: 0 }));
    try {
      await update.current.downloadAndInstall(({ event, data }) => {
        if (event === 'Started') total = data.contentLength ?? 0;
        if (event === 'Progress') received += data.chunkLength;
        if (total) setStatus((s) => ({ ...s, progress: Math.min(1, received / total) }));
      });
      await relaunch();
    } catch (err) {
      setStatus({ ...IDLE, state: 'error', error: errorText(err) });
    }
  }, []);

  const dismiss = useCallback(() => setStatus(IDLE), []);
  return { status, checkNow, install, dismiss };
}
