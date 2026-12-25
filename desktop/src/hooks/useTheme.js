import { useLayoutEffect, useEffect, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { invoke, isTauri } from '../lib/tauri.js';
import { useStoredState } from './useStoredState.js';

const TITLEBAR = { dark: [22, 22, 24], light: [228, 230, 232], doomsday: [10, 18, 10], spiderman: [110, 8, 18], ironman: [92, 11, 15] };

/** The window frame only knows light and dark. */
const FRAME = { system: null, light: 'light', dark: 'dark', doomsday: 'dark', spiderman: 'dark', ironman: 'dark' };

/** `theme` is the preference: system, light, dark, doomsday, spiderman or ironman. */
export function useTheme() {
  const [theme, setTheme] = useStoredState('cozy_theme', 'system');
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia('(prefers-color-scheme: dark)').matches,
  );

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => setSystemDark(e.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const resolved = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;

  // Before paint, so the first frame already has the right colors.
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = resolved;
    if (!isTauri()) return;
    getCurrentWindow().setTheme(FRAME[theme]).catch(console.error);
    const [red, green, blue] = TITLEBAR[resolved];
    invoke('set_titlebar_color', { red, green, blue }).catch(console.error);
  }, [theme, resolved]);

  return [theme, setTheme];
}
