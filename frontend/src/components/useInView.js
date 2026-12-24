import { useEffect, useRef, useState } from 'react';

/** Whether any part is near the screen. Scenes only run while they can be seen. */
export function useInView(margin = '0px') {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: margin });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [margin]);
  return [ref, inView];
}

export const wantsStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
