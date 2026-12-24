import { useEffect, useState } from 'react';

function read(key, fallback) {
  const raw = localStorage.getItem(key);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw) ?? fallback;
  } catch {
    // Earlier versions stored some settings as bare strings.
    return raw;
  }
}

/** useState that survives restarts. */
export function useStoredState(key, fallback) {
  const [value, setValue] = useState(() => read(key, fallback));
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.error(`Could not save ${key}:`, err);
    }
  }, [key, value]);
  return [value, setValue];
}
