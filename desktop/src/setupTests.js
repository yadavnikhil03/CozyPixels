import '@testing-library/jest-dom/vitest';

window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
// There is no layout either, so every card counts as visible.
window.IntersectionObserver = class {
  constructor(callback) {
    this.callback = callback;
  }
  observe(target) {
    if (target.matches('.card')) this.callback([{ target, isIntersecting: true }]);
  }
  unobserve() {}
  disconnect() {}
};
window.HTMLElement.prototype.scrollTo = () => {};
// jsdom has no layout, so offsetParent is always null.
Object.defineProperty(window.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
// jsdom cannot draw; scenes keep their timing without it.
window.HTMLCanvasElement.prototype.getContext = () => null;
