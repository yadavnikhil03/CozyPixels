import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { easeCinematic } from './unveilStyles.js';

/*
 * Lightweight single-pass analytical WebGL2 wave meniscus overlay for Unveil's
 * Liquid transition style. Renders ONLY the translucent optical edge ribbon
 * along the wave front (zero video-to-texture copies, zero ray-marching loops).
 * Hidden at rest (0% idle GPU/CPU).
 */

const VERT = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uProgress;
uniform float uDir; // 0=rtl, 1=ltr, 2=ttb, 3=btt
uniform float uFade;
out vec4 outC;

const float PI = 3.14159265;

void main() {
  if (uFade <= 0.005) discard;
  vec2 uv = gl_FragCoord.xy / max(uRes, vec2(1.0));
  // Match CSS top-down coords
  uv.y = 1.0 - uv.y;

  float axis;
  float crossCoord;
  float front;
  if (uDir > 0.5 && uDir < 1.5) {
    // ltr
    axis = uv.x;
    crossCoord = uv.y;
    front = uProgress;
  } else if (uDir >= 1.5 && uDir < 2.5) {
    // ttb
    axis = uv.y;
    crossCoord = uv.x;
    front = uProgress;
  } else if (uDir >= 2.5) {
    // btt
    axis = uv.y;
    crossCoord = uv.x;
    front = 1.0 - uProgress;
  } else {
    // rtl
    axis = uv.x;
    crossCoord = uv.y;
    front = 1.0 - uProgress;
  }

  float amp = sin(uFade * PI) * 0.052;
  float phase = uProgress * PI * 3.0;
  float wave = sin(crossCoord * PI * 2.2 + phase) * amp
             + cos(crossCoord * PI * 4.7 - phase * 1.3) * (amp * 0.42);

  float edge = (uDir > 0.5 && uDir < 2.5) ? (front + wave) : (front - wave);
  float dist = abs(axis - edge);
  float aa = max(0.002, fwidth(dist) * 1.25);

  float crest = smoothstep(0.012 + aa, 0.0, dist);
  float halo = smoothstep(0.055, 0.0, dist) * 0.28;
  float alpha = max(crest * 0.72, halo) * sin(uFade * PI);
  if (alpha <= 0.004) discard;

  vec3 col = mix(vec3(0.55, 0.72, 1.0), vec3(1.0, 1.0, 1.0), crest);
  outC = vec4(col, clamp(alpha, 0.0, 1.0));
}`;

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function createGL(canvas, onContextLost) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;

  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }

  const vao = gl.createVertexArray();
  const handleLost = (e) => {
    e.preventDefault();
    onContextLost?.();
  };
  canvas.addEventListener('webglcontextlost', handleLost, false);

  return {
    gl,
    prog,
    vao,
    handleLost,
    uRes: gl.getUniformLocation(prog, 'uRes'),
    uProgress: gl.getUniformLocation(prog, 'uProgress'),
    uDir: gl.getUniformLocation(prog, 'uDir'),
    uFade: gl.getUniformLocation(prog, 'uFade'),
  };
}

function dirIndex(dir) {
  if (dir === 'ltr') return 1;
  if (dir === 'ttb') return 2;
  if (dir === 'btt') return 3;
  return 0;
}

export const UnveilLiquidCanvas = React.memo(
  forwardRef(function UnveilLiquidCanvas({ onContextLost }, ref) {
    const canvasRef = useRef(null);
    const glRef = useRef(null);
    const lostCbRef = useRef(onContextLost);
    lostCbRef.current = onContextLost;

    const ensureGL = () => {
      if (glRef.current) return glRef.current;
      if (!canvasRef.current) return null;
      glRef.current = createGL(canvasRef.current, () => {
        lostCbRef.current?.();
      });
      return glRef.current;
    };

    useImperativeHandle(ref, () => ({
      begin(direction) {
        const canvas = canvasRef.current;
        if (!canvas) return false;
        const gls = ensureGL();
        if (!gls) return false;

        const rect = canvas.getBoundingClientRect();
        const cw = Math.max(1, Math.round((rect.width || window.innerWidth || 1280) * 0.5));
        const ch = Math.max(1, Math.round((rect.height || window.innerHeight || 720) * 0.5));
        if (canvas.width !== cw || canvas.height !== ch) {
          canvas.width = cw;
          canvas.height = ch;
        }

        const { gl } = gls;
        gl.viewport(0, 0, cw, ch);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(gls.prog);
        gl.bindVertexArray(gls.vao);
        gl.uniform2f(gls.uRes, cw, ch);
        gl.uniform1f(gls.uDir, dirIndex(direction));
        canvas.classList.add('is-active');
        return true;
      },
      render(rawProgress) {
        const gls = glRef.current;
        if (!gls) return;
        const eased = easeCinematic(rawProgress);
        const { gl } = gls;
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform1f(gls.uProgress, eased);
        gl.uniform1f(gls.uFade, Math.max(0, Math.min(1, rawProgress)));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      end() {
        const canvas = canvasRef.current;
        if (canvas) canvas.classList.remove('is-active');
        const gls = glRef.current;
        if (gls?.gl) {
          gls.gl.clear(gls.gl.COLOR_BUFFER_BIT);
        }
      },
    }));

    useEffect(() => () => {
      const canvas = canvasRef.current;
      const gls = glRef.current;
      if (canvas && gls?.handleLost) {
        canvas.removeEventListener('webglcontextlost', gls.handleLost);
      }
      if (gls?.gl) {
        if (gls.vao) gls.gl.deleteVertexArray(gls.vao);
        if (gls.prog) gls.gl.deleteProgram(gls.prog);
      }
      glRef.current = null;
    }, []);

    return <canvas ref={canvasRef} className="unveil-liquid-canvas" aria-hidden="true" />;
  }),
);
