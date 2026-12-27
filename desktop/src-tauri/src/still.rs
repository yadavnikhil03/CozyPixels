//! Still images: the regular desktop background and the lock screen.

use std::path::Path;

/// Whether Windows itself has a codec for this picture.
#[cfg(target_os = "windows")]
fn windows_can_read(path: &Path) -> bool {
    use windows::core::HSTRING;
    use windows::Graphics::Imaging::BitmapDecoder;
    use windows::Storage::{FileAccessMode, StorageFile};

    let native = HSTRING::from(path.to_string_lossy().replace('/', "\\"));
    let open = || -> windows::core::Result<()> {
        let file = StorageFile::GetFileFromPathAsync(&native)?.get()?;
        let stream = file.OpenAsync(FileAccessMode::Read)?.get()?;
        BitmapDecoder::CreateAsync(&stream)?.get().map(|_| ())
    };
    open().is_ok()
}

/// Windows accepts any file as the wallpaper and shows a black desktop when it can't read it.
/// WebP depends on an optional codec, so it is handed over as a PNG. This goes by what is in
/// the file, because downloaded pictures often have the wrong extension.
#[cfg(target_os = "windows")]
fn shell_compatible(path: &Path, cache_dir: &Path) -> Result<std::path::PathBuf, String> {
    use image::ImageFormat;
    use std::io::Read;
    use sha2::{Digest, Sha256};

    let unreadable = |e: std::io::Error| format!("Could not read this image: {e}");
    let mut start = Vec::new();
    std::fs::File::open(path).map_err(unreadable)?.take(64).read_to_end(&mut start).map_err(unreadable)?;
    match image::guess_format(&start).ok() {
        Some(ImageFormat::Jpeg | ImageFormat::Png | ImageFormat::Bmp) => return Ok(path.to_path_buf()),
        Some(ImageFormat::WebP) => {}
        _ if windows_can_read(path) => return Ok(path.to_path_buf()),
        _ => return Err("Windows can't show this image".into()),
    }
    let dir = cache_dir.join("converted");
    std::fs::create_dir_all(&dir).map_err(|e| format!("Could not create folder: {e}"))?;
    let hash = format!("{:x}", Sha256::digest(path.to_string_lossy().as_bytes()));
    let converted = dir.join(format!("{hash}.png"));
    if !converted.is_file() {
        let part = dir.join(format!("{hash}.part"));
        image::ImageReader::open(path)
            .map_err(image::ImageError::from)
            .and_then(|mut reader| {
                reader.set_format(ImageFormat::WebP);
                reader.decode()
            })
            .and_then(|img| img.save_with_format(&part, image::ImageFormat::Png))
            .map_err(|e| format!("Could not read this image: {e}"))?;
        std::fs::rename(&part, &converted).map_err(|e| format!("Could not save file: {e}"))?;
        prune(&dir, 6);
    }
    Ok(converted)
}

#[cfg(target_os = "windows")]
fn prune(dir: &Path, keep: usize) {
    let mut files: Vec<_> = std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| Some((e.metadata().ok()?.modified().ok()?, e.path())))
        .collect();
    files.sort_by(|a, b| b.0.cmp(&a.0));
    for (_, path) in files.into_iter().skip(keep) {
        let _ = std::fs::remove_file(path);
    }
}

#[cfg(target_os = "windows")]
pub fn set_desktop(path: &Path, cache_dir: &Path) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;
    use winapi::um::winuser::{
        SystemParametersInfoW, SPIF_SENDCHANGE, SPIF_UPDATEINIFILE, SPI_SETDESKWALLPAPER,
    };

    let path = shell_compatible(path, cache_dir)?;
    // Folder scans hand back forward slashes; the shell only accepts backslashes.
    let native = path.to_string_lossy().replace('/', "\\");
    let wide: Vec<u16> = std::ffi::OsStr::new(&native).encode_wide().chain(Some(0)).collect();
    let ok = unsafe {
        SystemParametersInfoW(
            SPI_SETDESKWALLPAPER,
            0,
            wide.as_ptr() as *mut _,
            SPIF_UPDATEINIFILE | SPIF_SENDCHANGE,
        )
    };
    if ok == 0 {
        return Err("Windows refused the wallpaper".into());
    }
    Ok(())
}

#[cfg(target_os = "windows")]
pub fn set_lock_screen(path: &Path, cache_dir: &Path) -> Result<(), String> {
    use windows::core::HSTRING;
    use windows::Storage::StorageFile;
    use windows::System::UserProfile::LockScreen;

    let path = shell_compatible(path, cache_dir)?;
    let native = HSTRING::from(path.to_string_lossy().replace('/', "\\"));
    let set = || -> windows::core::Result<()> {
        let file = StorageFile::GetFileFromPathAsync(&native)?.get()?;
        LockScreen::SetImageFileAsync(&file)?.get()
    };
    set().map_err(|e| format!("Could not update the lock screen: {e}"))
}

#[cfg(target_os = "macos")]
pub fn set_desktop(path: &Path, _cache_dir: &Path) -> Result<(), String> {
    let escaped = path.to_string_lossy().replace('\\', "\\\\").replace('"', "\\\"");
    let script = format!(
        r#"tell application "System Events" to set picture of every desktop to POSIX file "{escaped}""#
    );
    let status = std::process::Command::new("osascript")
        .args(["-e", &script])
        .status()
        .map_err(|e| format!("osascript failed: {e}"))?;
    if !status.success() {
        return Err("macOS refused the wallpaper".into());
    }
    Ok(())
}

#[cfg(target_os = "linux")]
pub fn set_desktop(path: &Path, _cache_dir: &Path) -> Result<(), String> {
    use std::process::Command;

    let uri = url::Url::from_file_path(path)
        .map_err(|_| "Invalid wallpaper path".to_string())?
        .to_string();
    let set = |key: &str| {
        Command::new("gsettings")
            .args(["set", "org.gnome.desktop.background", key, &uri])
            .status()
            .is_ok_and(|s| s.success())
    };
    let light = set("picture-uri");
    set("picture-uri-dark");
    if light {
        return Ok(());
    }
    match Command::new("feh").arg("--bg-fill").arg(path).status() {
        Ok(status) if status.success() => Ok(()),
        _ => Err("No supported desktop found (needs GNOME or feh)".into()),
    }
}

#[cfg(not(target_os = "windows"))]
pub fn set_lock_screen(_path: &Path, _cache_dir: &Path) -> Result<(), String> {
    Err("Lock screen images are only supported on Windows".into())
}
