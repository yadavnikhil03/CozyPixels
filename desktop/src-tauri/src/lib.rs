mod feeds;
mod library;
mod live;
mod imported;
mod lively;
mod media;
mod rotation;
mod still;
mod thumbs;

use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, WindowEvent};

const AUTOSTART_FLAG: &str = "--autostart";

/// Serialises every change to the desktop, still or live.
pub(crate) static WALLPAPER_LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

/// Makes sure the files of a wallpaper are on this PC. The path is empty for web wallpapers.
pub(crate) async fn fetch(app: &AppHandle, source: &str) -> Result<std::path::PathBuf, String> {
    if lively::is_lively(source) {
        lively::install(app, source).await?;
        return Ok(std::path::PathBuf::new());
    }
    media::ensure_local(app, source).await
}

/// Applies a still or live wallpaper. `wanted` is checked once the file is
/// ready, so a cancelled request doesn't replace a newer choice.
/// Returns whether the wallpaper was applied.
pub(crate) async fn apply(
    app: &AppHandle,
    source: &str,
    wanted: impl Fn() -> bool,
) -> Result<bool, String> {
    // Fetched before taking the lock, so a slow download doesn't hold up other changes.
    let path = fetch(app, source).await?;
    let _guard = WALLPAPER_LOCK.lock().await;
    if !wanted() {
        return Ok(false);
    }
    if media::is_live(source) {
        live::play(app, source).await?;
    } else {
        let cache_dir = media::cache_dir(app)?;
        tokio::task::spawn_blocking(move || still::set_desktop(&path, &cache_dir))
            .await
            .map_err(|e| e.to_string())??;
        // Only drop the live layer once the still image is really in place.
        live::stop(app).await;
    }
    Ok(true)
}

#[tauri::command]
async fn set_wallpaper(app: AppHandle, source: String) -> Result<(), String> {
    apply(&app, &source, || true).await.map(|_| ())
}

#[tauri::command]
async fn set_lock_screen(app: AppHandle, source: String) -> Result<(), String> {
    if media::is_live(&source) {
        return Err("The lock screen only supports still images".into());
    }
    let path = media::ensure_local(&app, &source).await?;
    let cache_dir = media::cache_dir(&app)?;
    tokio::task::spawn_blocking(move || still::set_lock_screen(&path, &cache_dir))
        .await
        .map_err(|e| e.to_string())?
}

/// Blends the native title bar into the app. Windows 11 only; older versions
/// ignore the attribute.
#[tauri::command]
fn set_titlebar_color(window: tauri::WebviewWindow, red: u8, green: u8, blue: u8) {
    #[cfg(target_os = "windows")]
    if let Ok(hwnd) = window.hwnd() {
        const DWMWA_CAPTION_COLOR: u32 = 35;
        let color = u32::from_le_bytes([red, green, blue, 0]);
        unsafe {
            winapi::um::dwmapi::DwmSetWindowAttribute(
                hwnd.0 as _,
                DWMWA_CAPTION_COLOR,
                &color as *const u32 as *const _,
                std::mem::size_of::<u32>() as u32,
            );
        }
    }
    #[cfg(not(target_os = "windows"))]
    let _ = (window, red, green, blue);
}

fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn build_tray(app: &tauri::App) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "Open CozyPixels", true, None::<&str>)?;
    let next = MenuItem::with_id(app, "next", "Next wallpaper", true, None::<&str>)?;
    let rotate = MenuItem::with_id(app, "rotate", "Toggle auto-rotate", true, None::<&str>)?;
    let stop = MenuItem::with_id(app, "stop-live", "Stop live wallpaper", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let line = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(app, &[&show, &line, &next, &rotate, &stop, &line, &quit])?;

    let mut tray = TrayIconBuilder::with_id("main")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .tooltip("CozyPixels")
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => show_main_window(app),
            "next" => {
                let _ = app.emit("tray-next-wallpaper", ());
            }
            "rotate" => {
                let _ = app.emit("tray-toggle-rotate", ());
            }
            "stop-live" => {
                tauri::async_runtime::spawn(live::stop_live_wallpaper(app.clone()));
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show_main_window(app)))
        .register_asynchronous_uri_scheme_protocol(lively::SCHEME, |context, request, responder| {
            lively::serve(context.app_handle(), request, responder)
        })
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_autostart::Builder::new().args([AUTOSTART_FLAG]).build())
        .manage(live::LiveState::default())
        .manage(feeds::Feeds::default())
        .setup(|app| {
            build_tray(app)?;
            // The window starts hidden so a launch at login stays in the tray.
            if !std::env::args().any(|arg| arg == AUTOSTART_FLAG) {
                show_main_window(app.handle());
            }
            tauri::async_runtime::spawn(live::restore(app.handle().clone()));
            Ok(())
        })
        .on_window_event(|window, event| {
            if let (WindowEvent::CloseRequested { api, .. }, "main") = (event, window.label()) {
                let _ = window.hide();
                api.prevent_close();
            }
        })
        .invoke_handler(tauri::generate_handler![
            set_wallpaper,
            set_lock_screen,
            set_titlebar_color,
            live::live_playing,
            live::live_loaded,
            live::live_failed,
            live::stop_live_wallpaper,
            feeds::live_feeds,
            lively::prepare_lively,
            lively::community_updates,
            lively::downloaded_lively,
            lively::remove_download,
            imported::import_lively,
            imported::import_link,
            imported::share_lively,
            imported::imported_lively,
            imported::remove_imported_lively,
            imported::lively_library,
            thumbs::thumbnail,
            rotation::start_auto_rotate,
            rotation::stop_auto_rotate,
            rotation::update_rotate_interval,
            library::scan_local_directory,
            library::delete_local_wallpaper,
            library::save_wallpaper,
            library::cached_path,
            library::start_library_sync,
            library::stop_library_sync,
            library::cache_size,
            library::clear_cache,
        ])
        .run(tauri::generate_context!())
        .expect("error while running CozyPixels");
}
