import { useCallback, useEffect, useMemo, useState } from 'react';
import { open, save } from '@tauri-apps/plugin-dialog';
import { loadImported, saveSettings } from '../lib/lively.js';
import { errorText, invoke, isTauri, subscribe } from '../lib/tauri.js';

/** Lively wallpapers from a link, a zip file, a folder or Lively's own library. */
export function useImported(notify) {
  const [imported, setImported] = useState([]);
  const refresh = useCallback(() => loadImported().then(setImported), []);

  useEffect(() => {
    if (isTauri()) refresh().catch(console.error);
  }, [refresh]);

  const bringIn = useCallback(
    async (command, args) => {
      notify('Importing', 'busy');
      const off = subscribe('import-progress', (p) => notify(p === null ? 'Downloading' : `Downloading ${Math.round(p * 100)}%`, 'busy'));
      try {
        const { added, skipped } = await invoke(command, args);
        await refresh();
        const names = added.length === 1 ? added[0].title : `${added.length} wallpapers`;
        if (added.length) notify(skipped.length ? `Added ${names}, left out ${skipped.length} that can't run here` : `Added ${names}`);
        else notify(`None of these ${skipped.length} can run here. ${skipped[0]}`, 'error');
        return added.length > 0;
      } catch (err) {
        notify(errorText(err), 'error');
        return false;
      } finally {
        off();
      }
    },
    [notify, refresh],
  );

  const importPath = useCallback((path) => (path ? bringIn('import_lively', { path }) : false), [bringIn]);
  const importLink = useCallback((link) => bringIn('import_link', { link }), [bringIn]);
  const importZip = useCallback(async () => importPath(await open({ filters: [{ name: 'Lively wallpaper', extensions: ['zip'] }] })), [importPath]);
  const importFolder = useCallback(async () => {
    const start = await invoke('lively_library').catch(() => null);
    return importPath(await open({ directory: true, defaultPath: start ?? undefined }));
  }, [importPath]);

  const remove = useCallback(
    async (wallpaper) => {
      await invoke('remove_imported_lively', { id: wallpaper.id });
      saveSettings(wallpaper.path, null);
      await refresh();
    },
    [refresh],
  );

  const share = useCallback(
    async (wallpaper) => {
      try {
        const dest = await save({ defaultPath: `${wallpaper.title.replace(/[<>:"/\\|?*]/g, '')}.zip`, filters: [{ name: 'Lively wallpaper', extensions: ['zip'] }] });
        if (!dest) return;
        await invoke('share_lively', { id: wallpaper.id, dest });
        notify('Saved as a zip that Lively and CozyPixels can open');
      } catch (err) {
        notify(errorText(err), 'error');
      }
    },
    [notify],
  );

  return useMemo(
    () => ({ imported, importPath, importLink, importZip, importFolder, remove, share }),
    [imported, importPath, importLink, importZip, importFolder, remove, share],
  );
}
