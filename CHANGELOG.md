# Changelog

## [1.9.1] - 2026-12-27

### Added

- **Venom** theme with a slimmed procedural WebGL2 tendril face transition, glossy obsidian styling, sidebar `VenomMark`, and symbiote click effect.
- Safe theme validation fallback in `useTheme.js` for unknown saved theme values.
- Bundled `WebView2Loader.dll` on Windows builds via `tauri.windows.conf.json`.

### Changed

- Optimized Rust release profile (`opt-level = "z"`, full LTO, `codegen-units = 1`, `strip = true`) and NSIS `lzma` compression for significantly smaller installers and executables.

### Fixed

- Scrolling a folder of your own wallpapers stuttered when it had videos in it. Videos now rest on a small still and play when you point at them, and only cards near the screen load anything.
- The desktop could stay black after you started the PC. A live wallpaper now appears once it is ready instead of covering the desktop with black while it loads, and the app keeps trying if the desktop, the network or a drive isn't ready yet.
- Auto-rotate waited a whole interval when a wallpaper couldn't be used, and never started if its folder was missing at login. It now moves on to the next one within seconds.
- Pictures that Windows can't read are refused instead of leaving a black desktop, and WebP pictures saved with another extension work.

## [1.9.0] - 2026-12-25

### Added

- Community wallpapers can follow your music, show the current song and read how busy the computer is, on Windows. Clicks on the empty desktop reach them too.
- 12 more community wallpapers, three of them ours: **Pixel Signal**, **Record Player** and **Pixel Greenhouse**.
- Add a wallpaper from a GitHub link, a zip address or by dropping a file on the window. An archive with several wallpapers adds them all.
- Filter the community by what wallpapers react to or what is on your PC, sort it, remove downloads, save an imported wallpaper as a zip, and suggest one for everybody.
- The community list updates by itself, without a new version of the app.
- Downloaded wallpapers play when you point at them in the gallery.
- Extension: 15 live scenes, focus sessions, a wallpaper picker, sounds you can mix, and a Firefox package.

### Changed

- New look for the app, and calmer Doomsday, Spider-Man and Iron Man themes with nothing drawn behind text.
- The extension's new tab is rebuilt. Your settings, files and sites carry over. It uses the search engine set in your browser, and only asks for your history if you want your most visited sites.
- The **Live** section is gone. Its GIFs are in **Animated** and web wallpapers in **Community**.

### Fixed

- Files named "nologo" were titled "Nologo".
- Extension: the plant stopped with an error when it grew, GIF previews were blank, and unused permissions were requested.

## [1.8.0] - 2026-12-25

### Added

- **Lively community** section with 100 interactive wallpapers: 88 openly licensed ones by the Lively Wallpaper community and other authors, and 12 made for CozyPixels. Browse them by kind, search them, preview them running, change their settings and set them like any other wallpaper. Each one names its author and license, and runs without access to your files or the internet.
- **Import from Lively.** Bring in your Lively library, one wallpaper folder or a zip file. Web pages, videos, GIFs and pictures work.
- New website where you can try the live wallpapers in your browser.
- Live wallpapers follow your mouse if they support it, and pause while other windows cover every screen.
- New interface with light and dark themes, a daily pick, a full-window preview and a settings panel.
- New app icon, startup screen and loading animation.
- **Doomsday**, **Spider-Man** and **Iron Man** themes, each with a full-window scene when you switch theme or start the app, plus its own click, hover and loading animations.
- Animations switch in Settings. It is on by default, even when Windows has its own animation effects turned off.
- **Live** section that collects every GIF and video wallpaper.
- "Open at login" setting, which starts the app in the tray and restores your live wallpaper.

### Changed

- The gallery loads small copies of each wallpaper instead of the full 4K files, so scrolling is smooth and uses much less memory and data. GIFs in the gallery play when you point at them.
- Theme effects do less work, and rest while you use another app.
- A new version now shows a small button in the sidebar instead of a pop-up at startup. The app also looks for updates every six hours and shows what's new.
- GIF and video wallpapers now share one renderer.
- The app no longer downloads the whole library (about 700 MB) by itself. Turn on **Keep the library offline** in Settings if you want it.
- Double-clicking a wallpaper no longer applies it. Use **Set as wallpaper**.
- Identical images are stored once (94 MB less to download) and still appear in each of their collections.

### Fixed

- GIF wallpapers did not appear on Windows 11 24H2 and later.
- Video wallpapers did not cover the full screen.
- The macOS and Linux apps could not be built.
- A file that cannot be played no longer removes the live wallpaper you already had.

## [1.6.1] - 2026-12-09

### Improved

- Desktop wallpaper catalog and asset URLs now follow `main`, so optimized wallpaper updates are available without pinning an older commit.

### Fixed

- **Video Wallpaper Borders:** Fixed the 16x9 border on video wallpapers by forcefully stripping `WS_CAPTION`, `WS_THICKFRAME`, and `WS_SYSMENU` from the inner `Chrome_WidgetWin` and outer WebView, and recalculating the window layout mathematically against the desktop dimensions.
- **Renderer Cleanup Errors:** Upgraded generic Win32 `ERROR_ACCESS_DENIED` errors during wallpaper transitions (Video -> GIF, etc.). The native renderers now properly coordinate with the main thread event loop to cleanly dismantle themselves.
- **Diagnostic Code:** Purged over 70 diagnostic lines, debugging Z-order overrides, `WS_POPUP` test surfaces, checksum validations, and GdiFlush dumps used during development, yielding a clean production renderer.

## [1.6.0] - 2026-09-11

### Improved

- **Native GIF Renderer:** Replaced WebView2 with a direct GDI renderer for animated wallpapers; uses pure Win32 BitBlt + timer inside the desktop host window so DWM compositor conflicts never occur.
- **Local Wallpaper Thumbnails:** Enabled the Tauri `asset://` protocol and updated CSP so local wallpaper cards load correctly instead of showing "Failed to load".
- **Shared Constants:** Centralised CDN URLs and file-extension lists into a single module shared by the gallery, lightbox, and download dialog.
- **Auto-Rotate Reliability:** Collapsed the four auto-rotate effects into one deterministic effect; fixed the tray toggle, empty-pool guard, and `interval_ms` clamping.
- **Rust Robustness:** Switched directory scanning to `spawn_blocking`, added a connect/transfer timeout to downloads, and ensured the download directory is created before writing.
- **Frontend Test Suite:** Introduced Vitest with a real App render-test covering the sidebar, search input, and splash screen.
- **Dead-Code Cleanup:** Removed `read_file_bytes`, `get_rotate_status`, orphan `src/` components, unused plugin dependencies, and all code comments across JS, JSX, CSS, and Rust.

### Fixed

- **Animated GIF Not Applying:** WebView2 could not composite inside a desktop-layer child window (triggered DWM watchdog LiveKernelEvent crashes); animated wallpapers now bypass WebView2 entirely and render via native GDI.
- **Local Thumbnails "Failed to load":** `img-src` CSP and the asset protocol were both missing the `asset.localhost` origin required by `convertFileSrc` on Windows.
- **Download Corrupting GIF/MP4:** The download dialog filter only accepted image extensions; animated media is now recognised by a shared extension list.
- **Lightbox Broken for Local Wallpapers:** The local-file preview gate was comparing against the wrong protocol string (`cozy://` instead of `asset://`).
- **Splash Screen Never Rendered:** The `SplashScreen` component was imported but never mounted; it is now wired into the app root.

## [1.5.0] - 2026-09-04

### Improved

- **Complete Architectural Redesign:** Upgraded application architecture by replacing custom unstable protocols with robust native Tauri `asset://` protocol endpoints.
- **Glassmorphism UI Overhaul:** Rebuilt the entire user interface to feature a premium, dynamic glassmorphic design system with modern typography and sleek micro-animations.
- **Testing Infrastructure:** Integrated headless Vitest and JSDOM testing environments for isolated frontend validation.
- **Seamless Desktop Integration:** Rewrote the Windows background rendering engine to tap into native Tauri monitor bounds to completely eradicate scaling mismatch gaps.

### Fixed

- **Animated Wallpaper Engine:** Fixed an issue where GIF wallpapers froze on the desktop. Animated GIFs are now piped directly into the live background engine.
- **Video Wallpapers Working Flawlessly:** Resolved all edge-clipping and gap issues with video wallpapers by correctly processing multi-monitor physical bounds across all DPI scaling levels.
- **Category Auto-Rotate State:** Fixed a backend synchronization bug that caused auto-rotation to fail when switching wallpaper categories.

## [1.4.0] - 2026-08-26

### Improved

- Added persistent local wallpaper caching for faster launches and offline reuse.
- Added background CDN catalog refresh with local catalog startup fallback.
- Added bounded parallel downloads so initial cache population does not overwhelm the network.
- Improved image loading fallback when cached files are missing or invalid.
- Improved wallpaper card repaint performance for smoother scrolling.
- Added network timeouts so offline requests fail quickly and do not stall the app.

### Fixed

- Fixed live wallpaper layers remaining visible when switching to an image wallpaper.
- Fixed live wallpaper edge bleeding around the desktop bounds.
- Fixed WebView2 lifecycle crashes during wallpaper transitions.
- Fixed cache deletion targeting the wrong file after hashed cache names were introduced.
- Removed unused frontend imports and obsolete in-memory image-cache code.

### Release Notes

This release includes the Windows desktop installer and updater artifacts. Download the appropriate installer from the assets below.

## [1.3.0] - 2026-08-26

### Fixed

- Fixed static wallpapers not appearing after a live wallpaper was active.
- Fixed normal wallpaper cards and previews failing when a cached image URL was invalid.
- Added CDN fallback when a local cached image cannot be loaded.
- Fixed live wallpaper desktop-host detection with a Windows shell fallback.
- Fixed local video URLs and video playback permissions in the desktop webview.
- Prevented browser mode from throwing raw Tauri API errors.
- Prevented Set Both from changing the lock screen when wallpaper application fails.

### Improved

- Added safer handling for missing wallpaper data and failed wallpaper actions.
- Added live wallpaper window permissions and improved desktop window sizing.
