import { useEffect, useLayoutEffect } from 'react';
import { useStoredState } from './useStoredState.js';

/** On unless switched off in Settings, whatever the system's own animation setting is. */
export function useAnimations() {
  const [enabled, setEnabled] = useStoredState('cozy_animations', true);
  useLayoutEffect(() => {
    document.documentElement.dataset.motion = enabled ? 'on' : 'off';
  }, [enabled]);
  // Background effects rest while you work in another window.
  useEffect(() => {
    const update = () => {
      document.documentElement.dataset.idle = !document.hasFocus();
    };
    window.addEventListener('focus', update);
    window.addEventListener('blur', update);
    return () => {
      window.removeEventListener('focus', update);
      window.removeEventListener('blur', update);
    };
  }, []);
  return [enabled, setEnabled];
}
