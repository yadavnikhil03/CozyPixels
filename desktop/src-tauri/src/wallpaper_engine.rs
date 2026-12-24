use serde::{Deserialize, Serialize};
use std::sync::{Mutex, OnceLock};
use std::sync::atomic::AtomicU64;

pub static WALLPAPER_GENERATION: AtomicU64 = AtomicU64::new(0);

/// Must match `app.windows[0].additionalBrowserArgs` in `tauri.conf.json` so WebView2
/// windows sharing a single User Data Directory reuse one Chromium browser/GPU process
/// without environment-flag collisions (`ERROR_INVALID_STATE`).
///
/// Architectural policy isolation:
/// - Main UI (`main`) enforces visibility suspension in-app via `.app-hidden` CSS animation
///   pausing, paused card hover video previews, and demand-driven diagnostics reporting —
///   avoiding the ~100–250+ MB RAM overhead of a second Chromium browser/GPU process.
/// - Wallpaper renderer (`video_bg`) stays alive when `main` is hidden and obeys
///   `WallpaperPowerManager` events (sleep, fullscreen, battery profiles).
pub const WALLPAPER_BROWSER_ARGS: &str = "--autoplay-policy=no-user-gesture-required --disable-background-timer-throttling --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --disable-direct-composition-video-overlays --disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,CalculateNativeWinOcclusion,IntensiveWakeUpThrottling";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
pub struct RectPx {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct Dimensions {
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MonitorInfo {
    pub device_name: String,
    pub is_primary: bool,
    pub bounds: RectPx,
    pub work_area: RectPx,
    pub dpi: u32,
    pub dpi_scale_percent: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VideoMetrics {
    pub width: u32,
    pub height: u32,
    pub viewport_width: u32,
    pub viewport_height: u32,
    pub dpr: f64,
    pub rendering_mode: String,
    pub source_url: String,
    pub paused: bool,
    pub ended: bool,
    pub ready_state: u32,
    pub network_state: u32,
    pub current_time: f64,
    pub duration: f64,
    pub playback_rate: f64,
    pub video_error: String,
    pub last_playing_event: String,
    pub last_waiting_event: String,
    pub waiting_count: u32,
    pub stalled_count: u32,
    pub recovery_attempts: u32,
    pub presented_frames: u64,
    pub total_video_frames: u64,
    pub dropped_frames: u64,
    pub frames_progressing: bool,
    pub time_progressing: bool,
    pub is_gif: bool,
    pub scale: f64,
    pub offset_x: f64,
    pub offset_y: f64,
    pub decoder_errors: u32,
    pub hw_accel_status: String,
}

impl Default for VideoMetrics {
    fn default() -> Self {
        Self {
            width: 0,
            height: 0,
            viewport_width: 0,
            viewport_height: 0,
            dpr: 1.0,
            rendering_mode: "CENTER_CROP".to_string(),
            source_url: String::new(),
            paused: false,
            ended: false,
            ready_state: 0,
            network_state: 0,
            current_time: 0.0,
            duration: 0.0,
            playback_rate: 1.0,
            video_error: String::new(),
            last_playing_event: String::new(),
            last_waiting_event: String::new(),
            waiting_count: 0,
            stalled_count: 0,
            recovery_attempts: 0,
            presented_frames: 0,
            total_video_frames: 0,
            dropped_frames: 0,
            frames_progressing: false,
            time_progressing: false,
            is_gif: false,
            scale: 1.0,
            offset_x: 0.0,
            offset_y: 0.0,
            decoder_errors: 0,
            hw_accel_status: "UNKNOWN".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WallpaperDiagnostics {
    pub monitor: String,
    pub resolution: String,
    pub dpi_scale_percent: u32,
    pub expected_monitor_rect: RectPx,
    pub actual_hwnd_rect: RectPx,
    pub actual_client_rect: RectPx,
    pub webview_child_rect: RectPx,
    pub parent_hwnd: String,
    pub worker_w_hwnd: String,
    pub video_dimensions: Dimensions,
    pub viewport_dimensions: Dimensions,
    pub rendering_mode: String,
    pub calculated_scale: f64,
    pub calculated_offset_x: f64,
    pub calculated_offset_y: f64,
    pub geometry_status: String,
    pub rendering_status: String,
    pub continuous_playback_status: String,
    pub is_raised_desktop: bool,
    pub host_window_class: String,
    pub wallpaper_kind: String,
    pub monitors: Vec<MonitorInfo>,
    pub video_metrics: VideoMetrics,
    pub power_state: Option<crate::power_manager::PowerState>,
    pub issues: Vec<String>,
    pub formatted_report: String,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct CropRect {
    pub sx: i32,
    pub sy: i32,
    pub sw: i32,
    pub sh: i32,
    pub rendered_w: f64,
    pub rendered_h: f64,
    pub crop_x: f64,
    pub crop_y: f64,
}

#[derive(Debug, Default)]
pub struct EngineState {
    pub wallpaper_kind: String,
    pub active_hwnd: usize,
    pub parent_hwnd: usize,
    pub worker_w_hwnd: usize,
    pub target_rect: RectPx,
    pub expected_monitor_name: String,
    pub is_raised_desktop: bool,
    pub host_window_class: String,
    pub video_metrics: VideoMetrics,
}

static ENGINE_STATE: OnceLock<Mutex<EngineState>> = OnceLock::new();

pub fn engine_state() -> &'static Mutex<EngineState> {
    ENGINE_STATE.get_or_init(|| Mutex::new(EngineState::default()))
}

pub fn update_video_metrics(metrics: VideoMetrics) {
    if let Ok(mut st) = engine_state().lock() {
        st.video_metrics = metrics;
    }
}

pub fn clear_engine_state() {
    if let Ok(mut st) = engine_state().lock() {
        *st = EngineState::default();
    }
}

/// Computes the exact CENTER_CROP (aspect-preserving cover) source rectangle.
pub fn compute_center_crop_src(
    content_w: i32,
    content_h: i32,
    surface_w: i32,
    surface_h: i32,
) -> Option<CropRect> {
    if content_w <= 0 || content_h <= 0 || surface_w <= 0 || surface_h <= 0 {
        return None;
    }

    let cw = content_w as f64;
    let ch = content_h as f64;
    let sw = surface_w as f64;
    let sh = surface_h as f64;

    let scale = (sw / cw).max(sh / ch);
    let rendered_w = cw * scale;
    let rendered_h = ch * scale;
    let crop_x = ((rendered_w - sw) / 2.0).max(0.0);
    let crop_y = ((rendered_h - sh) / 2.0).max(0.0);

    let src_x = (crop_x / scale).round() as i32;
    let src_y = (crop_y / scale).round() as i32;
    let src_w = (sw / scale).round() as i32;
    let src_h = (sh / scale).round() as i32;

    let sx = src_x.clamp(0, content_w - 1);
    let sy = src_y.clamp(0, content_h - 1);
    let clamped_w = src_w.clamp(1, content_w - sx);
    let clamped_h = src_h.clamp(1, content_h - sy);

    Some(CropRect {
        sx,
        sy,
        sw: clamped_w,
        sh: clamped_h,
        rendered_w,
        rendered_h,
        crop_x,
        crop_y,
    })
}

/// Computes viewport-space cover scale and offsets.
pub fn compute_cover_transform(
    video_w: u32,
    video_h: u32,
    viewport_w: u32,
    viewport_h: u32,
) -> (f64, f64, f64) {
    if video_w == 0 || video_h == 0 || viewport_w == 0 || viewport_h == 0 {
        return (1.0, 0.0, 0.0);
    }
    let vw = video_w as f64;
    let vh = video_h as f64;
    let pw = viewport_w as f64;
    let ph = viewport_h as f64;
    let scale = (pw / vw).max(ph / vh);
    let rendered_w = vw * scale;
    let rendered_h = vh * scale;
    let offset_x = (pw - rendered_w) / 2.0;
    let offset_y = (ph - rendered_h) / 2.0;
    (scale, offset_x, offset_y)
}

/// Computes the bounding virtual screen rect across all monitors, supporting negative origins.
pub fn compute_virtual_bounds(monitors: &[MonitorInfo]) -> RectPx {
    let Some(first) = monitors.first() else {
        return RectPx::default();
    };
    let mut left = first.bounds.x;
    let mut top = first.bounds.y;
    let mut right = first.bounds.x + first.bounds.width;
    let mut bottom = first.bounds.y + first.bounds.height;

    for m in &monitors[1..] {
        left = left.min(m.bounds.x);
        top = top.min(m.bounds.y);
        right = right.max(m.bounds.x + m.bounds.width);
        bottom = bottom.max(m.bounds.y + m.bounds.height);
    }

    RectPx {
        x: left,
        y: top,
        width: (right - left).max(0),
        height: (bottom - top).max(0),
    }
}

#[cfg(test)]
pub fn screen_to_parent_client(
    target: RectPx,
    parent_origin_x: i32,
    parent_origin_y: i32,
) -> RectPx {
    RectPx {
        x: target.x - parent_origin_x,
        y: target.y - parent_origin_y,
        width: target.width,
        height: target.height,
    }
}

pub fn clean_monitor_name(raw: &str) -> String {
    raw.trim_start_matches(r"\\.\")
        .trim_end_matches('\0')
        .to_string()
}

pub fn fmt_hwnd(id: usize) -> String {
    if id == 0 {
        "0x0".to_string()
    } else {
        format!("0x{:X}", id)
    }
}

pub fn evaluate_geometry_status(
    expected: &RectPx,
    actual: &RectPx,
    client: &RectPx,
    webview_child: &RectPx,
    has_hwnd: bool,
    wallpaper_kind: &str,
) -> (bool, Vec<String>) {
    let mut issues = Vec::new();
    if !has_hwnd {
        issues.push("No active live wallpaper HWND is attached.".to_string());
        return (false, issues);
    }
    if expected.width <= 0 || expected.height <= 0 {
        issues.push(format!(
            "Invalid expected monitor dimensions: {}x{}.",
            expected.width, expected.height
        ));
    }
    if actual.width <= 0 || actual.height <= 0 {
        issues.push(format!(
            "Invalid actual HWND dimensions: {}x{}.",
            actual.width, actual.height
        ));
    }
    if actual.x != expected.x {
        issues.push(format!(
            "Horizontal offset mismatch: actual X={} vs expected X={}.",
            actual.x, expected.x
        ));
    }
    if actual.y != expected.y {
        issues.push(format!(
            "Vertical offset mismatch: actual Y={} vs expected Y={}.",
            actual.y, expected.y
        ));
    }
    if actual.width != expected.width {
        issues.push(format!(
            "Width mismatch: actual {}px vs expected {}px.",
            actual.width, expected.width
        ));
    }
    if actual.height != expected.height {
        issues.push(format!(
            "Height mismatch: actual {}px vs expected {}px.",
            actual.height, expected.height
        ));
    }
    // Crucial check: tao's MARKER_UNDECORATED_SHADOW shrinks GetClientRect inside GetWindowRect.
    if client.width > 0 && client.height > 0 {
        if client.width != expected.width || client.height != expected.height {
            issues.push(format!(
                "Non-client border/inset detected: client {}x{}px vs expected {}x{}px.",
                client.width, client.height, expected.width, expected.height
            ));
        }
    }
    if wallpaper_kind == "video" && webview_child.width > 0 && webview_child.height > 0 {
        if (webview_child.width - expected.width).abs() > 1
            || (webview_child.height - expected.height).abs() > 1
        {
            issues.push(format!(
                "WebView2 child HWND ({}x{}px) does not fill monitor ({}x{}px).",
                webview_child.width, webview_child.height, expected.width, expected.height
            ));
        }
    }
    (issues.is_empty(), issues)
}

pub fn evaluate_rendering_status(
    video_w: u32,
    video_h: u32,
    viewport_w: u32,
    viewport_h: u32,
    dpr: f64,
    expected: &RectPx,
    rendering_mode: &str,
) -> (bool, Vec<String>) {
    let mut issues = Vec::new();
    if video_w == 0 || video_h == 0 {
        issues.push("Media dimensions are not loaded yet (0x0).".to_string());
    }
    if rendering_mode != "CENTER_CROP" && rendering_mode != "FIT" {
        issues.push(format!("Unsupported rendering mode: {}.", rendering_mode));
    }
    if viewport_w > 0 && viewport_h > 0 && expected.width > 0 && expected.height > 0 {
        let effective_dpr = if dpr.is_finite() && dpr > 0.0 { dpr } else { 1.0 };
        let phys_vp_w = (viewport_w as f64 * effective_dpr).round() as i32;
        let phys_vp_h = (viewport_h as f64 * effective_dpr).round() as i32;
        if (phys_vp_w - expected.width).abs() > 2 || (phys_vp_h - expected.height).abs() > 2 {
            issues.push(format!(
                "WebView viewport ({}x{} CSS @ {:.2}x = {}x{}px) does not match monitor ({}x{}px).",
                viewport_w,
                viewport_h,
                effective_dpr,
                phys_vp_w,
                phys_vp_h,
                expected.width,
                expected.height
            ));
        }
    }
    (issues.is_empty(), issues)
}

/// Evaluates continuous playback strictly: never declares PASS solely from `!paused`.
/// Requires active `frames_progressing` OR `time_progressing` with no fatal error.
pub fn evaluate_playback_status(m: &VideoMetrics, wallpaper_kind: &str) -> (bool, Vec<String>) {
    let mut issues = Vec::new();
    if wallpaper_kind == "gif" || m.is_gif {
        if m.width == 0 || m.height == 0 {
            issues.push("GIF dimensions not initialized.".to_string());
        }
        return (issues.is_empty(), issues);
    }
    if wallpaper_kind != "video" {
        issues.push("No active live video wallpaper.".to_string());
        return (false, issues);
    }
    if !m.video_error.is_empty() {
        issues.push(format!("Video error: {}", m.video_error));
    }
    if m.paused {
        issues.push("Video element is paused.".to_string());
    }
    if m.ended {
        issues.push("Video element ended unexpectedly (loop failed).".to_string());
    }
    if m.ready_state < 2 {
        issues.push(format!("Video readyState too low ({}).", m.ready_state));
    }
    if !m.frames_progressing && !m.time_progressing {
        issues.push(
            "Video frames and playback time are NOT progressing (possible freeze/occlusion)."
                .to_string(),
        );
    }
    (issues.is_empty(), issues)
}

pub fn format_diagnostics_report(d: &WallpaperDiagnostics) -> String {
    let m = &d.video_metrics;
    let last_play = if m.last_playing_event.is_empty() {
        "none"
    } else {
        m.last_playing_event.as_str()
    };
    let last_wait = if m.last_waiting_event.is_empty() {
        "none"
    } else {
        m.last_waiting_event.as_str()
    };
    let err_str = if m.video_error.is_empty() {
        "none"
    } else {
        m.video_error.as_str()
    };
    let power_summary = if let Some(p) = &d.power_state {
        format!(
            "Profile: {:?}\nAC connected: {:?}\nBattery percent: {:?}\nFullscreen active: {}\nMaximized active: {}\nEffective paused: {}\nEffective target FPS: {}\nPause reason: {}",
            p.profile,
            p.ac_connected,
            p.battery_percent,
            p.fullscreen_active,
            p.maximized_active,
            p.effective_paused,
            p.effective_target_fps,
            if p.pause_reason.is_empty() { "none" } else { p.pause_reason.as_str() }
        )
    } else {
        "unavailable".to_string()
    };
    format!(
        "[COZYPIXELS LIVE WALLPAPER DIAGNOSTICS]\n\n\
WINDOW:\n\
Monitor: {} (DPI {}%)\n\
Expected monitor width: {}\n\
Expected monitor height: {}\n\
Actual HWND width: {}\n\
Actual HWND height: {}\n\
Client rect: {}x{}\n\
WebView2 child rect: {}x{}\n\
Window X: {}\n\
Window Y: {}\n\
Parent HWND: {} ({})\n\
WorkerW HWND: {}\n\
Win11 raised desktop: {}\n\n\
RENDERING:\n\
Viewport width: {}\n\
Viewport height: {}\n\
Video width: {}\n\
Video height: {}\n\
Scale mode: {}\n\
Calculated scale: {:.4}\n\
Calculated offset X: {:.2}\n\
Calculated offset Y: {:.2}\n\n\
PLAYBACK:\n\
Video paused: {}\n\
Video ended: {}\n\
Video readyState: {}\n\
Video networkState: {}\n\
Current time: {:.2}s\n\
Duration: {:.2}s\n\
Playback rate: {:.2}x\n\
Presented frames: {} (total {}, dropped {})\n\
Frames progressing: {}\n\
Time progressing: {}\n\
Recovery attempts: {}\n\
Video error: {}\n\
Last playing event: {}\n\
Last waiting event: {}\n\n\
POWER:\n\
{}\n\n\
GPU:\n\
Hardware acceleration status: {}\n\
Decoder errors: {}\n\
Rendering status: {}\n\n\
FINAL:\n\
Screen coverage: {}\n\
Video rendering: {}\n\
Continuous playback: {}",
        d.monitor,
        d.dpi_scale_percent,
        d.expected_monitor_rect.width,
        d.expected_monitor_rect.height,
        d.actual_hwnd_rect.width,
        d.actual_hwnd_rect.height,
        d.actual_client_rect.width,
        d.actual_client_rect.height,
        d.webview_child_rect.width,
        d.webview_child_rect.height,
        d.actual_hwnd_rect.x,
        d.actual_hwnd_rect.y,
        d.parent_hwnd,
        if d.host_window_class.is_empty() {
            "none"
        } else {
            d.host_window_class.as_str()
        },
        d.worker_w_hwnd,
        d.is_raised_desktop,
        d.viewport_dimensions.width,
        d.viewport_dimensions.height,
        d.video_dimensions.width,
        d.video_dimensions.height,
        d.rendering_mode,
        d.calculated_scale,
        d.calculated_offset_x,
        d.calculated_offset_y,
        m.paused,
        m.ended,
        m.ready_state,
        m.network_state,
        m.current_time,
        m.duration,
        m.playback_rate,
        m.presented_frames,
        m.total_video_frames,
        m.dropped_frames,
        m.frames_progressing,
        m.time_progressing,
        m.recovery_attempts,
        err_str,
        last_play,
        last_wait,
        power_summary,
        m.hw_accel_status,
        m.decoder_errors,
        d.rendering_status,
        d.geometry_status,
        d.rendering_status,
        d.continuous_playback_status,
    )
}

#[allow(clippy::too_many_arguments)]
pub fn build_diagnostics_snapshot(
    monitors: Vec<MonitorInfo>,
    actual_hwnd_rect: RectPx,
    actual_client_rect: RectPx,
    webview_child_rect: RectPx,
    parent_hwnd: usize,
    worker_w_hwnd: usize,
    has_hwnd: bool,
    wallpaper_kind: String,
    is_raised_desktop: bool,
    host_window_class: String,
    video_metrics: VideoMetrics,
    requested_monitor: Option<&str>,
) -> WallpaperDiagnostics {
    let target_monitor = requested_monitor
        .and_then(|req| {
            let clean_req = clean_monitor_name(req);
            monitors
                .iter()
                .find(|m| m.device_name.eq_ignore_ascii_case(&clean_req))
        })
        .or_else(|| monitors.iter().find(|m| m.is_primary))
        .or_else(|| monitors.first());

    let (monitor_name, expected_rect, dpi_scale_percent) = if let Some(m) = target_monitor {
        (m.device_name.clone(), m.bounds, m.dpi_scale_percent)
    } else {
        ("DISPLAY1".to_string(), RectPx::default(), 100)
    };

    let resolution = format!("{}x{}", expected_rect.width, expected_rect.height);
    let rendering_mode = if video_metrics.rendering_mode.is_empty() {
        "CENTER_CROP".to_string()
    } else {
        video_metrics.rendering_mode.clone()
    };

    let (calc_scale, calc_off_x, calc_off_y) = compute_cover_transform(
        video_metrics.width,
        video_metrics.height,
        video_metrics.viewport_width,
        video_metrics.viewport_height,
    );

    let (geom_pass, mut issues) = evaluate_geometry_status(
        &expected_rect,
        &actual_hwnd_rect,
        &actual_client_rect,
        &webview_child_rect,
        has_hwnd,
        &wallpaper_kind,
    );
    let (render_pass, render_issues) = evaluate_rendering_status(
        video_metrics.width,
        video_metrics.height,
        video_metrics.viewport_width,
        video_metrics.viewport_height,
        video_metrics.dpr,
        &expected_rect,
        &rendering_mode,
    );
    let (play_pass, play_issues) = evaluate_playback_status(&video_metrics, &wallpaper_kind);
    issues.extend(render_issues);
    issues.extend(play_issues);

    let mut diag = WallpaperDiagnostics {
        monitor: monitor_name,
        resolution,
        dpi_scale_percent,
        expected_monitor_rect: expected_rect,
        actual_hwnd_rect,
        actual_client_rect,
        webview_child_rect,
        parent_hwnd: fmt_hwnd(parent_hwnd),
        worker_w_hwnd: fmt_hwnd(worker_w_hwnd),
        video_dimensions: Dimensions {
            width: video_metrics.width,
            height: video_metrics.height,
        },
        viewport_dimensions: Dimensions {
            width: video_metrics.viewport_width,
            height: video_metrics.viewport_height,
        },
        rendering_mode,
        calculated_scale: if video_metrics.scale > 0.0 && video_metrics.width > 0 {
            video_metrics.scale
        } else {
            calc_scale
        },
        calculated_offset_x: if video_metrics.width > 0 {
            video_metrics.offset_x
        } else {
            calc_off_x
        },
        calculated_offset_y: if video_metrics.height > 0 {
            video_metrics.offset_y
        } else {
            calc_off_y
        },
        geometry_status: if geom_pass { "PASS" } else { "FAIL" }.to_string(),
        rendering_status: if render_pass { "PASS" } else { "FAIL" }.to_string(),
        continuous_playback_status: if play_pass { "PASS" } else { "FAIL" }.to_string(),
        is_raised_desktop,
        host_window_class,
        wallpaper_kind,
        monitors,
        video_metrics,
        power_state: Some(crate::power_manager::current_power_state()),
        issues,
        formatted_report: String::new(),
    };
    diag.formatted_report = format_diagnostics_report(&diag);
    diag
}

#[cfg(target_os = "windows")]
pub mod win {
    use super::*;
    use std::ffi::CStr;
    use std::sync::atomic::{AtomicBool, Ordering};
    use winapi::shared::minwindef::{BOOL, HMODULE, LPARAM, LRESULT, UINT, WPARAM};
    use winapi::shared::windef::{HDC, HMONITOR, HWND, POINT, RECT};
    use winapi::um::libloaderapi::{GetModuleHandleW, GetProcAddress, LoadLibraryA};
    use winapi::um::winuser::{
        CreateWindowExW, DefWindowProcW, DispatchMessageW, EnumChildWindows, EnumDisplayMonitors,
        EnumWindows, FindWindowA, FindWindowExA, GetClassNameA, GetClientRect, GetDpiForWindow,
        GetMessageW, GetMonitorInfoW, GetSystemMetrics, GetWindowLongW, GetWindowRect, IsWindow,
        MapWindowPoints, RegisterClassExW, SendMessageTimeoutA, SetLayeredWindowAttributes,
        SetParent, SetProcessDpiAwarenessContext, SetThreadDpiAwarenessContext, SetWindowLongW,
        SetWindowPos, TranslateMessage, GWL_EXSTYLE, GWL_STYLE, HWND_BOTTOM, HWND_DESKTOP,
        LWA_ALPHA, MONITORINFOEXW, MSG, SMTO_NORMAL, SM_CXSCREEN, SM_CXVIRTUALSCREEN, SM_CYSCREEN,
        SM_CYVIRTUALSCREEN, SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN, SWP_FRAMECHANGED, SWP_NOACTIVATE,
        SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, SWP_SHOWWINDOW, WM_DISPLAYCHANGE, WM_SETTINGCHANGE,
        WNDCLASSEXW, WS_BORDER, WS_CAPTION, WS_CHILD, WS_CLIPCHILDREN, WS_CLIPSIBLINGS,
        WS_DLGFRAME, WS_EX_APPWINDOW, WS_EX_CLIENTEDGE, WS_EX_DLGMODALFRAME, WS_EX_LAYERED,
        WS_EX_NOACTIVATE, WS_EX_STATICEDGE, WS_EX_TOOLWINDOW, WS_EX_WINDOWEDGE, WS_MAXIMIZEBOX,
        WS_MINIMIZEBOX, WS_POPUP, WS_SYSMENU, WS_THICKFRAME,
    };

    const WS_EX_NOREDIRECTIONBITMAP_FLAG: i32 = 0x0020_0000;
    const DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2: isize = -4;
    const MDT_EFFECTIVE_DPI: u32 = 0;

    // Windows 11 DWM attributes to eliminate rounded corners & 1px grey perimeter border.
    const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;
    const DWMWA_BORDER_COLOR: u32 = 34;
    const DWMWCP_DONOTROUND: u32 = 1;
    const DWMWA_COLOR_NONE: u32 = 0xFFFF_FFFE;

    static WATCHER_STARTED: AtomicBool = AtomicBool::new(false);

    pub struct ThreadDpiScope {
        prev: winapi::shared::windef::DPI_AWARENESS_CONTEXT,
    }

    impl ThreadDpiScope {
        pub fn enter() -> Self {
            let prev = unsafe {
                SetThreadDpiAwarenessContext(
                    DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2
                        as winapi::shared::windef::DPI_AWARENESS_CONTEXT,
                )
            };
            Self { prev }
        }
    }

    impl Drop for ThreadDpiScope {
        fn drop(&mut self) {
            if !self.prev.is_null() {
                unsafe {
                    SetThreadDpiAwarenessContext(self.prev);
                }
            }
        }
    }

    pub fn ensure_dpi_awareness() {
        unsafe {
            let _ = SetProcessDpiAwarenessContext(
                DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2
                    as winapi::shared::windef::DPI_AWARENESS_CONTEXT,
            );
        }
    }

    type GetDpiForMonitorFn =
        unsafe extern "system" fn(HMONITOR, u32, *mut u32, *mut u32) -> i32;
    type DwmSetWindowAttributeFn =
        unsafe extern "system" fn(HWND, u32, *const winapi::ctypes::c_void, u32) -> i32;

    fn get_dpi_for_monitor_fn() -> Option<GetDpiForMonitorFn> {
        static FN: OnceLock<Option<usize>> = OnceLock::new();
        let addr = *FN.get_or_init(|| unsafe {
            let module: HMODULE = LoadLibraryA(b"Shcore.dll\0".as_ptr() as *const i8);
            if module.is_null() {
                return None;
            }
            let proc = GetProcAddress(module, b"GetDpiForMonitor\0".as_ptr() as *const i8);
            if proc.is_null() {
                None
            } else {
                Some(proc as usize)
            }
        });
        addr.map(|p| unsafe { std::mem::transmute::<usize, GetDpiForMonitorFn>(p) })
    }

    fn dwm_set_window_attribute_fn() -> Option<DwmSetWindowAttributeFn> {
        static FN: OnceLock<Option<usize>> = OnceLock::new();
        let addr = *FN.get_or_init(|| unsafe {
            let module: HMODULE = LoadLibraryA(b"dwmapi.dll\0".as_ptr() as *const i8);
            if module.is_null() {
                return None;
            }
            let proc = GetProcAddress(module, b"DwmSetWindowAttribute\0".as_ptr() as *const i8);
            if proc.is_null() {
                None
            } else {
                Some(proc as usize)
            }
        });
        addr.map(|p| unsafe { std::mem::transmute::<usize, DwmSetWindowAttributeFn>(p) })
    }

    /// Disables Windows 11 rounded corners and 1px light/grey DWM window border.
    pub unsafe fn strip_dwm_border_and_rounding(hwnd: HWND) {
        if let Some(f) = dwm_set_window_attribute_fn() {
            let corner_pref: u32 = DWMWCP_DONOTROUND;
            let _ = f(
                hwnd,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                &corner_pref as *const u32 as *const _,
                std::mem::size_of::<u32>() as u32,
            );
            let border_color: u32 = DWMWA_COLOR_NONE;
            let _ = f(
                hwnd,
                DWMWA_BORDER_COLOR,
                &border_color as *const u32 as *const _,
                std::mem::size_of::<u32>() as u32,
            );
        }
    }

    fn monitor_dpi(hmon: HMONITOR, fallback_hwnd: HWND) -> u32 {
        if let Some(f) = get_dpi_for_monitor_fn() {
            let mut dpi_x: u32 = 0;
            let mut dpi_y: u32 = 0;
            if unsafe { f(hmon, MDT_EFFECTIVE_DPI, &mut dpi_x, &mut dpi_y) } == 0 && dpi_x > 0 {
                return dpi_x;
            }
        }
        if !fallback_hwnd.is_null() {
            let dpi = unsafe { GetDpiForWindow(fallback_hwnd) };
            if dpi > 0 {
                return dpi;
            }
        }
        96
    }

    pub fn window_class_name(hwnd: HWND) -> String {
        if hwnd.is_null() {
            return String::new();
        }
        let mut buf = [0i8; 128];
        let len = unsafe { GetClassNameA(hwnd, buf.as_mut_ptr(), buf.len() as i32) };
        if len <= 0 {
            return String::new();
        }
        unsafe { CStr::from_ptr(buf.as_ptr()).to_string_lossy().into_owned() }
    }

    pub fn get_window_rect_px(hwnd: HWND) -> Option<RectPx> {
        if hwnd.is_null() || unsafe { IsWindow(hwnd) } == 0 {
            return None;
        }
        let _dpi = ThreadDpiScope::enter();
        let mut rc = RECT {
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
        };
        if unsafe { GetWindowRect(hwnd, &mut rc) } == 0 {
            return None;
        }
        Some(RectPx {
            x: rc.left,
            y: rc.top,
            width: rc.right - rc.left,
            height: rc.bottom - rc.top,
        })
    }

    pub fn get_client_rect_px(hwnd: HWND) -> Option<RectPx> {
        if hwnd.is_null() || unsafe { IsWindow(hwnd) } == 0 {
            return None;
        }
        let _dpi = ThreadDpiScope::enter();
        let mut rc = RECT {
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
        };
        if unsafe { GetClientRect(hwnd, &mut rc) } == 0 {
            return None;
        }
        Some(RectPx {
            x: rc.left,
            y: rc.top,
            width: rc.right - rc.left,
            height: rc.bottom - rc.top,
        })
    }

    /// Finds the direct WebView2 child container (`Chrome_WidgetWin_0`) rect if present.
    pub fn get_webview_child_rect_px(parent: HWND) -> RectPx {
        if parent.is_null() || unsafe { IsWindow(parent) } == 0 {
            return RectPx::default();
        }
        let _dpi = ThreadDpiScope::enter();

        struct ChildCtx {
            found: RectPx,
        }
        unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let cls = window_class_name(hwnd);
            if cls == "Chrome_WidgetWin_0" || cls == "Chrome_WidgetWin_1" {
                if let Some(r) = get_window_rect_px(hwnd) {
                    if r.width > 0 && r.height > 0 {
                        let ctx = &mut *(lparam as *mut ChildCtx);
                        ctx.found = r;
                        return 0;
                    }
                }
            }
            1
        }
        let mut ctx = ChildCtx {
            found: RectPx::default(),
        };
        unsafe {
            EnumChildWindows(parent, Some(cb), &mut ctx as *mut ChildCtx as LPARAM);
        }
        ctx.found
    }

    /// Forces WebView2's direct container child HWNDs to match `(0, 0, width, height)` in client space.
    pub unsafe fn sync_webview_children(parent: HWND, width: i32, height: i32) {
        if parent.is_null() || IsWindow(parent) == 0 || width <= 0 || height <= 0 {
            return;
        }
        let mut child = FindWindowExA(
            parent,
            std::ptr::null_mut(),
            b"Chrome_WidgetWin_0\0".as_ptr() as *const i8,
            std::ptr::null_mut(),
        );
        while !child.is_null() {
            SetWindowPos(
                child,
                std::ptr::null_mut(),
                0,
                0,
                width,
                height,
                SWP_NOZORDER | SWP_NOACTIVATE | SWP_SHOWWINDOW,
            );
            let mut inner = FindWindowExA(
                child,
                std::ptr::null_mut(),
                b"Chrome_WidgetWin_1\0".as_ptr() as *const i8,
                std::ptr::null_mut(),
            );
            while !inner.is_null() {
                SetWindowPos(
                    inner,
                    std::ptr::null_mut(),
                    0,
                    0,
                    width,
                    height,
                    SWP_NOZORDER | SWP_NOACTIVATE | SWP_SHOWWINDOW,
                );
                inner = FindWindowExA(
                    child,
                    inner,
                    b"Chrome_WidgetWin_1\0".as_ptr() as *const i8,
                    std::ptr::null_mut(),
                );
            }
            child = FindWindowExA(
                parent,
                child,
                b"Chrome_WidgetWin_0\0".as_ptr() as *const i8,
                std::ptr::null_mut(),
            );
        }
    }

    pub fn enumerate_monitors() -> Vec<MonitorInfo> {
        let _dpi = ThreadDpiScope::enter();
        let progman =
            unsafe { FindWindowA(b"Progman\0".as_ptr() as *const i8, std::ptr::null_mut()) };

        struct EnumCtx {
            monitors: Vec<MonitorInfo>,
            progman: HWND,
        }

        unsafe extern "system" fn callback(
            hmon: HMONITOR,
            _hdc: HDC,
            _rect: *mut RECT,
            lparam: LPARAM,
        ) -> BOOL {
            let ctx = &mut *(lparam as *mut EnumCtx);
            let mut info: MONITORINFOEXW = std::mem::zeroed();
            info.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
            if GetMonitorInfoW(hmon, &mut info as *mut MONITORINFOEXW as *mut _) != 0 {
                let end = info
                    .szDevice
                    .iter()
                    .position(|&c| c == 0)
                    .unwrap_or(info.szDevice.len());
                let raw_name = String::from_utf16_lossy(&info.szDevice[..end]);
                let dpi = monitor_dpi(hmon, ctx.progman);
                let dpi_scale_percent = ((dpi as f64 * 100.0) / 96.0).round() as u32;
                ctx.monitors.push(MonitorInfo {
                    device_name: clean_monitor_name(&raw_name),
                    is_primary: (info.dwFlags & 1) != 0,
                    bounds: RectPx {
                        x: info.rcMonitor.left,
                        y: info.rcMonitor.top,
                        width: info.rcMonitor.right - info.rcMonitor.left,
                        height: info.rcMonitor.bottom - info.rcMonitor.top,
                    },
                    work_area: RectPx {
                        x: info.rcWork.left,
                        y: info.rcWork.top,
                        width: info.rcWork.right - info.rcWork.left,
                        height: info.rcWork.bottom - info.rcWork.top,
                    },
                    dpi,
                    dpi_scale_percent,
                });
            }
            1
        }

        let mut ctx = EnumCtx {
            monitors: Vec::new(),
            progman,
        };
        unsafe {
            EnumDisplayMonitors(
                std::ptr::null_mut(),
                std::ptr::null_mut(),
                Some(callback),
                &mut ctx as *mut EnumCtx as LPARAM,
            );
        }

        if ctx.monitors.is_empty() {
            let mut x = unsafe { GetSystemMetrics(SM_XVIRTUALSCREEN) };
            let mut y = unsafe { GetSystemMetrics(SM_YVIRTUALSCREEN) };
            let mut w = unsafe { GetSystemMetrics(SM_CXVIRTUALSCREEN) };
            let mut h = unsafe { GetSystemMetrics(SM_CYVIRTUALSCREEN) };
            if w <= 0 {
                w = unsafe { GetSystemMetrics(SM_CXSCREEN) };
                x = 0;
            }
            if h <= 0 {
                h = unsafe { GetSystemMetrics(SM_CYSCREEN) };
                y = 0;
            }
            let dpi = if !progman.is_null() {
                unsafe { GetDpiForWindow(progman) }.max(96)
            } else {
                96
            };
            ctx.monitors.push(MonitorInfo {
                device_name: "DISPLAY1".to_string(),
                is_primary: true,
                bounds: RectPx {
                    x,
                    y,
                    width: w,
                    height: h,
                },
                work_area: RectPx {
                    x,
                    y,
                    width: w,
                    height: h,
                },
                dpi,
                dpi_scale_percent: ((dpi as f64 * 100.0) / 96.0).round() as u32,
            });
        }

        ctx.monitors
    }

    pub fn resolve_target_rect(monitor_name: Option<&str>) -> (String, RectPx, f64) {
        let monitors = enumerate_monitors();
        if let Some(name) = monitor_name {
            let clean = clean_monitor_name(name);
            if let Some(m) = monitors
                .iter()
                .find(|m| m.device_name.eq_ignore_ascii_case(&clean))
            {
                let scale = (m.dpi as f64 / 96.0).max(1.0);
                return (m.device_name.clone(), m.bounds, scale);
            }
        }
        if monitors.len() == 1 {
            let m = &monitors[0];
            let scale = (m.dpi as f64 / 96.0).max(1.0);
            (m.device_name.clone(), m.bounds, scale)
        } else {
            let primary = monitors.iter().find(|m| m.is_primary);
            let name = primary
                .map(|m| m.device_name.clone())
                .unwrap_or_else(|| "DISPLAY1".to_string());
            let scale = primary
                .map(|m| (m.dpi as f64 / 96.0).max(1.0))
                .unwrap_or(1.0);
            (name, compute_virtual_bounds(&monitors), scale)
        }
    }

    #[derive(Debug, Clone, Copy)]
    pub struct DesktopHost {
        pub parent: HWND,
        pub insert_after: HWND,
        pub worker_w: HWND,
        pub progman: HWND,
        pub is_raised_desktop: bool,
    }

    pub fn resolve_desktop_host() -> Option<DesktopHost> {
        let _dpi = ThreadDpiScope::enter();
        unsafe {
            let progman = FindWindowA(b"Progman\0".as_ptr() as *const i8, std::ptr::null_mut());
            if progman.is_null() {
                return None;
            }

            let ex_style = GetWindowLongW(progman, GWL_EXSTYLE);
            let is_raised_desktop = (ex_style & WS_EX_NOREDIRECTIONBITMAP_FLAG) != 0;

            for attempt in 0..6 {
                if attempt > 0 {
                    std::thread::sleep(std::time::Duration::from_millis(60));
                }

                let mut result: usize = 0;
                SendMessageTimeoutA(progman, 0x052C, 0xD, 0x1, SMTO_NORMAL, 1000, &mut result);

                if is_raised_desktop {
                    let shell_def_view = FindWindowExA(
                        progman,
                        std::ptr::null_mut(),
                        b"SHELLDLL_DefView\0".as_ptr() as *const i8,
                        std::ptr::null_mut(),
                    );
                    let worker_w = FindWindowExA(
                        progman,
                        std::ptr::null_mut(),
                        b"WorkerW\0".as_ptr() as *const i8,
                        std::ptr::null_mut(),
                    );

                    // Prefer attaching directly to Progman's child WorkerW (ex=0x0) when it exists
                    // and covers the display: avoids WS_EX_LAYERED (LWA_ALPHA=255) wrapping
                    // WebView2's Intermediate D3D Window, which stalls DComp/GPU presentation on
                    // Win11 24H2+ hybrid-GPU systems.
                    if !worker_w.is_null() {
                        if let Some(wr) = get_client_rect_px(worker_w) {
                            if wr.width > 0 && wr.height > 0 {
                                return Some(DesktopHost {
                                    parent: worker_w,
                                    insert_after: std::ptr::null_mut(),
                                    worker_w,
                                    progman,
                                    is_raised_desktop: true,
                                });
                            }
                        }
                    }
                    if !shell_def_view.is_null() {
                        return Some(DesktopHost {
                            parent: progman,
                            insert_after: shell_def_view,
                            worker_w,
                            progman,
                            is_raised_desktop: true,
                        });
                    }
                } else {
                    struct SearchCtx {
                        worker_w: HWND,
                    }
                    unsafe extern "system" fn enum_window(hwnd: HWND, lparam: LPARAM) -> BOOL {
                        let def_view = FindWindowExA(
                            hwnd,
                            std::ptr::null_mut(),
                            b"SHELLDLL_DefView\0".as_ptr() as *const i8,
                            std::ptr::null_mut(),
                        );
                        if !def_view.is_null() {
                            let worker_w = FindWindowExA(
                                std::ptr::null_mut(),
                                hwnd,
                                b"WorkerW\0".as_ptr() as *const i8,
                                std::ptr::null_mut(),
                            );
                            if !worker_w.is_null() {
                                let ctx = &mut *(lparam as *mut SearchCtx);
                                ctx.worker_w = worker_w;
                                return 0;
                            }
                        }
                        1
                    }

                    let mut ctx = SearchCtx {
                        worker_w: std::ptr::null_mut(),
                    };
                    EnumWindows(Some(enum_window), &mut ctx as *mut SearchCtx as LPARAM);
                    if !ctx.worker_w.is_null() {
                        return Some(DesktopHost {
                            parent: ctx.worker_w,
                            insert_after: std::ptr::null_mut(),
                            worker_w: ctx.worker_w,
                            progman,
                            is_raised_desktop: false,
                        });
                    }
                }
            }

            Some(DesktopHost {
                parent: progman,
                insert_after: std::ptr::null_mut(),
                worker_w: std::ptr::null_mut(),
                progman,
                is_raised_desktop,
            })
        }
    }

    pub unsafe fn map_screen_rect_to_parent_client(parent: HWND, target: RectPx) -> RectPx {
        let mut pts = [
            POINT {
                x: target.x,
                y: target.y,
            },
            POINT {
                x: target.x + target.width,
                y: target.y + target.height,
            },
        ];
        MapWindowPoints(HWND_DESKTOP, parent, pts.as_mut_ptr(), 2);
        RectPx {
            x: pts[0].x,
            y: pts[0].y,
            width: pts[1].x - pts[0].x,
            height: pts[1].y - pts[0].y,
        }
    }

    pub unsafe fn ensure_workerw_bottom(host: &DesktopHost) {
        if host.is_raised_desktop
            && !host.worker_w.is_null()
            && IsWindow(host.worker_w) != 0
            && host.parent == host.progman
        {
            SetWindowPos(
                host.worker_w,
                HWND_BOTTOM,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );
        }
    }

    /// Attaches a wallpaper HWND to the resolved desktop host and positions it using exact
    /// physical-pixel parent-client coordinates with zero DWM border/shadow insets.
    pub unsafe fn attach_and_position_hwnd(
        hwnd: HWND,
        host: &DesktopHost,
        target_screen_rect: RectPx,
        is_webview_window: bool,
    ) -> Result<RectPx, String> {
        attach_and_position_hwnd_ex(hwnd, host, target_screen_rect, is_webview_window, true)
    }

    pub unsafe fn attach_and_position_hwnd_ex(
        hwnd: HWND,
        host: &DesktopHost,
        target_screen_rect: RectPx,
        is_webview_window: bool,
        show_window: bool,
    ) -> Result<RectPx, String> {
        let _dpi = ThreadDpiScope::enter();
        if hwnd.is_null() || IsWindow(hwnd) == 0 {
            return Err("Target wallpaper HWND is invalid".to_string());
        }
        if host.parent.is_null() || IsWindow(host.parent) == 0 {
            return Err("Desktop host HWND is invalid".to_string());
        }

        // Disable Win11 DWM rounded corners and 1px light/grey border BEFORE reparenting.
        strip_dwm_border_and_rounding(hwnd);

        // Strip all top-level window chrome/borders so client rect == window rect.
        let mut style = GetWindowLongW(hwnd, GWL_STYLE);
        style &= !((WS_POPUP
            | WS_CAPTION
            | WS_THICKFRAME
            | WS_MINIMIZEBOX
            | WS_MAXIMIZEBOX
            | WS_SYSMENU
            | WS_BORDER
            | WS_DLGFRAME) as i32);
        style |= (WS_CHILD | WS_CLIPSIBLINGS | WS_CLIPCHILDREN) as i32;
        SetWindowLongW(hwnd, GWL_STYLE, style);

        let mut ex_style = GetWindowLongW(hwnd, GWL_EXSTYLE);
        ex_style &= !((WS_EX_WINDOWEDGE
            | WS_EX_CLIENTEDGE
            | WS_EX_STATICEDGE
            | WS_EX_DLGMODALFRAME
            | WS_EX_APPWINDOW) as i32);
        ex_style |= (WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE) as i32;

        // Only apply WS_EX_LAYERED when parenting directly to WS_EX_NOREDIRECTIONBITMAP Progman.
        // When parenting to a non-layered WorkerW child, keep WS_EX_LAYERED OFF so WebView2's
        // Intermediate D3D Window swapchain presents natively with zero redirection stalls.
        if host.is_raised_desktop && host.parent == host.progman && is_webview_window {
            ex_style |= WS_EX_LAYERED as i32;
            SetWindowLongW(hwnd, GWL_EXSTYLE, ex_style);
            SetLayeredWindowAttributes(hwnd, 0, 255, LWA_ALPHA);
        } else {
            ex_style &= !(WS_EX_LAYERED as i32);
            SetWindowLongW(hwnd, GWL_EXSTYLE, ex_style);
        }

        SetParent(hwnd, host.parent);

        let local_rect = map_screen_rect_to_parent_client(host.parent, target_screen_rect);

        let (insert_after, z_flags) =
            if !host.insert_after.is_null() && IsWindow(host.insert_after) != 0 {
                (host.insert_after, 0u32)
            } else {
                (std::ptr::null_mut(), SWP_NOZORDER)
            };

        let vis_flag = if show_window {
            SWP_SHOWWINDOW
        } else {
            winapi::um::winuser::SWP_HIDEWINDOW
        };

        SetWindowPos(
            hwnd,
            insert_after,
            local_rect.x,
            local_rect.y,
            local_rect.width,
            local_rect.height,
            z_flags | SWP_FRAMECHANGED | SWP_NOACTIVATE | vis_flag,
        );

        ensure_workerw_bottom(host);
        if is_webview_window {
            sync_webview_children(hwnd, local_rect.width, local_rect.height);
        }

        let mut actual = get_window_rect_px(hwnd).unwrap_or_default();
        let client = get_client_rect_px(hwnd).unwrap_or_default();
        if actual != target_screen_rect
            || client.width != target_screen_rect.width
            || client.height != target_screen_rect.height
        {
            let retry_local = map_screen_rect_to_parent_client(host.parent, target_screen_rect);
            strip_dwm_border_and_rounding(hwnd);
            SetWindowPos(
                hwnd,
                insert_after,
                retry_local.x,
                retry_local.y,
                retry_local.width,
                retry_local.height,
                z_flags | SWP_FRAMECHANGED | SWP_NOACTIVATE | vis_flag,
            );
            ensure_workerw_bottom(host);
            if is_webview_window {
                sync_webview_children(hwnd, retry_local.width, retry_local.height);
            }
            actual = get_window_rect_px(hwnd).unwrap_or_default();
        }

        Ok(actual)
    }

    static WATCHER_CALLBACK: OnceLock<Box<dyn Fn() + Send + Sync + 'static>> = OnceLock::new();

    const WATCHER_CLASS: [u16; 18] = [
        b'C' as u16, b'o' as u16, b'z' as u16, b'y' as u16, b'D' as u16, b'i' as u16,
        b's' as u16, b'p' as u16, b'W' as u16, b'a' as u16, b't' as u16, b'c' as u16,
        b'h' as u16, b'e' as u16, b'r' as u16, b'W' as u16, b'n' as u16, 0,
    ];

    unsafe extern "system" fn watcher_wnd_proc(
        hwnd: HWND,
        msg: UINT,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        if msg == WM_DISPLAYCHANGE || (msg == WM_SETTINGCHANGE && wparam == 0x002F) {
            if let Some(cb) = WATCHER_CALLBACK.get() {
                cb();
            }
            return 0;
        }
        DefWindowProcW(hwnd, msg, wparam, lparam)
    }

    pub fn start_display_change_watcher<F>(on_display_change: F)
    where
        F: Fn() + Send + Sync + 'static,
    {
        if WATCHER_STARTED.swap(true, Ordering::SeqCst) {
            return;
        }
        let _ = WATCHER_CALLBACK.set(Box::new(on_display_change));

        std::thread::Builder::new()
            .name("cozy-display-watcher".to_string())
            .spawn(|| unsafe {
                let _dpi = ThreadDpiScope::enter();
                let hinstance = GetModuleHandleW(std::ptr::null());
                let mut wc: WNDCLASSEXW = std::mem::zeroed();
                wc.cbSize = std::mem::size_of::<WNDCLASSEXW>() as UINT;
                wc.lpfnWndProc = Some(watcher_wnd_proc);
                wc.hInstance = hinstance;
                wc.lpszClassName = WATCHER_CLASS.as_ptr();
                RegisterClassExW(&wc);

                let hwnd = CreateWindowExW(
                    0,
                    WATCHER_CLASS.as_ptr(),
                    std::ptr::null(),
                    WS_POPUP,
                    0,
                    0,
                    0,
                    0,
                    std::ptr::null_mut(),
                    std::ptr::null_mut(),
                    hinstance,
                    std::ptr::null_mut(),
                );
                if hwnd.is_null() {
                    return;
                }

                let mut msg: MSG = std::mem::zeroed();
                while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {
                    TranslateMessage(&msg);
                    DispatchMessageW(&msg);
                }
            })
            .ok();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn center_crop_exact_same_aspect_ratio() {
        let crop = compute_center_crop_src(2560, 1440, 1920, 1080).unwrap();
        assert_eq!(crop.sx, 0);
        assert_eq!(crop.sy, 0);
        assert_eq!(crop.sw, 2560);
        assert_eq!(crop.sh, 1440);
    }

    #[test]
    fn cover_transform_16_9_on_16_10() {
        let (scale, off_x, off_y) = compute_cover_transform(1920, 1080, 1536, 960);
        assert!((scale - (960.0 / 1080.0)).abs() < 1e-6);
        assert!(off_x < 0.0);
        assert!((off_y).abs() < 1e-6);
    }

    #[test]
    fn geometry_detects_non_client_inset_border() {
        let expected = RectPx { x: 0, y: 0, width: 1920, height: 1200 };
        let window_ok = expected;
        let client_inset = RectPx { x: 0, y: 0, width: 1918, height: 1198 };
        let (ok, issues) = evaluate_geometry_status(
            &expected,
            &window_ok,
            &client_inset,
            &client_inset,
            true,
            "video",
        );
        assert!(!ok);
        assert!(issues.iter().any(|i| i.contains("Non-client border/inset")));
    }

    #[test]
    fn playback_requires_progress_not_just_unpaused() {
        let frozen = VideoMetrics {
            width: 1920,
            height: 1080,
            paused: false,
            ended: false,
            ready_state: 4,
            frames_progressing: false,
            time_progressing: false,
            ..Default::default()
        };
        let (ok, _) = evaluate_playback_status(&frozen, "video");
        assert!(!ok);

        let playing = VideoMetrics {
            frames_progressing: true,
            time_progressing: true,
            ..frozen
        };
        let (ok2, _) = evaluate_playback_status(&playing, "video");
        assert!(ok2);
    }

    #[test]
    fn virtual_bounds_and_negative_monitor_offsets() {
        let monitors = vec![
            MonitorInfo {
                device_name: "DISPLAY2".into(),
                is_primary: false,
                bounds: RectPx { x: -1920, y: -200, width: 1920, height: 1080 },
                work_area: RectPx { x: -1920, y: -200, width: 1920, height: 1080 },
                dpi: 96,
                dpi_scale_percent: 100,
            },
            MonitorInfo {
                device_name: "DISPLAY1".into(),
                is_primary: true,
                bounds: RectPx { x: 0, y: 0, width: 2560, height: 1440 },
                work_area: RectPx { x: 0, y: 0, width: 2560, height: 1400 },
                dpi: 144,
                dpi_scale_percent: 150,
            },
        ];
        let vb = compute_virtual_bounds(&monitors);
        assert_eq!(vb, RectPx { x: -1920, y: -200, width: 4480, height: 1640 });
        assert_eq!(
            screen_to_parent_client(monitors[0].bounds, vb.x, vb.y),
            RectPx { x: 0, y: 0, width: 1920, height: 1080 }
        );
    }
}
