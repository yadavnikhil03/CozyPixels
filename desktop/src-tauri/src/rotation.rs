//! Changes the wallpaper on a timer.

use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, SystemTime};
use tauri::{AppHandle, Emitter};

const MIN_INTERVAL_MS: u64 = 60_000;

static INTERVAL_MS: AtomicU64 = AtomicU64::new(15 * 60_000);
/// Bumped on every start and stop; a running loop exits when it goes stale.
static GENERATION: AtomicU64 = AtomicU64::new(0);

#[derive(Clone, Serialize, Deserialize)]
pub struct RotationItem {
    name: String,
    source: String,
}

fn is_current(generation: u64) -> bool {
    GENERATION.load(Ordering::SeqCst) == generation
}

/// Waits on wall-clock time so a due change happens right after sleep/resume.
/// `first_delay` overrides the shared interval for the initial wait.
async fn wait(generation: u64, first_delay: Option<u64>) -> bool {
    let start = SystemTime::now();
    loop {
        if !is_current(generation) {
            return false;
        }
        let target = first_delay.unwrap_or_else(|| INTERVAL_MS.load(Ordering::SeqCst));
        // A clock set backwards makes elapsed() fail; treat that as due.
        if start.elapsed().map_or(true, |e| e.as_millis() as u64 >= target) {
            return true;
        }
        tokio::time::sleep(Duration::from_secs(1)).await;
    }
}

#[tauri::command]
pub async fn start_auto_rotate(
    app: AppHandle,
    interval_ms: u64,
    items: Vec<RotationItem>,
    start_index: usize,
    initial_delay_ms: u64,
) -> Result<(), String> {
    if items.is_empty() {
        return Err("There are no wallpapers to rotate".into());
    }
    INTERVAL_MS.store(interval_ms.max(MIN_INTERVAL_MS), Ordering::SeqCst);
    let generation = GENERATION.fetch_add(1, Ordering::SeqCst) + 1;

    tauri::async_runtime::spawn(async move {
        let mut index = start_index % items.len();
        let mut first_delay = Some(initial_delay_ms);
        while wait(generation, first_delay.take()).await {
            let item = &items[index];
            index = (index + 1) % items.len();
            match crate::apply(&app, &item.source, || is_current(generation)).await {
                Ok(true) => {
                    let _ = app.emit("wallpaper-changed", item);
                }
                Ok(false) => break,
                Err(e) => eprintln!("[CozyPixels] rotation skipped {}: {e}", item.name),
            }
        }
    });
    Ok(())
}

#[tauri::command]
pub fn stop_auto_rotate() {
    GENERATION.fetch_add(1, Ordering::SeqCst);
}

#[tauri::command]
pub fn update_rotate_interval(interval_ms: u64) {
    INTERVAL_MS.store(interval_ms.max(MIN_INTERVAL_MS), Ordering::SeqCst);
}
