//! Lively wallpapers a person already has: a `.zip` made by Lively, one wallpaper's folder, or
//! Lively's whole library. They are copied into the app's data and then run exactly like the
//! ones in the list, in the same sandbox without files or internet.

use crate::{lively, media};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::io::{Read, Seek};
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use tauri::{AppHandle, Manager};

const PREFIX: &str = "my-";
const ABOUT: &str = "cozypixels.json";
const INFO: &str = "livelyinfo.json";
const PLAYER: &str = "cozypixels-player.html";
const MAX_FILES: usize = 20_000;
const MAX_BYTES: u64 = 2 << 30;

pub fn is_id(id: &str) -> bool {
    id.strip_prefix(PREFIX).is_some_and(|hash| hash.len() == 16 && hash.bytes().all(|b| b.is_ascii_hexdigit()))
}

pub fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    let data = app.path().app_data_dir().map_err(|e| format!("Could not locate the app's data: {e}"))?;
    Ok(data.join("lively"))
}

/// What `LivelyInfo.json` says. Only the parts we use.
#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct Info {
    #[serde(default)]
    title: Option<String>,
    #[serde(default)]
    author: Option<String>,
    #[serde(default)]
    license: Option<String>,
    #[serde(default)]
    thumbnail: Option<String>,
    #[serde(default)]
    file_name: Option<String>,
    #[serde(rename = "Type")]
    kind: u8,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Imported {
    id: String,
    title: String,
    author: Option<String>,
    license: Option<String>,
    entry: String,
    size: u64,
    thumb: Option<String>,
    /// The text of `LivelyProperties.json`, which the gallery reads.
    properties: Option<String>,
    /// Every file, for settings that offer a choice of them.
    files: Vec<String>,
}

fn about(root: &Path) -> Result<Imported, String> {
    let text = std::fs::read_to_string(root.join(ABOUT)).map_err(|_| "This imported wallpaper is no longer here")?;
    serde_json::from_str(&text).map_err(|e| format!("This imported wallpaper is damaged: {e}"))
}

pub fn entry(app: &AppHandle, id: &str) -> Result<String, String> {
    about(&folder(app)?.join(id)).map(|w| w.entry)
}

/// A path below the folder, written with `/`; never `..`, a drive or an absolute path.
fn plain(name: &str) -> Option<String> {
    let name = name.replace('\\', "/");
    let path = Path::new(&name);
    let inside = path.components().all(|c| matches!(c, Component::Normal(_)));
    (inside && !name.is_empty() && !name.contains([':', '\0'])).then_some(name)
}

/// Counts what is written, so a tiny archive can't fill the disk.
#[derive(Default)]
struct Budget {
    files: usize,
    bytes: u64,
}

impl Budget {
    fn copy(&mut self, from: &mut impl Read, to: &Path) -> Result<(), String> {
        self.files += 1;
        if let Some(parent) = to.parent() {
            std::fs::create_dir_all(parent).map_err(|e| format!("Could not create folder: {e}"))?;
        }
        let mut file = std::fs::File::create(to).map_err(|e| format!("Could not save file: {e}"))?;
        self.bytes += std::io::copy(&mut from.take(MAX_BYTES - self.bytes + 1), &mut file).map_err(|e| format!("Could not copy file: {e}"))?;
        if self.files > MAX_FILES || self.bytes > MAX_BYTES {
            return Err("This wallpaper is too large to import".into());
        }
        Ok(())
    }
}

fn unpack(archive: impl Read + Seek, to: &Path) -> Result<(), String> {
    let mut zip = zip::ZipArchive::new(archive).map_err(|_| "This isn't a zip file that can be read")?;
    let info = (0..zip.len())
        .filter_map(|i| zip.name_for_index(i).map(|n| n.replace('\\', "/")))
        .filter(|n| n.to_lowercase().rsplit('/').next() == Some(INFO))
        .min_by_key(String::len)
        .ok_or("There is no Lively wallpaper in this zip file")?;
    // Some archives keep everything inside one folder.
    let prefix = info[..info.len() - INFO.len()].to_string();
    let mut budget = Budget::default();
    for i in 0..zip.len() {
        let mut file = zip.by_index(i).map_err(|e| format!("This zip file is damaged: {e}"))?;
        let name = file.name().replace('\\', "/");
        let Some(name) = name.strip_prefix(&prefix) else { continue };
        if file.is_dir() || name.is_empty() {
            continue;
        }
        let name = plain(name).ok_or("This zip file has unsafe file names, so it wasn't imported")?;
        budget.copy(&mut file, &to.join(name))?;
    }
    Ok(())
}

fn copy_folder(from: &Path, to: &Path, budget: &mut Budget) -> Result<(), String> {
    let entries = std::fs::read_dir(from).map_err(|e| format!("Could not read the folder: {e}"))?;
    for entry in entries.flatten() {
        let Ok(kind) = entry.file_type() else { continue };
        let dest = to.join(entry.file_name());
        // Links could point anywhere, so they stay behind.
        if kind.is_dir() {
            copy_folder(&entry.path(), &dest, budget)?;
        } else if kind.is_file() {
            let mut file = std::fs::File::open(entry.path()).map_err(|e| format!("Could not read a file: {e}"))?;
            budget.copy(&mut file, &dest)?;
        }
    }
    Ok(())
}

fn find(folder: &Path, name: &str) -> Option<PathBuf> {
    let entries = std::fs::read_dir(folder).ok()?;
    entries.flatten().find(|e| e.file_name().to_string_lossy().eq_ignore_ascii_case(name)).map(|e| e.path())
}

fn read_text(path: &Path) -> Option<String> {
    let bytes = std::fs::read(path).ok()?;
    Some(String::from_utf8_lossy(&bytes).trim_start_matches('\u{feff}').to_string())
}

fn list(folder: &Path, prefix: &str, names: &mut Vec<String>) {
    for entry in std::fs::read_dir(folder).into_iter().flatten().flatten() {
        let name = format!("{prefix}{}", entry.file_name().to_string_lossy());
        match entry.file_type() {
            Ok(kind) if kind.is_dir() => list(&entry.path(), &format!("{name}/"), names),
            _ => names.push(name),
        }
    }
}

fn escaped(text: &str) -> String {
    text.replace('&', "&amp;").replace('"', "&quot;").replace('<', "&lt;")
}

/// Looks at files already copied to `root` and writes down how to run them.
fn describe(root: &Path, copied_from: Option<&Path>) -> Result<Imported, String> {
    let text = find(root, INFO).and_then(|p| read_text(&p)).ok_or("This isn't a Lively wallpaper: LivelyInfo.json is missing")?;
    let info: Info = serde_json::from_str(&text).map_err(|e| format!("LivelyInfo.json could not be read: {e}"))?;
    let title = info.title.filter(|t| !t.trim().is_empty()).unwrap_or_else(|| "Untitled".into());
    let named = info.file_name.unwrap_or_default();

    let entry = match info.kind {
        1 | 2 => plain(&named).ok_or_else(|| format!("{title} doesn't say which page to open"))?,
        // Videos, GIFs and pictures. Lively may only point at the file where it was added from.
        7 | 8 | 11 => {
            let outside = Path::new(&named);
            let file = match plain(&named) {
                Some(name) => name,
                None if copied_from.is_some() && outside.is_file() && media::is_supported(&named) => {
                    let name = outside.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
                    std::fs::copy(outside, root.join(&name)).map_err(|e| format!("Could not copy file: {e}"))?;
                    name
                }
                None => return Err(format!("The file that {title} plays is missing")),
            };
            let src = escaped(&lively::encoded(&format!("/{file}"))[1..]);
            let tag = if info.kind == 7 { format!("<video src=\"{src}\" autoplay loop muted playsinline></video>") } else { format!("<img src=\"{src}\" alt=\"\">") };
            let page = format!("<!doctype html><style>html,body{{margin:0;height:100%;background:#000;overflow:hidden}}video,img{{display:block;width:100%;height:100%;object-fit:cover}}</style>{tag}");
            std::fs::write(root.join(PLAYER), page).map_err(|e| format!("Could not save file: {e}"))?;
            if !root.join(&file).is_file() {
                return Err(format!("The file that {title} plays is missing"));
            }
            PLAYER.into()
        }
        3 | 10 => return Err(format!("{title} is a website, and wallpapers here run without the internet")),
        _ => return Err(format!("{title} is a program. Only web pages, videos and pictures can be imported")),
    };
    if !root.join(&entry).is_file() {
        return Err(format!("{title} is incomplete: {entry} is missing"));
    }

    let mut files = Vec::new();
    list(root, "", &mut files);
    files.retain(|f| f != ABOUT);
    files.sort();
    let size = files.iter().filter_map(|f| root.join(f).metadata().ok()).map(|m| m.len()).sum();
    // The same wallpaper imported again replaces itself.
    let key = Sha256::digest(format!("{title}\n{}\n{named}", info.author.as_deref().unwrap_or_default()));
    let id = format!("{PREFIX}{}", &format!("{key:x}")[..16]);
    let thumb = info.thumbnail.and_then(|t| plain(&t)).filter(|t| root.join(t).is_file());
    let imported = Imported {
        thumb: thumb.map(|t| format!("{}{}", lively::ORIGIN, lively::encoded(&format!("/{id}/{t}")))),
        id,
        title,
        author: info.author.filter(|a| !a.trim().is_empty()),
        license: info.license.filter(|l| !l.trim().is_empty()),
        entry,
        size,
        properties: find(root, "livelyproperties.json").and_then(|p| read_text(&p)),
        files,
    };
    let text = serde_json::to_string(&imported).map_err(|e| e.to_string())?;
    std::fs::write(root.join(ABOUT), text).map_err(|e| format!("Could not save file: {e}"))?;
    Ok(imported)
}

/// Copies one wallpaper to a scratch folder first, so a failure leaves nothing behind.
fn import_one(library: &Path, from: &Path) -> Result<Imported, String> {
    static COUNTER: AtomicU64 = AtomicU64::new(0);
    let scratch = library.join(format!(".new-{}-{}", std::process::id(), COUNTER.fetch_add(1, Ordering::Relaxed)));
    std::fs::create_dir_all(&scratch).map_err(|e| format!("Could not create folder: {e}"))?;
    let result = (|| {
        if from.is_file() {
            let file = std::fs::File::open(from).map_err(|e| format!("Could not open the file: {e}"))?;
            unpack(std::io::BufReader::new(file), &scratch)?;
        } else {
            copy_folder(from, &scratch, &mut Budget::default())?;
        }
        let imported = describe(&scratch, from.is_dir().then_some(from))?;
        let home = library.join(&imported.id);
        if home.exists() {
            std::fs::remove_dir_all(&home).map_err(|e| format!("Could not replace the earlier copy: {e}"))?;
        }
        std::fs::rename(&scratch, &home).map_err(|e| format!("Could not save the wallpaper: {e}"))?;
        Ok(imported)
    })();
    if result.is_err() {
        let _ = std::fs::remove_dir_all(&scratch);
    }
    result
}

/// The wallpaper folders in a folder: itself, or the ones in a Lively library.
fn wallpapers_in(folder: &Path) -> Vec<PathBuf> {
    if find(folder, INFO).is_some() {
        return vec![folder.to_path_buf()];
    }
    let places = [folder.to_path_buf(), folder.join("wallpapers"), folder.join("SaveData").join("wptmp")];
    let mut found: Vec<PathBuf> = places
        .iter()
        .filter_map(|p| std::fs::read_dir(p).ok())
        .flat_map(|entries| entries.flatten().map(|e| e.path()))
        .filter(|p| p.is_dir() && find(p, INFO).is_some())
        .collect();
    found.sort();
    found
}

#[derive(Serialize)]
pub struct Report {
    added: Vec<Imported>,
    /// Why the others were left out.
    skipped: Vec<String>,
}

fn import(library: &Path, from: &Path) -> Result<Report, String> {
    let sources = if from.is_dir() { wallpapers_in(from) } else { vec![from.to_path_buf()] };
    if sources.is_empty() {
        return Err("There are no Lively wallpapers in this folder".into());
    }
    let mut report = Report { added: Vec::new(), skipped: Vec::new() };
    for source in &sources {
        match import_one(library, source) {
            Ok(w) => report.added.push(w),
            Err(e) => report.skipped.push(e),
        }
    }
    if report.added.is_empty() && report.skipped.len() == 1 {
        return Err(report.skipped.remove(0));
    }
    Ok(report)
}

async fn blocking<T: Send + 'static>(work: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tokio::task::spawn_blocking(work).await.map_err(|e| e.to_string())?
}

/// Imports a zip file, a wallpaper's folder or a Lively library that the person picked.
#[tauri::command]
pub async fn import_lively(app: AppHandle, path: String) -> Result<Report, String> {
    let library = folder(&app)?;
    blocking(move || import(&library, Path::new(&path))).await
}

#[tauri::command]
pub async fn imported_lively(app: AppHandle) -> Result<Vec<Imported>, String> {
    let library = folder(&app)?;
    blocking(move || {
        let entries = std::fs::read_dir(library).into_iter().flatten().flatten();
        let mut all: Vec<Imported> = entries.filter(|e| is_id(&e.file_name().to_string_lossy())).filter_map(|e| about(&e.path()).ok()).collect();
        all.sort_by_key(|w| w.title.to_lowercase());
        Ok(all)
    })
    .await
}

#[tauri::command]
pub async fn remove_imported_lively(app: AppHandle, id: String) -> Result<(), String> {
    if !is_id(&id) {
        return Err("Only imported wallpapers can be removed".into());
    }
    let home = folder(&app)?.join(id);
    blocking(move || std::fs::remove_dir_all(home).map_err(|e| format!("Could not remove the wallpaper: {e}"))).await
}

/// Where Lively keeps its wallpapers on this computer, to open the folder picker there.
#[tauri::command]
pub fn lively_library(app: AppHandle) -> Option<String> {
    let local = app.path().local_data_dir().ok()?;
    let inside = Path::new("Lively Wallpaper").join("Library");
    let store = local.join("Packages/12030rocksdanister.LivelyWallpaper_97hta09mmv6hy/LocalCache/Local");
    [local.join(&inside), store.join(&inside)].into_iter().find(|p| p.is_dir()).map(|p| p.to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    struct Scratch(PathBuf);
    impl Scratch {
        fn new(name: &str) -> Self {
            let dir = std::env::temp_dir().join(format!("cozypixels-test-{}-{name}", std::process::id()));
            std::fs::create_dir_all(&dir).unwrap();
            Self(dir)
        }
        fn zip(&self, name: &str, files: &[(&str, &str)]) -> PathBuf {
            let path = self.0.join(name);
            let mut zip = zip::ZipWriter::new(std::fs::File::create(&path).unwrap());
            for (name, text) in files {
                zip.start_file(*name, zip::write::SimpleFileOptions::default()).unwrap();
                zip.write_all(text.as_bytes()).unwrap();
            }
            zip.finish().unwrap();
            path
        }
    }
    impl Drop for Scratch {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    const POND: &str = "\u{feff}{\"Title\":\"Pond\",\"Author\":\"Ann\",\"Thumbnail\":\"t.jpg\",\"FileName\":\"index.html\",\"Type\":1}";

    #[test]
    fn imports_a_zip_and_replaces_it_the_next_time() {
        let dir = Scratch::new("zip");
        let library = dir.0.join("library");
        let zip = dir.zip("pond.zip", &[("Pond/LivelyInfo.json", POND), ("Pond/index.html", "<p>hi"), ("Pond/t.jpg", "x"), ("other.txt", "no")]);
        let first = import(&library, &zip).unwrap().added.remove(0);
        assert!(is_id(&first.id));
        assert_eq!((first.title.as_str(), first.entry.as_str()), ("Pond", "index.html"));
        assert!(first.thumb.unwrap().ends_with("/t.jpg"));
        assert_eq!(first.files, ["LivelyInfo.json", "index.html", "t.jpg"]);
        assert_eq!(import(&library, &zip).unwrap().added[0].id, first.id);
        assert_eq!(std::fs::read_dir(&library).unwrap().count(), 1);
    }

    #[test]
    fn a_zip_cannot_write_outside_its_folder() {
        let dir = Scratch::new("escape");
        let library = dir.0.join("library");
        for bad in ["../../evil.txt", "C:/evil.txt", "..\\evil.txt", "/evil.txt"] {
            let zip = dir.zip("bad.zip", &[("LivelyInfo.json", POND), ("index.html", ""), (bad, "x")]);
            assert!(import(&library, &zip).is_err(), "{bad}");
        }
        assert_eq!(std::fs::read_dir(&library).unwrap().count(), 0);
        assert!(!dir.0.join("evil.txt").exists());
    }

    #[test]
    fn reads_a_library_and_says_what_it_left_out() {
        let dir = Scratch::new("library");
        let made = |name: &str, info: &str, file: &str| {
            let folder = dir.0.join("Library/wallpapers").join(name);
            std::fs::create_dir_all(&folder).unwrap();
            std::fs::write(folder.join("LivelyInfo.json"), info).unwrap();
            std::fs::write(folder.join(file), "x").unwrap();
        };
        made("a", POND, "index.html");
        made("b", r#"{"Title":"Clip","FileName":"my clip.mp4","Type":7}"#, "my clip.mp4");
        made("c", r#"{"Title":"Game","FileName":"game.exe","Type":0}"#, "game.exe");
        let library = dir.0.join("imported");
        let report = import(&library, &dir.0.join("Library")).unwrap();
        assert_eq!(report.added.len(), 2);
        assert_eq!(report.skipped, ["Game is a program. Only web pages, videos and pictures can be imported"]);
        let page = std::fs::read_to_string(library.join(&report.added[1].id).join(PLAYER)).unwrap();
        assert!(page.contains("<video src=\"my%20clip.mp4\""));
    }

    #[test]
    fn only_our_own_ids_are_accepted() {
        assert!(is_id("my-0123456789abcdef"));
        for bad in ["my-", "my-0123456789abcdeg", "my-../../../../..", "rocksdanister-snow"] {
            assert!(!is_id(bad), "{bad}");
        }
    }
}
