<div align="center">
  <img src="cozypixels-banner.png" width="100%" alt="CozyPixels Banner">

  <h1>CozyPixels</h1>
  <p><strong>A curated collection of minimalist, serene, and high-resolution wallpapers.</strong></p>
  
  <p>
    <a href="https://cozypixels.eu.org/"><strong>Visit the website</strong></a>
  </p>
</div>

<hr />

## About The Project
CozyPixels started as a collection of beautiful wallpapers and turned into a dedicated website, a browser extension, and a native desktop app. The goal is to provide a clean, distraction-free environment for your workspace. 

- **Focus Mode**: Open any wallpaper in full-screen to remove distractions.
- **Wallpaper discovery**: Browse curated collections and preview wallpapers before downloading.
- **Desktop and browser apps**: Keep a rotating wallpaper on your desktop or new-tab page.
- **Sanctuary Mode**: Use a Pomodoro-style focus timer with optional ambient audio.

## Desktop App & Browser Extension
We built native desktop and browser apps to integrate these wallpapers directly into your daily workflow.

### Desktop App (Windows, macOS, Linux)
The standalone desktop app gives you a beautiful native experience to manage and set wallpapers on your computer across multiple platforms.
- Browse the collection or add folders from your own computer.
- Play GIF, MP4 and WebM files as live wallpapers behind your desktop icons.
- Change the wallpaper automatically on a timer.
- Choose a light, dark, Doomsday, Spider-Man or Iron Man theme.
- Keep running in the system tray, and optionally start at login.
- Optionally keep the whole library offline (about 700 MB).

**[Download the App](https://github.com/yadavnikhil03/CozyPixels/releases/latest)**

> **Note for Windows Users:** Because CozyPixels is a new indie app without a paid EV certificate, Windows SmartScreen might show a warning when you run the installer. Click **More info -> Run anyway** to safely install the app.

### Browser Extension (Cozy Engine)
We also built a Chrome extension that replaces your new tab page with a rotating cozy wallpaper. 
- Automatically changes wallpapers based on a timer you set.
- Caches images offline so they load instantly without any network delay.

### Installing the extension
1. Go to [CozyPixels](https://cozypixels.eu.org/).
2. Click **"Install Extension"** to download the extension package.
3. Open `chrome://extensions` in your browser.
4. Turn on **Developer mode**.
5. Click **Load unpacked** and select the folder you extracted.

### Local Development
The website is a static Astro app and serves its catalog from `frontend/public/wallpapers.json`; it does not require the API server to run.

```bash
cd frontend
npm install
npm run dev
```

Astro serves the site at `http://localhost:4321` by default. To rebuild the wallpaper catalog and sitemap after adding or moving images:

```bash
npm --prefix backend run catalog
```

The optional API server runs separately on port `3001`:

```bash
cd backend
npm install
npm run dev
```

### Repository layout

| Folder | What it holds |
| --- | --- |
| `frontend/` | Astro website, plus the wallpapers in `public/` |
| `desktop/` | Tauri desktop app (React interface, Rust backend) |
| `extension/` | Cozy Engine new-tab extension |
| `backend/` | Optional API, and the catalog, sitemap and image tools |
| `scripts/` | Checks and release helpers used by CI |

### Checks

CI runs these on every pull request. Run each from the repository root:

```bash
node scripts/check-assets.mjs
cd backend && npm test
cd frontend && npm run lint && npm run build
cd desktop && npm test && npm run build
cd desktop/src-tauri && cargo check
cd desktop/src-tauri && cargo test    # Linux and macOS
```

### Wallpaper storage and optimization

The original wallpaper collection is served through jsDelivr from this repository.
Vercel excludes local wallpaper folders from its deployment; the app keeps the
catalog and loads the images from the CDN. To prepare a high-quality, 4K-capped
WebP conversion while preserving embedded attribution metadata:

```bash
npm --prefix backend install
npm --prefix backend run optimize:wallpapers -- --dry-run
npm --prefix backend run optimize:wallpapers
npm --prefix backend run art                 # renders the theme helmets into desktop/src/assets
```

The optimizer keeps animated GIFs and video files unchanged. It retains
IPTC-tagged PNGs, images whose metadata cannot be preserved, and images that
trigger decoder warnings without modifying them. Review those warnings before
publishing. After converting the image collection, publish the changes before
releasing a desktop-app update. Older desktop releases use a pinned catalog URL
and will need to be updated after the asset-history migration.

## Collections
We feature wallpapers based on popular developer themes:
- **Catppuccin**: Warm, latte-inspired pastels.
- **Nord**: Arctic, cool north-bluish tones.
- **One Dark**: The classic, comfortable dark theme.

---

## Contributing

We welcome contributions of all kinds! Whether you are fixing a bug, adding new wallpapers, improving the desktop app, or making the extension cooler, your help is highly appreciated.

### How to Contribute:
1. **Fork the Repository**: Click the **Fork** button at the top right of this page.
2. **Add Wallpapers**:
   * Place your high-res wallpapers inside the correct subfolder in `frontend/public/` (e.g. `Catppuccin`, `Nord`, or `One Dark`).
   * To show one image in several collections, keep a single file and list its path in `backend/shared-wallpapers.json`.
   * Run the indexer script to auto-generate the catalog:
     ```bash
     npm --prefix backend run catalog
     node scripts/check-assets.mjs
     ```
3. **Desktop & Extension Enhancements**:
   * Navigate to `/desktop` or `/extension` folders.
   * **Important for Desktop**: The desktop app uses a Tauri backend, which requires [Rust](https://rustup.rs/) and, on Windows, the Visual Studio Build Tools with the "Desktop development with C++" workload. After installing them, make sure to restart your terminal.
   * Run the desktop app locally:
     ```bash
     cd desktop
     npm install
     npm run tauri dev
     ```
   * Follow the existing coding style and test your changes locally.
4. **Submit a Pull Request (PR)**: Create a branch, commit your changes, push to your fork, and submit a PR to `main`!

Feel free to check out the open issues or create a new one to start discussing features!

---

## Acknowledgements & Credits

This project was heavily inspired by and built around the incredible original wallpaper collection curated by **[SleepyCatHey](https://github.com/SleepyCatHey)**. 
- Original Repository: **[SleepyCatHey/CozyPixels](https://github.com/SleepyCatHey/CozyPixels)**

Big thanks to the communities that created these aesthetics:
- [Catppuccin Community](https://catppuccin.com)
- [Nord Theme](https://www.nordtheme.com)
- [One Dark Theme](https://github.com/one-dark)

And massive credit to the original wallpaper repositories and sources:
- [Catppuccin wallpaper repo](https://github.com/orangci/walls-catppuccin-mocha) (by orangci)
- [Nord wallpaper repo](https://github.com/linuxdotexe/nordic-wallpapers) (by linuxdotexe)
- [One Dark wallpaper repo](https://github.com/Narmis-E/onedark-wallpapers) (by Narmis-E)
- [r/unixporn](https://www.reddit.com/r/unixporn) and [r/wallpaper](https://www.reddit.com/r/wallpaper)
- And all the talented artists on X and Pinterest.

**Additional collection credit:** [Michael Scopic](https://github.com/michaelScopic/) collected and organized the additional wallpaper categories imported into CozyPixels.

**Note to Artists:** If you recognize your artwork here and it isn't credited, please reach out to `@yadavnikhil03` or the original curator. We're happy to add your profile or remove the artwork upon request.

---

<div align="center">
  <p>Built by <a href="https://github.com/yadavnikhil03">@yadavnikhil03</a></p>
  <p>(c) 2026 CozyPixels</p>
</div>
