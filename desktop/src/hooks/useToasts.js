import { useCallback, useEffect, useRef, useState } from 'react';

const VISIBLE_MS = 3500;

/** Shows the latest message; a new one replaces the old so feedback is never stale. */
export function useToasts() {
  const [toast, setToast] = useState(null);
  const nextId = useRef(0);

  const notify = useCallback((message, type = 'success') => {
    nextId.current += 1;
    setToast({ id: nextId.current, message, type });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), toast.type === 'error' ? VISIBLE_MS * 2 : VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  return [toast, notify];
}
