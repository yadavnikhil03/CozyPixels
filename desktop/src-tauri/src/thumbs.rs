//! Small copies of wallpapers for the gallery, kept on disk after first use.

use crate::media;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Manager};

const WIDTH: u32 = 640;
const HEIGHT: u32 = 400;
/// Decoding a 4K image takes over 30 MB, so only a few run at a time.
static DECODING: tokio::sync::Semaphore = tokio::sync::Semaphore::const_new(3);
static DOWNLOADING: tokio::sync::Semaphore = tokio::sync::Semaphore::const_new(12);
/// Set once the collection turns out to have no ready-made thumbnails.
static NO_READY_MADE: AtomicBool = AtomicBool::new(false);

pub fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    let cache = app.path().app_cache_dir().map_err(|e| format!("Could not locate the app cache: {e}"))?;
    Ok(cache.join("thumbs"))
}

fn shrink(bytes: &[u8]) -> Result<Vec<u8>, String> {
    let image = image::load_from_memory(bytes).map_err(|e| format!("Could not read this image: {e}"))?;
    let small = if image.width() > WIDTH || image.height() > HEIGHT {
        // Fast box sampling first, then a clean resize to the exact shape.
        let rough = image.thumbnail(WIDTH * 2, WIDTH * 2);
        rough.resize_to_fill(WIDTH, HEIGHT, image::imageops::FilterType::Triangle)
    } else {
        image
    };
    let mut out = std::io::Cursor::new(Vec::new());
    small
        .to_rgb8()
        .write_with_encoder(image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, 84))
        .map_err(|e| e.to_string())?;
    Ok(out.into_inner())
}

/// The name changes when a local file does, so edits show up.
fn key(source: &str) -> String {
    let stamp = std::fs::metadata(source)
        .ok()
        .and_then(|m| Some((m.len(), m.modified().ok()?.duration_since(std::time::UNIX_EPOCH).ok()?.as_secs())));
    match stamp {
        Some((size, time)) => format!("{source}?{size}-{time}"),
        None => source.to_string(),
    }
}

async fn original(app: &AppHandle, source: &str) -> Result<Vec<u8>, String> {
    let local = if media::is_remote(source) {
        media::cache_path(&media::cache_dir(app)?, source)
    } else {
        PathBuf::from(source)
    };
    match tokio::fs::read(&local).await {
        Ok(bytes) => Ok(bytes),
        Err(_) if media::is_remote(source) => {
            let _slot = DOWNLOADING.acquire().await;
            media::fetch(source).await
        }
        Err(e) => Err(format!("Could not read the file: {e}")),
    }
}

/// Path of a small copy of `source`. `ready_made` is where the collection keeps its own.
#[tauri::command]
pub async fn thumbnail(app: AppHandle, source: String, ready_made: Option<String>) -> Result<String, String> {
    let dir = folder(&app)?;
    let text = |path: &Path| path.to_string_lossy().into_owned();

    if let Some(url) = ready_made.filter(|_| media::is_remote(&source)) {
        let path = media::cache_path(&dir, &url);
        if path.is_file() {
            return Ok(text(&path));
        }
        if !NO_READY_MADE.load(Ordering::Relaxed) {
            let _slot = DOWNLOADING.acquire().await;
            match media::fetch(&url).await {
                Ok(bytes) => {
                    media::write_file(&path, &bytes).await?;
                    return Ok(text(&path));
                }
                Err(e) if e.contains("404") || e.contains("403") => NO_READY_MADE.store(true, Ordering::Relaxed),
                // Offline: an original that was kept on disk can still be used.
                Err(_) => {}
            }
        }
    }

    let path = media::cache_path(&dir, &key(&source)).with_extension("jpg");
    if !path.is_file() {
        // A whole gallery asks at once. Local files wait here, before they are read into memory.
        let local = !media::is_remote(&source);
        let early = if local { Some(DECODING.acquire().await) } else { None };
        let bytes = original(&app, &source).await?;
        let _slot = if local { early } else { Some(DECODING.acquire().await) };
        let small = tokio::task::spawn_blocking(move || shrink(&bytes)).await.map_err(|e| e.to_string())??;
        media::write_file(&path, &small).await?;
    }
    Ok(text(&path))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shrinks_large_images_to_one_shape() {
        let mut png = std::io::Cursor::new(Vec::new());
        image::RgbImage::from_pixel(1920, 1080, image::Rgb([200, 40, 40])).write_to(&mut png, image::ImageFormat::Png).unwrap();
        let small = image::load_from_memory(&shrink(png.get_ref()).unwrap()).unwrap();
        assert_eq!((small.width(), small.height()), (WIDTH, HEIGHT));
        assert!(shrink(b"not an image").is_err());
    }
}
