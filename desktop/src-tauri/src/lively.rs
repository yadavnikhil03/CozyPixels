//! Live web wallpapers: our own, the Lively community's, and any the person imports.
//!
//! The list in `desktop/lively` is part of the app and pins every file to a commit and a
//! checksum. Files are fetched on first use and served to a sandboxed frame through the
//! `lively` protocol. Imported ones (`imported.rs`) are served the same way. The frame has no origin, so it cannot call the app, and its content
//! policy keeps it off the network.

use crate::{imported, media};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, OnceLock, RwLock};
use tauri::http::{header, Request, Response, StatusCode};
use tauri::{AppHandle, Emitter, Manager};

pub const SCHEME: &str = "lively";
const PREFIX: &str = "lively:";
const BRIDGE: &str = include_str!("../../lively/bridge.js");
const DOWNLOADS: usize = 8;
/// Largest piece sent for one range request.
const MAX_RANGE: u64 = 4 << 20;

#[cfg(any(windows, target_os = "android"))]
pub const ORIGIN: &str = "http://lively.localhost";
#[cfg(not(any(windows, target_os = "android")))]
pub const ORIGIN: &str = "lively://localhost";

/// Serialises installs, so a preview and "set as wallpaper" don't write the same files.
static INSTALL_LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

#[derive(Deserialize, Serialize)]
struct Package {
    /// Changes whenever a file does.
    version: String,
    /// `owner/repo@commit/folder` on GitHub.
    base: Option<String>,
    entry: String,
    files: Vec<File>,
}

#[derive(Clone, Deserialize, Serialize)]
struct File {
    path: String,
    size: u64,
    sha256: String,
    /// Fetched from this npm package instead of the repository.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    npm: Option<String>,
    /// Small pages of our own come with the app.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    text: Option<String>,
}

fn manifest() -> &'static HashMap<String, Package> {
    static MANIFEST: OnceLock<HashMap<String, Package>> = OnceLock::new();
    MANIFEST.get_or_init(|| {
        serde_json::from_str(include_str!("../../lively/files.json")).expect("lively/files.json is valid")
    })
}

/// Wallpapers added to the community list after this version of the app was made.
static ADDED: RwLock<Option<HashMap<String, &'static Package>>> = RwLock::new(None);

/// Holds a list from the internet to the same rules the tests check for the built-in one.
fn is_sound(id: &str, package: &Package) -> bool {
    let plain = |p: &str| !p.is_empty() && !p.contains(['\\', ':', '\0']) && Path::new(p).components().all(|c| matches!(c, Component::Normal(_)));
    let pinned = |base: &str| {
        let commit = base.split_once('@').map(|(_, rest)| rest.split('/').next().unwrap_or_default());
        commit.is_some_and(|c| c.len() == 40 && c.bytes().all(|b| b.is_ascii_hexdigit())) && !base.contains("..")
    };
    !id.is_empty()
        && id.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
        && !imported::is_id(id)
        && package.files.iter().any(|f| f.path == package.entry)
        && package.files.iter().all(|f| plain(&f.path) && f.sha256.len() == 64)
        && package.base.as_deref().map_or(true, pinned)
}

#[derive(Default, Deserialize, Serialize)]
struct Community {
    /// Cards for the gallery, in the same shape as `catalog.json`.
    catalog: Vec<serde_json::Value>,
    files: HashMap<String, Package>,
    /// Taken down since, for example because the author asked.
    withdrawn: Vec<String>,
}

#[derive(Serialize)]
pub struct Extra {
    added: Vec<serde_json::Value>,
    withdrawn: Vec<String>,
}

/// Keeps what is new and sound, and makes it installable.
fn adopt(mut community: Community) -> (Community, Extra) {
    let known = manifest();
    community.files.retain(|id, package| !known.contains_key(id) && is_sound(id, package));
    let id_in = |card: &serde_json::Value| card["id"].as_str().unwrap_or_default().to_string();
    community.catalog.retain(|card| {
        let complete = ["title", "author", "license", "category", "source"].iter().all(|k| card[k].is_string());
        complete && card["settings"].is_array() && card["source"].as_str().is_some_and(|s| s.starts_with("https://")) && community.files.contains_key(&id_in(card))
    });
    let mut added = ADDED.write().unwrap();
    let added = added.get_or_insert_with(HashMap::new);
    for (id, package) in &community.files {
        if added.get(id).map(|p| &p.version) != Some(&package.version) {
            // Lives as long as the app, like the built-in list. There are few of these.
            let copy: Package = serde_json::from_value(serde_json::to_value(package).expect("plain data")).expect("plain data");
            added.insert(id.clone(), Box::leak(Box::new(copy)));
        }
    }
    let extra = Extra { added: community.catalog.clone(), withdrawn: community.withdrawn.clone() };
    (community, extra)
}

const REPOSITORY: [&str; 2] = [
    "https://raw.githubusercontent.com/yadavnikhil03/CozyPixels/main/desktop/lively",
    "https://cdn.jsdelivr.net/gh/yadavnikhil03/CozyPixels@main/desktop/lively",
];

async fn latest<T: serde::de::DeserializeOwned>(file: &str) -> Result<T, String> {
    let mut last = String::new();
    for base in REPOSITORY {
        match media::fetch(&format!("{base}/{file}")).await {
            Ok(bytes) => return serde_json::from_slice(&bytes).map_err(|e| format!("The community list could not be read: {e}")),
            Err(e) => last = e,
        }
    }
    Err(last)
}

/// What the community list has beyond the one built into the app: the copy saved last time, or
/// with `refresh` the one on GitHub right now.
#[tauri::command]
pub async fn community_updates(app: AppHandle, refresh: bool) -> Result<Extra, String> {
    let saved = app.path().app_data_dir().map_err(|e| e.to_string())?.join("community.json");
    if !refresh {
        let community = tokio::fs::read(&saved).await.ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
        return Ok(adopt(community).1);
    }
    let (catalog, files, withdrawn) = tokio::join!(latest("catalog.json"), latest("files.json"), latest::<Vec<String>>("withdrawn.json"));
    let (community, extra) = adopt(Community { catalog: catalog?, files: files?, withdrawn: withdrawn.unwrap_or_default() });
    let json = serde_json::to_vec(&community).map_err(|e| e.to_string())?;
    media::write_file(&saved, &json).await?;
    Ok(extra)
}

/// Community wallpapers that are on this computer and ready without the internet.
#[tauri::command]
pub async fn downloaded_lively(app: AppHandle) -> Result<Vec<String>, String> {
    let folder = folder(&app)?;
    tokio::task::spawn_blocking(move || {
        let entries = std::fs::read_dir(folder).into_iter().flatten().flatten();
        entries.filter(|e| e.path().join(".complete").is_file()).map(|e| e.file_name().to_string_lossy().into_owned()).collect()
    })
    .await
    .map_err(|e| e.to_string())
}

/// Frees the space a downloaded community wallpaper takes. It can be downloaded again.
#[tauri::command]
pub async fn remove_download(app: AppHandle, source: String) -> Result<(), String> {
    let (id, _) = package(&source)?;
    let home = folder(&app)?.join(id);
    if crate::live::playing_path(&app).as_ref() == Some(&home) {
        return Err("This wallpaper is on your desktop. Set another one first".into());
    }
    let _guard = INSTALL_LOCK.lock().await;
    match tokio::fs::remove_dir_all(home).await {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(format!("Could not remove the download: {e}")),
        _ => Ok(()),
    }
}

pub fn is_lively(source: &str) -> bool {
    source.starts_with(PREFIX)
}

fn id_of(source: &str) -> &str {
    source.strip_prefix(PREFIX).unwrap_or(source)
}

fn package(source: &str) -> Result<(&'static str, &'static Package), String> {
    let id = id_of(source);
    if let Some((id, package)) = manifest().get_key_value(id) {
        return Ok((id.as_str(), package));
    }
    let added = ADDED.read().unwrap();
    added
        .as_ref()
        .and_then(|added| added.get_key_value(id))
        .map(|(id, package)| (&*id.clone().leak(), *package))
        .ok_or_else(|| "This community wallpaper is no longer available".into())
}

pub fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    let cache = app.path().app_cache_dir().map_err(|e| format!("Could not locate the app cache: {e}"))?;
    Ok(cache.join("lively"))
}

/// Where one wallpaper's files are.
pub fn root_of(app: &AppHandle, source: &str) -> Result<PathBuf, String> {
    let id = id_of(source);
    Ok(if imported::is_id(id) { imported::folder(app)? } else { folder(app)? }.join(id))
}

/// Address of the wallpaper's page inside the app.
pub fn page_url(app: &AppHandle, source: &str) -> Result<String, String> {
    let id = id_of(source);
    let entry = if imported::is_id(id) { imported::entry(app, id)? } else { package(source)?.1.entry.clone() };
    let mut url = url::Url::parse(ORIGIN).map_err(|e| e.to_string())?;
    url.set_path(&format!("/{id}/{entry}"));
    Ok(url.into())
}

pub(crate) fn encoded(path: &str) -> String {
    // A throwaway base; only the percent-encoded path is kept.
    let mut url = url::Url::parse("https://x").expect("valid");
    url.set_path(path);
    url.path().to_string()
}

fn matches(bytes: &[u8], file: &File) -> bool {
    bytes.len() as u64 == file.size && format!("{:x}", Sha256::digest(bytes)) == file.sha256
}

/// Every place a file can be had, best first. jsDelivr is fastest but refuses very large files.
fn addresses(package: &Package, file: &File) -> Vec<String> {
    if let Some(npm) = &file.npm {
        let path = encoded(&format!("/{npm}"));
        return vec![format!("https://cdn.jsdelivr.net/npm{path}"), format!("https://unpkg.com{path}")];
    }
    let Some(base) = &package.base else { return Vec::new() };
    let path = encoded(&format!("/{base}/{}", file.path));
    // raw.githubusercontent.com separates the commit with a slash.
    vec![format!("https://cdn.jsdelivr.net/gh{path}"), format!("https://raw.githubusercontent.com{}", path.replacen('@', "/", 1))]
}

async fn fetch(package: &Package, file: &File) -> Result<Vec<u8>, String> {
    if let Some(text) = &file.text {
        return Ok(text.clone().into_bytes());
    }
    if file.size == 0 {
        return Ok(Vec::new());
    }
    let mut last = String::new();
    for url in addresses(package, file) {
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
    if imported::is_id(id_of(source)) {
        return imported::entry(app, id_of(source)).map(|_| ());
    }
    let (id, package) = package(source)?;
    let root = folder(app)?.join(id);
    let done = root.join(".complete");
    let version = &package.version;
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
                let bytes = fetch(package, file).await?;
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
    page_url(&app, &source)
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
    let id = request.uri().path().trim_start_matches('/').split('/').next().unwrap_or_default();
    let root = if imported::is_id(id) { imported::folder(app) } else { folder(app) };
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
        assert!(manifest().len() > 90);
        for (id, package) in manifest() {
            assert!(!imported::is_id(id), "{id} looks like an imported one");
            assert!(package.files.iter().any(|f| f.path == package.entry), "{id} has no page");
            for file in &package.files {
                let inside = Path::new(&file.path).components().all(|c| matches!(c, Component::Normal(_)));
                assert!(inside && !file.path.contains(['\\', ':']), "{id}: {}", file.path);
                match &file.text {
                    Some(text) => assert!(matches(text.as_bytes(), file), "{id}: {}", file.path),
                    None => assert!(!addresses(package, file).is_empty(), "{id}: {}", file.path),
                }
            }
        }
    }

    #[test]
    fn the_built_in_list_follows_the_rules_for_updates() {
        for (id, package) in manifest() {
            assert!(is_sound(id, package), "{id}");
        }
    }

    #[test]
    fn only_sound_new_wallpapers_are_adopted() {
        let commit = "a".repeat(40);
        let files = |path: &str, base: &str| serde_json::json!({ "version": "1", "base": base, "entry": path, "files": [{ "path": path, "size": 1, "sha256": "0".repeat(64) }] });
        let card = |id: &str| serde_json::json!({ "id": id, "title": "T", "author": "A", "license": "MIT", "category": "C", "source": "https://github.com/a/b", "settings": [] });
        let community: Community = serde_json::from_value(serde_json::json!({
            "catalog": [card("new-pond"), card("escapes"), card("floating"), card("rocksdanister-snow"), card("no-files")],
            "files": {
                "new-pond": files("index.html", &format!("a/b@{commit}/x")),
                "escapes": files("../index.html", &format!("a/b@{commit}")),
                "floating": files("index.html", "a/b@main"),
                "rocksdanister-snow": files("index.html", &format!("a/b@{commit}")),
            },
            "withdrawn": ["old-one"],
        }))
        .unwrap();
        let (_, extra) = adopt(community);
        assert_eq!(extra.added.iter().map(|c| c["id"].as_str().unwrap()).collect::<Vec<_>>(), ["new-pond"]);
        assert_eq!(extra.withdrawn, ["old-one"]);
        assert!(package("lively:new-pond").is_ok());
        // The built-in one wins over a newer entry with the same name.
        assert!(package("lively:rocksdanister-snow").unwrap().1.files.len() > 1);
    }

    #[test]
    fn files_come_from_the_pinned_commit() {
        let file = |npm: Option<&str>| File { path: "js/a b.js".into(), size: 1, sha256: String::new(), npm: npm.map(Into::into), text: None };
        let package = Package { version: String::new(), base: Some("me/walls@abc/My Pond".into()), entry: String::new(), files: Vec::new() };
        assert_eq!(
            addresses(&package, &file(None)),
            ["https://cdn.jsdelivr.net/gh/me/walls@abc/My%20Pond/js/a%20b.js", "https://raw.githubusercontent.com/me/walls/abc/My%20Pond/js/a%20b.js"],
        );
        assert_eq!(addresses(&package, &file(Some("three@1/three.js")))[1], "https://unpkg.com/three@1/three.js");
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
