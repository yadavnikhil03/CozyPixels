import { useEffect, useState } from 'react';
import { imageUrl, withoutDuplicates } from '../lib/catalog.js';
import { invoke, isTauri, subscribe } from '../lib/tauri.js';
import { useStoredState } from './useStoredState.js';

/** Optionally downloads the whole catalog, and tops it up when new wallpapers appear. */
export function useOfflineLibrary(catalog) {
  const [enabled, setEnabled] = useStoredState('cozy_offline', false);
  const [progress, setProgress] = useState(null);

  useEffect(() => subscribe('library-sync', setProgress), []);

  useEffect(() => {
    if (!enabled || !catalog.length || !isTauri()) return undefined;
    invoke('start_library_sync', { urls: withoutDuplicates(catalog).map(imageUrl) }).catch(console.error);
    return () => {
      setProgress(null);
      invoke('stop_library_sync').catch(console.error);
    };
  }, [enabled, catalog]);

  return { enabled, setEnabled, progress };
}
