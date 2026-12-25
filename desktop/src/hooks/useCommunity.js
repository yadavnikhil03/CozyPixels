import { useCallback, useEffect, useMemo, useState } from 'react';
import { mergeCommunity } from '../lib/lively.js';
import { invoke, isTauri } from '../lib/tauri.js';

const CHECKED_KEY = 'cozy_community_checked';
const CHECK_EVERY = 6 * 60 * 60 * 1000;

/**
 * The community list: what came with the app, plus what was added to it on GitHub since.
 * Also knows which wallpapers are already on this computer.
 */
export function useCommunity() {
  const [extra, setExtra] = useState(null);
  const [downloaded, setDownloaded] = useState(() => new Set());

  const refreshDownloads = useCallback(
    () => invoke('downloaded_lively').then((ids) => setDownloaded(new Set((ids ?? []).map((id) => `lively:${id}`)))),
    [],
  );

  useEffect(() => {
    if (!isTauri()) return;
    refreshDownloads().catch(console.error);
    invoke('community_updates', { refresh: false }).then(setExtra).catch(console.error);
    if (Date.now() - Number(localStorage.getItem(CHECKED_KEY)) < CHECK_EVERY) return;
    // Offline is fine: the list from last time stays.
    invoke('community_updates', { refresh: true })
      .then((latest) => {
        setExtra(latest);
        localStorage.setItem(CHECKED_KEY, String(Date.now()));
      })
      .catch(console.error);
  }, [refreshDownloads]);

  const community = useMemo(() => mergeCommunity(extra), [extra]);
  return { community, downloaded, refreshDownloads };
}
