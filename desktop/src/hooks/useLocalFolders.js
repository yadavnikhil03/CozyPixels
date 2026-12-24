import { useCallback, useEffect, useState } from 'react';
import { folderName } from '../lib/catalog.js';
import { errorText, fileUrl, invoke, isTauri } from '../lib/tauri.js';
import { useStoredState } from './useStoredState.js';

const toWallpaper = (folder) => (file) => {
  const realPath = file.replace(/\\/g, '/');
  return {
    name: realPath.split('/').pop(),
    path: fileUrl(realPath),
    realPath,
    folder,
    category: folderName(folder),
  };
};

export function useLocalFolders(notify) {
  const [folders, setFolders] = useStoredState('cozy_localFolders', []);
  const [local, setLocal] = useState([]);

  useEffect(() => {
    if (!isTauri()) return undefined;
    let cancelled = false;
    Promise.all(
      folders.map((folder) =>
        invoke('scan_local_directory', { path: folder })
          .then((files) => files.map(toWallpaper(folder)))
          .catch((err) => {
            if (!cancelled) notify(errorText(err), 'error');
            return [];
          }),
      ),
    ).then((lists) => !cancelled && setLocal(lists.flat()));
    return () => {
      cancelled = true;
    };
  }, [folders, notify]);

  const addFolder = useCallback(
    (folder) => setFolders((all) => (all.includes(folder) ? all : [...all, folder])),
    [setFolders],
  );
  const removeFolder = useCallback(
    (folder) => setFolders((all) => all.filter((f) => f !== folder)),
    [setFolders],
  );

  const deleteFiles = useCallback(
    async (wallpapers) => {
      const deleted = new Set();
      try {
        for (const w of wallpapers) {
          await invoke('delete_local_wallpaper', { path: w.realPath, allowedFolders: folders });
          deleted.add(w.path);
        }
      } finally {
        setLocal((all) => all.filter((w) => !deleted.has(w.path)));
      }
    },
    [folders],
  );

  return { folders, local, addFolder, removeFolder, deleteFiles };
}
