<p align="center">
  <img src="docs/images/banner.webp" alt="CozyPixels: still and living wallpapers for your desktop and browser" width="100%">
</p>

<p align="center">
  <a href="https://github.com/yadavnikhil03/CozyPixels/releases/latest"><img src="https://img.shields.io/github/v/release/yadavnikhil03/CozyPixels?label=download&color=ffa45c" alt="Latest release"></a>
  <a href="https://github.com/yadavnikhil03/CozyPixels/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/yadavnikhil03/CozyPixels/ci.yml?branch=main&label=checks" alt="Checks"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/yadavnikhil03/CozyPixels?color=8a7bd8" alt="License"></a>
</p>

<p align="center">
  <a href="https://github.com/yadavnikhil03/CozyPixels/releases/latest"><b>Download the app</b></a>
  &nbsp;·&nbsp; <a href="https://cozy-pixels.vercel.app/"><b>Browse the website</b></a>
  &nbsp;·&nbsp; <a href="#browser-extension"><b>Get the extension</b></a>
  &nbsp;·&nbsp; <a href="CHANGELOG.md"><b>What's new</b></a>
</p>

CozyPixels is a hand-picked collection of more than 1,300 wallpapers, and three free, open-source ways to enjoy them: a desktop app, a new-tab extension and a website.

## Desktop app

<img src="docs/images/library.webp" alt="The CozyPixels library with today's pick and a grid of wallpapers" width="100%">

- **Search and set.** Find a wallpaper by name, collection or author, preview it full screen and set it with one click. On Windows you can set the lock screen too.
- **Live wallpapers.** Play GIF, MP4, WebM and interactive web wallpapers behind your desktop icons.
- **Your own folders.** Add folders from your computer and use them next to the collection.
- **Fresh by itself.** Change the wallpaper on a timer, from all wallpapers or one collection.
- **Six themes.** Light, Dark, Doomsday, Spider-Man, Iron Man and Venom.
- **Stays out of the way.** It lives in the system tray, can start at login, and updates from inside the app.

### Community wallpapers

<img src="docs/images/lively.webp" alt="The community section with interactive wallpapers" width="100%">

The app includes 112 interactive wallpapers: 97 openly licensed ones by the [Lively Wallpaper](https://github.com/lively-community/lively) community and other authors, and 15 of our own. Many react to your mouse, and most can be customized. On Windows some move with your music, show the song that is playing or draw how busy your computer is.

<img src="docs/images/customize.webp" alt="Customizing the Snow wallpaper while it runs" width="100%">

**Add your own.** Choose **Add wallpaper** and paste a GitHub link, or pick a zip file, a folder or your whole Lively library. You can also drop a file on the window. To offer one to everybody, choose **Submit yours**.

Each wallpaper downloads the first time you open it and is checked against the version we reviewed. It then runs in a sandbox, without access to your files or the internet. Sound is only measured while a wallpaper that uses it is on screen, and is never recorded. New wallpapers can join the list without an app update. Every author and license is listed in the [credits](desktop/lively/CREDITS.md).

### Install

Get the file for your system from the [latest release](https://github.com/yadavnikhil03/CozyPixels/releases/latest).

| System | File | Live wallpapers |
| --- | --- | --- |
| Windows 10 and 11 | `…-setup.exe` | Yes |
| macOS | `…universal.dmg` | Experimental |
| Linux | `.AppImage`, `.deb` or `.rpm` | Experimental |

**Windows says it protected your PC?** The installer has no paid certificate yet, so SmartScreen doesn't know it. Choose **More info**, then **Run anyway**.

## Browser extension

Cozy Engine turns every new tab into one of our 15 live scenes, a picture from the collection, or your own video or GIF. It has a clock, search, a goal for the day, focus sessions, a plant that grows when you finish them, and quiet sounds that some scenes move to. The scenes work offline.

1. On the [website](https://cozy-pixels.vercel.app/), choose **Download the extension** and unzip the download.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and select the unzipped folder.

For Firefox 121 or newer, use `cozy-engine-firefox.zip` from the website and load it from `about:debugging`. Firefox forgets extensions loaded this way when it closes.

## Website

Try our own live wallpapers in your browser, and browse and download the whole collection, at [cozy-pixels.vercel.app](https://cozy-pixels.vercel.app/). The focus timer runs a 25-minute session over any of them, with optional rain.

## Development

You need [Node.js](https://nodejs.org/) 22 or newer. The desktop app also needs [Rust](https://rustup.rs/), and on Windows the Visual Studio Build Tools with **Desktop development with C++**. Reopen your terminal after installing them. If you see `program not found` for `cargo`, Rust is missing.

```bash
# Desktop app
cd desktop
npm install
npm run tauri dev

# Website, at http://localhost:4321
cd frontend
npm install
npm run dev
```

| Folder | What it holds |
| --- | --- |
| `desktop/` | Desktop app: React interface, Rust backend (Tauri) and the list of Lively wallpapers |
| `frontend/` | Astro website, and the wallpapers in `public/` |
| `thumbs/` | Small copies of the wallpapers for the app's gallery (generated) |
| `extension/` | Cozy Engine, the new-tab extension |
| `backend/` | Optional API, and the tools that build the catalog, thumbnails and artwork |
| `scripts/` | Checks and release helpers |

### Checks

CI runs these on every pull request, with the Rust parts on Windows, macOS and Linux:

```bash
node scripts/check-assets.mjs
npm --prefix backend test
npm --prefix frontend run lint && npm --prefix frontend run build
npm --prefix desktop test && npm --prefix desktop run build
cd desktop/src-tauri && cargo check    # or cargo test on macOS and Linux
```

### Add wallpapers

1. Put the image in the right folder in `frontend/public/`. To show one image in several collections, keep one file and list its path in `backend/shared-wallpapers.json`.
2. Update the catalog, thumbnails and sitemap, then check the result:

   ```bash
   npm --prefix backend install
   npm --prefix backend run optimize:wallpapers    # optional: converts large images to WebP, up to 4K
   npm --prefix backend run catalog
   node scripts/check-assets.mjs
   ```

The apps load wallpapers through jsDelivr from the `main` branch, so new ones appear without an app update.

To add a community wallpaper, list its repository, commit and folder in `desktop/lively/sources.json`. Our own are in `desktop/lively/originals/`. Then run `node backend/lively.js <folder for checkouts> [folder with <id>.png screenshots]`, which updates the app and the website. Only add wallpapers whose license allows sharing.

### Release the desktop app

1. Set the new version with `npm version <version> --no-git-tag-version` in `desktop/`, and in `desktop/src-tauri/Cargo.toml`.
2. Add a section for it to `CHANGELOG.md`. The app shows these notes in its update window.
3. Merge to `main`, then push a tag such as `app-v1.8.0`.

The release workflow runs all checks and builds for Windows, macOS and Linux. It publishes only when every build is complete and signed, so people never get half an update. It needs the repository secrets `TAURI_PRIVATE_KEY` and `TAURI_KEY_PASSWORD`.

## Contributing

Fixes, wallpapers and ideas are all welcome. Fork the repository, make your change on a branch, run the checks above and open a pull request to `main`. For anything large, [open an issue](https://github.com/yadavnikhil03/CozyPixels/issues) first so we can talk it through.

## Credits

CozyPixels began with the wallpaper collection curated by **[SleepyCatHey](https://github.com/SleepyCatHey)** in [SleepyCatHey/CozyPixels](https://github.com/SleepyCatHey/CozyPixels). [Michael Scopic](https://github.com/michaelScopic/) collected and organized many of the other categories.

- **Wallpapers:** [walls-catppuccin-mocha](https://github.com/orangci/walls-catppuccin-mocha) by orangci, [nordic-wallpapers](https://github.com/linuxdotexe/nordic-wallpapers) by linuxdotexe, [onedark-wallpapers](https://github.com/Narmis-E/onedark-wallpapers) by Narmis-E, [r/unixporn](https://www.reddit.com/r/unixporn), [r/wallpaper](https://www.reddit.com/r/wallpaper), and artists on X and Pinterest
- **Color themes:** [Catppuccin](https://catppuccin.com), [Nord](https://www.nordtheme.com) and [One Dark](https://github.com/one-dark)
- **Interactive wallpapers:** the [Lively Wallpaper](https://github.com/lively-community/lively) community, partly through [Lively-Wallpapers](https://github.com/Ringmast4r/Lively-Wallpapers), and [Vanta.js](https://www.vantajs.com). See the [full list of authors](desktop/lively/CREDITS.md).

**Artists:** if your work is here without credit, contact [@yadavnikhil03](https://github.com/yadavnikhil03). We'll gladly credit you or remove it.

The code is available under the [license in this repository](LICENSE). Wallpapers belong to their creators. CozyPixels is not affiliated with Lively Wallpaper or Marvel.
