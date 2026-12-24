/*
 * Centralized configuration & persistence for CozyPixels' wallpaper transition system.
 * Rename TRANSITION_SYSTEM_NAME here to rebrand the feature across UI and logs.
 */

export const TRANSITION_SYSTEM_NAME = 'Unveil';
export const TRANSITION_STORAGE_KEY = 'cozy_unveil_settings';

export const UNVEIL_STYLES = [
  {
    id: 'glide',
    label: 'Glide',
    description: 'Smooth directional reveal with a subtle edge sheen',
    directional: true,
    usesWebGL: false,
  },
  {
    id: 'radial',
    label: 'Radial',
    description: 'Circular expansion from the center of the screen',
    directional: false,
    usesWebGL: false,
  },
  {
    id: 'liquid',
    label: 'Liquid',
    description: 'Organic flowing wave boundary via lightweight WebGL2',
    directional: true,
    usesWebGL: true,
  },
  {
    id: 'fade',
    label: 'Fade',
    description: 'Clean opacity cross-reveal with minimal overhead',
    directional: false,
    usesWebGL: false,
  },
  {
    id: 'eclipse',
    label: 'Eclipse',
    description: 'Curved sweeping shadow band revealing the new wallpaper',
    directional: true,
    usesWebGL: false,
  },
];

export const UNVEIL_DURATIONS = [
  { id: 'fast', label: 'Fast', ms: 400 },
  { id: 'normal', label: 'Normal', ms: 750 },
  { id: 'cinematic', label: 'Cinematic', ms: 1100 },
];

export const UNVEIL_DIRECTIONS = [
  { id: 'rtl', label: 'Right to left' },
  { id: 'ltr', label: 'Left to right' },
  { id: 'ttb', label: 'Top to bottom' },
  { id: 'btt', label: 'Bottom to top' },
];

export const UNVEIL_PERFORMANCE_MODES = [
  { id: 'auto', label: 'Automatic', description: 'Adapts based on available memory and CPU cores' },
  { id: 'quality', label: 'Quality', description: 'Keeps live old video running during reveal' },
  { id: 'balanced', label: 'Balanced', description: 'Snapshots old video frame to save decoder memory' },
  { id: 'performance', label: 'Performance', description: 'Single decoder + lightweight CSS fallback' },
];

export const SCALING_TO_OBJECT_FIT = {
  fill: 'cover',
  'center-crop': 'cover',
  CENTER_CROP: 'cover',
  fit: 'contain',
  FIT: 'contain',
  stretch: 'fill',
  STRETCH: 'fill',
  center: 'none',
  CENTER: 'none',
};

export const DEFAULT_UNVEIL_SETTINGS = {
  enabled: true,
  style: 'glide',
  duration: 'normal',
  direction: 'rtl',
  performanceMode: 'auto',
};

const VALID_STYLES = new Set(UNVEIL_STYLES.map((s) => s.id));
const VALID_DURATIONS = new Set(UNVEIL_DURATIONS.map((d) => d.id));
const VALID_DIRECTIONS = new Set(UNVEIL_DIRECTIONS.map((d) => d.id));
const VALID_PERF = new Set(UNVEIL_PERFORMANCE_MODES.map((p) => p.id));

export function normalizeUnveilSettings(input) {
  const src = input && typeof input === 'object' ? input : {};
  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_UNVEIL_SETTINGS.enabled,
    style: VALID_STYLES.has(src.style) ? src.style : DEFAULT_UNVEIL_SETTINGS.style,
    duration: VALID_DURATIONS.has(src.duration) ? src.duration : DEFAULT_UNVEIL_SETTINGS.duration,
    direction: VALID_DIRECTIONS.has(src.direction) ? src.direction : DEFAULT_UNVEIL_SETTINGS.direction,
    performanceMode: VALID_PERF.has(src.performanceMode)
      ? src.performanceMode
      : DEFAULT_UNVEIL_SETTINGS.performanceMode,
  };
}

export function loadUnveilSettings() {
  try {
    const raw = localStorage.getItem(TRANSITION_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_UNVEIL_SETTINGS };
    return normalizeUnveilSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_UNVEIL_SETTINGS };
  }
}

export function saveUnveilSettings(settings) {
  const clean = normalizeUnveilSettings(settings);
  try {
    localStorage.setItem(TRANSITION_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota / privacy mode errors gracefully.
  }
  return clean;
}

export function getDurationMs(durationId) {
  const entry = UNVEIL_DURATIONS.find((d) => d.id === durationId);
  return entry ? entry.ms : 750;
}

export function isDirectionalStyle(styleId) {
  const entry = UNVEIL_STYLES.find((s) => s.id === styleId);
  return Boolean(entry?.directional);
}

export function getObjectFit(scalingMode) {
  return SCALING_TO_OBJECT_FIT[scalingMode] || 'cover';
}

export function isReducedMotionPreferred() {
  try {
    return Boolean(
      typeof window !== 'undefined'
      && window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    );
  } catch {
    return false;
  }
}

/**
 * Resolves `performanceMode: 'auto'` strictly from standard browser capability APIs.
 * Never fabricates hardware vendor, GPU temperature, or VRAM information.
 */
export function resolveEffectivePerformanceMode(mode) {
  if (mode === 'quality' || mode === 'balanced' || mode === 'performance') {
    return mode;
  }
  try {
    const mem = typeof navigator !== 'undefined' ? navigator.deviceMemory : undefined;
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined;
    if ((typeof mem === 'number' && mem > 0 && mem <= 4) || (typeof cores === 'number' && cores > 0 && cores <= 4)) {
      return 'balanced';
    }
    return 'quality';
  } catch {
    return 'balanced';
  }
}

export function resolveEffectiveStyle(styleId, performanceMode, webgl2Available = true) {
  const effectivePerf = resolveEffectivePerformanceMode(performanceMode);
  if (styleId === 'liquid') {
    if (!webgl2Available || effectivePerf === 'performance') {
      return 'glide';
    }
  }
  return VALID_STYLES.has(styleId) ? styleId : 'glide';
}

export function canKeepDualVideoDecoders(performanceMode) {
  return resolveEffectivePerformanceMode(performanceMode) === 'quality';
}

export function detectWebGL2Support() {
  try {
    if (typeof document === 'undefined') return false;
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false });
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_lose_context');
    ext?.loseContext();
    return true;
  } catch {
    return false;
  }
}
