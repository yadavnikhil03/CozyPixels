#pragma once

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct CozyMfPlayer CozyMfPlayer;

typedef struct CozyMfStatus {
    int32_t initialized;
    int32_t playing;
    int32_t paused;
    int32_t ended;
    int32_t ready_state;
    int32_t video_width;
    int32_t video_height;
    int32_t d3d11_video_support;
    int32_t dxgi_device_lost;
    int32_t error_code;
    double current_time;
    double duration;
    char error_message[256];
} CozyMfStatus;

/* Creates a Media Foundation + D3D11 player attached to a Win32 HWND. */
CozyMfPlayer* cozy_mf_create(void* hwnd, int32_t initial_width, int32_t initial_height);

/* Opens a local video file path (UTF-8) or media URI. Returns 0 on success. */
int32_t cozy_mf_open(CozyMfPlayer* player, const char* path_utf8);

int32_t cozy_mf_play(CozyMfPlayer* player);
int32_t cozy_mf_pause(CozyMfPlayer* player);
int32_t cozy_mf_set_muted(CozyMfPlayer* player, int32_t muted);
int32_t cozy_mf_set_volume(CozyMfPlayer* player, double volume);
int32_t cozy_mf_set_loop(CozyMfPlayer* player, int32_t loop_enabled);
int32_t cozy_mf_seek(CozyMfPlayer* player, double seconds);
int32_t cozy_mf_resize(CozyMfPlayer* player, int32_t width, int32_t height);
int32_t cozy_mf_get_status(CozyMfPlayer* player, CozyMfStatus* out_status);
void cozy_mf_destroy(CozyMfPlayer* player);

#ifdef __cplusplus
}
#endif
