use serde::{Deserialize, Serialize};
use std::sync::{Mutex, OnceLock};

use crate::wallpaper_engine::RectPx;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PowerProfile {
    HighPerformance,
    Balanced,
    PowerSaver,
    Custom,
}

impl Default for PowerProfile {
    fn default() -> Self {
        Self::Balanced
    }
}

impl PowerProfile {
    pub fn from_str_lossy(value: &str) -> Self {
        match value.trim().to_ascii_lowercase().as_str() {
            "high_performance" | "high" | "quality" => Self::HighPerformance,
            "power_saver" | "battery" | "eco" | "low" => Self::PowerSaver,
            "custom" => Self::Custom,
            _ => Self::Balanced,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PowerPolicyConfig {
    pub profile: PowerProfile,
    pub target_fps: u32,
    pub pause_on_fullscreen: bool,
    pub pause_on_battery: bool,
    pub pause_on_low_battery: bool,
    pub low_battery_threshold: u8,
    pub pause_on_maximized: bool,
}

impl Default for PowerPolicyConfig {
    fn default() -> Self {
        Self::for_profile(PowerProfile::Balanced)
    }
}

impl PowerPolicyConfig {
    pub fn for_profile(profile: PowerProfile) -> Self {
        match profile {
            PowerProfile::HighPerformance => Self {
                profile,
                target_fps: 0, // Source FPS (up to display refresh rate)
                pause_on_fullscreen: false,
                pause_on_battery: false,
                pause_on_low_battery: false,
                low_battery_threshold: 15,
                pause_on_maximized: false,
            },
            PowerProfile::Balanced => Self {
                profile,
                target_fps: 30,
                pause_on_fullscreen: true,
                pause_on_battery: false,
                pause_on_low_battery: true,
                low_battery_threshold: 20,
                pause_on_maximized: false,
            },
            PowerProfile::PowerSaver => Self {
                profile,
                target_fps: 24,
                pause_on_fullscreen: true,
                pause_on_battery: true,
                pause_on_low_battery: true,
                low_battery_threshold: 35,
                pause_on_maximized: true,
            },
            PowerProfile::Custom => Self {
                profile,
                target_fps: 30,
                pause_on_fullscreen: true,
                pause_on_battery: false,
                pause_on_low_battery: true,
                low_battery_threshold: 20,
                pause_on_maximized: false,
            },
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum WindowCoverage {
    None,
    Overlapping,
    Maximized,
    Fullscreen,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PowerState {
    pub profile: PowerProfile,
    pub ac_connected: Option<bool>,
    pub battery_percent: Option<u8>,
    pub display_on: bool,
    pub system_suspended: bool,
    pub fullscreen_active: bool,
    pub fullscreen_monitor: Option<String>,
    pub maximized_active: bool,
    pub effective_paused: bool,
    pub effective_target_fps: u32,
    pub pause_reason: String,
}

impl Default for PowerState {
    fn default() -> Self {
        Self {
            profile: PowerProfile::Balanced,
            ac_connected: Some(true),
            battery_percent: None,
            display_on: true,
            system_suspended: false,
            fullscreen_active: false,
            fullscreen_monitor: None,
            maximized_active: false,
            effective_paused: false,
            effective_target_fps: 30,
            pause_reason: String::new(),
        }
    }
}

#[derive(Debug, Clone)]
pub struct RawPowerSnapshot {
    pub ac_connected: Option<bool>,
    pub battery_percent: Option<u8>,
    pub display_on: bool,
    pub system_suspended: bool,
    pub coverage: WindowCoverage,
    pub coverage_monitor: Option<String>,
}

impl Default for RawPowerSnapshot {
    fn default() -> Self {
        Self {
            ac_connected: Some(true),
            battery_percent: None,
            display_on: true,
            system_suspended: false,
            coverage: WindowCoverage::None,
            coverage_monitor: None,
        }
    }
}

#[derive(Debug)]
struct PowerManagerState {
    config: PowerPolicyConfig,
    raw: RawPowerSnapshot,
    effective: PowerState,
}

impl Default for PowerManagerState {
    fn default() -> Self {
        let config = PowerPolicyConfig::default();
        let raw = RawPowerSnapshot::default();
        let effective = evaluate_power_policy(&config, &raw);
        Self {
            config,
            raw,
            effective,
        }
    }
}

static POWER_STATE: OnceLock<Mutex<PowerManagerState>> = OnceLock::new();

fn state() -> &'static Mutex<PowerManagerState> {
    POWER_STATE.get_or_init(|| Mutex::new(PowerManagerState::default()))
}

pub fn is_shell_window_class(class_name: &str) -> bool {
    matches!(
        class_name,
        "Progman"
            | "WorkerW"
            | "Shell_TrayWnd"
            | "Shell_SecondaryTrayWnd"
            | "Windows.UI.Core.CoreWindow"
            | "DV2ControlHost"
            | "MsgrIMEWindowClass"
            | "SysShadow"
    )
}

/// Distinguishes true/borderless fullscreen windows from maximized windows (which respect
/// the monitor work area / taskbar) and normal overlapping windows.
pub fn classify_window_coverage(
    window_rect: RectPx,
    monitor_bounds: RectPx,
    monitor_work_area: RectPx,
    is_maximized: bool,
    class_name: &str,
) -> WindowCoverage {
    if is_shell_window_class(class_name) {
        return WindowCoverage::None;
    }
    if monitor_bounds.width <= 0 || monitor_bounds.height <= 0 {
        return WindowCoverage::None;
    }
    if window_rect.width <= 0 || window_rect.height <= 0 {
        return WindowCoverage::None;
    }

    let tol = 2;
    let covers_full_monitor = window_rect.x <= monitor_bounds.x + tol
        && window_rect.y <= monitor_bounds.y + tol
        && (window_rect.x + window_rect.width) >= (monitor_bounds.x + monitor_bounds.width - tol)
        && (window_rect.y + window_rect.height) >= (monitor_bounds.y + monitor_bounds.height - tol);

    if covers_full_monitor {
        return WindowCoverage::Fullscreen;
    }

    let covers_work_area = window_rect.x <= monitor_work_area.x + tol
        && window_rect.y <= monitor_work_area.y + tol
        && (window_rect.x + window_rect.width)
            >= (monitor_work_area.x + monitor_work_area.width - tol)
        && (window_rect.y + window_rect.height)
            >= (monitor_work_area.y + monitor_work_area.height - tol);

    if is_maximized || covers_work_area {
        return WindowCoverage::Maximized;
    }

    let intersects = window_rect.x < monitor_bounds.x + monitor_bounds.width
        && (window_rect.x + window_rect.width) > monitor_bounds.x
        && window_rect.y < monitor_bounds.y + monitor_bounds.height
        && (window_rect.y + window_rect.height) > monitor_bounds.y;

    if intersects {
        WindowCoverage::Overlapping
    } else {
        WindowCoverage::None
    }
}

/// Pure, deterministic power-policy evaluator.
pub fn evaluate_power_policy(config: &PowerPolicyConfig, raw: &RawPowerSnapshot) -> PowerState {
    let on_battery = raw.ac_connected == Some(false);
    let low_battery = on_battery
        && raw
            .battery_percent
            .map(|pct| pct <= config.low_battery_threshold)
            .unwrap_or(false);
    let fullscreen_active = raw.coverage == WindowCoverage::Fullscreen;
    let maximized_active = raw.coverage == WindowCoverage::Maximized;

    let (effective_paused, pause_reason) = if raw.system_suspended {
        (true, "system_suspended".to_string())
    } else if !raw.display_on {
        (true, "display_off".to_string())
    } else if config.pause_on_fullscreen && fullscreen_active {
        (true, "fullscreen_app".to_string())
    } else if config.pause_on_low_battery && low_battery {
        (true, "low_battery".to_string())
    } else if config.pause_on_battery && on_battery {
        (true, "on_battery".to_string())
    } else if config.pause_on_maximized && maximized_active {
        (true, "maximized_window".to_string())
    } else {
        (false, String::new())
    };

    let effective_target_fps = if effective_paused {
        0
    } else if on_battery && config.target_fps == 0 {
        30
    } else {
        config.target_fps
    };

    PowerState {
        profile: config.profile,
        ac_connected: raw.ac_connected,
        battery_percent: raw.battery_percent,
        display_on: raw.display_on,
        system_suspended: raw.system_suspended,
        fullscreen_active,
        fullscreen_monitor: if fullscreen_active {
            raw.coverage_monitor.clone()
        } else {
            None
        },
        maximized_active,
        effective_paused,
        effective_target_fps,
        pause_reason,
    }
}

pub fn current_power_state() -> PowerState {
    state()
        .lock()
        .map(|s| s.effective.clone())
        .unwrap_or_default()
}

pub fn set_profile(profile: PowerProfile) -> PowerState {
    if let Ok(mut st) = state().lock() {
        st.config = PowerPolicyConfig::for_profile(profile);
        st.effective = evaluate_power_policy(&st.config, &st.raw);
        return st.effective.clone();
    }
    PowerState::default()
}

pub fn update_raw_snapshot<F>(mutate: F) -> Option<PowerState>
where
    F: FnOnce(&mut RawPowerSnapshot),
{
    let mut st = state().lock().ok()?;
    mutate(&mut st.raw);
    let next = evaluate_power_policy(&st.config, &st.raw);
    if next != st.effective {
        st.effective = next.clone();
        Some(next)
    } else {
        None
    }
}

#[cfg(target_os = "windows")]
pub mod win {
    use super::*;
    use crate::wallpaper_engine::win::{get_window_rect_px, window_class_name, ThreadDpiScope};
    use crate::wallpaper_engine::{clean_monitor_name, RectPx};
    use std::sync::atomic::{AtomicBool, Ordering};
    use winapi::shared::minwindef::{BOOL, DWORD, HMODULE, LPARAM, LRESULT, UINT, WPARAM};
    use winapi::shared::windef::{HWINEVENTHOOK, HWND};
    use winapi::um::libloaderapi::{GetProcAddress, LoadLibraryA};
    use winapi::um::winuser::{
        CreateWindowExW, DefWindowProcW, DispatchMessageW, GetForegroundWindow, GetMonitorInfoW,
        GetMessageW, GetWindowThreadProcessId, IsZoomed, MonitorFromWindow, RegisterClassExW,
        SetWinEventHook, TranslateMessage, UnhookWinEvent, MONITORINFOEXW,
        MONITOR_DEFAULTTONEAREST, MSG, WNDCLASSEXW, WS_POPUP,
    };

    const WM_POWERBROADCAST_MSG: UINT = 0x0218;
    const PBT_APMSUSPEND: WPARAM = 0x0004;
    const PBT_APMRESUMESUSPEND: WPARAM = 0x0007;
    const PBT_APMRESUMEAUTOMATIC: WPARAM = 0x0012;
    const PBT_APMPOWERSTATUSCHANGE: WPARAM = 0x000A;

    const EVENT_SYSTEM_FOREGROUND: DWORD = 0x0003;
    const WINEVENT_OUTOFCONTEXT: DWORD = 0x0000;
    const WINEVENT_SKIPOWNPROCESS: DWORD = 0x0002;

    #[repr(C)]
    #[allow(non_snake_case)]
    struct SystemPowerStatus {
        ACLineStatus: u8,
        BatteryFlag: u8,
        BatteryLifePercent: u8,
        SystemStatusFlag: u8,
        BatteryLifeTime: u32,
        BatteryFullLifeTime: u32,
    }

    type GetSystemPowerStatusFn = unsafe extern "system" fn(*mut SystemPowerStatus) -> BOOL;

    fn get_system_power_status_fn() -> Option<GetSystemPowerStatusFn> {
        static FN: OnceLock<Option<usize>> = OnceLock::new();
        let addr = *FN.get_or_init(|| unsafe {
            let module: HMODULE = LoadLibraryA(b"kernel32.dll\0".as_ptr() as *const i8);
            if module.is_null() {
                return None;
            }
            let proc = GetProcAddress(module, b"GetSystemPowerStatus\0".as_ptr() as *const i8);
            if proc.is_null() {
                None
            } else {
                Some(proc as usize)
            }
        });
        addr.map(|p| unsafe { std::mem::transmute::<usize, GetSystemPowerStatusFn>(p) })
    }

    pub fn read_system_power_status() -> (Option<bool>, Option<u8>) {
        let Some(f) = get_system_power_status_fn() else {
            return (None, None);
        };
        let mut sps = SystemPowerStatus {
            ACLineStatus: 255,
            BatteryFlag: 255,
            BatteryLifePercent: 255,
            SystemStatusFlag: 0,
            BatteryLifeTime: 0,
            BatteryFullLifeTime: 0,
        };
        if unsafe { f(&mut sps) } == 0 {
            return (None, None);
        }
        let ac_connected = match sps.ACLineStatus {
            0 => Some(false),
            1 => Some(true),
            _ => None,
        };
        let battery_percent = if sps.BatteryLifePercent <= 100 {
            Some(sps.BatteryLifePercent)
        } else {
            None
        };
        (ac_connected, battery_percent)
    }

    pub fn inspect_foreground_coverage() -> (WindowCoverage, Option<String>) {
        let _dpi = ThreadDpiScope::enter();
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.is_null() {
                return (WindowCoverage::None, None);
            }

            let mut pid: DWORD = 0;
            GetWindowThreadProcessId(hwnd, &mut pid);
            if pid == std::process::id() {
                return (WindowCoverage::None, None);
            }

            let cls = window_class_name(hwnd);
            if is_shell_window_class(&cls) {
                return (WindowCoverage::None, None);
            }

            let Some(win_rect) = get_window_rect_px(hwnd) else {
                return (WindowCoverage::None, None);
            };
            let hmon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
            if hmon.is_null() {
                return (WindowCoverage::None, None);
            }

            let mut info: MONITORINFOEXW = std::mem::zeroed();
            info.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
            if GetMonitorInfoW(hmon, &mut info as *mut MONITORINFOEXW as *mut _) == 0 {
                return (WindowCoverage::None, None);
            }

            let bounds = RectPx {
                x: info.rcMonitor.left,
                y: info.rcMonitor.top,
                width: info.rcMonitor.right - info.rcMonitor.left,
                height: info.rcMonitor.bottom - info.rcMonitor.top,
            };
            let work = RectPx {
                x: info.rcWork.left,
                y: info.rcWork.top,
                width: info.rcWork.right - info.rcWork.left,
                height: info.rcWork.bottom - info.rcWork.top,
            };
            let end = info
                .szDevice
                .iter()
                .position(|&c| c == 0)
                .unwrap_or(info.szDevice.len());
            let mon_name = clean_monitor_name(&String::from_utf16_lossy(&info.szDevice[..end]));
            let maximized = IsZoomed(hwnd) != 0;

            let coverage = classify_window_coverage(win_rect, bounds, work, maximized, &cls);
            (coverage, Some(mon_name))
        }
    }

    static POWER_WATCHER_STARTED: AtomicBool = AtomicBool::new(false);
    static POWER_CALLBACK: OnceLock<Box<dyn Fn(PowerState) + Send + Sync + 'static>> =
        OnceLock::new();

    const POWER_WATCHER_CLASS: [u16; 18] = [
        b'C' as u16, b'o' as u16, b'z' as u16, b'y' as u16, b'P' as u16, b'o' as u16,
        b'w' as u16, b'e' as u16, b'r' as u16, b'W' as u16, b'a' as u16, b't' as u16,
        b'c' as u16, b'h' as u16, b'e' as u16, b'r' as u16, b'W' as u16, 0,
    ];

    fn refresh_and_notify() {
        let (ac, pct) = read_system_power_status();
        let (coverage, mon) = inspect_foreground_coverage();
        if let Some(next) = update_raw_snapshot(|raw| {
            raw.ac_connected = ac;
            raw.battery_percent = pct;
            raw.coverage = coverage;
            raw.coverage_monitor = mon;
        }) {
            if let Some(cb) = POWER_CALLBACK.get() {
                cb(next);
            }
        }
    }

    unsafe extern "system" fn foreground_hook_proc(
        _hook: HWINEVENTHOOK,
        _event: DWORD,
        _hwnd: HWND,
        _id_object: i32,
        _id_child: i32,
        _thread_id: DWORD,
        _event_time: DWORD,
    ) {
        let (coverage, mon) = inspect_foreground_coverage();
        if let Some(next) = update_raw_snapshot(|raw| {
            raw.coverage = coverage;
            raw.coverage_monitor = mon;
        }) {
            if let Some(cb) = POWER_CALLBACK.get() {
                cb(next);
            }
        }
    }

    unsafe extern "system" fn power_wnd_proc(
        hwnd: HWND,
        msg: UINT,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        if msg == WM_POWERBROADCAST_MSG {
            match wparam {
                PBT_APMSUSPEND => {
                    if let Some(next) = update_raw_snapshot(|raw| {
                        raw.system_suspended = true;
                    }) {
                        if let Some(cb) = POWER_CALLBACK.get() {
                            cb(next);
                        }
                    }
                }
                PBT_APMRESUMESUSPEND | PBT_APMRESUMEAUTOMATIC => {
                    let (ac, pct) = read_system_power_status();
                    if let Some(next) = update_raw_snapshot(|raw| {
                        raw.system_suspended = false;
                        raw.display_on = true;
                        raw.ac_connected = ac;
                        raw.battery_percent = pct;
                    }) {
                        if let Some(cb) = POWER_CALLBACK.get() {
                            cb(next);
                        }
                    }
                }
                PBT_APMPOWERSTATUSCHANGE => {
                    refresh_and_notify();
                }
                _ => {}
            }
            return 1;
        }
        DefWindowProcW(hwnd, msg, wparam, lparam)
    }

    /// Starts event-driven Windows power & foreground-fullscreen monitoring.
    /// Zero polling: driven exclusively by WM_POWERBROADCAST and EVENT_SYSTEM_FOREGROUND.
    pub fn start_power_watcher<F>(on_change: F)
    where
        F: Fn(PowerState) + Send + Sync + 'static,
    {
        if POWER_WATCHER_STARTED.swap(true, Ordering::SeqCst) {
            return;
        }
        let _ = POWER_CALLBACK.set(Box::new(on_change));
        refresh_and_notify();

        std::thread::Builder::new()
            .name("cozy-power-watcher".to_string())
            .spawn(|| unsafe {
                let _dpi = ThreadDpiScope::enter();
                let hinstance = winapi::um::libloaderapi::GetModuleHandleW(std::ptr::null());
                let mut wc: WNDCLASSEXW = std::mem::zeroed();
                wc.cbSize = std::mem::size_of::<WNDCLASSEXW>() as UINT;
                wc.lpfnWndProc = Some(power_wnd_proc);
                wc.hInstance = hinstance;
                wc.lpszClassName = POWER_WATCHER_CLASS.as_ptr();
                RegisterClassExW(&wc);

                let hwnd = CreateWindowExW(
                    0,
                    POWER_WATCHER_CLASS.as_ptr(),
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

                let hook = SetWinEventHook(
                    EVENT_SYSTEM_FOREGROUND,
                    EVENT_SYSTEM_FOREGROUND,
                    std::ptr::null_mut(),
                    Some(foreground_hook_proc),
                    0,
                    0,
                    WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS,
                );

                let mut msg: MSG = std::mem::zeroed();
                while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {
                    TranslateMessage(&msg);
                    DispatchMessageW(&msg);
                }

                if !hook.is_null() {
                    UnhookWinEvent(hook);
                }
            })
            .ok();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fhd_bounds() -> RectPx {
        RectPx { x: 0, y: 0, width: 1920, height: 1080 }
    }

    fn fhd_work() -> RectPx {
        RectPx { x: 0, y: 0, width: 1920, height: 1032 }
    }

    #[test]
    fn shell_windows_never_trigger_fullscreen_pause() {
        let cov = classify_window_coverage(fhd_bounds(), fhd_bounds(), fhd_work(), false, "Progman");
        assert_eq!(cov, WindowCoverage::None);
        let cov2 = classify_window_coverage(fhd_bounds(), fhd_bounds(), fhd_work(), false, "WorkerW");
        assert_eq!(cov2, WindowCoverage::None);
    }

    #[test]
    fn maximized_window_distinct_from_true_fullscreen() {
        let max_cov = classify_window_coverage(fhd_work(), fhd_bounds(), fhd_work(), true, "Chrome_WidgetWin_1");
        assert_eq!(max_cov, WindowCoverage::Maximized);

        let fs_cov = classify_window_coverage(fhd_bounds(), fhd_bounds(), fhd_work(), false, "UnityWndClass");
        assert_eq!(fs_cov, WindowCoverage::Fullscreen);
    }

    #[test]
    fn balanced_pauses_on_fullscreen_but_not_maximized() {
        let cfg = PowerPolicyConfig::for_profile(PowerProfile::Balanced);
        let max_state = evaluate_power_policy(
            &cfg,
            &RawPowerSnapshot {
                coverage: WindowCoverage::Maximized,
                ..Default::default()
            },
        );
        assert!(!max_state.effective_paused);

        let fs_state = evaluate_power_policy(
            &cfg,
            &RawPowerSnapshot {
                coverage: WindowCoverage::Fullscreen,
                coverage_monitor: Some("DISPLAY1".into()),
                ..Default::default()
            },
        );
        assert!(fs_state.effective_paused);
        assert_eq!(fs_state.pause_reason, "fullscreen_app");
        assert_eq!(fs_state.fullscreen_monitor.as_deref(), Some("DISPLAY1"));
    }

    #[test]
    fn power_saver_pauses_on_battery_and_targets_24fps_on_ac() {
        let cfg = PowerPolicyConfig::for_profile(PowerProfile::PowerSaver);
        let ac_state = evaluate_power_policy(
            &cfg,
            &RawPowerSnapshot {
                ac_connected: Some(true),
                ..Default::default()
            },
        );
        assert!(!ac_state.effective_paused);
        assert_eq!(ac_state.effective_target_fps, 24);

        let bat_state = evaluate_power_policy(
            &cfg,
            &RawPowerSnapshot {
                ac_connected: Some(false),
                battery_percent: Some(65),
                ..Default::default()
            },
        );
        assert!(bat_state.effective_paused);
        assert_eq!(bat_state.pause_reason, "on_battery");
    }

    #[test]
    fn high_performance_ignores_fullscreen_and_battery_but_pauses_on_suspend() {
        let cfg = PowerPolicyConfig::for_profile(PowerProfile::HighPerformance);
        let fs_bat = evaluate_power_policy(
            &cfg,
            &RawPowerSnapshot {
                ac_connected: Some(false),
                battery_percent: Some(5),
                coverage: WindowCoverage::Fullscreen,
                ..Default::default()
            },
        );
        assert!(!fs_bat.effective_paused);
        assert_eq!(fs_bat.effective_target_fps, 30);

        let suspended = evaluate_power_policy(
            &cfg,
            &RawPowerSnapshot {
                system_suspended: true,
                ..Default::default()
            },
        );
        assert!(suspended.effective_paused);
        assert_eq!(suspended.pause_reason, "system_suspended");
    }
}
