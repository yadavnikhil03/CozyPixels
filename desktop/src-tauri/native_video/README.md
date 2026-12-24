# CozyPixels Native Video Engine Prototype (Media Foundation + D3D11)

Isolated experimental playback backend evaluating **Windows Media Foundation (`IMFMediaEngine` + `IMFDXGIDeviceManager`) + Direct3D 11** against CozyPixels' existing WebView2 production player.

## Contents

- `include/cozy_mf_player.h` — Stable C ABI for future Rust FFI integration.
- `src/cozy_mf_player.cpp` — D3D11 device creation (`D3D11_CREATE_DEVICE_VIDEO_SUPPORT` with basic fallback), `IMFDXGIDeviceManager`, `IMFMediaEngine` HWND playback, loop/mute/volume/seek/resize, device-removed detection, and deterministic cleanup.
- `src/main_bench.cpp` — Standalone harness reporting startup latency, video resolution, playback state, Working Set, and Private Bytes.
- `build_mingw.ps1` — Builds `build/cozy_mf_bench.exe` using MinGW-w64 (`C:\msys64\mingw64\bin\g++.exe`).

## Usage

```powershell
powershell -ExecutionPolicy Bypass -File desktop\src-tauri\native_video\build_mingw.ps1
desktop\src-tauri\native_video\build\cozy_mf_bench.exe <path-to-video.mp4> 10
```

> **Note:** This prototype is strictly isolated from CozyPixels' production WebView2 playback path (`video_bg`). Do not replace WebView2 until repeatable multi-GPU benchmarks confirm lower resource use and comparable stability/codec compatibility.
