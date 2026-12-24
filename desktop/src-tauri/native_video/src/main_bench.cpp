#define WIN32_LEAN_AND_MEAN
#include "../include/cozy_mf_player.h"

#include <windows.h>
#include <psapi.h>
#include <chrono>
#include <cstdio>
#include <cstdlib>

static LRESULT CALLBACK WndProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
    if (msg == WM_DESTROY) {
        PostQuitMessage(0);
        return 0;
    }
    return DefWindowProcW(hwnd, msg, wParam, lParam);
}

int main(int argc, char** argv) {
    if (argc < 2) {
        std::fprintf(stderr, "Usage: cozy_mf_bench.exe <video-path> [duration-seconds]\n");
        return 2;
    }
    const char* video_path = argv[1];
    int duration_sec = (argc >= 3) ? std::atoi(argv[2]) : 10;
    if (duration_sec < 1) duration_sec = 10;

    WNDCLASSEXW wc = {};
    wc.cbSize = sizeof(wc);
    wc.lpfnWndProc = WndProc;
    wc.hInstance = GetModuleHandleW(nullptr);
    wc.lpszClassName = L"CozyMfBenchWnd";
    RegisterClassExW(&wc);

    const int width = 1280;
    const int height = 720;
    HWND hwnd = CreateWindowExW(
        0,
        wc.lpszClassName,
        L"CozyPixels Native MF+D3D11 Prototype",
        WS_OVERLAPPEDWINDOW | WS_VISIBLE,
        CW_USEDEFAULT,
        CW_USEDEFAULT,
        width,
        height,
        nullptr,
        nullptr,
        wc.hInstance,
        nullptr);
    if (!hwnd) {
        std::fprintf(stderr, "CreateWindowExW failed\n");
        return 1;
    }

    auto t0 = std::chrono::steady_clock::now();
    CozyMfPlayer* player = cozy_mf_create(hwnd, width, height);
    if (!player) {
        std::fprintf(stderr, "cozy_mf_create returned null\n");
        DestroyWindow(hwnd);
        return 1;
    }

    int rc = cozy_mf_open(player, video_path);
    if (rc != 0) {
        CozyMfStatus st = {};
        cozy_mf_get_status(player, &st);
        std::fprintf(stderr, "cozy_mf_open failed (%d): %s\n", rc, st.error_message);
        cozy_mf_destroy(player);
        DestroyWindow(hwnd);
        return 1;
    }
    cozy_mf_set_muted(player, 1);
    cozy_mf_set_loop(player, 1);
    cozy_mf_play(player);
    cozy_mf_resize(player, width, height);

    bool first_frame_logged = false;
    auto deadline = std::chrono::steady_clock::now() + std::chrono::seconds(duration_sec);
    MSG msg = {};
    while (std::chrono::steady_clock::now() < deadline) {
        while (PeekMessageW(&msg, nullptr, 0, 0, PM_REMOVE)) {
            if (msg.message == WM_QUIT) goto done;
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        if (!first_frame_logged) {
            CozyMfStatus st = {};
            cozy_mf_get_status(player, &st);
            if (st.video_width > 0 && st.ready_state >= 2) {
                auto ms = std::chrono::duration_cast<std::chrono::milliseconds>(
                    std::chrono::steady_clock::now() - t0).count();
                std::printf("STARTUP_MS=%lld VIDEO=%dx%d D3D11_VIDEO_SUPPORT=%d READY_STATE=%d\n",
                    static_cast<long long>(ms), st.video_width, st.video_height,
                    st.d3d11_video_support, st.ready_state);
                first_frame_logged = true;
            }
        }
        Sleep(16);
    }

done:
    CozyMfStatus final_st = {};
    cozy_mf_get_status(player, &final_st);

    PROCESS_MEMORY_COUNTERS_EX pmc = {};
    pmc.cb = sizeof(pmc);
    GetProcessMemoryInfo(GetCurrentProcess(), reinterpret_cast<PROCESS_MEMORY_COUNTERS*>(&pmc), sizeof(pmc));

    std::printf(
        "STATUS init=%d playing=%d paused=%d ended=%d ready=%d size=%dx%d d3d11_vid=%d dev_lost=%d time=%.2f dur=%.2f err=%d (%s)\n",
        final_st.initialized,
        final_st.playing,
        final_st.paused,
        final_st.ended,
        final_st.ready_state,
        final_st.video_width,
        final_st.video_height,
        final_st.d3d11_video_support,
        final_st.dxgi_device_lost,
        final_st.current_time,
        final_st.duration,
        final_st.error_code,
        final_st.error_message);
    std::printf(
        "MEMORY working_set_mb=%.2f private_bytes_mb=%.2f peak_ws_mb=%.2f\n",
        pmc.WorkingSetSize / (1024.0 * 1024.0),
        pmc.PrivateUsage / (1024.0 * 1024.0),
        pmc.PeakWorkingSetSize / (1024.0 * 1024.0));

    cozy_mf_destroy(player);
    DestroyWindow(hwnd);
    return (final_st.error_code == 0 && final_st.video_width > 0) ? 0 : 1;
}
