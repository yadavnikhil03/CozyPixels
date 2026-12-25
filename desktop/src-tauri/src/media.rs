//! Where wallpaper files come from: classification, downloads and the on-disk cache.

use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::OnceLock;
use std::time::Duration;
use tauri::Manager;

const USER_AGENT: &str = concat!("CozyPixels-Desktop/", env!("CARGO_PKG_VERSION"));
const STILL_EXTENSIONS: [&str; 6] = ["jpg", "jpeg", "png", "webp", "bmp", "avif"];
const LIVE_EXTENSIONS: [&str; 3] = ["gif", "mp4", "webm"];

pub fn extension(source: &str) -> String {
    let name = if is_remote(source) {
        source.split(['?', '#']).next().unwrap_or(source)
    } else {
        source
    };
    Path::new(name)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or_default()
        .to_lowercase()
}

pub fn is_remote(source: &str) -> bool {
    source.starts_with("https://") || source.starts_with("http://")
}

/// GIFs, videos and web pages need the live renderer; everything else is a still image.
pub fn is_live(source: &str) -> bool {
    crate::lively::is_lively(source) || LIVE_EXTENSIONS.contains(&extension(source).as_str())
}

pub fn is_supported(source: &str) -> bool {
    is_live(source) || STILL_EXTENSIONS.contains(&extension(source).as_str())
}

fn http_client() -> &'static reqwest::Client {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .user_agent(USER_AGENT)
            .connect_timeout(Duration::from_secs(10))
            // Per read rather than per request, so large files on slow links still finish.
            .read_timeout(Duration::from_secs(30))
            .build()
            .expect("failed to build HTTP client")
    })
}

pub fn cache_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("Could not locate the app cache: {e}"))?
        .join("wallpapers");
    std::fs::create_dir_all(&dir).map_err(|e| format!("Could not create the app cache: {e}"))?;
    Ok(dir)
}

pub fn cache_path(cache_dir: &Path, url: &str) -> PathBuf {
    let hash = format!("{:x}", Sha256::digest(url.as_bytes()));
    let ext = extension(url);
    let ext = if ext.is_empty() || ext.len() > 5 { "jpg" } else { &ext };
    cache_dir.join(format!("{hash}.{ext}"))
}

pub async fn fetch(url: &str) -> Result<Vec<u8>, String> {
    let response = http_client()
        .get(url)
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|e| format!("Download failed: {e}"))?;
    let bytes = response
        .bytes()
        .await
        .map_err(|e| format!("Download interrupted: {e}"))?;
    if bytes.is_empty() {
        return Err("Download failed: the file is empty".into());
    }
    Ok(bytes.into())
}

/// Streams a large file to disk, reporting how much has arrived: a fraction, or null when the
/// server doesn't say how large the file is.
pub async fn download_large(url: &str, dest: &Path, limit: u64, progress: impl Fn(Option<f64>)) -> Result<(), String> {
    use tokio::io::AsyncWriteExt;
    let failed = |e: reqwest::Error| if e.status().is_some_and(|s| s.as_u16() == 404) { "Nothing was found at this link".to_string() } else { format!("Download failed: {e}") };
    let mut response = http_client().get(url).send().await.and_then(|r| r.error_for_status()).map_err(failed)?;
    let total = response.content_length();
    if let Some(parent) = dest.parent() {
        tokio::fs::create_dir_all(parent).await.map_err(|e| format!("Could not create folder: {e}"))?;
    }
    let mut file = tokio::fs::File::create(dest).await.map_err(|e| format!("Could not save file: {e}"))?;
    let (mut received, mut told) = (0u64, std::time::Instant::now());
    while let Some(chunk) = response.chunk().await.map_err(|e| format!("Download interrupted: {e}"))? {
        received += chunk.len() as u64;
        if received > limit {
            return Err("This download is too large".into());
        }
        file.write_all(&chunk).await.map_err(|e| format!("Could not save file: {e}"))?;
        if told.elapsed() > Duration::from_millis(120) {
            told = std::time::Instant::now();
            progress(total.map(|t| received as f64 / t.max(1) as f64));
        }
    }
    file.flush().await.map_err(|e| format!("Could not save file: {e}"))
}

pub async fn download(url: &str, dest: &Path) -> Result<(), String> {
    write_file(dest, &fetch(url).await?).await
}

/// Writes through a temporary file, so an interruption never leaves half a file behind.
pub async fn write_file(dest: &Path, bytes: &[u8]) -> Result<(), String> {
    static COUNTER: AtomicU64 = AtomicU64::new(0);

    if let Some(parent) = dest.parent() {
        tokio::fs::create_dir_all(parent)
            .await
            .map_err(|e| format!("Could not create folder: {e}"))?;
    }
    let part = dest.with_extension(format!("{}.part", COUNTER.fetch_add(1, Ordering::Relaxed)));
    let result = async {
        tokio::fs::write(&part, bytes).await?;
        tokio::fs::rename(&part, dest).await
    }
    .await;
    if let Err(e) = result {
        let _ = tokio::fs::remove_file(&part).await;
        return Err(format!("Could not save file: {e}"));
    }
    Ok(())
}

/// Resolves a catalog URL or local path to a readable file, downloading if needed.
pub async fn ensure_local(app: &tauri::AppHandle, source: &str) -> Result<PathBuf, String> {
    if !is_supported(source) {
        return Err("This file type isn't supported".into());
    }
    if !is_remote(source) {
        let path = PathBuf::from(source);
        return if path.is_file() {
            Ok(path)
        } else {
            Err("This file no longer exists".into())
        };
    }
    let path = cache_path(&cache_dir(app)?, source);
    if !path.is_file() {
        download(source, &path).await?;
    }
    Ok(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_sources() {
        assert!(is_live("https://cdn.example/Animated/trees.gif"));
        assert!(is_live("https://cdn.example/a.MP4?v=2"));
        assert!(is_live(r"C:\walls\loop.webm"));
        assert!(!is_live("https://cdn.example/Nord/city.webp"));
        assert!(is_supported("D:/walls/what?.png"));
        assert!(!is_supported("notes.txt"));
        assert!(!is_supported("https://cdn.example/no-extension"));
    }

    #[test]
    fn cache_names_are_stable_and_keep_the_extension() {
        let dir = Path::new("cache");
        let a = cache_path(dir, "https://cdn.example/One%20Dark/a.webp");
        assert_eq!(a, cache_path(dir, "https://cdn.example/One%20Dark/a.webp"));
        assert_ne!(a, cache_path(dir, "https://cdn.example/Nord/a.webp"));
        assert_eq!(a.extension().unwrap(), "webp");
        assert_eq!(cache_path(dir, "https://cdn.example/x.gif?v=1").extension().unwrap(), "gif");
    }
}
