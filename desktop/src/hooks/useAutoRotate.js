import { useCallback, useEffect, useMemo, useRef } from 'react';
import { sourceOf, wallpapersInView } from '../lib/catalog.js';
import { errorText, invoke, isTauri, subscribe } from '../lib/tauri.js';
import { useStoredState } from './useStoredState.js';

const MINUTE = 60_000;
export const ROTATE_INTERVALS = [
  { label: '5 min', value: 5 * MINUTE },
  { label: '15 min', value: 15 * MINUTE },
  { label: '30 min', value: 30 * MINUTE },
  { label: '1 hour', value: 60 * MINUTE },
];

/** Earlier versions stored a bare category name instead of a view. */
const toView = (saved) => {
  if (saved === 'All') return 'all';
  if (saved === 'Favorites') return 'favorites';
  return /^(all|favorites|live|lively)$|^(category|folder):/.test(saved) ? saved : `category:${saved}`;
};

export function useAutoRotate(library, notify) {
  const [enabled, setEnabled] = useStoredState('cozy_autoRotate', false);
  const [interval, setInterval] = useStoredState('cozy_rotateInterval', 15 * MINUTE);
  const [savedView, setView] = useStoredState('cozy_rotateCategory', 'all');
  const view = toView(savedView);
  const intervalRef = useRef(interval);

  const { catalog, local, lively, favorites } = library;
  const items = useMemo(
    () =>
      wallpapersInView(view, { catalog, local, lively, favorites }).map((w) => ({
        name: w.name,
        source: sourceOf(w),
      })),
    [view, catalog, local, lively, favorites],
  );
  // Restart only when the actual list changes, not on every catalog refresh.
  const poolKey = useMemo(() => items.map((i) => i.source).join('\n'), [items]);
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  });

  useEffect(() => {
    if (!enabled || !poolKey || !isTauri()) return undefined;
    const last = localStorage.getItem('cozy_lastRotationSource');
    const lastTime = Number(localStorage.getItem('cozy_lastRotationTime')) || 0;
    const pool = itemsRef.current;
    invoke('start_auto_rotate', {
      intervalMs: intervalRef.current,
      items: pool,
      startIndex: pool.findIndex((i) => i.source === last) + 1,
      initialDelayMs: Math.max(0, intervalRef.current - (Date.now() - lastTime)),
    }).catch((err) => {
      setEnabled(false);
      notify(errorText(err), 'error');
    });
    return () => {
      invoke('stop_auto_rotate').catch(console.error);
    };
  }, [enabled, poolKey, notify, setEnabled]);

  useEffect(() => {
    intervalRef.current = interval;
    invoke('update_rotate_interval', { intervalMs: interval }).catch(() => {});
  }, [interval]);

  useEffect(
    () =>
      subscribe('wallpaper-changed', (item) => {
        localStorage.setItem('cozy_lastRotationSource', item.source);
        localStorage.setItem('cozy_lastRotationTime', String(Date.now()));
      }),
    [],
  );

  const toggle = useCallback(() => {
    if (!enabled && !itemsRef.current.length) {
      notify('That collection is empty, so there is nothing to rotate', 'error');
      return;
    }
    notify(enabled ? 'Auto-rotate off' : 'Auto-rotate on');
    setEnabled(!enabled);
  }, [enabled, notify, setEnabled]);

  return { enabled, toggle, interval, setInterval, view, setView };
}
