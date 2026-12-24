import { useCallback, useEffect, useState } from 'react';
import { CATALOG_URL } from '../lib/catalog.js';

const STORAGE_KEY = 'cozy_wallpapers_catalog';

function readSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

/** Starts from the last saved catalog and refreshes it in the background. */
export function useCatalog() {
  const [catalog, setCatalog] = useState(readSaved);
  const [status, setStatus] = useState(catalog.length ? 'ready' : 'loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch(CATALOG_URL, { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        if (!Array.isArray(data)) throw new Error('Unexpected catalog format');
        setCatalog(data);
        setStatus('ready');
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        console.error('Could not refresh the catalog:', err);
        setStatus((s) => (s === 'ready' ? s : 'error'));
      });
    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => {
    setStatus('loading');
    setAttempt((n) => n + 1);
  }, []);

  return { catalog, status, retry };
}
