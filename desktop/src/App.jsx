import React, { useState, useEffect, useCallback, useRef, useDeferredValue, useMemo } from 'react';
import { invoke as tauriInvoke, convertFileSrc } from '@tauri-apps/api/core';
import { listen as tauriListen } from '@tauri-apps/api/event';
import { enable, disable } from '@tauri-apps/plugin-autostart';
import { check } from '@tauri-apps/plugin-updater';
import { open, save } from '@tauri-apps/plugin-dialog';
import { relaunch } from '@tauri-apps/plugin-process';
import { motion, AnimatePresence } from 'motion/react';
import { useFocusTrap } from './useFocusTrap.js';
import {
  LuSearch, LuDownload, LuImage, LuLayoutGrid,
  LuRefreshCw, LuX, LuTrash,
  LuMonitor, LuSparkles, LuSun, LuMoon,
  LuChevronDown, LuChevronUp, LuChevronLeft, LuChevronRight,
  LuFolderPlus, LuTriangleAlert, LuStar, LuMousePointerClick
} from 'react-icons/lu';
import './styles/themes.css';
import './App.css';
import './premium.css';
import { SplashScreen } from './components/SplashScreen.jsx';
import { Toast } from './components/Toast.jsx';
import { WallpaperCard } from './components/WallpaperCard.jsx';
import { Lightbox } from './components/Lightbox.jsx';
import { UpdateModal } from './components/UpdateModal.jsx';
import { ConfirmModal } from './components/ConfirmModal.jsx';
import { DiagnosticsModal } from './components/DiagnosticsModal.jsx';
import { VideoBackgroundPlayer } from './components/VideoBackgroundPlayer.jsx';
import { VenomThemeTransition } from './components/VenomThemeTransition.jsx';
import { WallpaperTransitionsSettings } from './components/WallpaperTransitionsSettings.jsx';
import { UnveilPreviewModal } from './components/UnveilPreviewModal.jsx';
import { loadUnveilSettings, saveUnveilSettings } from './unveil/unveilConfig.js';
import { getVersion } from '@tauri-apps/api/app';
import { API_URL, STATIC_URL, MEDIA_EXTENSIONS } from './constants.js';

const isTauri = () => Boolean(window.__TAURI_INTERNALS__);
const invoke = (...args) => isTauri()
  ? tauriInvoke(...args)
  : Promise.reject(new Error('Run this action in the CozyPixels desktop app'));
const listen = (...args) => isTauri()
  ? tauriListen(...args)
  : Promise.resolve(() => {});

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const [videoUrl, setVideoUrl] = useState(params.get('videoUrl'));
  const isUnveilHost = params.get('unveil') === '1';

  const isVideoWindow = (() => {
    try {
      return window.__TAURI_INTERNALS__?.metadata?.currentWindow?.label === 'video_bg';
    } catch {
      return false;
    }
  })();

  // Sequential, cancellable fallback poller — never runs overlapping retry chains.
  useEffect(() => {
    if (!isVideoWindow || videoUrl || isUnveilHost) return;
    let cancelled = false;
    let timerId = null;
    let inFlight = false;
    const MAX_ATTEMPTS = 25;
    const RETRY_DELAY_MS = 300;

    const scheduleNext = (attempt) => {
      if (cancelled || attempt >= MAX_ATTEMPTS) {
        if (!cancelled && attempt >= MAX_ATTEMPTS) {
          console.error('Timed out waiting for video wallpaper URL after', MAX_ATTEMPTS, 'attempts');
        }
        return;
      }
      timerId = setTimeout(() => poll(attempt), RETRY_DELAY_MS);
    };

    const poll = (attempt) => {
      if (cancelled || inFlight || attempt >= MAX_ATTEMPTS) return;
      inFlight = true;
      invoke('get_video_wallpaper_url')
        .then((u) => {
          if (cancelled) return;
          if (u) {
            setVideoUrl(u);
          } else {
            scheduleNext(attempt + 1);
          }
        })
        .catch((err) => {
          if (cancelled) return;
          if (attempt === MAX_ATTEMPTS - 1) {
            console.error('Failed to retrieve video wallpaper URL:', err);
          }
          scheduleNext(attempt + 1);
        })
        .finally(() => {
          inFlight = false;
        });
    };

    poll(0);
    return () => {
      cancelled = true;
      if (timerId !== null) clearTimeout(timerId);
    };
  }, [isVideoWindow, videoUrl, isUnveilHost]);

  if (isUnveilHost) {
    return <VideoBackgroundPlayer unveilMode />;
  }

  if (videoUrl) {
    return <VideoBackgroundPlayer initialUrl={videoUrl} />;
  }

  if (isVideoWindow) {
    return <div style={{ position: 'fixed', inset: 0, background: 'black' }} />;
  }

  const [appVersion, setAppVersion] = useState('');
  useEffect(() => {
    if (isTauri()) getVersion().then(setAppVersion).catch(() => {});
  }, []);
  const updatesEnabled = !import.meta.env.DEV;
  const [wallpapers, setWallpapers] = useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem('cozy_wallpapers_catalog') || '[]');
      return Array.isArray(cached) ? cached : [];
    } catch {
      return [];
    }
  });
  const [localFolders, setLocalFolders] = useState(() => {
    try { return JSON.parse(localStorage.getItem('cozy_localFolders') || '[]'); } catch { return []; }
  });
  const [customWallpapers, setCustomWallpapers] = useState([]);
  const allWallpapers = useMemo(() => [...customWallpapers, ...wallpapers], [customWallpapers, wallpapers]);
  const categories = useMemo(() => [...new Set(allWallpapers.map(w => w.category))], [allWallpapers]);
  const [favorites, setFavorites] = useState(() => {
    try { return JSON.parse(localStorage.getItem('cozy_favorites')) || []; } catch { return []; }
  });

  const categoryCounts = useMemo(() => {
    const counts = { All: allWallpapers.length, Favorites: favorites.length };
    allWallpapers.forEach(w => {
      counts[w.category] = (counts[w.category] || 0) + 1;
    });
    return counts;
  }, [allWallpapers, favorites]);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [fetching, setFetching] = useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem('cozy_wallpapers_catalog') || '[]');
      return !Array.isArray(cached) || cached.length === 0;
    } catch {
      return true;
    }
  });
  const [defaultDownloadPath, setDefaultDownloadPath] = useState(() => localStorage.getItem('cozy_download_path') || '');
  const [showSplash, setShowSplash] = useState(true);
  const fetchAbortRef = useRef(null);
  const hasCachedCatalogRef = useRef(wallpapers.length > 0);
  const deferredSearch = useDeferredValue(search);
  const [displayCount, setDisplayCount] = useState(36);
  const [preview, setPreview] = useState(null);
  const [settingWallpaper, setSettingWallpaper] = useState(null);
  const [settingLockScreen, setSettingLockScreen] = useState(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedWallpapers, setSelectedWallpapers] = useState([]);
  const [confirmState, setConfirmState] = useState({ show: false, message: '', title: '', resolve: null });
  const customConfirm = useCallback((message, options) => {
    return new Promise(resolve => {
      setConfirmState({ show: true, message, title: options?.title || 'Confirm', resolve });
    });
  }, []);
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('cozy_theme');
      if (saved === 'light' || saved === 'dark' || saved === 'venom') return saved;
    } catch {}
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  const venomTransitionRef = useRef(null);
  const currentThemeRef = useRef(theme);
  useEffect(() => { currentThemeRef.current = theme; }, [theme]);
  const [powerProfile, setPowerProfile] = useState(() => {
    try {
      const saved = localStorage.getItem('cozy_power_profile');
      if (saved === 'high_performance' || saved === 'balanced' || saved === 'power_saver') return saved;
    } catch {}
    return 'balanced';
  });
  const [unveilSettings, setUnveilSettings] = useState(() => loadUnveilSettings());
  const [unveilExpanded, setUnveilExpanded] = useState(false);
  const [unveilPreviewOpen, setUnveilPreviewOpen] = useState(false);
  useEffect(() => {
    saveUnveilSettings(unveilSettings);
  }, [unveilSettings]);

  // One-shot glossy black symbiote tendril & silk-bridge sweep on theme switch.
  // Zero App re-renders per frame; instant cancel & retarget on rapid switches.
  const applyThemeWithTransition = useCallback((nextTheme, event) => {
    if (nextTheme !== 'light' && nextTheme !== 'dark' && nextTheme !== 'venom') return;
    try { localStorage.setItem('cozy_theme', nextTheme); } catch {}
    if (nextTheme === currentThemeRef.current) {
      venomTransitionRef.current?.cancel();
      return;
    }

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || document.hidden || !venomTransitionRef.current) {
      venomTransitionRef.current?.cancel();
      currentThemeRef.current = nextTheme;
      document.documentElement.setAttribute('data-theme', nextTheme);
      setTheme(nextTheme);
      return;
    }

    const origin = event?.clientX && event?.clientY
      ? { x: event.clientX, y: event.clientY }
      : { x: Math.round(window.innerWidth * 0.1), y: Math.round(window.innerHeight * 0.85) };

    venomTransitionRef.current.trigger(
      nextTheme,
      origin,
      () => {
        // Pure CSS custom-property swap mid-sweep (0ms React work).
        currentThemeRef.current = nextTheme;
        document.documentElement.setAttribute('data-theme', nextTheme);
      },
      () => {
        // Defer React commit onto a separate frame after backdrop-filter restores
        // so the end of the animation NEVER freezes or hitches.
        const next = currentThemeRef.current;
        setTimeout(() => {
          React.startTransition(() => setTheme(next));
        }, 48);
      },
    );
  }, []);

  // Suspend non-essential CSS animations ONLY in the main UI window when hidden.
  useEffect(() => {
    const syncHiddenClass = (hidden) => {
      document.documentElement.classList.toggle('app-hidden', Boolean(hidden));
    };
    const onVisibility = () => syncHiddenClass(document.hidden);
    syncHiddenClass(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);

    let disposed = false;
    let unlisten = null;
    listen('main-window-visibility', (e) => {
      if (!disposed) syncHiddenClass(e?.payload === 'hidden');
    }).then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    }).catch(() => {});

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      document.documentElement.classList.remove('app-hidden');
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    try { localStorage.setItem('cozy_power_profile', powerProfile); } catch {}
    invoke('set_power_profile', { profile: powerProfile }).catch(() => {});
  }, [powerProfile]);
  const [toast, setToast] = useState(null);
  const toastQueue = useRef([]);
  const toastTimer = useRef(null);
  const toastIdCounter = useRef(0);

  const toastRef = useRef(null);

  const showNextToast = useCallback(() => {
    const next = toastQueue.current.shift();
    if (next) {
      toastRef.current = next;
      setToast(next);
      clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(showNextToast, 3500);
    } else {
      toastRef.current = null;
      toastTimer.current = null;
      setToast(null);
    }
  }, []);

  const addToast = useCallback((message, type = 'success') => {
    if (toastRef.current && toastRef.current.message === message && toastRef.current.type === type) return;
    if (toastQueue.current.some(t => t.message === message && t.type === type)) return;
    toastIdCounter.current += 1;
    toastQueue.current.push({ id: toastIdCounter.current, message, type });
    if (!toastTimer.current) {
      showNextToast();
    }
  }, [showNextToast]);

  const intervals = useMemo(() => [
    { label: '5m', value: 5 * 60 * 1000 },
    { label: '15m', value: 15 * 60 * 1000 },
    { label: '30m', value: 30 * 60 * 1000 },
    { label: '1h', value: 60 * 60 * 1000 },
  ], []);
  const [autoRotate, setAutoRotate] = useState(() => localStorage.getItem('cozy_autoRotate') === 'true');
  const [rotateInterval, setRotateInterval] = useState(() => parseInt(localStorage.getItem('cozy_rotateInterval')) || 15 * 60 * 1000);
  const [rotateCategory, setRotateCategory] = useState(() => localStorage.getItem('cozy_rotateCategory') || 'All');
  const [rotateExpanded, setRotateExpanded] = useState(false);

  useEffect(() => {
    setDisplayCount(36);
    galleryRef.current?.scrollTo?.({ top: 0, behavior: 'auto' });
  }, [category, deferredSearch]);

  useEffect(() => {
    const mediaQuery = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mediaQuery) return;
    const handleChange = (e) => {
      let saved = null;
      try { saved = localStorage.getItem('cozy_theme'); } catch {}
      if (!saved) setTheme(e.matches ? 'dark' : 'light');
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => { localStorage.setItem('cozy_autoRotate', autoRotate); }, [autoRotate]);
  useEffect(() => { localStorage.setItem('cozy_rotateInterval', rotateInterval); }, [rotateInterval]);
  useEffect(() => { localStorage.setItem('cozy_rotateCategory', rotateCategory); }, [rotateCategory]);

  const observerRef = useRef();
  const galleryRef = useRef(null);
  const loaderRef = useCallback(node => {
    if (observerRef.current) observerRef.current.disconnect();
    observerRef.current = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) {
        React.startTransition(() => setDisplayCount(c => c + 24));
      }
    }, { rootMargin: '600px' });
    if (node) observerRef.current.observe(node);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;
    setFetching(!hasCachedCatalogRef.current);

    fetch(API_URL, { signal: controller.signal })
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then(d => { 
        if (Array.isArray(d)) { 
          setWallpapers(d); 
          localStorage.setItem('cozy_wallpapers_catalog', JSON.stringify(d));
          const urls = d.map(w => w.path.startsWith('http') ? w.path : `${STATIC_URL}${w.path}`);
          if (urls.length > 0) {
            // Defer background catalog prefetch so visible thumbnails & local folders get full bandwidth first.
            setTimeout(() => {
              invoke('sync_all_wallpapers', { urls }).catch(console.error);
            }, 3000);
          }
        } 
      })
      .catch(e => {
        if (e.name !== 'AbortError') {
          console.error('Failed to fetch wallpapers:', e);
        }
      })
      .finally(() => setFetching(false));
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('splash-active', showSplash);
    return () => { document.documentElement.classList.remove('splash-active'); };
  }, [showSplash]);

  useEffect(() => {
    if (!fetching) {
      const timer = setTimeout(() => setShowSplash(false), 380);
      return () => clearTimeout(timer);
    }
  }, [fetching]);

  useEffect(() => {
    if (defaultDownloadPath) {
      localStorage.setItem('cozy_download_path', defaultDownloadPath);
    } else {
      localStorage.removeItem('cozy_download_path');
    }
  }, [defaultDownloadPath]);

  useEffect(() => {
    localStorage.setItem('cozy_localFolders', JSON.stringify(localFolders));
    if (localFolders.length === 0) {
      setCustomWallpapers([]);
      return undefined;
    }

    let cancelled = false;
    const DURATION_CACHE_KEY = 'cozy_local_video_durations';
    let durationCache = {};
    try {
      durationCache = JSON.parse(localStorage.getItem(DURATION_CACHE_KEY) || '{}') || {};
    } catch {
      durationCache = {};
    }

    const persistDurationCache = () => {
      try {
        localStorage.setItem(DURATION_CACHE_KEY, JSON.stringify(durationCache));
      } catch {}
    };

    const getVideoDuration = (url) => new Promise((resolve) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        video.onloadedmetadata = null;
        video.onerror = null;
        try {
          video.removeAttribute('src');
          video.load();
        } catch {}
        resolve(Number.isFinite(val) ? val : 0);
      };
      const timer = setTimeout(() => done(0), 2500);
      video.onloadedmetadata = () => done(video.duration);
      video.onerror = () => done(0);
      video.src = url;
    });

    async function scanLocal() {
      try {
        const results = await Promise.allSettled(
          localFolders.map(folder => invoke('scan_local_directory', { path: folder }))
        );
        if (cancelled) return;

        const immediate = [];
        const videosToProbe = [];

        for (let i = 0; i < results.length; i++) {
          const res = results[i];
          if (res.status === 'fulfilled') {
            const folder = localFolders[i];
            const folderLabel = folder.split('\\').pop()?.split('/').pop();
            for (const p of res.value) {
              const pClean = p.replace(/\\/g, '/');
              const isVid = /\.(mp4|webm|mkv)$/i.test(pClean);
              if (isVid && typeof durationCache[pClean] === 'number' && durationCache[pClean] > 60) {
                continue;
              }
              const localUrl = convertFileSrc(pClean);
              immediate.push({
                name: pClean.split('/').pop(),
                path: localUrl,
                realPath: pClean,
                category: `Local: ${folderLabel}`,
                downloadPath: localUrl,
              });
              if (isVid && typeof durationCache[pClean] !== 'number') {
                videosToProbe.push({ pClean, localUrl });
              }
            }
          } else {
            console.error('Local scan error:', res.reason);
          }
        }

        // Publish all local folders immediately without blocking on video metadata probes.
        if (!cancelled) setCustomWallpapers(immediate);

        // Lazily probe uncached video durations (max 2 concurrent) so Chromium media pool stays fast.
        if (videosToProbe.length > 0 && !cancelled) {
          const tooLong = new Set();
          let cursor = 0;
          const workerCount = Math.min(2, videosToProbe.length);
          const worker = async () => {
            while (!cancelled && cursor < videosToProbe.length) {
              const item = videosToProbe[cursor++];
              const duration = await getVideoDuration(item.localUrl);
              if (duration > 0) {
                durationCache[item.pClean] = duration;
                if (duration > 60) tooLong.add(item.pClean);
              }
            }
          };
          await Promise.all(Array.from({ length: workerCount }, () => worker()));
          if (!cancelled) {
            persistDurationCache();
            if (tooLong.size > 0) {
              setCustomWallpapers(prev => prev.filter(w => !tooLong.has(w.realPath)));
            }
          }
        }
      } catch (e) {
        console.error('Parallel scan error:', e);
      }
    }
    scanLocal();
    return () => { cancelled = true; };
  }, [localFolders]);
  
  const [updateModal, setUpdateModal] = useState({ show: false, state: 'checking', version: '', progress: 0, error: '' });
  const pendingUpdateRef = useRef(null);
  const [diagnosticsModal, setDiagnosticsModal] = useState({ show: false, data: null, loading: false });

  // Demand-driven diagnostics streaming: video_bg only pushes periodic 3s metrics while modal is open.
  useEffect(() => {
    invoke('set_diagnostics_streaming', { active: Boolean(diagnosticsModal.show) }).catch(() => {});
  }, [diagnosticsModal.show]);

  useEffect(() => {
    return () => {
      invoke('set_diagnostics_streaming', { active: false }).catch(() => {});
    };
  }, []);

  const loadDiagnostics = useCallback(async () => {
    setDiagnosticsModal(prev => ({ ...prev, show: true, loading: true }));
    try {
      await invoke('set_diagnostics_streaming', { active: true }).catch(() => {});
      const data = await invoke('get_wallpaper_diagnostics', { monitorName: null });
      setDiagnosticsModal({ show: true, data, loading: false });
    } catch (err) {
      setDiagnosticsModal(prev => ({ ...prev, loading: false }));
      addToast(`${err}`, 'error');
    }
  }, [addToast]);

  const handleReapplyGeometry = useCallback(async () => {
    setDiagnosticsModal(prev => ({ ...prev, loading: true }));
    try {
      const data = await invoke('reapply_wallpaper_geometry');
      setDiagnosticsModal(prev => ({ ...prev, data, loading: false }));
      addToast('Wallpaper geometry refreshed', 'success');
    } catch (err) {
      setDiagnosticsModal(prev => ({ ...prev, loading: false }));
      addToast(`${err}`, 'error');
    }
  }, [addToast]);

  const handleCopyDiagnostics = useCallback(async () => {
    const text = diagnosticsModal.data?.formatted_report;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      addToast('Diagnostics copied', 'success');
    } catch {
      addToast('Failed to copy diagnostics', 'error');
    }
  }, [diagnosticsModal.data, addToast]);

  const showUpdateModal = useCallback((s) => setUpdateModal(prev => ({ ...prev, show: true, ...s })), []);
  const closeUpdateModal = useCallback(() => setUpdateModal(prev => ({ ...prev, show: false })), []);

  const performUpdate = useCallback(async (manual = false) => {
    if (!updatesEnabled) {
      if (manual) {
        pendingUpdateRef.current = {
          version: appVersion,
          downloadAndInstall: async (onEvent) => {
            onEvent?.({ event: 'Started', data: { contentLength: 100 } });
            for (let i = 1; i <= 10; i++) {
              await new Promise(r => setTimeout(r, 180));
              onEvent?.({ event: 'Progress', data: { chunkLength: 10 } });
            }
            onEvent?.({ event: 'Finished' });
          },
        };
        showUpdateModal({ state: 'available', version: appVersion });
      }
      return;
    }
    if (manual) showUpdateModal({ state: 'checking', version: '', progress: 0, error: '' });
    try {
      const update = await check();
      if (update) {
        pendingUpdateRef.current = update;
        showUpdateModal({ state: 'available', version: update.version });
      } else if (manual) {
        showUpdateModal({ state: 'uptodate', version: appVersion });
      }
    } catch (err) {
      if (manual) {
        showUpdateModal({ state: 'error', error: String(err) });
      } else {
        console.error('Update check failed:', err);
      }
    }
  }, [showUpdateModal, updatesEnabled]);

  const handleInstallUpdate = useCallback(async () => {
    const update = pendingUpdateRef.current;
    if (!update) return;
    showUpdateModal({ state: 'downloading', version: update.version, progress: 0 });
    try {
      let downloaded = 0;
      let contentLength = 0;
      await update.downloadAndInstall((event) => {
        if (event.event === 'Started' && event.data?.contentLength) {
          contentLength = event.data.contentLength;
        } else if (event.event === 'Progress' && event.data?.chunkLength) {
          downloaded += event.data.chunkLength;
          if (contentLength > 0) {
            setUpdateModal(prev => ({ ...prev, progress: (downloaded / contentLength) * 100 }));
          }
        } else if (event.event === 'Finished') {
          setUpdateModal(prev => ({ ...prev, progress: 100 }));
        }
      });
      if (updatesEnabled) {
        await relaunch();
      } else {
        showUpdateModal({ state: 'uptodate', version: appVersion });
        setTimeout(() => closeUpdateModal(), 1200);
      }
    } catch (err) {
      showUpdateModal({ state: 'error', error: String(err) });
    }
  }, [showUpdateModal, updatesEnabled, closeUpdateModal]);

  useEffect(() => {
    if (updatesEnabled) performUpdate(false);
  }, [performUpdate, updatesEnabled]);

  const handleManualUpdateCheck = useCallback(() => {
    performUpdate(true);
  }, [performUpdate]);


  const rotatePool = useCallback(() => allWallpapers
    .filter(w => rotateCategory === 'All' || w.category === rotateCategory)
    .map(w => ({ name: w.name, url: w.realPath || (w.path.startsWith('http') || w.path.startsWith('asset://') ? w.path : `${STATIC_URL}${w.path}`) })),
  [allWallpapers, rotateCategory]);

  const rotateCfgRef = useRef(null);

  useEffect(() => {
    if (!autoRotate) {
      rotateCfgRef.current = null;
      invoke('stop_auto_rotate').catch(() => {});
      return;
    }

    const pool = rotatePool();
    if (!pool.length) {
      rotateCfgRef.current = null;
      invoke('stop_auto_rotate').catch(() => {});
      return;
    }

    const signature = `${rotateCategory}|${pool.length}|${pool[0].name}`;
    const running = rotateCfgRef.current !== null;

    if (running && rotateCfgRef.current.signature === signature) {
      if (rotateCfgRef.current.interval !== rotateInterval) {
        invoke('update_rotate_interval', { newIntervalMs: rotateInterval }).catch(() => {});
        rotateCfgRef.current.interval = rotateInterval;
      }
      return;
    }

    let startIndex = 0;
    let initialDelayMs = rotateInterval;
    if (!running) {
      const lastName = localStorage.getItem('cozy_lastRotationName');
      const lastTime = parseInt(localStorage.getItem('cozy_lastRotationTime'));
      if (lastName) {
        const idx = pool.findIndex(w => w.name === lastName);
        if (idx !== -1) startIndex = idx;
      }
      if (lastTime) {
        const elapsed = Date.now() - lastTime;
        initialDelayMs = Math.max(0, rotateInterval - elapsed);
      }
    }

    invoke('start_auto_rotate', { intervalMs: rotateInterval, wallpapers: pool, startIndex, initialDelayMs })
      .then(() => {
        rotateCfgRef.current = { signature, interval: rotateInterval };
      })
      .catch(err => {
        console.error('Failed to start auto-rotate:', err);
        setAutoRotate(false);
        rotateCfgRef.current = null;
      });
  }, [autoRotate, rotateInterval, rotateCategory, rotatePool]);

  useEffect(() => {
    const u = listen('wallpaper-changed', e => {
      localStorage.setItem('cozy_lastRotationName', e.payload);
      localStorage.setItem('cozy_lastRotationTime', Date.now().toString());
      addToast('Rotated to next wallpaper', 'rotate');
    });
    return () => { u.then(fn => fn()); };
  }, [addToast]);

  useEffect(() => {
    const u = listen('video-wallpaper-status', e => {
      addToast(String(e.payload), 'info');
    });
    return () => { u.then(fn => fn()); };
  }, [addToast]);

  useEffect(() => {
    const u = listen('unveil-status', e => {
      const payload = e?.payload;
      if (payload && payload.ok === false && payload.error) {
        addToast(`Transition failed: ${payload.error}`, 'error');
      }
    });
    return () => { u.then(fn => fn()); };
  }, [addToast]);

  const handleSetWallpaper = useCallback(async (wallpaper) => {
    if (!wallpaper?.path) {
      addToast('Wallpaper is unavailable', 'error');
      return false;
    }
    const url = wallpaper.path.startsWith('http') || wallpaper.path.startsWith('asset://') 
       ? wallpaper.path 
       : `${STATIC_URL}${wallpaper.path}`;
       
    const rustUrl = wallpaper.realPath || (url.startsWith('asset://localhost/') ? url.replace('asset://localhost/', '') : url);
    const lowerPath = wallpaper.path.toLowerCase();
    const isGifDesktop = lowerPath.endsWith('.gif');
    const isVideoDesktop = lowerPath.endsWith('.mp4') || lowerPath.endsWith('.webm') || lowerPath.endsWith('.mkv');
       
    setSettingWallpaper(wallpaper.path);
    try {
      if (isGifDesktop) {
        const playerUrl = rustUrl.startsWith('http://') || rustUrl.startsWith('https://')
          ? rustUrl
          : convertFileSrc(rustUrl);
        await invoke('set_video_wallpaper', { url: rustUrl, playerUrl });
        addToast('Live wallpaper set', 'wallpaper');
      } else if (isVideoDesktop) {
        const playerUrl = rustUrl.startsWith('http://') || rustUrl.startsWith('https://')
          ? rustUrl
          : convertFileSrc(rustUrl);
        if (unveilSettings.enabled) {
          await invoke('apply_wallpaper_with_unveil', {
            kind: 'video',
            url: rustUrl,
            playerUrl,
            settings: unveilSettings,
          });
        } else {
          await invoke('set_video_wallpaper', { url: rustUrl, playerUrl });
        }
        addToast('Live wallpaper set', 'wallpaper');
      } else {
        if (unveilSettings.enabled) {
          await invoke('apply_wallpaper_with_unveil', {
            kind: 'static',
            url: rustUrl,
            playerUrl: null,
            settings: unveilSettings,
          });
        } else {
          await invoke('set_wallpaper', { url: rustUrl });
        }
        addToast('Wallpaper set', 'wallpaper');
      }
      return true;
    } catch (err) {
      addToast(`${err}`, 'error');
      return false;
    } finally {
      setSettingWallpaper(null);
    }
  }, [addToast, unveilSettings]);

  const handleSetLockScreen = useCallback(async (wallpaper) => {
    if (!wallpaper?.path) {
      addToast('Wallpaper is unavailable', 'error');
      return false;
    }
    const url = wallpaper.path.startsWith('http') || wallpaper.path.startsWith('asset://') 
       ? wallpaper.path 
       : `${STATIC_URL}${wallpaper.path}`;
       
    const rustUrl = wallpaper.realPath || (url.startsWith('asset://localhost/') ? url.replace('asset://localhost/', '') : url);

    setSettingLockScreen(wallpaper.path);
    try {
      await invoke('set_lock_screen', { url: rustUrl });
      addToast('Lock screen updated', 'success');
      return true;
    } catch (err) {
      addToast(`${err}`, 'error');
      return false;
    } finally {
      setSettingLockScreen(null);
    }
  }, [addToast]);

  const handleDownload = useCallback(async (wallpaper) => {
    if (!wallpaper?.path) {
      addToast('Wallpaper is unavailable', 'error');
      return;
    }
    const url = wallpaper.path.startsWith('http') || wallpaper.path.startsWith('asset://') 
      ? wallpaper.path 
      : `${STATIC_URL}${wallpaper.path}`;
    let filename = wallpaper.name || 'wallpaper';

    let extension = wallpaper.path.split('.').pop()?.toLowerCase();
    if (extension && extension.includes('?')) extension = extension.split('?')[0];
    if (!MEDIA_EXTENSIONS.includes(extension)) {
      extension = 'jpg';
    }
    
    const filenameExt = filename.split('.').pop()?.toLowerCase();
    if (!MEDIA_EXTENSIONS.includes(filenameExt)) {
      filename = `${filename}.${extension}`;
    }

    try {
        let filePath;
        
        if (defaultDownloadPath) {
          const separator = defaultDownloadPath.includes('\\') ? '\\' : '/';
          filePath = defaultDownloadPath.endsWith(separator) ? `${defaultDownloadPath}${filename}` : `${defaultDownloadPath}${separator}${filename}`;
        } else {
          filePath = await save({
            defaultPath: filename,
            filters: [{
              name: 'Wallpaper',
              extensions: [extension]
            }]
          });
    
          if (!filePath) return;
    
          if (!filePath.toLowerCase().endsWith('.' + extension)) {
            filePath = filePath + '.' + extension;
          }
        }
  
      addToast('Downloading wallpaper...', 'info');

      if (wallpaper.realPath) {
        await invoke('copy_local_wallpaper', { source: wallpaper.realPath, dest: filePath });
      } else {
        await invoke('download_and_save_wallpaper', { url, path: filePath });
      }
      
      addToast(`Saved ${filename}`, 'success');
    } catch (err) {
      console.error(err);
      addToast(`Error: ${err.message || err}`, 'error');
    }
  }, [addToast, defaultDownloadPath]);

  const handleToggleRotate = useCallback(async () => {
    if (autoRotate) {
      setAutoRotate(false);
      try { await disable(); } catch (e) { console.error('Autostart disable error:', e); }
      addToast('Auto-rotate off', 'rotate');
    } else {
      const pool = rotatePool();
      if (!pool.length) { addToast('No wallpapers in this category', 'error'); return; }
      setAutoRotate(true);
      try { await enable(); } catch (e) { console.error('Autostart enable error:', e); }
      addToast(`Auto-rotate on — every ${rotateInterval / 60000}min`, 'rotate');
    }
  }, [autoRotate, rotateInterval, rotatePool, addToast]);

  const filtered = useMemo(() => {
    let base = allWallpapers;
    if (category === 'Favorites') {
      base = allWallpapers.filter(w => favorites.includes(w.path));
    } else if (category !== 'All') {
      base = allWallpapers.filter(w => w.category === category);
    }
    return base
      .filter(w => {
        if (!deferredSearch.trim()) return true;
        const q = deferredSearch.toLowerCase();
        return w.name.toLowerCase().includes(q) || w.category.toLowerCase().includes(q);
      });
  }, [allWallpapers, category, deferredSearch, favorites]);

  const toggleSelection = useCallback((wallpaper) => {
    setSelectedWallpapers(prev => 
      prev.includes(wallpaper.path) 
        ? prev.filter(p => p !== wallpaper.path)
        : [...prev, wallpaper.path]
    );
  }, []);

  const handleBulkDelete = useCallback(async () => {
    try {
      const count = selectedWallpapers.length;
      if (count === 0) return;
      const confirmed = await customConfirm(`Are you sure you want to permanently delete ${count} selected wallpaper${count > 1 ? 's' : ''}?`, { title: 'Delete Wallpapers', kind: 'warning' });
      if (confirmed) {
        for (const p of selectedWallpapers) {
          const w = customWallpapers.find(cw => cw.path === p);
          if (w) {
            const realPath = w.realPath || w.path;
            await invoke('delete_local_wallpaper', { path: realPath });
          }
        }
        setCustomWallpapers(prev => prev.filter(w => !selectedWallpapers.includes(w.path)));
        setFavorites(prev => {
          const newFavs = prev.filter(p => !selectedWallpapers.includes(p));
          localStorage.setItem('cozy_favorites', JSON.stringify(newFavs));
          return newFavs;
        });
        addToast(`Deleted ${count} wallpapers`, 'success');
        setSelectionMode(false);
        setSelectedWallpapers([]);
      }
    } catch (err) {
      addToast(`${err}`, 'error');
    }
  }, [selectedWallpapers, addToast, customConfirm]);

  const handleDeleteLocal = useCallback(async (wallpaper, isCache = false) => {
    try {
      const confirmed = await customConfirm(
        isCache 
          ? `Are you sure you want to remove "${wallpaper.name}" from local cache?`
          : `Are you sure you want to permanently delete "${wallpaper.name}" from your computer?`, 
        { title: isCache ? 'Clear Cache' : 'Delete Wallpaper', kind: 'warning' }
      );
      if (confirmed) {
        if (isCache) {
          const cacheUrl = wallpaper.path.startsWith('http') || wallpaper.path.startsWith('asset://')
            ? wallpaper.path
            : `${STATIC_URL}${wallpaper.path}`;
          await invoke('delete_cached_wallpaper', { url: cacheUrl });
          window.dispatchEvent(new CustomEvent('cozy-cache-cleared', { detail: cacheUrl }));
          addToast(`Removed ${wallpaper.name} from cache`, 'success');
        } else {
          const realPath = wallpaper.realPath || wallpaper.path;
          await invoke('delete_local_wallpaper', { path: realPath });
          setCustomWallpapers(prev => prev.filter(w => w.path !== wallpaper.path));
          setFavorites(prev => {
            const newFavs = prev.filter(p => p !== wallpaper.path);
            localStorage.setItem('cozy_favorites', JSON.stringify(newFavs));
            return newFavs;
          });
          addToast(`Deleted ${wallpaper.name}`, 'success');
        }
      }
    } catch (err) {
      console.error(err);
      addToast(`Error: ${err}`, 'error');
    }
  }, [addToast, customConfirm]);

  const toggleFavorite = useCallback((wallpaper) => {
    setFavorites(prev => {
      const isFav = prev.includes(wallpaper.path);
      const newFavs = isFav ? prev.filter(p => p !== wallpaper.path) : [...prev, wallpaper.path];
      localStorage.setItem('cozy_favorites', JSON.stringify(newFavs));
      return newFavs;
    });
  }, []);

  const filteredRef = useRef(filtered);
  const handleSetWallpaperRef = useRef(handleSetWallpaper);
  useEffect(() => { filteredRef.current = filtered; }, [filtered]);
  useEffect(() => { handleSetWallpaperRef.current = handleSetWallpaper; }, [handleSetWallpaper]);

  // Subscribe once to tray events to prevent listener churn on filter/search/rotate changes.
  useEffect(() => {
    let disposed = false;
    let unlistenNext = null;
    let unlistenToggle = null;

    listen('tray-next-wallpaper', () => {
      const list = filteredRef.current;
      if (list.length > 0) {
        const randomWallpaper = list[Math.floor(Math.random() * list.length)];
        handleSetWallpaperRef.current(randomWallpaper);
      }
    }).then((fn) => {
      if (disposed) fn();
      else unlistenNext = fn;
    }).catch(() => {});

    listen('tray-toggle-rotate', () => {
      setAutoRotate(prev => !prev);
    }).then((fn) => {
      if (disposed) fn();
      else unlistenToggle = fn;
    }).catch(() => {});

    return () => {
      disposed = true;
      unlistenNext?.();
      unlistenToggle?.();
    };
  }, []);

  useEffect(() => {
    document.title = `CozyPixels — ${filtered.length} Wallpaper${filtered.length !== 1 ? 's' : ''}`;
  }, [filtered.length]);

  const previewIdx = useMemo(() => preview ? filtered.findIndex(w => w.path === preview.path) : -1, [preview, filtered]);
  const hasNext = previewIdx !== -1 && previewIdx < filtered.length - 1;
  const hasPrev = previewIdx > 0;
  const handleNext = useCallback(() => {
    if (previewIdx !== -1 && previewIdx < filtered.length - 1) setPreview(filtered[previewIdx + 1]);
  }, [filtered, previewIdx]);
  const handlePrev = useCallback(() => {
    if (previewIdx > 0) setPreview(filtered[previewIdx - 1]);
  }, [filtered, previewIdx]);

  const handlePreview = useCallback((w) => setPreview(w), []);
  const displayedWallpapers = useMemo(() => filtered.slice(0, displayCount), [filtered, displayCount]);

  return (
    <div className="app">
      <SplashScreen visible={showSplash} />
      <aside className="sidebar">
        <div className="logo">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <LuSparkles size={18} />
          </div>
          <span>CozyPixels</span>
        </div>

        <nav className="nav">
          <button 
            className={`nav__item ${category === 'All' ? 'active' : ''}`} 
            onClick={() => setCategory('All')}
          >
            <LuLayoutGrid size={15} />
            <span>All Wallpapers</span>
            <span className="nav__badge">{categoryCounts.All}</span>
          </button>
          <button 
            className={`nav__item ${category === 'Favorites' ? 'active' : ''}`} 
            onClick={() => setCategory('Favorites')}
          >
            <LuStar size={15} />
            <span>Favorites</span>
            <span className="nav__badge">{categoryCounts.Favorites}</span>
          </button>
          {categories.map(cat => {
            const isCustom = cat.startsWith('Local:');
            return (
              <div key={cat} style={{ display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '2px' }}>
                <button 
                  className={`nav__item ${category === cat ? 'active' : ''}`} 
                  onClick={() => setCategory(cat)}
                  style={{ flex: 1, overflow: 'hidden' }}
                >
                  <LuImage size={15} style={{ flexShrink: 0 }} />
                  <span style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>{cat}</span>
                  <span className="nav__badge">{(categoryCounts[cat] || 0)}</span>
                </button>
                {isCustom && (
                    <button 
                      className="nav__item"
                      style={{ flex: '0 0 auto', padding: '8px', background: 'transparent', width: 'auto', minHeight: 'auto' }}
                      title="Remove"
                      aria-label={`Remove ${cat}`}
                      onClick={(e) => {
                      e.stopPropagation();
                      if (cat.startsWith('Local:')) {
                        const folderName = cat.replace('Local: ', '');
                        setLocalFolders(fs => {
                          const idx = fs.findIndex(f => {
                            const base = f.replace(/\\/g, '/').split('/').filter(Boolean).pop();
                            return base === folderName;
                          });
                          return idx === -1 ? fs : fs.filter((_, i) => i !== idx);
                        });
                      }
                      if (category === cat) setCategory('All');
                      addToast('Removed from library', 'success');
                    }}
                  >
                    <LuTrash size={15} color="var(--md-sys-color-error)" />
                  </button>
                )}
              </div>
            );
          })}
        </nav>


        <div style={{ padding: '0 12px', marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <button className="nav__item" onClick={async () => {
              const selected = await open({ directory: true, multiple: false });
              if (selected) {
                  if (!localFolders.includes(selected)) setLocalFolders([...localFolders, selected]);
                  addToast('Folder added', 'success');
              }
            }}>
              <LuFolderPlus size={15} />
              <span>Add Local Folder</span>
            </button>
        </div>

        <div className="sidebar__footer">
          <div style={{ padding: '16px 0', borderTop: '1px solid var(--md-sys-color-outline-variant)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--md-sys-color-outline)', textTransform: 'uppercase', letterSpacing: '0.5px', paddingLeft: '8px' }}>Settings</span>
            
            <div className="panel-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div className="panel-icon-wrap" style={{ width: '32px', height: '32px' }}>
                  {theme === 'light' ? <LuSun size={14} /> : theme === 'venom' ? <LuSparkles size={14} /> : <LuMoon size={14} />}
                </div>
                <div className="panel-text">
                  <span className="panel-title">Theme</span>
                  <span className="panel-desc">{theme === 'venom' ? 'Venom Symbiote' : theme === 'dark' ? 'Dark mode' : 'Light mode'}</span>
                </div>
              </div>
              <div className="theme-pills" role="group" aria-label="Select theme">
                <button
                  type="button"
                  className={`theme-pill ${theme === 'light' ? 'active' : ''}`}
                  aria-pressed={theme === 'light'}
                  onClick={(e) => applyThemeWithTransition('light', e)}
                >
                  Light
                </button>
                <button
                  type="button"
                  className={`theme-pill ${theme === 'dark' ? 'active' : ''}`}
                  aria-pressed={theme === 'dark'}
                  onClick={(e) => applyThemeWithTransition('dark', e)}
                >
                  Dark
                </button>
                <button
                  type="button"
                  className={`theme-pill theme-pill--venom ${theme === 'venom' ? 'active' : ''}`}
                  aria-pressed={theme === 'venom'}
                  onClick={(e) => applyThemeWithTransition('venom', e)}
                >
                  Venom
                </button>
              </div>
            </div>

            <WallpaperTransitionsSettings
              settings={unveilSettings}
              onChange={setUnveilSettings}
              expanded={unveilExpanded}
              onToggleExpanded={() => setUnveilExpanded(v => !v)}
              onOpenPreview={() => setUnveilPreviewOpen(true)}
            />

            <div className="panel-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingLeft: '2px' }}>
                <span className="panel-title" style={{ fontSize: '12px' }}>Performance Profile</span>
              </div>
              <select
                className="power-select"
                aria-label="Wallpaper performance profile"
                value={powerProfile}
                onChange={(e) => setPowerProfile(e.target.value)}
              >
                <option value="high_performance">High Performance</option>
                <option value="balanced">Balanced (Smart Pause)</option>
                <option value="power_saver">Power Saver (Battery)</option>
              </select>
            </div>

            <div className="panel-row" onClick={async () => {
              const selected = await open({ directory: true, multiple: false });
              if (selected) {
                setDefaultDownloadPath(selected);
                addToast('Download folder set', 'success');
              }
            }} style={{ cursor: 'pointer' }}>
              <div className="panel-icon-wrap" style={{ width: '32px', height: '32px' }}>
                <LuDownload size={14} />
              </div>
              <div className="panel-text">
                <span className="panel-title">Download Folder</span>
                <span className="panel-desc" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '120px' }}>
                  {defaultDownloadPath || 'Ask every time'}
                </span>
              </div>
              {defaultDownloadPath && (
                <button 
                  onClick={(e) => { e.stopPropagation(); setDefaultDownloadPath(''); }}
                  style={{ background: 'none', border: 'none', color: 'var(--md-sys-color-outline)', cursor: 'pointer', padding: '4px' }}
                  title="Clear default folder"
                >
                  <LuX size={14} />
                </button>
              )}
            </div>

            <div className="panel-row" onClick={() => setRotateExpanded(!rotateExpanded)} style={{ cursor: 'pointer' }}>
              <div className="panel-icon-wrap" style={{ width: '32px', height: '32px' }}><LuRefreshCw size={14} /></div>
              <div className="panel-text">
                <span className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  Auto-rotate {rotateExpanded ? <LuChevronUp size={14} color="var(--md-sys-color-outline)" /> : <LuChevronDown size={14} color="var(--md-sys-color-outline)" />}
                </span>
                <span className="panel-desc">Change automatically</span>
              </div>
                <div className={`premium-toggle ${autoRotate ? 'on' : ''}`} onClick={(e) => { e.stopPropagation(); handleToggleRotate(); }} style={{ transform: 'scale(0.85)', transformOrigin: 'right' }} role="switch" aria-checked={autoRotate} aria-label="Toggle auto-rotate">
                  <div className="premium-toggle__thumb" />
                </div>
            </div>
            <AnimatePresence>
              {rotateExpanded && (
                <motion.div className="panel-expand"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                >
                  <div className="panel-grid">
                    {intervals.map(iv => (
                      <button key={iv.value}
                        className={`panel-chip ${rotateInterval === iv.value ? 'active' : ''}`}
                        onClick={() => setRotateInterval(iv.value)}>
                        {iv.label}
                      </button>
                    ))}
                  </div>
                  <select className="premium-select" value={rotateCategory} onChange={e => setRotateCategory(e.target.value)}>
                    <option value="All">All Collections</option>
                    {categories.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button className="nav__item" onClick={loadDiagnostics} title="Inspect live wallpaper geometry and rendering diagnostics" style={{ marginTop: '4px' }}>
            <LuMonitor size={15} />
            <span>Diagnostics</span>
          </button>

          <button className="nav__item" onClick={handleManualUpdateCheck} title={updatesEnabled ? 'Check for updates' : 'Open a mock update flow for testing'} style={{ marginTop: '4px' }}>
            <LuDownload size={15} />
            <span>Check for updates</span>
            <span className="nav__badge" style={{ fontSize: '10px', opacity: 0.5 }}>v{appVersion}</span>
          </button>
        </div>
      </aside>

      <main className="main">
        <div className="topbar">
          <div className="search">
            <LuSearch size={16} className="search__icon" />
            <input
              type="text"
              placeholder="Search wallpapers..."
              className="search__input"
              value={search}
              onChange={e => setSearch(e.target.value)}
              aria-label="Search wallpapers"
            />
            {search && (
              <button className="search__clear" onClick={() => setSearch('')} aria-label="Clear search">
                <LuX size={14} />
              </button>
            )}
          </div>
          <div className="topbar__right">
            {category.startsWith('Local:') && (
              selectionMode ? (
                <>
                  <button className="topbar__btn" onClick={() => { setSelectionMode(false); setSelectedWallpapers([]); }}>Cancel</button>
                  <button className="topbar__btn topbar__btn--danger" onClick={handleBulkDelete} disabled={selectedWallpapers.length === 0}>
                    <LuTrash size={15} /> Delete ({selectedWallpapers.length})
                  </button>
                </>
              ) : (
                <button className="topbar__btn" onClick={() => setSelectionMode(true)}>
                  <LuMousePointerClick size={15} /> Select
                </button>
              )
            )}
            <div className="topbar__count" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {category !== 'All' && (
                <>
                  <span style={{ fontWeight: 600 }}>{category}</span>
                  <div style={{ width: '4px', height: '4px', borderRadius: '50%', background: 'currentColor', opacity: 0.4 }} />
                </>
              )}
              <span style={{ opacity: 0.75 }}>{filtered.length} wallpaper{filtered.length !== 1 ? 's' : ''}</span>
            </div>
          </div>
        </div>

        <div ref={galleryRef} className="gallery" style={{ position: 'relative' }}>
          {displayedWallpapers.map((w) => (
            <WallpaperCard
              key={w.realPath || w.path}
              wallpaper={w}
              onSetWallpaper={handleSetWallpaper}
              onPreview={handlePreview}
              onDownload={handleDownload}
              setting={settingWallpaper === w.path}
              selectionMode={selectionMode}
              isSelected={selectedWallpapers.includes(w.path)}
              onToggleSelect={toggleSelection}
              onDelete={handleDeleteLocal}
              isFavorite={favorites.includes(w.path)}
              onToggleFavorite={toggleFavorite}
            />
          ))}
          {filtered.length > displayCount && (
            <div key={`${category}-${deferredSearch}`} ref={loaderRef} style={{ width: '100%', height: '40px', gridColumn: '1 / -1', contentVisibility: 'auto' }} />
          )}
        </div>
        <AnimatePresence mode="wait">
          {preview && (
            <Lightbox
              wallpaper={preview}
              onClose={() => setPreview(null)}
              onSetWallpaper={handleSetWallpaper}
              onSetLockScreen={handleSetLockScreen}
              onDownload={handleDownload}
              setting={settingWallpaper === preview?.path}
              settingLock={settingLockScreen === preview?.path}
              onNext={handleNext}
              onPrev={handlePrev}
              hasNext={hasNext}
              hasPrev={hasPrev}
            />
          )}
        </AnimatePresence>
      </main>

      
      
      <ConfirmModal 
        show={confirmState.show}
        title={confirmState.title}
        message={confirmState.message}
        onConfirm={() => {
          setConfirmState(s => ({ ...s, show: false }));
          if (confirmState.resolve) confirmState.resolve(true);
        }}
        onCancel={() => {
          setConfirmState(s => ({ ...s, show: false }));
          if (confirmState.resolve) confirmState.resolve(false);
        }}
      />

      <div className="toasts" aria-live="polite" aria-label="Notifications">
        <AnimatePresence mode="wait">
          {toast && (
            <Toast key={toast.id} message={toast.message} type={toast.type} />
          )}
        </AnimatePresence>
      </div>

      <UpdateModal
        show={updateModal.show}
        state={updateModal.state}
        version={updateModal.version}
        progress={updateModal.progress}
        errorMsg={updateModal.error}
        onClose={closeUpdateModal}
        onInstall={handleInstallUpdate}
      />

      <DiagnosticsModal
        show={diagnosticsModal.show}
        data={diagnosticsModal.data}
        loading={diagnosticsModal.loading}
        onClose={() => setDiagnosticsModal(prev => ({ ...prev, show: false }))}
        onRefresh={loadDiagnostics}
        onReapply={handleReapplyGeometry}
        onCopy={handleCopyDiagnostics}
      />

      <UnveilPreviewModal
        show={unveilPreviewOpen}
        onClose={() => setUnveilPreviewOpen(false)}
        settings={unveilSettings}
        wallpapers={allWallpapers}
      />

      <VenomThemeTransition ref={venomTransitionRef} />
    </div>
  );
}




