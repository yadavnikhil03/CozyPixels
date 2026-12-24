#define WIN32_LEAN_AND_MEAN
#include "../include/cozy_mf_player.h"

#include <windows.h>
#include <d3d11.h>
#include <dxgi1_2.h>
#include <mfapi.h>
#include <mferror.h>
#include <mfmediaengine.h>
#include <shlwapi.h>

#include <atomic>
#include <cstdio>
#include <cstring>
#include <string>

namespace {

template <typename T>
void SafeRelease(T*& ptr) {
    if (ptr) {
        ptr->Release();
        ptr = nullptr;
    }
}

std::wstring Utf8ToWide(const char* utf8) {
    if (!utf8 || !utf8[0]) return L"";
    int needed = MultiByteToWideChar(CP_UTF8, 0, utf8, -1, nullptr, 0);
    if (needed <= 1) return L"";
    std::wstring wide(static_cast<size_t>(needed - 1), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, utf8, -1, &wide[0], needed);
    return wide;
}

std::wstring NormalizeToFileUri(const std::wstring& path) {
    if (path.rfind(L"file://", 0) == 0 ||
        path.rfind(L"http://", 0) == 0 ||
        path.rfind(L"https://", 0) == 0) {
        return path;
    }
    std::wstring normalized = path;
    for (auto& ch : normalized) {
        if (ch == L'\\') ch = L'/';
    }
    return L"file:///" + normalized;
}

void CopyMsg(char (&dst)[256], const char* msg) {
    if (!msg) {
        dst[0] = '\0';
        return;
    }
    std::snprintf(dst, sizeof(dst), "%s", msg);
}

class MediaEngineNotify final : public IMFMediaEngineNotify {
public:
    explicit MediaEngineNotify(CozyMfPlayer* owner) : owner_(owner) {}

    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void** ppv) override {
        if (!ppv) return E_POINTER;
        if (riid == IID_IUnknown || riid == __uuidof(IMFMediaEngineNotify)) {
            *ppv = static_cast<IMFMediaEngineNotify*>(this);
            AddRef();
            return S_OK;
        }
        *ppv = nullptr;
        return E_NOINTERFACE;
    }

    ULONG STDMETHODCALLTYPE AddRef() override {
        return ++ref_count_;
    }

    ULONG STDMETHODCALLTYPE Release() override {
        ULONG count = --ref_count_;
        if (count == 0) delete this;
        return count;
    }

    HRESULT STDMETHODCALLTYPE EventNotify(DWORD event, DWORD_PTR param1, DWORD param2) override;

private:
    std::atomic<ULONG> ref_count_{1};
    CozyMfPlayer* owner_;
};

} // namespace

struct CozyMfPlayer {
    HWND hwnd = nullptr;
    int32_t width = 0;
    int32_t height = 0;

    bool com_initialized = false;
    bool mf_initialized = false;
    bool d3d11_video_support = false;
    std::atomic<bool> dxgi_device_lost{false};
    std::atomic<int32_t> last_error_code{0};
    char last_error_msg[256] = {};

    ID3D11Device* d3d_device = nullptr;
    ID3D11DeviceContext* d3d_context = nullptr;
    IMFDXGIDeviceManager* dxgi_manager = nullptr;
    UINT dxgi_reset_token = 0;

    IMFMediaEngineClassFactory* factory = nullptr;
    IMFMediaEngine* media_engine = nullptr;
    IMFMediaEngineEx* media_engine_ex = nullptr;
    MediaEngineNotify* notify = nullptr;
};

namespace {

HRESULT STDMETHODCALLTYPE MediaEngineNotify::EventNotify(DWORD event, DWORD_PTR param1, DWORD /*param2*/) {
    if (!owner_) return S_OK;
    if (event == MF_MEDIA_ENGINE_EVENT_ERROR) {
        owner_->last_error_code.store(static_cast<int32_t>(param1));
        std::snprintf(
            owner_->last_error_msg,
            sizeof(owner_->last_error_msg),
            "IMFMediaEngine error code %lu",
            static_cast<unsigned long>(param1));
    } else if (event == MF_MEDIA_ENGINE_EVENT_LOADEDMETADATA ||
               event == MF_MEDIA_ENGINE_EVENT_CANPLAY ||
               event == MF_MEDIA_ENGINE_EVENT_PLAYING) {
        owner_->last_error_code.store(0);
        owner_->last_error_msg[0] = '\0';
    }
    return S_OK;
}

bool CreateD3D11Device(CozyMfPlayer* p) {
    const D3D_FEATURE_LEVEL levels[] = {
        D3D_FEATURE_LEVEL_11_1,
        D3D_FEATURE_LEVEL_11_0,
        D3D_FEATURE_LEVEL_10_1,
        D3D_FEATURE_LEVEL_10_0,
    };
    D3D_FEATURE_LEVEL chosen = D3D_FEATURE_LEVEL_11_0;

    // First attempt with D3D11_CREATE_DEVICE_VIDEO_SUPPORT for hardware video decoding.
    UINT flags_hw = D3D11_CREATE_DEVICE_BGRA_SUPPORT | D3D11_CREATE_DEVICE_VIDEO_SUPPORT;
    HRESULT hr = D3D11CreateDevice(
        nullptr,
        D3D_DRIVER_TYPE_HARDWARE,
        nullptr,
        flags_hw,
        levels,
        static_cast<UINT>(sizeof(levels) / sizeof(levels[0])),
        D3D11_SDK_VERSION,
        &p->d3d_device,
        &chosen,
        &p->d3d_context);

    if (SUCCEEDED(hr)) {
        p->d3d11_video_support = true;
    } else {
        // Fallback: hardware D3D11 without VIDEO_SUPPORT flag (software MFT decode fallback).
        UINT flags_basic = D3D11_CREATE_DEVICE_BGRA_SUPPORT;
        hr = D3D11CreateDevice(
            nullptr,
            D3D_DRIVER_TYPE_HARDWARE,
            nullptr,
            flags_basic,
            levels,
            static_cast<UINT>(sizeof(levels) / sizeof(levels[0])),
            D3D11_SDK_VERSION,
            &p->d3d_device,
            &chosen,
            &p->d3d_context);
        p->d3d11_video_support = false;
    }

    if (FAILED(hr) || !p->d3d_device) {
        p->last_error_code.store(static_cast<int32_t>(hr));
        std::snprintf(p->last_error_msg, sizeof(p->last_error_msg), "D3D11CreateDevice failed: 0x%08lX", static_cast<unsigned long>(hr));
        return false;
    }

    ID3D10Multithread* mt = nullptr;
    if (SUCCEEDED(p->d3d_device->QueryInterface(__uuidof(ID3D10Multithread), reinterpret_cast<void**>(&mt))) && mt) {
        mt->SetMultithreadProtected(TRUE);
        mt->Release();
    }

    hr = MFCreateDXGIDeviceManager(&p->dxgi_reset_token, &p->dxgi_manager);
    if (FAILED(hr) || !p->dxgi_manager) {
        p->last_error_code.store(static_cast<int32_t>(hr));
        std::snprintf(p->last_error_msg, sizeof(p->last_error_msg), "MFCreateDXGIDeviceManager failed: 0x%08lX", static_cast<unsigned long>(hr));
        return false;
    }

    hr = p->dxgi_manager->ResetDevice(p->d3d_device, p->dxgi_reset_token);
    if (FAILED(hr)) {
        p->last_error_code.store(static_cast<int32_t>(hr));
        std::snprintf(p->last_error_msg, sizeof(p->last_error_msg), "ResetDevice failed: 0x%08lX", static_cast<unsigned long>(hr));
        return false;
    }

    return true;
}

bool InitializeMediaEngine(CozyMfPlayer* p) {
    HRESULT hr = CoCreateInstance(
        CLSID_MFMediaEngineClassFactory,
        nullptr,
        CLSCTX_INPROC_SERVER,
        __uuidof(IMFMediaEngineClassFactory),
        reinterpret_cast<void**>(&p->factory));
    if (FAILED(hr) || !p->factory) {
        p->last_error_code.store(static_cast<int32_t>(hr));
        std::snprintf(p->last_error_msg, sizeof(p->last_error_msg), "CoCreateInstance(MFMediaEngineClassFactory) failed: 0x%08lX", static_cast<unsigned long>(hr));
        return false;
    }

    IMFAttributes* attrs = nullptr;
    hr = MFCreateAttributes(&attrs, 4);
    if (FAILED(hr) || !attrs) {
        p->last_error_code.store(static_cast<int32_t>(hr));
        CopyMsg(p->last_error_msg, "MFCreateAttributes failed");
        return false;
    }

    p->notify = new MediaEngineNotify(p);
    attrs->SetUnknown(MF_MEDIA_ENGINE_CALLBACK, p->notify);
    attrs->SetUnknown(MF_MEDIA_ENGINE_DXGI_MANAGER, p->dxgi_manager);
    attrs->SetUINT32(MF_MEDIA_ENGINE_VIDEO_OUTPUT_FORMAT, DXGI_FORMAT_B8G8R8A8_UNORM);
    attrs->SetUINT64(MF_MEDIA_ENGINE_PLAYBACK_HWND, reinterpret_cast<UINT64>(p->hwnd));

    hr = p->factory->CreateInstance(0, attrs, &p->media_engine);
    attrs->Release();
    if (FAILED(hr) || !p->media_engine) {
        p->last_error_code.store(static_cast<int32_t>(hr));
        std::snprintf(p->last_error_msg, sizeof(p->last_error_msg), "CreateInstance(IMFMediaEngine) failed: 0x%08lX", static_cast<unsigned long>(hr));
        return false;
    }

    p->media_engine->QueryInterface(__uuidof(IMFMediaEngineEx), reinterpret_cast<void**>(&p->media_engine_ex));
    p->media_engine->SetMuted(TRUE);
    p->media_engine->SetLoop(TRUE);
    return true;
}

} // namespace

extern "C" {

CozyMfPlayer* cozy_mf_create(void* hwnd, int32_t initial_width, int32_t initial_height) {
    if (!hwnd) return nullptr;
    auto* p = new CozyMfPlayer();
    p->hwnd = static_cast<HWND>(hwnd);
    p->width = initial_width > 0 ? initial_width : 1920;
    p->height = initial_height > 0 ? initial_height : 1080;

    HRESULT hr = CoInitializeEx(nullptr, COINIT_MULTITHREADED);
    if (SUCCEEDED(hr)) {
        p->com_initialized = true;
    } else if (hr != RPC_E_CHANGED_MODE) {
        p->last_error_code.store(static_cast<int32_t>(hr));
        CopyMsg(p->last_error_msg, "CoInitializeEx failed");
        return p;
    }

    hr = MFStartup(MF_VERSION);
    if (FAILED(hr)) {
        p->last_error_code.store(static_cast<int32_t>(hr));
        CopyMsg(p->last_error_msg, "MFStartup failed");
        return p;
    }
    p->mf_initialized = true;

    if (!CreateD3D11Device(p)) return p;
    if (!InitializeMediaEngine(p)) return p;
    return p;
}

int32_t cozy_mf_open(CozyMfPlayer* player, const char* path_utf8) {
    if (!player || !player->media_engine || !path_utf8) return -1;
    std::wstring uri = NormalizeToFileUri(Utf8ToWide(path_utf8));
    if (uri.empty()) return -2;

    BSTR bstr = SysAllocString(uri.c_str());
    if (!bstr) return -3;
    HRESULT hr = player->media_engine->SetSource(bstr);
    SysFreeString(bstr);
    if (FAILED(hr)) {
        player->last_error_code.store(static_cast<int32_t>(hr));
        std::snprintf(player->last_error_msg, sizeof(player->last_error_msg), "SetSource failed: 0x%08lX", static_cast<unsigned long>(hr));
        return static_cast<int32_t>(hr);
    }
    return 0;
}

int32_t cozy_mf_play(CozyMfPlayer* player) {
    if (!player || !player->media_engine) return -1;
    return static_cast<int32_t>(player->media_engine->Play());
}

int32_t cozy_mf_pause(CozyMfPlayer* player) {
    if (!player || !player->media_engine) return -1;
    return static_cast<int32_t>(player->media_engine->Pause());
}

int32_t cozy_mf_set_muted(CozyMfPlayer* player, int32_t muted) {
    if (!player || !player->media_engine) return -1;
    return static_cast<int32_t>(player->media_engine->SetMuted(muted ? TRUE : FALSE));
}

int32_t cozy_mf_set_volume(CozyMfPlayer* player, double volume) {
    if (!player || !player->media_engine) return -1;
    if (volume < 0.0) volume = 0.0;
    if (volume > 1.0) volume = 1.0;
    return static_cast<int32_t>(player->media_engine->SetVolume(volume));
}

int32_t cozy_mf_set_loop(CozyMfPlayer* player, int32_t loop_enabled) {
    if (!player || !player->media_engine) return -1;
    return static_cast<int32_t>(player->media_engine->SetLoop(loop_enabled ? TRUE : FALSE));
}

int32_t cozy_mf_seek(CozyMfPlayer* player, double seconds) {
    if (!player || !player->media_engine) return -1;
    if (seconds < 0.0) seconds = 0.0;
    return static_cast<int32_t>(player->media_engine->SetCurrentTime(seconds));
}

int32_t cozy_mf_resize(CozyMfPlayer* player, int32_t width, int32_t height) {
    if (!player || !player->media_engine_ex || width <= 0 || height <= 0) return -1;
    player->width = width;
    player->height = height;
    RECT dst = {0, 0, width, height};
    MFARGB bg = {0, 0, 0, 255};
    HRESULT hr = player->media_engine_ex->UpdateVideoStream(nullptr, &dst, &bg);
    return static_cast<int32_t>(hr);
}

int32_t cozy_mf_get_status(CozyMfPlayer* player, CozyMfStatus* out_status) {
    if (!player || !out_status) return -1;
    std::memset(out_status, 0, sizeof(*out_status));

    out_status->initialized = player->media_engine ? 1 : 0;
    out_status->d3d11_video_support = player->d3d11_video_support ? 1 : 0;
    out_status->error_code = player->last_error_code.load();
    CopyMsg(out_status->error_message, player->last_error_msg);

    if (player->d3d_device) {
        HRESULT reason = player->d3d_device->GetDeviceRemovedReason();
        if (FAILED(reason)) {
            player->dxgi_device_lost.store(true);
            out_status->dxgi_device_lost = 1;
            out_status->error_code = static_cast<int32_t>(reason);
            std::snprintf(out_status->error_message, sizeof(out_status->error_message), "D3D11 device removed: 0x%08lX", static_cast<unsigned long>(reason));
        }
    }

    if (player->media_engine) {
        out_status->paused = player->media_engine->IsPaused() ? 1 : 0;
        out_status->ended = player->media_engine->IsEnded() ? 1 : 0;
        out_status->playing = (!out_status->paused && !out_status->ended) ? 1 : 0;
        out_status->ready_state = static_cast<int32_t>(player->media_engine->GetReadyState());
        out_status->current_time = player->media_engine->GetCurrentTime();
        out_status->duration = player->media_engine->GetDuration();

        DWORD vw = 0, vh = 0;
        if (SUCCEEDED(player->media_engine->GetNativeVideoSize(&vw, &vh))) {
            out_status->video_width = static_cast<int32_t>(vw);
            out_status->video_height = static_cast<int32_t>(vh);
        }
    }
    return 0;
}

void cozy_mf_destroy(CozyMfPlayer* player) {
    if (!player) return;
    if (player->media_engine) {
        player->media_engine->Shutdown();
    }
    SafeRelease(player->media_engine_ex);
    SafeRelease(player->media_engine);
    SafeRelease(player->factory);
    SafeRelease(player->notify);
    SafeRelease(player->dxgi_manager);
    SafeRelease(player->d3d_context);
    SafeRelease(player->d3d_device);

    if (player->mf_initialized) {
        MFShutdown();
        player->mf_initialized = false;
    }
    if (player->com_initialized) {
        CoUninitialize();
        player->com_initialized = false;
    }
    delete player;
}

} // extern "C"
