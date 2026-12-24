use image::imageops::FilterType;
use image::ImageReader;
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use tokio::sync::Semaphore;

const THUMB_MAX_WIDTH: u32 = 560;
const THUMB_MAX_HEIGHT: u32 = 360;
const THUMB_JPEG_QUALITY: u8 = 78;
fn thumb_semaphore() -> &'static Semaphore {
    static SEM: OnceLock<Semaphore> = OnceLock::new();
    SEM.get_or_init(|| {
        let cores = std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(4);
        let jobs = (cores / 2).clamp(2, 6);
        Semaphore::new(jobs)
    })
}

pub fn get_thumbs_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    use tauri::Manager;
    let dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("Failed to locate app cache: {}", e))?
        .join("thumbs");
    std::fs::create_dir_all(&dir).map_err(|e| format!("Failed to create thumbs cache: {}", e))?;
    Ok(dir)
}

fn thumb_cache_path(thumbs_dir: &Path, key: &str) -> PathBuf {
    let digest = Sha256::digest(key.as_bytes());
    thumbs_dir.join(format!("{:x}.jpg", digest))
}

/// Generates (or reuses cached) lightweight 560x360 JPEG thumbnail on disk.
/// Original full-resolution wallpaper is NEVER modified and is still used by
/// Lightbox preview and desktop wallpaper application.
pub async fn get_or_create_thumbnail(
    thumbs_dir: PathBuf,
    source_path: String,
    cache_key: String,
) -> Result<PathBuf, String> {
    let src = PathBuf::from(&source_path);
    let meta = tokio::fs::metadata(&src)
        .await
        .map_err(|e| format!("Source missing: {}", e))?;
    if !meta.is_file() {
        return Err("Source is not a file".to_string());
    }

    // Include size + mtime in key so modified local files regenerate cleanly.
    let mtime_secs = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let versioned_key = format!("{}|{}|{}|v1", cache_key, meta.len(), mtime_secs);
    let out_path = thumb_cache_path(&thumbs_dir, &versioned_key);

    if out_path.exists() {
        return Ok(out_path);
    }

    // Small images (< 180 KB) are already fast to decode directly — skip re-encoding.
    if meta.len() < 180_000 {
        return Ok(src);
    }

    let _permit = thumb_semaphore()
        .acquire()
        .await
        .map_err(|_| "Thumbnail semaphore closed".to_string())?;

    // Re-check after acquiring permit in case a sibling task already created it.
    if out_path.exists() {
        return Ok(out_path);
    }

    let out_clone = out_path.clone();
    tokio::task::spawn_blocking(move || -> Result<PathBuf, String> {
        let reader = ImageReader::open(&src)
            .map_err(|e| format!("Open failed: {}", e))?
            .with_guessed_format()
            .map_err(|e| format!("Format detect failed: {}", e))?;
        let img = reader
            .decode()
            .map_err(|e| format!("Decode failed: {}", e))?;

        let thumb = if img.width() > THUMB_MAX_WIDTH || img.height() > THUMB_MAX_HEIGHT {
            // Triangle filter is ~3x faster than Lanczos3 with clean visual quality at 560px.
            img.resize(THUMB_MAX_WIDTH, THUMB_MAX_HEIGHT, FilterType::Triangle)
        } else {
            img
        };

        let rgb = thumb.to_rgb8();
        let tmp_path = out_clone.with_extension("jpg.tmp");
        let file = std::fs::File::create(&tmp_path)
            .map_err(|e| format!("Create thumb failed: {}", e))?;
        let mut writer = std::io::BufWriter::new(file);
        let mut encoder = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut writer, THUMB_JPEG_QUALITY);
        encoder
            .encode_image(&image::DynamicImage::ImageRgb8(rgb))
            .map_err(|e| format!("Encode thumb failed: {}", e))?;
        drop(encoder);
        drop(writer);

        if std::fs::rename(&tmp_path, &out_clone).is_err() {
            let _ = std::fs::remove_file(&tmp_path);
            if !out_clone.exists() {
                return Err("Rename thumb failed".to_string());
            }
        }
        Ok(out_clone)
    })
    .await
    .map_err(|e| format!("Thumb worker panicked: {}", e))?
}
