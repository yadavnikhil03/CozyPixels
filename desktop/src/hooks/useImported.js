import { useCallback, useEffect, useMemo, useState } from 'react';
import { open } from '@tauri-apps/plugin-dialog';
import { loadImported, saveSettings } from '../lib/lively.js';
import { errorText, invoke, isTauri } from '../lib/tauri.js';

/** Lively wallpapers copied in from a zip file, a folder or Lively's own library. */
export function useImported(notify) {
  const [imported, setImported] = useState([]);
  const refresh = useCallback(() => loadImported().then(setImported), []);

  useEffect(() => {
    if (isTauri()) refresh().catch(console.error);
  }, [refresh]);

  const bringIn = useCallback(
    async (path) => {
      if (!path) return false;
      notify('Importing', 'busy');
      try {
        const { added, skipped } = await invoke('import_lively', { path });
        await refresh();
        const names = added.length === 1 ? added[0].title : `${added.length} wallpapers`;
        if (added.length) notify(skipped.length ? `Imported ${names}, left out ${skipped.length} that can't run here` : `Imported ${names}`);
        else notify(`None of these ${skipped.length} can run here. ${skipped[0]}`, 'error');
        return added.length > 0;
      } catch (err) {
        notify(errorText(err), 'error');
        return false;
      }
    },
    [notify, refresh],
  );

  const importZip = useCallback(async () => bringIn(await open({ filters: [{ name: 'Lively wallpaper', extensions: ['zip'] }] })), [bringIn]);
  const importFolder = useCallback(async () => {
    const start = await invoke('lively_library').catch(() => null);
    return bringIn(await open({ directory: true, defaultPath: start ?? undefined }));
  }, [bringIn]);

  const remove = useCallback(
    async (wallpaper) => {
      await invoke('remove_imported_lively', { id: wallpaper.id });
      saveSettings(wallpaper.path, null);
      await refresh();
    },
    [refresh],
  );

  return useMemo(() => ({ imported, importZip, importFolder, remove }), [imported, importZip, importFolder, remove]);
}
