//! What a web wallpaper can listen to besides its settings: the sound that is playing, the
//! current song and how busy the computer is. The names and shapes follow Lively's documented
//! interface for wallpapers, so theirs work here unchanged.
//!
//! A feed only runs while a wallpaper on screen has asked for it. Sound is measured and thrown
//! away; it is never recorded, and wallpapers have no network to send anything with.

mod spectrum;
#[cfg(target_os = "windows")]
mod windows;

use serde::Deserialize;
use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};

#[derive(Clone, Copy, Debug, Deserialize, Eq, Hash, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Feed {
    Audio,
    Track,
    System,
}

impl Feed {
    fn event(self) -> &'static str {
        match self {
            Feed::Audio => "feed-audio",
            Feed::Track => "feed-track",
            Feed::System => "feed-system",
        }
    }
}

#[derive(Default)]
pub struct Feeds {
    /// What each window asked for.
    wanted: Mutex<HashMap<String, HashSet<Feed>>>,
    running: Mutex<HashSet<Feed>>,
    /// Goes up with every request, so a newcomer is told the current song at once.
    requests: AtomicU64,
}

impl Feeds {
    fn listeners(&self, app: &AppHandle, feed: Feed) -> Vec<String> {
        let wanted = self.wanted.lock().unwrap();
        let interested = wanted.iter().filter(|(_, feeds)| feeds.contains(&feed)).map(|(label, _)| label);
        interested.filter(|label| app.get_webview_window(label).is_some()).cloned().collect()
    }
}

fn requests(app: &AppHandle) -> u64 {
    app.state::<Feeds>().requests.load(Ordering::SeqCst)
}

/// Sends a value to the windows that want it. False once nobody does, and the feed should end.
fn send<T: serde::Serialize + Clone>(app: &AppHandle, feed: Feed, value: T) -> bool {
    let listeners = app.state::<Feeds>().listeners(app, feed);
    for label in &listeners {
        let _ = app.emit_to(label.as_str(), feed.event(), value.clone());
    }
    !listeners.is_empty()
}

fn wanted(app: &AppHandle, feed: Feed) -> bool {
    !app.state::<Feeds>().listeners(app, feed).is_empty()
}

fn start(app: &AppHandle, feed: Feed) {
    if !app.state::<Feeds>().running.lock().unwrap().insert(feed) {
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || loop {
        #[cfg(target_os = "windows")]
        windows::run(&app, feed);
        let state = app.state::<Feeds>();
        // Checked while holding the lock, so a request made right now either finds the feed
        // stopped and starts it, or is seen here.
        let mut running = state.running.lock().unwrap();
        if cfg!(not(target_os = "windows")) || !wanted(&app, feed) {
            running.remove(&feed);
            return;
        }
    });
}

/// Replaces what this window listens to. An empty list stops everything.
#[tauri::command]
pub fn live_feeds(app: AppHandle, window: tauri::WebviewWindow, feeds: HashSet<Feed>) {
    let state = app.state::<Feeds>();
    state.wanted.lock().unwrap().insert(window.label().to_string(), feeds.clone());
    state.requests.fetch_add(1, Ordering::SeqCst);
    for feed in feeds {
        start(&app, feed);
    }
}
