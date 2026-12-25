use super::spectrum::{Spectrum, BANDS};
use super::{requests, send, wanted, Feed};
use base64::Engine;
use serde::Serialize;
use std::time::{Duration, Instant};
use tauri::AppHandle;
use windows::core::Result;
use windows::Media::Control::GlobalSystemMediaTransportControlsSessionManager as Sessions;
use windows::Storage::Streams::DataReader;
use windows::Win32::Media::Audio::*;
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED};

/// Runs until nobody wants the feed or something goes wrong. The caller starts it again if needed.
pub fn run(app: &AppHandle, feed: Feed) {
    let ready = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) }.is_ok();
    let result = match feed {
        Feed::Audio => unsafe { audio(app) },
        Feed::Track => track(app),
        Feed::System => {
            system(app);
            Ok(())
        }
    };
    if let Err(e) = result {
        // Headphones were unplugged, or there is no sound device at all.
        eprintln!("[CozyPixels] {feed:?} feed stopped: {e}");
        std::thread::sleep(Duration::from_secs(1));
    }
    if ready {
        unsafe { CoUninitialize() };
    }
}

/// Mix formats end when dropped, whichever way the function is left.
struct Format(*mut WAVEFORMATEX);
impl Drop for Format {
    fn drop(&mut self) {
        unsafe { CoTaskMemFree(Some(self.0 as *const _)) };
    }
}

unsafe fn speakers(devices: &IMMDeviceEnumerator) -> Result<(IMMDevice, String)> {
    let device = devices.GetDefaultAudioEndpoint(eRender, eConsole)?;
    let id = device.GetId()?;
    let name = id.to_string().unwrap_or_default();
    CoTaskMemFree(Some(id.0 as *const _));
    Ok((device, name))
}

/// Listens to what the speakers play.
unsafe fn audio(app: &AppHandle) -> Result<()> {
    let devices: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
    let (device, name) = speakers(&devices)?;
    let client: IAudioClient = device.Activate(CLSCTX_ALL, None)?;
    let format = Format(client.GetMixFormat()?);
    let (channels, bits, rate) = {
        let f = std::ptr::read_unaligned(format.0);
        (f.nChannels.max(1) as usize, f.wBitsPerSample, f.nSamplesPerSec)
    };
    let buffer = 2_000_000; // 200 ms, in units of 100 ns
    client.Initialize(AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_LOOPBACK, buffer, 0, format.0, None)?;
    let capture: IAudioCaptureClient = client.GetService()?;
    client.Start()?;

    let mut spectrum = Spectrum::new(rate);
    let mut checked = Instant::now();
    let mut quiet = false;
    loop {
        std::thread::sleep(Duration::from_millis(33));
        let mut heard = false;
        while capture.GetNextPacketSize()? > 0 {
            let (mut data, mut frames, mut flags) = (std::ptr::null_mut(), 0, 0);
            capture.GetBuffer(&mut data, &mut frames, &mut flags, None, None)?;
            let silent = flags & AUDCLNT_BUFFERFLAGS_SILENT.0 as u32 != 0 || data.is_null();
            // Windows mixes shared sound as 32-bit floats.
            if !silent && bits == 32 {
                let samples = std::slice::from_raw_parts(data as *const f32, frames as usize * channels);
                samples.chunks_exact(channels).for_each(|f| spectrum.push(f.iter().sum::<f32>() / channels as f32));
                heard = true;
            }
            capture.ReleaseBuffer(frames)?;
        }
        if !heard {
            // Nothing arrives while nothing plays, so the bars have to be let down here.
            (0..rate / 30).for_each(|_| spectrum.push(0.0));
        }
        let levels = spectrum.levels();
        let now_quiet = spectrum.is_silent();
        let listening = match (quiet, now_quiet) {
            (true, true) => wanted(app, Feed::Audio),
            (_, true) => send(app, Feed::Audio, vec![0.0; BANDS]),
            _ => send(app, Feed::Audio, levels),
        };
        quiet = now_quiet;
        if !listening {
            return client.Stop();
        }
        // Follow the sound when it moves from speakers to headphones.
        if checked.elapsed() > Duration::from_secs(2) {
            checked = Instant::now();
            if speakers(&devices)?.1 != name {
                return client.Stop();
            }
        }
    }
}

#[derive(Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "PascalCase")]
struct Track {
    title: String,
    artist: String,
    subtitle: String,
    album_title: String,
    album_artist: String,
    album_track_count: i32,
    track_number: i32,
    genres: Vec<String>,
    playback_type: Option<String>,
    thumbnail: Option<String>,
}

fn cover(properties: &windows::Media::Control::GlobalSystemMediaTransportControlsSessionMediaProperties) -> Result<String> {
    let stream = properties.Thumbnail()?.OpenReadAsync()?.get()?;
    let size = stream.Size()?.min(8 << 20) as u32;
    let reader = DataReader::CreateDataReader(&stream.GetInputStreamAt(0)?)?;
    reader.LoadAsync(size)?.get()?;
    let mut bytes = vec![0; size as usize];
    reader.ReadBytes(&mut bytes)?;
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}

fn current_track(sessions: &Sessions, last: Option<&Track>) -> Option<Track> {
    let properties = sessions.GetCurrentSession().ok()?.TryGetMediaPropertiesAsync().ok()?.get().ok()?;
    let mut track = Track {
        title: properties.Title().unwrap_or_default().to_string(),
        artist: properties.Artist().unwrap_or_default().to_string(),
        subtitle: properties.Subtitle().unwrap_or_default().to_string(),
        album_title: properties.AlbumTitle().unwrap_or_default().to_string(),
        album_artist: properties.AlbumArtist().unwrap_or_default().to_string(),
        album_track_count: properties.AlbumTrackCount().unwrap_or_default(),
        track_number: properties.TrackNumber().unwrap_or_default(),
        genres: Vec::new(),
        playback_type: Some("Music".into()),
        thumbnail: None,
    };
    if track.title.is_empty() && track.artist.is_empty() {
        return None;
    }
    // Reading the cover is the slow part, so a song that is still the same keeps the one it has.
    let known = last.filter(|l| l.thumbnail.is_some() && l.title == track.title && l.artist == track.artist && l.album_title == track.album_title);
    track.thumbnail = known.and_then(|l| l.thumbnail.clone()).or_else(|| cover(&properties).ok());
    Some(track)
}

fn track(app: &AppHandle) -> Result<()> {
    let sessions = Sessions::RequestAsync()?.get()?;
    let mut last = None;
    let mut told = 0;
    while wanted(app, Feed::Track) {
        let now = current_track(&sessions, last.as_ref());
        let asked = requests(app);
        if now != last || asked != told {
            told = asked;
            send(app, Feed::Track, now.clone());
            last = now;
        }
        std::thread::sleep(Duration::from_millis(700));
    }
    Ok(())
}

#[derive(Clone, Default, Serialize)]
#[serde(rename_all = "PascalCase")]
struct System {
    name_cpu: String,
    name_gpu: String,
    name_net_card: String,
    current_cpu: f32,
    #[serde(rename = "CurrentGpu3D")]
    current_gpu: f32,
    current_ram_avail: f32,
    current_net_down: f32,
    current_net_up: f32,
    total_ram: u64,
}

/// Busy and total time of all processor cores since the computer started.
fn cpu_times() -> (u64, u64) {
    use winapi::shared::minwindef::FILETIME;
    let mut times: [FILETIME; 3] = unsafe { std::mem::zeroed() };
    let [idle, kernel, user] = &mut times;
    unsafe { winapi::um::processthreadsapi::GetSystemTimes(idle, kernel, user) };
    let [idle, kernel, user] = times.map(|t| u64::from(t.dwHighDateTime) << 32 | u64::from(t.dwLowDateTime));
    // Kernel time includes idle time.
    ((kernel + user).saturating_sub(idle), kernel + user)
}

fn cpu_name() -> String {
    use winapi::um::winreg::{RegGetValueW, HKEY_LOCAL_MACHINE, RRF_RT_REG_SZ};
    let wide = |s: &str| s.encode_utf16().chain([0]).collect::<Vec<u16>>();
    let (key, value) = (wide(r"HARDWARE\DESCRIPTION\System\CentralProcessor\0"), wide("ProcessorNameString"));
    let mut text = [0u16; 128];
    let mut size = std::mem::size_of_val(&text) as u32;
    unsafe {
        let kind = std::ptr::null_mut();
        RegGetValueW(HKEY_LOCAL_MACHINE, key.as_ptr(), value.as_ptr(), RRF_RT_REG_SZ, kind, text.as_mut_ptr().cast(), &mut size);
    }
    until_zero(&text)
}

fn until_zero(text: &[u16]) -> String {
    let end = text.iter().position(|c| *c == 0).unwrap_or(text.len());
    String::from_utf16_lossy(&text[..end]).trim().to_string()
}

fn gpu_name() -> String {
    use winapi::um::wingdi::{DISPLAY_DEVICEW, DISPLAY_DEVICE_PRIMARY_DEVICE};
    for i in 0.. {
        let mut device: DISPLAY_DEVICEW = unsafe { std::mem::zeroed() };
        device.cb = std::mem::size_of::<DISPLAY_DEVICEW>() as u32;
        if unsafe { winapi::um::winuser::EnumDisplayDevicesW(std::ptr::null(), i, &mut device, 0) } == 0 {
            break;
        }
        if device.StateFlags & DISPLAY_DEVICE_PRIMARY_DEVICE != 0 {
            return until_zero(&device.DeviceString);
        }
    }
    String::new()
}

/// Free and total memory in megabytes.
fn memory() -> (f32, u64) {
    use winapi::um::sysinfoapi::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    let mut status: MEMORYSTATUSEX = unsafe { std::mem::zeroed() };
    status.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
    unsafe { GlobalMemoryStatusEx(&mut status) };
    ((status.ullAvailPhys >> 20) as f32, status.ullTotalPhys >> 20)
}

/// Name and bytes received and sent by the network card that has moved the most data.
fn network() -> (String, u64, u64) {
    use winapi::shared::ifdef::IfOperStatusUp;
    use winapi::shared::netioapi::{FreeMibTable, GetIfTable2, MIB_IF_ROW2, MIB_IF_TABLE2};
    let mut table: *mut MIB_IF_TABLE2 = std::ptr::null_mut();
    let mut best = (String::new(), 0, 0);
    unsafe {
        if GetIfTable2(&mut table) != 0 || table.is_null() {
            return best;
        }
        let rows = std::slice::from_raw_parts((*table).Table.as_ptr(), (*table).NumEntries as usize);
        // Real cards only: Windows also lists every filter and virtual switch on top of them.
        let real = |r: &&MIB_IF_ROW2| r.OperStatus == IfOperStatusUp && r.InterfaceAndOperStatusFlags.HardwareInterface() != 0;
        for row in rows.iter().filter(real) {
            if row.InOctets + row.OutOctets > best.1 + best.2 {
                best = (until_zero(&row.Description), row.InOctets, row.OutOctets);
            }
        }
        FreeMibTable(table.cast());
    }
    best
}

/// How busy the graphics card's 3D engine is, as Task Manager shows it.
struct Gpu {
    query: winapi::um::pdh::PDH_HQUERY,
    counter: winapi::um::pdh::PDH_HCOUNTER,
}

impl Gpu {
    fn open() -> Option<Self> {
        use winapi::um::pdh::*;
        let path: Vec<u16> = r"\GPU Engine(*engtype_3D)\Utilization Percentage".encode_utf16().chain([0]).collect();
        let mut gpu = Self { query: std::ptr::null_mut(), counter: std::ptr::null_mut() };
        unsafe {
            if PdhOpenQueryW(std::ptr::null(), 0, &mut gpu.query) != 0 {
                return None;
            }
            if PdhAddEnglishCounterW(gpu.query, path.as_ptr(), 0, &mut gpu.counter) != 0 {
                return None;
            }
            PdhCollectQueryData(gpu.query);
        }
        Some(gpu)
    }

    fn usage(&self) -> f32 {
        use winapi::um::pdh::*;
        const MORE_DATA: u32 = 0x8000_07D2;
        unsafe {
            PdhCollectQueryData(self.query);
            let (mut size, mut count) = (0, 0);
            let asked = PdhGetFormattedCounterArrayW(self.counter, PDH_FMT_DOUBLE, &mut size, &mut count, std::ptr::null_mut());
            if asked as u32 != MORE_DATA {
                return 0.0;
            }
            // Counted in items rather than bytes, which leaves room for the names and keeps it aligned.
            let mut items: Vec<PDH_FMT_COUNTERVALUE_ITEM_W> = Vec::with_capacity(size as usize / std::mem::size_of::<PDH_FMT_COUNTERVALUE_ITEM_W>() + 1);
            if PdhGetFormattedCounterArrayW(self.counter, PDH_FMT_DOUBLE, &mut size, &mut count, items.as_mut_ptr()) != 0 {
                return 0.0;
            }
            // One entry for each program that uses the card.
            let used: f64 = (0..count as usize).map(|i| *(*items.as_ptr().add(i)).FmtValue.u.doubleValue()).sum();
            used.clamp(0.0, 100.0) as f32
        }
    }
}

impl Drop for Gpu {
    fn drop(&mut self) {
        unsafe { winapi::um::pdh::PdhCloseQuery(self.query) };
    }
}

fn system(app: &AppHandle) {
    let gpu = Gpu::open();
    let (name_cpu, name_gpu) = (cpu_name(), gpu_name());
    let mut cpu = cpu_times();
    let mut net = network();
    let mut since = Instant::now();
    loop {
        std::thread::sleep(Duration::from_secs(1));
        let (cpu_now, net_now, seconds) = (cpu_times(), network(), since.elapsed().as_secs_f32());
        since = Instant::now();
        let (current_ram_avail, total_ram) = memory();
        let same_card = net.0 == net_now.0;
        let speed = |now: u64, before: u64| if same_card { now.saturating_sub(before) as f32 / seconds } else { 0.0 };
        let info = System {
            name_cpu: name_cpu.clone(),
            name_gpu: name_gpu.clone(),
            name_net_card: net_now.0.clone(),
            current_cpu: 100.0 * (cpu_now.0.saturating_sub(cpu.0)) as f32 / (cpu_now.1.saturating_sub(cpu.1)).max(1) as f32,
            current_gpu: gpu.as_ref().map_or(0.0, Gpu::usage),
            current_ram_avail,
            current_net_down: speed(net_now.1, net.1),
            current_net_up: speed(net_now.2, net.2),
            total_ram,
        };
        (cpu, net) = (cpu_now, net_now);
        if !send(app, Feed::System, info) {
            return;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_this_computer() {
        let (free, total) = memory();
        assert!(total > 512 && free > 0.0 && (free as u64) < total);
        assert!(!cpu_name().is_empty());
        let before = cpu_times();
        std::thread::sleep(Duration::from_millis(120));
        let after = cpu_times();
        assert!(after.1 > before.1 && after.0 >= before.0);
        let json = serde_json::to_value(System::default()).unwrap();
        for name in ["NameCpu", "NameGpu", "NameNetCard", "CurrentCpu", "CurrentGpu3D", "CurrentRamAvail", "CurrentNetDown", "CurrentNetUp", "TotalRam"] {
            assert!(json.get(name).is_some(), "{name}");
        }
    }
}
