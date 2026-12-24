//! Local folders, saved copies and the offline library.

use crate::media;
use serde::Serialize;
use std::path::{Component, Path};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager};

const SYNC_CONCURRENCY: usize = 6;
static SYNC_GENERATION: AtomicU64 = AtomicU64::new(0);

/// Collects media in `dir` and its direct subfolders.
fn collect_media(dir: &Path, depth: u8, found: &mut Vec<String>) {
    for entry in std::fs::read_dir(dir).into_iter().flatten().flatten() {
        let path = entry.path();
        let Ok(kind) = entry.file_type() else { continue };
        if kind.is_dir() && depth > 0 {
            collect_media(&path, depth - 1, found);
        } else if kind.is_file() {
            if let Some(path) = path.to_str().filter(|p| media::is_supported(p)) {
                found.push(path.to_string());
            }
        }
    }
}

#[tauri::command]
pub async fn scan_local_directory(app: AppHandle, path: String) -> Result<Vec<String>, String> {
    if !Path::new(&path).is_dir() {
        return Err(format!("Folder not found: {path}"));
    }
    app.asset_protocol_scope().allow_directory(&path, true).map_err(|e| e.to_string())?;
    tokio::task::spawn_blocking(move || {
        let mut found = Vec::new();
        collect_media(Path::new(&path), 1, &mut found);
        found
    })
    .await
    .map_err(|e| format!("Could not read the folder: {e}"))
}

fn can_delete(path: &Path, folders: &[String]) -> bool {
    media::is_supported(&path.to_string_lossy())
        && !path.components().any(|c| c == Component::ParentDir)
        && folders.iter().any(|f| !f.is_empty() && path.starts_with(f))
}

#[tauri::command]
pub async fn delete_local_wallpaper(path: String, allowed_folders: Vec<String>) -> Result<(), String> {
    if !can_delete(Path::new(&path), &allowed_folders) {
        return Err("Only wallpapers in your added folders can be deleted".into());
    }
    tokio::fs::remove_file(&path).await.map_err(|e| format!("Could not delete the file: {e}"))
}

#[tauri::command]
pub async fn save_wallpaper(app: AppHandle, source: String, dest: String) -> Result<(), String> {
    let path = media::ensure_local(&app, &source).await?;
    if path == Path::new(&dest) {
        return Ok(());
    }
    tokio::fs::copy(&path, &dest).await.map_err(|e| format!("Could not save the file: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn cached_path(app: AppHandle, url: String) -> Result<Option<String>, String> {
    let path = media::cache_path(&media::cache_dir(&app)?, &url);
    Ok(path.is_file().then(|| path.to_string_lossy().into_owned()))
}

#[derive(Clone, Serialize)]
struct SyncProgress {
    done: usize,
    failed: usize,
    total: usize,
}

/// Downloads every catalog wallpaper for offline use, reporting progress.
#[tauri::command]
pub async fn start_library_sync(app: AppHandle, urls: Vec<String>) -> Result<(), String> {
    let cache_dir = media::cache_dir(&app)?;
    let generation = SYNC_GENERATION.fetch_add(1, Ordering::SeqCst) + 1;

    tauri::async_runtime::spawn(async move {
        let mut progress = SyncProgress { done: 0, failed: 0, total: urls.len() };
        let slots = Arc::new(tokio::sync::Semaphore::new(SYNC_CONCURRENCY));
        let mut tasks = tokio::task::JoinSet::new();
        for url in urls {
            let slots = slots.clone();
            let path = media::cache_path(&cache_dir, &url);
            tasks.spawn(async move {
                let _slot = slots.acquire_owned().await;
                if SYNC_GENERATION.load(Ordering::SeqCst) != generation || path.is_file() {
                    return true;
                }
                media::download(&url, &path).await.is_ok()
            });
        }
        while let Some(result) = tasks.join_next().await {
            if SYNC_GENERATION.load(Ordering::SeqCst) != generation {
                return;
            }
            progress.done += 1;
            progress.failed += usize::from(!result.unwrap_or(false));
            if progress.done % 5 == 0 || progress.done == progress.total {
                let _ = app.emit("library-sync", &progress);
            }
        }
    });
    Ok(())
}

#[tauri::command]
pub fn stop_library_sync() {
    SYNC_GENERATION.fetch_add(1, Ordering::SeqCst);
}

fn size_of(dir: &Path) -> u64 {
    let entries = std::fs::read_dir(dir).into_iter().flatten().flatten();
    entries
        .map(|entry| match entry.metadata() {
            Ok(m) if m.is_dir() => size_of(&entry.path()),
            Ok(m) => m.len(),
            Err(_) => 0,
        })
        .sum()
}

#[tauri::command]
pub async fn cache_size(app: AppHandle) -> Result<u64, String> {
    let dirs = [media::cache_dir(&app)?, crate::lively::folder(&app)?, crate::thumbs::folder(&app)?];
    tokio::task::spawn_blocking(move || dirs.iter().map(|dir| size_of(dir)).sum())
    .await
    .map_err(|e| e.to_string())
}

/// Leaves the playing live wallpaper alone; everything else can be fetched again.
#[tauri::command]
pub async fn clear_cache(app: AppHandle) -> Result<(), String> {
    stop_library_sync();
    let dir = media::cache_dir(&app)?;
    let playing = crate::live::playing_path(&app);
    let lively = crate::lively::folder(&app)?;
    let thumbs = crate::thumbs::folder(&app)?;
    tokio::task::spawn_blocking(move || {
        for entry in std::fs::read_dir(&dir).into_iter().flatten().flatten() {
            let path = entry.path();
            if path.is_file() && Some(&path) != playing.as_ref() {
                let _ = std::fs::remove_file(path);
            }
        }
        for entry in std::fs::read_dir(&lively).into_iter().flatten().flatten() {
            if Some(&entry.path()) != playing.as_ref() {
                let _ = std::fs::remove_dir_all(entry.path());
            }
        }
        let _ = std::fs::remove_dir_all(thumbs);
    })
    .await
    .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_deletes_media_inside_added_folders() {
        let folders = vec!["/home/me/walls".to_string()];
        assert!(can_delete(Path::new("/home/me/walls/a.png"), &folders));
        assert!(can_delete(Path::new("/home/me/walls/sub/a.mp4"), &folders));
        assert!(!can_delete(Path::new("/home/me/walls-old/a.png"), &folders));
        assert!(!can_delete(Path::new("/home/me/walls/../secret.png"), &folders));
        assert!(!can_delete(Path::new("/home/me/walls/notes.txt"), &folders));
        assert!(!can_delete(Path::new("/home/me/walls/a.png"), &[String::new()]));
    }
}
