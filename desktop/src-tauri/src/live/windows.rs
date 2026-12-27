//! Pins a window between the Windows wallpaper and the desktop icons.
//!
//! There are two desktop layouts to support:
//!
//! * Up to Windows 11 23H2, asking Progman to split the desktop creates a
//!   top-level `WorkerW` behind the icons. Our window becomes its child.
//! * From Windows 11 24H2 the icons stay inside Progman, which is composed
//!   without a redirection bitmap. Children must be layered to be visible at
//!   all, and have to be ordered between the icon view and the wallpaper.

use super::Screen;
use std::ptr::null_mut;
use winapi::shared::minwindef::{BOOL, LPARAM, TRUE};
use winapi::shared::windef::{HDC, HMONITOR, HWND, POINT, RECT};
use winapi::um::dwmapi::DwmGetWindowAttribute;
use winapi::um::errhandlingapi::GetLastError;
use winapi::um::winuser::*;

/// Undocumented Progman message that spawns the WorkerW behind the icons.
const WM_SPAWN_WORKER: u32 = 0x052C;

struct Desktop {
    parent: HWND,
    /// Set on 24H2+, where z-order inside Progman matters.
    raised: Option<RaisedDesktop>,
}

struct RaisedDesktop {
    icons: HWND,
    wallpaper: HWND,
}

unsafe fn child(parent: HWND, class: &std::ffi::CStr) -> HWND {
    FindWindowExA(parent, null_mut(), class.as_ptr(), null_mut())
}

unsafe extern "system" fn find_legacy_worker(top: HWND, out: LPARAM) -> BOOL {
    if !child(top, c"SHELLDLL_DefView").is_null() {
        *(out as *mut HWND) = FindWindowExA(null_mut(), top, c"WorkerW".as_ptr(), null_mut());
    }
    TRUE
}

unsafe fn split_desktop() {
    let progman = FindWindowA(c"Progman".as_ptr(), null_mut());
    if !progman.is_null() {
        SendMessageTimeoutA(progman, WM_SPAWN_WORKER, 0xD, 1, SMTO_NORMAL, 1000, null_mut());
    }
}

unsafe fn find_desktop() -> Result<Desktop, String> {
    let progman = FindWindowA(c"Progman".as_ptr(), null_mut());
    if progman.is_null() {
        return Err("The Windows desktop isn't running".into());
    }

    if GetWindowLongW(progman, GWL_EXSTYLE) as u32 & WS_EX_NOREDIRECTIONBITMAP != 0 {
        let icons = child(progman, c"SHELLDLL_DefView");
        let wallpaper = child(progman, c"WorkerW");
        return Ok(Desktop { parent: progman, raised: Some(RaisedDesktop { icons, wallpaper }) });
    }

    let mut worker: HWND = null_mut();
    EnumWindows(Some(find_legacy_worker), &mut worker as *mut HWND as LPARAM);
    let parent = if worker.is_null() { progman } else { worker };
    Ok(Desktop { parent, raised: None })
}

/// The whole virtual desktop, in physical pixels.
fn virtual_bounds() -> RECT {
    unsafe {
        let left = GetSystemMetrics(SM_XVIRTUALSCREEN);
        let top = GetSystemMetrics(SM_YVIRTUALSCREEN);
        RECT {
            left,
            top,
            right: left + GetSystemMetrics(SM_CXVIRTUALSCREEN),
            bottom: top + GetSystemMetrics(SM_CYVIRTUALSCREEN),
        }
    }
}

fn same_rect(a: &RECT, b: &RECT) -> bool {
    a.left == b.left && a.top == b.top && a.right == b.right && a.bottom == b.bottom
}

/// Monitor positions as fractions of the virtual desktop.
pub fn screens() -> Vec<Screen> {
    unsafe extern "system" fn collect(_: HMONITOR, _: HDC, rect: *mut RECT, out: LPARAM) -> BOOL {
        (*(out as *mut Vec<RECT>)).push(*rect);
        TRUE
    }
    let mut rects: Vec<RECT> = Vec::new();
    unsafe {
        EnumDisplayMonitors(null_mut(), null_mut(), Some(collect), &mut rects as *mut _ as LPARAM);
    }
    let area = virtual_bounds();
    let width = f64::from((area.right - area.left).max(1));
    let height = f64::from((area.bottom - area.top).max(1));
    rects
        .iter()
        .map(|r| Screen {
            x: f64::from(r.left - area.left) / width,
            y: f64::from(r.top - area.top) / height,
            width: f64::from(r.right - r.left) / width,
            height: f64::from(r.bottom - r.top) / height,
        })
        .collect()
}

/// Mouse position as fractions of the virtual desktop.
pub fn cursor() -> Option<(f64, f64)> {
    let mut point = POINT { x: 0, y: 0 };
    if unsafe { GetCursorPos(&mut point) } == 0 {
        return None;
    }
    let area = virtual_bounds();
    let x = f64::from(point.x - area.left) / f64::from((area.right - area.left).max(1));
    let y = f64::from(point.y - area.top) / f64::from((area.bottom - area.top).max(1));
    Some((x, y))
}

/// Whether the left and right mouse buttons are down, or were for a moment since the last look.
pub fn buttons() -> [bool; 2] {
    let swapped = unsafe { GetSystemMetrics(SM_SWAPBUTTON) } != 0;
    let physical = if swapped { [VK_RBUTTON, VK_LBUTTON] } else { [VK_LBUTTON, VK_RBUTTON] };
    physical.map(|key| unsafe { GetAsyncKeyState(key) } != 0)
}

/// True when nothing but the desktop is under the mouse.
pub fn cursor_on_desktop() -> bool {
    unsafe {
        let mut point = POINT { x: 0, y: 0 };
        if GetCursorPos(&mut point) == 0 {
            return false;
        }
        let top = GetAncestor(WindowFromPoint(point), GA_ROOT);
        let mut class = [0u8; 16];
        let length = GetClassNameA(top, class.as_mut_ptr().cast(), class.len() as i32).max(0) as usize;
        matches!(&class[..length], b"WorkerW" | b"Progman")
    }
}

/// True when a window fills every monitor, so the desktop can't be seen anywhere.
pub fn desktop_covered() -> bool {
    const DWMWA_CLOAKED: u32 = 14;

    unsafe extern "system" fn collect_monitor(monitor: HMONITOR, _: HDC, _: *mut RECT, out: LPARAM) -> BOOL {
        let mut info: MONITORINFO = std::mem::zeroed();
        info.cbSize = std::mem::size_of::<MONITORINFO>() as u32;
        if GetMonitorInfoW(monitor, &mut info) != 0 {
            (*(out as *mut Vec<RECT>)).push(info.rcWork);
        }
        TRUE
    }

    unsafe extern "system" fn strike_covered(hwnd: HWND, out: LPARAM) -> BOOL {
        if IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 {
            return TRUE;
        }
        // Invisible overlays can span the screen too, so count only maximized windows and the
        // active one, which may be a full-screen game or video.
        if IsZoomed(hwnd) == 0 && hwnd != GetForegroundWindow() {
            return TRUE;
        }
        // The desktop itself, and overlays such as game bars that are see-through.
        let ex_style = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
        if hwnd == GetShellWindow() || ex_style & (WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW) != 0 {
            return TRUE;
        }
        let mut class = [0u8; 16];
        let length = GetClassNameA(hwnd, class.as_mut_ptr().cast(), class.len() as i32).max(0) as usize;
        if matches!(&class[..length], b"WorkerW" | b"Progman") {
            return TRUE;
        }
        // Windows on other virtual desktops count as visible but are cloaked.
        let mut cloaked = 0u32;
        DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, &mut cloaked as *mut u32 as *mut _, 4);
        let mut rect: RECT = std::mem::zeroed();
        if cloaked == 0 && GetWindowRect(hwnd, &mut rect) != 0 {
            (*(out as *mut Vec<RECT>)).retain(|m| {
                rect.left > m.left || rect.top > m.top || rect.right < m.right || rect.bottom < m.bottom
            });
        }
        TRUE
    }

    let mut uncovered: Vec<RECT> = Vec::new();
    unsafe {
        EnumDisplayMonitors(null_mut(), null_mut(), Some(collect_monitor), &mut uncovered as *mut _ as LPARAM);
        if uncovered.is_empty() {
            return false;
        }
        EnumWindows(Some(strike_covered), &mut uncovered as *mut _ as LPARAM);
    }
    uncovered.is_empty()
}

/// Leaves a hidden window hidden: `show` it once there is something to see.
/// Must run on the thread that owns `hwnd`.
pub fn attach(hwnd: isize) -> Result<(), String> {
    let hwnd = hwnd as HWND;
    unsafe {
        split_desktop();
        let desktop = find_desktop()?;
        let visible = if IsWindowVisible(hwnd) != 0 { WS_VISIBLE } else { 0 };

        // A leftover frame or caption style would inset the video, so replace
        // the styles outright instead of masking bits off.
        let style = WS_CHILD | WS_CLIPSIBLINGS | WS_CLIPCHILDREN | visible;
        let mut ex_style = WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE;
        if desktop.raised.is_some() {
            ex_style |= WS_EX_LAYERED;
        }
        SetWindowLongW(hwnd, GWL_STYLE, style as i32);
        SetWindowLongW(hwnd, GWL_EXSTYLE, ex_style as i32);
        if desktop.raised.is_some() {
            SetLayeredWindowAttributes(hwnd, 0, 255, LWA_ALPHA);
        }

        if GetParent(hwnd) != desktop.parent && SetParent(hwnd, desktop.parent).is_null() {
            return Err(format!("Could not attach to the desktop (error {})", GetLastError()));
        }

        let after = match &desktop.raised {
            Some(raised) if !raised.icons.is_null() => raised.icons,
            _ => HWND_TOP,
        };
        let area = virtual_bounds();
        let mut origin = POINT { x: area.left, y: area.top };
        MapWindowPoints(null_mut(), desktop.parent, &mut origin, 1);
        let placed = SetWindowPos(
            hwnd,
            after,
            origin.x,
            origin.y,
            area.right - area.left,
            area.bottom - area.top,
            SWP_NOACTIVATE | SWP_FRAMECHANGED,
        );
        if placed == 0 {
            return Err(format!("Could not cover the desktop (error {})", GetLastError()));
        }
        if let Some(raised) = &desktop.raised {
            if !raised.wallpaper.is_null() {
                let flags = SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE;
                SetWindowPos(raised.wallpaper, hwnd, 0, 0, 0, 0, flags);
            }
        }
    }
    Ok(())
}

pub fn show(hwnd: isize) {
    unsafe {
        ShowWindow(hwnd as HWND, SW_SHOWNA);
    }
}

pub fn is_alive(hwnd: isize) -> bool {
    unsafe { IsWindow(hwnd as HWND) != 0 }
}

/// Whether we sit below the icons and above the Windows wallpaper.
unsafe fn is_between(hwnd: HWND, desktop: &RaisedDesktop) -> bool {
    if desktop.icons.is_null() {
        return true;
    }
    let mut below = GetWindow(desktop.icons, GW_HWNDNEXT);
    while !below.is_null() && below != desktop.wallpaper {
        if below == hwnd {
            return true;
        }
        below = GetWindow(below, GW_HWNDNEXT);
    }
    false
}

/// False after a resolution or monitor change, or if the shell moved us. Also false when the
/// shell finished building the desktop after we attached, which happens right after login.
pub fn is_in_place(hwnd: isize) -> bool {
    let hwnd = hwnd as HWND;
    unsafe {
        let Ok(desktop) = find_desktop() else {
            // Explorer is restarting; there is nothing to attach to yet.
            return true;
        };
        let mut rect: RECT = std::mem::zeroed();
        GetWindowRect(hwnd, &mut rect) != 0
            && GetParent(hwnd) == desktop.parent
            && same_rect(&rect, &virtual_bounds())
            && desktop.raised.map_or(true, |raised| {
                GetWindowLongW(hwnd, GWL_EXSTYLE) as u32 & WS_EX_LAYERED != 0 && is_between(hwnd, &raised)
            })
    }
}

/// Legacy WorkerW keeps showing the last frame until it is told to repaint.
pub fn repaint_desktop() {
    unsafe {
        let mut worker: HWND = null_mut();
        EnumWindows(Some(find_legacy_worker), &mut worker as *mut HWND as LPARAM);
        if !worker.is_null() {
            let flags = RDW_INVALIDATE | RDW_ERASE | RDW_ALLCHILDREN;
            RedrawWindow(worker, null_mut(), null_mut(), flags);
        }
    }
}
