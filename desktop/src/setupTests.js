import '@testing-library/jest-dom/vitest';

window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
window.IntersectionObserver = class {
  observe() {}
  disconnect() {}
};
window.HTMLElement.prototype.scrollTo = () => {};
// jsdom has no layout, so offsetParent is always null.
Object.defineProperty(window.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
// jsdom cannot draw; scenes keep their timing without it.
window.HTMLCanvasElement.prototype.getContext = () => null;
