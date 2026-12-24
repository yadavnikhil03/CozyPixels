import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import React from 'react';
import { VenomThemeTransition } from './VenomThemeTransition.jsx';

function mockWebGL2() {
  return {
    VERTEX_SHADER: 0x8b31,
    FRAGMENT_SHADER: 0x8b30,
    COMPILE_STATUS: 0x8b81,
    LINK_STATUS: 0x8b82,
    COLOR_BUFFER_BIT: 0x4000,
    TRIANGLES: 0x0004,
    createShader: vi.fn(() => ({})),
    shaderSource: vi.fn(),
    compileShader: vi.fn(),
    getShaderParameter: vi.fn(() => true),
    getShaderInfoLog: vi.fn(() => ''),
    deleteShader: vi.fn(),
    createProgram: vi.fn(() => ({})),
    attachShader: vi.fn(),
    linkProgram: vi.fn(),
    getProgramParameter: vi.fn(() => true),
    getProgramInfoLog: vi.fn(() => ''),
    deleteProgram: vi.fn(),
    createVertexArray: vi.fn(() => ({})),
    bindVertexArray: vi.fn(),
    deleteVertexArray: vi.fn(),
    getUniformLocation: vi.fn(() => ({})),
    viewport: vi.fn(),
    clearColor: vi.fn(),
    clear: vi.fn(),
    useProgram: vi.fn(),
    uniform1f: vi.fn(),
    uniform1i: vi.fn(),
    uniform1fv: vi.fn(),
    uniform2f: vi.fn(),
    uniform3f: vi.fn(),
    drawArrays: vi.fn(),
  };
}

let origGetCtx;
let rafQueue = [];

beforeEach(() => {
  rafQueue = [];
  origGetCtx = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = vi.fn((k) => (k === 'webgl2' ? mockWebGL2() : null));
  vi.stubGlobal('requestAnimationFrame', (cb) => {
    rafQueue.push(cb);
    return rafQueue.length;
  });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
});

afterEach(() => {
  cleanup();
  HTMLCanvasElement.prototype.getContext = origGetCtx;
  vi.unstubAllGlobals();
  document.documentElement.classList.remove('theme-switching');
});

describe('VenomThemeTransition', () => {
  it('stays hidden and idle until triggered', () => {
    const ref = React.createRef();
    const { container } = render(<VenomThemeTransition ref={ref} />);
    const canvas = container.querySelector('canvas.venom-transition-canvas');
    expect(canvas).not.toHaveClass('is-active');
    expect(rafQueue.length).toBe(0);
  });

  it('sweeps 3D tendrils, swaps theme at midpoint, and tears down cleanly', () => {
    const ref = React.createRef();
    const { container } = render(<VenomThemeTransition ref={ref} />);
    const canvas = container.querySelector('canvas.venom-transition-canvas');
    const onSwap = vi.fn();
    const onDone = vi.fn();

    vi.spyOn(performance, 'now').mockReturnValue(1000);
    ref.current.trigger('venom', { x: 80, y: 600 }, onSwap, onDone);
    expect(canvas).toHaveClass('is-active');
    expect(document.documentElement.classList.contains('theme-switching')).toBe(true);

    rafQueue.shift()(1180);
    expect(onSwap).not.toHaveBeenCalled();

    rafQueue.shift()(1290);
    expect(onSwap).toHaveBeenCalledTimes(1);

    rafQueue.shift()(1760);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(canvas).not.toHaveClass('is-active');
    expect(document.documentElement.classList.contains('theme-switching')).toBe(false);
  });

  it('cancels prior sweep cleanly on rapid theme switching', () => {
    const ref = React.createRef();
    render(<VenomThemeTransition ref={ref} />);
    const firstSwap = vi.fn();
    const secondSwap = vi.fn();

    vi.spyOn(performance, 'now').mockReturnValue(2000);
    ref.current.trigger('venom', { x: 10, y: 10 }, firstSwap);
    ref.current.trigger('light', { x: 50, y: 50 }, secondSwap);
    expect(global.cancelAnimationFrame).toHaveBeenCalled();

    rafQueue.pop()(2420);
    expect(firstSwap).not.toHaveBeenCalled();
    expect(secondSwap).toHaveBeenCalledTimes(1);
  });
});
