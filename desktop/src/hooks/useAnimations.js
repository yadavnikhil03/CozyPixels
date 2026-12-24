import { useLayoutEffect } from 'react';
import { useStoredState } from './useStoredState.js';

/** Follows the system's reduced-motion setting until the person chooses for this app. */
export function useAnimations() {
  const [choice, setChoice] = useStoredState('cozy_animations', null);
  const enabled = choice ?? !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  useLayoutEffect(() => {
    document.documentElement.dataset.motion = enabled ? 'on' : 'off';
  }, [enabled]);
  return [enabled, setChoice];
}
