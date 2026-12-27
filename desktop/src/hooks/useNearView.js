import { useEffect, useState } from 'react';

const observers = new WeakMap(); // scrolling element -> its observer
const callbacks = new WeakMap(); // observed element -> what to tell

function observerFor(root) {
  if (!observers.has(root)) {
    observers.set(
      root,
      new IntersectionObserver(
        (entries) => entries.forEach((entry) => callbacks.get(entry.target)?.(entry.isIntersecting)),
        { root: root === document ? null : root, rootMargin: '500px' },
      ),
    );
  }
  return observers.get(root);
}

/** Whether the element is on screen or about to be. The margin only works on the element that scrolls. */
export function useNearView(ref) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const node = ref.current;
    const observer = observerFor(node.closest('.scroller') ?? document);
    callbacks.set(node, setNear);
    observer.observe(node);
    return () => {
      callbacks.delete(node);
      observer.unobserve(node);
    };
  }, [ref]);
  return near;
}
