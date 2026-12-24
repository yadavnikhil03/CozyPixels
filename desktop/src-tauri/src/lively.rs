//! Web wallpapers from the Lively community.
//!
//! The list in `desktop/lively` is part of the app and pins every file to a commit and a
//! checksum. Files are fetched on first use and served to a sandboxed frame through the
//! `lively` protocol. The frame has no origin, so it cannot call the app, and its content
//! policy keeps it off the network.

use crate::media;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, OnceLock};
use tauri::http::{header, Request, Response, StatusCode};
use tauri::{AppHandle, Emitter, Manager};

pub const SCHEME: &str = "lively";
const PREFIX: &str = "lively:";
const REPOSITORY: &str = "https://cdn.jsdelivr.net/gh/Ringmast4r/Lively-Wallpapers";
const MIRROR: &str = "https://raw.githubusercontent.com/Ringmast4r/Lively-Wallpapers";
const BRIDGE: &str = include_str!("../../lively/bridge.js");
const DOWNLOADS: usize = 8;
/// Largest piece sent for one range request.
const MAX_RANGE: u64 = 4 << 20;

#[cfg(any(windows, target_os = "android"))]
const ORIGIN: &str = "http://lively.localhost";
#[cfg(not(any(windows, target_os = "android")))]
const ORIGIN: &str = "lively://localhost";

/// Serialises installs, so a preview and "set as wallpaper" don't write the same files.
static INSTALL_LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

#[derive(Deserialize)]
struct Manifest {
    commit: String,
    wallpapers: HashMap<String, Package>,
}

#[derive(Deserialize)]
struct Package {
    entry: String,
    files: Vec<File>,
}

#[derive(Clone, Deserialize)]
struct File {
    path: String,
    size: u64,
    sha256: String,
}

fn manifest() -> &'static Manifest {
    static MANIFEST: OnceLock<Manifest> = OnceLock::new();
    MANIFEST.get_or_init(|| {
        serde_json::from_str(include_str!("../../lively/files.json")).expect("lively/files.json is valid")
    })
}

pub fn is_lively(source: &str) -> bool {
    source.starts_with(PREFIX)
}

fn package(source: &str) -> Result<(&'static str, &'static Package), String> {
    let id = source.strip_prefix(PREFIX).unwrap_or(source);
    manifest()
        .wallpapers
        .get_key_value(id)
        .map(|(id, package)| (id.as_str(), package))
        .ok_or_else(|| "This community wallpaper is no longer available".into())
}

pub fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    let cache = app.path().app_cache_dir().map_err(|e| format!("Could not locate the app cache: {e}"))?;
    Ok(cache.join("lively"))
}

/// Address of the wallpaper's page inside the app.
pub fn page_url(source: &str) -> Result<String, String> {
    let (id, package) = package(source)?;
    let mut url = url::Url::parse(ORIGIN).map_err(|e| e.to_string())?;
    url.set_path(&format!("/{id}/{}", package.entry));
    Ok(url.into())
}

fn encoded(path: &str) -> String {
    // A throwaway base; only the percent-encoded path is kept.
    let mut url = url::Url::parse("https://x").expect("valid");
    url.set_path(path);
    url.path().to_string()
}

fn matches(bytes: &[u8], file: &File) -> bool {
    bytes.len() as u64 == file.size && format!("{:x}", Sha256::digest(bytes)) == file.sha256
}

async fn fetch(id: &str, file: &File) -> Result<Vec<u8>, String> {
    let commit = &manifest().commit;
    let path = encoded(&format!("/community/{id}/{}", file.path));
    let mut last = String::new();
    // jsDelivr is fastest but refuses very large files.
    for url in [format!("{REPOSITORY}@{commit}{path}"), format!("{MIRROR}/{commit}{path}")] {
        match media::fetch(&url).await {
            Ok(bytes) if matches(&bytes, file) => return Ok(bytes),
            Ok(_) => last = "The download doesn't match the reviewed file".into(),
            Err(e) => last = e,
        }
    }
    Err(last)
}

#[derive(Clone, Serialize)]
struct Progress<'a> {
    id: &'a str,
    progress: f64,
}

/// Makes sure every file is on disk, downloading what is missing.
pub async fn install(app: &AppHandle, source: &str) -> Result<(), String> {
    let (id, package) = package(source)?;
    let root = folder(app)?.join(id);
    let done = root.join(".complete");
    let version = &manifest().commit;
    let _guard = INSTALL_LOCK.lock().await;
    if tokio::fs::read_to_string(&done).await.is_ok_and(|v| &v == version) {
        return Ok(());
    }

    let total: u64 = package.files.iter().map(|f| f.size).sum::<u64>().max(1);
    let slots = Arc::new(tokio::sync::Semaphore::new(DOWNLOADS));
    let mut tasks = tokio::task::JoinSet::new();
    for file in &package.files {
        let dest = root.join(&file.path);
        let slots = slots.clone();
        tasks.spawn(async move {
            let _slot = slots.acquire_owned().await;
            // Files from an interrupted download are kept if they are intact.
            if !tokio::fs::read(&dest).await.is_ok_and(|bytes| matches(&bytes, file)) {
                let bytes = fetch(id, file).await?;
                media::write_file(&dest, &bytes).await?;
            }
            Ok::<u64, String>(file.size)
        });
    }
    let mut received = 0;
    while let Some(result) = tasks.join_next().await {
        // Dropping the set on error cancels the rest.
        received += result.map_err(|e| e.to_string())??;
        let _ = app.emit("lively-progress", Progress { id, progress: received as f64 / total as f64 });
    }
    media::write_file(&done, version.as_bytes()).await
}

/// Downloads a wallpaper if needed and returns the page to show.
#[tauri::command]
pub async fn prepare_lively(app: AppHandle, source: String) -> Result<String, String> {
    install(&app, &source).await?;
    page_url(&source)
}

fn content_type(path: &Path) -> &'static str {
    match media::extension(&path.to_string_lossy()).as_str() {
        "html" | "htm" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "ico" => "image/x-icon",
        "mp4" => "video/mp4",
        "webm" => "video/webm",
        "mp3" => "audio/mpeg",
        "ogg" => "audio/ogg",
        "wasm" => "application/wasm",
        "woff" => "font/woff",
        "woff2" => "font/woff2",
        "ttf" => "font/ttf",
        "otf" => "font/otf",
        _ => "application/octet-stream",
    }
}

/// Puts our script ahead of everything the page runs.
fn with_bridge(html: &str) -> String {
    let script = format!("<script>{BRIDGE}</script>");
    let lower = html.to_ascii_lowercase();
    let after_head = lower
        .match_indices("<head")
        .find(|(i, _)| matches!(lower.as_bytes().get(i + 5), Some(b'>' | b' ' | b'\n' | b'\r' | b'\t')))
        .and_then(|(i, _)| lower[i..].find('>').map(|end| i + end + 1));
    match after_head {
        Some(at) => format!("{}{script}{}", &html[..at], &html[at..]),
        None => format!("{script}{html}"),
    }
}

/// Only plain paths below the folder; never `..` or an absolute path.
fn resolve(root: &Path, url_path: &str) -> Option<PathBuf> {
    let decoded: String = url::form_urlencoded::parse(format!("p={}", url_path.replace('+', "%2B")).as_bytes())
        .next()
        .map(|(_, v)| v.into_owned())?;
    let relative = Path::new(decoded.trim_start_matches('/'));
    let plain = relative.components().all(|c| matches!(c, Component::Normal(_)));
    (plain && !decoded.contains(['\\', ':', '\0'])).then(|| root.join(relative))
}

fn parse_range(value: &str, size: u64) -> Option<(u64, u64)> {
    let (start, end) = value.strip_prefix("bytes=")?.split_once('-')?;
    let start: u64 = start.parse().ok()?;
    let end = end.parse().unwrap_or(size.saturating_sub(1));
    let end = end.min(size.saturating_sub(1)).min(start.saturating_add(MAX_RANGE - 1));
    (start <= end && start < size).then_some((start, end))
}

fn respond(root: &Path, request: &Request<Vec<u8>>) -> std::io::Result<Response<Vec<u8>>> {
    use std::io::{Read, Seek, SeekFrom};

    let builder = Response::builder()
        // The frame has no origin of its own, so its own scripts and data count as cross-origin.
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
        .header(
            header::CONTENT_SECURITY_POLICY,
            format!("sandbox allow-scripts; default-src {ORIGIN} data: blob: 'unsafe-inline' 'unsafe-eval'; frame-src 'none'; form-action 'none'"),
        );
    let path = resolve(root, request.uri().path()).filter(|p| p.is_file());
    let Some(path) = path else {
        return Ok(builder.status(StatusCode::NOT_FOUND).body(Vec::new()).expect("valid response"));
    };
    let kind = content_type(&path);
    let builder = builder.header(header::CONTENT_TYPE, kind);

    let mut file = std::fs::File::open(&path)?;
    let size = file.metadata()?.len();
    let range = request.headers().get(header::RANGE).and_then(|v| v.to_str().ok()).and_then(|v| parse_range(v, size));
    if let Some((start, end)) = range {
        let mut body = vec![0; (end - start + 1) as usize];
        file.seek(SeekFrom::Start(start))?;
        file.read_exact(&mut body)?;
        return Ok(builder
            .status(StatusCode::PARTIAL_CONTENT)
            .header(header::ACCEPT_RANGES, "bytes")
            .header(header::CONTENT_RANGE, format!("bytes {start}-{end}/{size}"))
            .body(body)
            .expect("valid response"));
    }
    let mut body = Vec::with_capacity(size as usize);
    file.read_to_end(&mut body)?;
    if kind.starts_with("text/html") {
        body = with_bridge(&String::from_utf8_lossy(&body)).into_bytes();
    }
    Ok(builder.header(header::ACCEPT_RANGES, "bytes").body(body).expect("valid response"))
}

pub fn serve(app: &AppHandle, request: Request<Vec<u8>>, responder: tauri::UriSchemeResponder) {
    let root = folder(app);
    tauri::async_runtime::spawn_blocking(move || {
        let response = root.and_then(|root| respond(&root, &request).map_err(|e| e.to_string()));
        responder.respond(response.unwrap_or_else(|e| {
            eprintln!("[CozyPixels] community wallpaper file failed: {e}");
            Response::builder().status(StatusCode::INTERNAL_SERVER_ERROR).body(Vec::new()).expect("valid response")
        }));
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_manifest_only_lists_files_inside_each_wallpaper() {
        assert!(!manifest().wallpapers.is_empty());
        for (id, package) in &manifest().wallpapers {
            assert!(package.files.iter().any(|f| f.path == package.entry), "{id} has no page");
            for file in &package.files {
                let inside = Path::new(&file.path).components().all(|c| matches!(c, Component::Normal(_)));
                assert!(inside && !file.path.contains(['\\', ':']), "{id}: {}", file.path);
                assert_eq!(file.sha256.len(), 64);
            }
        }
    }

    #[test]
    fn requests_cannot_leave_the_folder() {
        let root = Path::new("root");
        assert_eq!(resolve(root, "/snow/js/a%20b.js"), Some(root.join("snow/js/a b.js")));
        assert_eq!(resolve(root, "/snow/a+b.js"), Some(root.join("snow/a+b.js")));
        for bad in ["/snow/../../secret", "/%2e%2e/secret", "/snow/..%5c..%5csecret", "/C:/Windows/win.ini", "/a%00b"] {
            assert_eq!(resolve(root, bad), None, "{bad}");
        }
    }

    #[test]
    fn the_bridge_runs_first() {
        let page = with_bridge("<!doctype html><html><HEAD lang=\"en\"><script>x()</script></HEAD><header></header></html>");
        assert!(page.find("livelyPropertyListener").unwrap() < page.find("x()").unwrap());
        assert!(page.starts_with("<!doctype html><html><HEAD lang=\"en\"><script>"));
        assert!(with_bridge("<header>hi</header>").starts_with("<script>"));
    }

    #[test]
    fn ranges_stay_within_the_file() {
        assert_eq!(parse_range("bytes=0-", 100), Some((0, 99)));
        assert_eq!(parse_range("bytes=10-19", 100), Some((10, 19)));
        assert_eq!(parse_range("bytes=90-500", 100), Some((90, 99)));
        assert_eq!(parse_range("bytes=100-", 100), None);
        assert_eq!(parse_range("bytes=0-", MAX_RANGE * 3), Some((0, MAX_RANGE - 1)));
    }
}
