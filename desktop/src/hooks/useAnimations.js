import { useLayoutEffect } from 'react';
import { useStoredState } from './useStoredState.js';

/** On unless switched off in Settings, whatever the system's own animation setting is. */
export function useAnimations() {
  const [enabled, setEnabled] = useStoredState('cozy_animations', true);
  useLayoutEffect(() => {
    document.documentElement.dataset.motion = enabled ? 'on' : 'off';
  }, [enabled]);
  return [enabled, setEnabled];
}
