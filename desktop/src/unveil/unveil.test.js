import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  DEFAULT_UNVEIL_SETTINGS,
  TRANSITION_STORAGE_KEY,
  canKeepDualVideoDecoders,
  getDurationMs,
  getObjectFit,
  isDirectionalStyle,
  loadUnveilSettings,
  normalizeUnveilSettings,
  resolveEffectiveStyle,
  saveUnveilSettings,
} from './unveilConfig.js';
import {
  computeLiquidClipPolygon,
  computeTransitionFrame,
  easeCinematic,
} from './unveilStyles.js';
import { isVideoUrl, releaseVideoElement } from './unveilReadiness.js';

describe('unveilConfig', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns defaults when localStorage is empty or corrupted', () => {
    expect(loadUnveilSettings()).toEqual(DEFAULT_UNVEIL_SETTINGS);
    localStorage.setItem(TRANSITION_STORAGE_KEY, '{broken json');
    expect(loadUnveilSettings()).toEqual(DEFAULT_UNVEIL_SETTINGS);
  });

  it('persists and restores valid transition settings', () => {
    const custom = {
      enabled: false,
      style: 'eclipse',
      duration: 'cinematic',
      direction: 'btt',
      performanceMode: 'performance',
    };
    saveUnveilSettings(custom);
    expect(loadUnveilSettings()).toEqual(custom);
  });

  it('sanitizes invalid style, duration, direction, and performance mode', () => {
    expect(
      normalizeUnveilSettings({
        enabled: 'yes',
        style: 'unknown',
        duration: 'forever',
        direction: 'diagonal',
        performanceMode: 'turbo',
      }),
    ).toEqual(DEFAULT_UNVEIL_SETTINGS);
  });

  it('resolves durations, directionality, and scaling modes accurately', () => {
    expect(getDurationMs('fast')).toBe(400);
    expect(getDurationMs('normal')).toBe(750);
    expect(getDurationMs('cinematic')).toBe(1100);
    expect(isDirectionalStyle('glide')).toBe(true);
    expect(isDirectionalStyle('liquid')).toBe(true);
    expect(isDirectionalStyle('eclipse')).toBe(true);
    expect(isDirectionalStyle('radial')).toBe(false);
    expect(isDirectionalStyle('fade')).toBe(false);
    expect(getObjectFit('fill')).toBe('cover');
    expect(getObjectFit('center-crop')).toBe('cover');
    expect(getObjectFit('fit')).toBe('contain');
    expect(getObjectFit('stretch')).toBe('fill');
    expect(getObjectFit('center')).toBe('none');
  });

  it('falls back safely when WebGL2 is unavailable or performance mode is strict', () => {
    expect(resolveEffectiveStyle('liquid', 'quality', false)).toBe('glide');
    expect(resolveEffectiveStyle('liquid', 'performance', true)).toBe('glide');
    expect(resolveEffectiveStyle('liquid', 'quality', true)).toBe('liquid');
    expect(canKeepDualVideoDecoders('quality')).toBe(true);
    expect(canKeepDualVideoDecoders('balanced')).toBe(false);
    expect(canKeepDualVideoDecoders('performance')).toBe(false);
  });
});

describe('unveilStyles', () => {
  it('eases smoothly from 0 to 1', () => {
    expect(easeCinematic(0)).toBe(0);
    expect(easeCinematic(0.5)).toBeCloseTo(0.5, 4);
    expect(easeCinematic(1)).toBe(1);
  });

  it('computes Glide clip-paths across all 4 directions', () => {
    const rtlStart = computeTransitionFrame('glide', 'rtl', 0);
    const rtlEnd = computeTransitionFrame('glide', 'rtl', 1);
    expect(rtlStart.revealStyle.clipPath).toBe('inset(0 0 0 100.00%)');
    expect(rtlEnd.revealStyle.clipPath).toBe('inset(0 0 0 0.00%)');

    expect(computeTransitionFrame('glide', 'ltr', 0).revealStyle.clipPath).toBe('inset(0 100.00% 0 0)');
    expect(computeTransitionFrame('glide', 'ttb', 0).revealStyle.clipPath).toBe('inset(0 0 100.00% 0)');
    expect(computeTransitionFrame('glide', 'btt', 0).revealStyle.clipPath).toBe('inset(100.00% 0 0 0)');
  });

  it('computes Radial, Fade, Eclipse, and Liquid styles cleanly', () => {
    expect(computeTransitionFrame('radial', 'rtl', 0).revealStyle.clipPath).toBe('circle(0.00% at 50% 50%)');
    expect(computeTransitionFrame('radial', 'rtl', 1).revealStyle.clipPath).toBe('circle(76.00% at 50% 50%)');
    expect(computeTransitionFrame('fade', 'rtl', 0).revealStyle.opacity).toBe(0);
    expect(computeTransitionFrame('fade', 'rtl', 1).revealStyle.opacity).toBe(1);
    expect(computeTransitionFrame('eclipse', 'rtl', 0.5).edgeStyle.opacity).toBeGreaterThan(0);
    expect(computeLiquidClipPolygon('rtl', 0.5)).toMatch(/^polygon\(/);
    expect(computeLiquidClipPolygon('ltr', 0.5)).toMatch(/^polygon\(/);
  });
});

describe('unveilReadiness helpers', () => {
  it('detects supported video URLs with query strings', () => {
    expect(isVideoUrl('https://cdn.example.com/wall.mp4?token=123')).toBe(true);
    expect(isVideoUrl('asset://localhost/C:/walls/loop.webm')).toBe(true);
    expect(isVideoUrl('C:/walls/clip.mkv')).toBe(true);
    expect(isVideoUrl('C:/walls/photo.jpg')).toBe(false);
    expect(isVideoUrl('C:/walls/anim.gif')).toBe(false);
  });

  it('releases HTMLVideoElement cleanly without throwing', () => {
    const mockVideo = {
      pause: vi.fn(),
      removeAttribute: vi.fn(),
      load: vi.fn(),
    };
    releaseVideoElement(mockVideo);
    expect(mockVideo.pause).toHaveBeenCalledOnce();
    expect(mockVideo.removeAttribute).toHaveBeenCalledWith('src');
    expect(mockVideo.load).toHaveBeenCalledOnce();
  });
});
