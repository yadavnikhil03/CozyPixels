import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';



const DURATION_MS = 720;
const SWAP_AT = 0.36;
const SCALE = 0.65;
const PER_CORNER = 6; // 6 intertwined strands x 4 corners = 24 braided tendrils!

const VERT = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
precision highp int;
#define PER_CORNER ${PER_CORNER}

uniform vec2 uRes;
uniform float uHead;
uniform float uTail;
uniform float uFade;
uniform float uTime;
uniform float uSeed;
uniform vec3 uTint;

out vec4 outC;

const float PI = 3.14159265;

float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

float hash1(float n) {
  return fract(sin(n * 127.1 + 311.7) * 43758.5453123);
}

float hash2(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Evaluates one corner's braided tendril bundle surging toward the center/opposite side.
void evalCornerStream(
  vec2 p,
  vec2 origin,
  vec2 target,
  float cornerId,
  inout float dBest,
  inout float bestW,
  inout float bestGradX,
  inout float bestShade,
  inout vec2 bestPerp,
  inout float streakSum
) {
  vec2 axis = target - origin;
  float axisLen = max(length(axis), 1.0);
  vec2 dir = axis / axisLen;
  vec2 perp = vec2(-dir.y, dir.x);

  vec2 rel = p - origin;
  float s = dot(rel, dir) / axisLen;
  float n = dot(rel, perp);

  // Fast reject outside active traveling envelope for this corner stream
  if (s < uTail - 0.14 || s > uHead + 0.14) return;
  float envW = mix(58.0, min(uRes.x, uRes.y) * 0.42, smoothstep(0.0, 0.90, s)) + 76.0;
  if (abs(n) > envW) return;

  float braidEnv = mix(0.24, 1.0, smoothstep(0.02, 0.85, s));
  float fanBurst = smoothstep(0.45, 1.05, s);
  float cornerSeed = cornerId * 17.3 + uSeed;

  for (int i = 0; i < PER_CORNER; i++) {
    float fi = float(i);
    float r1 = hash1(fi * 3.1 + cornerSeed);
    float r2 = hash1(fi * 5.7 + cornerSeed);
    float r3 = hash1(fi * 8.3 + cornerSeed);
    float r4 = hash1(fi * 11.9 + cornerSeed);

    float phase = r3 * PI * 2.0;
    float stagger = (r1 - 0.5) * 0.09;
    float sHead = uHead + stagger;
    float sTail = uTail + stagger * 0.75;
    if (s < sTail - 0.05 || s > sHead + 0.05) continue;

    float frac = fi / float(PER_CORNER - 1) - 0.5;
    float isHero = i < 2 ? 1.0 : 0.0;
    float isFine = i >= 4 ? 1.0 : 0.0;

    float amp = mix(18.0, 32.0, r2) + isFine * 14.0 + r1 * (min(uRes.x, uRes.y) * 0.065);
    float freq = (isFine > 0.5 ? 11.0 : 6.0) + r2 * 4.5;
    float off = frac * (min(uRes.x, uRes.y) * 0.28) + (r4 - 0.5) * 24.0;
    float thick = isHero > 0.5
      ? (10.5 + r1 * 8.5)
      : (isFine > 0.5 ? (1.9 + r2 * 2.1) : (5.0 + r4 * 4.8));
    float spread = 0.25 + r3 * 0.85;

    float sc = clamp(s, 0.0, 1.3);
    float baseLat = off * braidEnv * (1.0 + spread * fanBurst * 0.85);
    float w1 = sin(sc * freq - uTime * 3.9 + phase) * amp * braidEnv;
    float w2 = cos(sc * freq * 1.85 + uTime * 2.4 + phase * 1.7) * (amp * 0.32) * (0.35 + 0.65 * sc);
    float center = baseLat + w1 + w2;

    float headTaper = smoothstep(sHead + 0.02, sHead - 0.14, s);
    float tailTaper = smoothstep(sTail - 0.04, sTail + 0.15, s);
    float ripple = 0.78 + 0.26 * sin(s * 15.0 + phase * 2.1 - uTime * 4.8);
    float radius = max(0.55, thick * headTaper * tailTaper * ripple);

    float latDiff = n - center;
    float dStrand = abs(latDiff) - radius;

    if (dStrand < dBest) {
      bestW = radius;
      bestGradX = latDiff;
      bestPerp = perp;
      bestShade = 0.55 + 0.45 * cos(sc * freq + phase - uTime * 2.5);
    }

    float k = mix(8.0, 19.0, clamp(thick / 22.0, 0.0, 1.0));
    dBest = smin(dBest, dStrand, k);
  }

  float stVal = smoothstep(envW * 0.90, envW * 0.14, abs(n))
    * smoothstep(uTail - 0.05, uTail + 0.14, s)
    * smoothstep(uHead + 0.05, uHead - 0.14, s)
    * 0.24;
  streakSum = max(streakSum, stVal);
}

void main() {
  if (uFade <= 0.004) discard;
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);

  float d = 1e5;
  float bestW = 1.0;
  float bestGradX = 0.0;
  float bestShade = 0.7;
  vec2 bestPerp = vec2(0.0, 1.0);
  float streak = 0.0;

  // All 4 sides/corners converging inward simultaneously!
  vec2 cBL = vec2(-uRes.x * 0.03, uRes.y * 1.03);
  vec2 cBR = vec2(uRes.x * 1.03, uRes.y * 1.03);
  vec2 cTL = vec2(-uRes.x * 0.03, -uRes.y * 0.03);
  vec2 cTR = vec2(uRes.x * 1.03, -uRes.y * 0.03);
  vec2 center = uRes * 0.5;

  // Each bundle shoots past the center toward the opposite side for full dramatic weave
  evalCornerStream(p, cBL, mix(center, cTR, 0.65), 1.0, d, bestW, bestGradX, bestShade, bestPerp, streak);
  evalCornerStream(p, cBR, mix(center, cTL, 0.65), 2.0, d, bestW, bestGradX, bestShade, bestPerp, streak);
  evalCornerStream(p, cTL, mix(center, cBR, 0.65), 3.0, d, bestW, bestGradX, bestShade, bestPerp, streak);
  evalCornerStream(p, cTR, mix(center, cBL, 0.65), 4.0, d, bestW, bestGradX, bestShade, bestPerp, streak);

  // Subtle scattered glossy black symbiote droplets near active tendrils
  vec2 cell = floor(p / 36.0);
  vec2 local = fract(p / 36.0) - 0.5;
  float h1 = hash2(cell + uSeed);
  if (h1 > 0.77 && streak > 0.04) {
    vec2 jitter = (vec2(hash2(cell + 7.1), hash2(cell + 13.7)) - 0.5) * 0.52;
    float dropR = (0.04 + (h1 - 0.77) * 0.25) * min(1.0, streak * 3.5);
    float dDrop = (length(local - jitter) - dropR) * 36.0;
    d = min(d, dDrop);
  }

  float aa = max(1.0, fwidth(d) * 1.15);
  float cov = smoothstep(aa, -aa, d);
  float shadow = smoothstep(22.0, 0.0, max(d, 0.0)) * 0.30;

  float totalAlpha = max(max(cov, shadow), streak) * uFade;
  if (totalAlpha <= 0.004) discard;

  float nNorm = clamp(bestGradX / max(bestW, 1.0), -0.98, 0.98);
  vec3 N = normalize(vec3(bestPerp * nNorm, sqrt(max(0.02, 1.0 - nNorm * nNorm))));
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 keyDir = normalize(vec3(-0.42, -0.58, 0.70));
  vec3 rimDir = normalize(vec3(0.62, 0.42, 0.66));
  vec3 Hkey = normalize(keyDir + V);
  vec3 Hrim = normalize(rimDir + V);

  float fresnel = pow(1.0 - N.z, 3.2);
  float specKey = pow(max(dot(N, Hkey), 0.0), 46.0) * 1.45;
  float specRim = pow(max(dot(N, Hrim), 0.0), 26.0) * 0.68;

  vec3 strandCol = vec3(0.008, 0.009, 0.014) * bestShade
    + vec3(0.92, 0.96, 1.0) * specKey * 0.78
    + uTint * (specRim * 0.50 + fresnel * 0.38) * bestShade;

  vec3 streakCol = vec3(0.007, 0.008, 0.012);
  vec3 outCol = mix(streakCol, strandCol, cov / max(max(cov, streak), 1e-4));
  outCol *= mix(0.35, 1.0, max(cov, streak * 0.6));

  outC = vec4(clamp(outCol, 0.0, 1.0), clamp(totalAlpha, 0.0, 1.0));
}`;

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.error('VenomThemeTransition shader error:', gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function initGL(canvas) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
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
    console.error('VenomThemeTransition link error:', gl.getProgramInfoLog(prog));
    gl.deleteProgram(prog);
    return null;
  }

  const vao = gl.createVertexArray();
  return {
    gl,
    prog,
    vao,
    uRes: gl.getUniformLocation(prog, 'uRes'),
    uHead: gl.getUniformLocation(prog, 'uHead'),
    uTail: gl.getUniformLocation(prog, 'uTail'),
    uFade: gl.getUniformLocation(prog, 'uFade'),
    uTime: gl.getUniformLocation(prog, 'uTime'),
    uSeed: gl.getUniformLocation(prog, 'uSeed'),
    uTint: gl.getUniformLocation(prog, 'uTint'),
  };
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInQuad(t) {
  return t * t;
}

const TINTS = {
  light: [0.80, 0.86, 1.0],
  dark: [0.64, 0.74, 1.0],
  venom: [0.90, 0.95, 1.0],
};

export const VenomThemeTransition = React.memo(
  forwardRef(function VenomThemeTransition(_props, ref) {
    const canvasRef = useRef(null);
    const glRef = useRef(null);
    const stateRef = useRef({
      rafId: null,
      active: false,
      startTime: 0,
      swapped: false,
      seed: 1,
      tint: TINTS.venom,
      onSwap: null,
      onDone: null,
    });

    const stop = () => {
      const st = stateRef.current;
      if (st.rafId !== null) {
        cancelAnimationFrame(st.rafId);
        st.rafId = null;
      }
      st.active = false;
      const canvas = canvasRef.current;
      if (canvas) canvas.classList.remove('is-active');
      document.documentElement.classList.remove('theme-switching');
    };

    const draw = (now) => {
      const st = stateRef.current;
      const gls = glRef.current;
      const canvas = canvasRef.current;
      if (!st.active || !gls || !canvas) return;

      const prog = Math.min(1, Math.max(0, (now - st.startTime) / DURATION_MS));
      if (!st.swapped && prog >= SWAP_AT) {
        st.swapped = true;
        st.onSwap?.();
      }

      const head = 1.24 * easeOutCubic(Math.min(1, prog / 0.62));
      const tail = prog < 0.24 ? -0.05 : 1.18 * easeInQuad((prog - 0.24) / 0.76);
      const fade = prog < 0.64 ? 1.0 : Math.max(0, 1.0 - Math.pow((prog - 0.64) / 0.36, 1.15));

      const { gl } = gls;
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(gls.uHead, head);
      gl.uniform1f(gls.uTail, tail);
      gl.uniform1f(gls.uFade, fade);
      gl.uniform1f(gls.uTime, prog * 2.6);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      if (prog < 1) {
        st.rafId = requestAnimationFrame(draw);
      } else {
        const done = st.onDone;
        stop();
        done?.();
      }
    };

    useImperativeHandle(ref, () => ({
      trigger(targetTheme, _origin, onSwap, onDone) {
        const canvas = canvasRef.current;
        const st = stateRef.current;
        if (st.rafId !== null) {
          cancelAnimationFrame(st.rafId);
          st.rafId = null;
        }
        if (!canvas) {
          onSwap?.();
          onDone?.();
          return;
        }
        if (!glRef.current) glRef.current = initGL(canvas);
        if (!glRef.current) {
          onSwap?.();
          onDone?.();
          return;
        }

        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 820;
        const cw = Math.max(1, Math.round(vw * SCALE));
        const ch = Math.max(1, Math.round(vh * SCALE));
        if (canvas.width !== cw || canvas.height !== ch) {
          canvas.width = cw;
          canvas.height = ch;
        }

        st.seed = (st.seed + 3.17) % 100;
        st.active = true;
        st.swapped = false;
        st.startTime = performance.now();
        st.tint = TINTS[targetTheme] || TINTS.venom;
        st.onSwap = onSwap || null;
        st.onDone = onDone || null;

        const gls = glRef.current;
        const { gl } = gls;
        gl.viewport(0, 0, cw, ch);
        gl.clearColor(0, 0, 0, 0);
        gl.useProgram(gls.prog);
        gl.bindVertexArray(gls.vao);
        gl.uniform2f(gls.uRes, cw, ch);
        gl.uniform1f(gls.uSeed, st.seed);
        gl.uniform3f(gls.uTint, st.tint[0], st.tint[1], st.tint[2]);

        document.documentElement.classList.add('theme-switching');
        canvas.classList.add('is-active');
        canvas.dataset.targetTheme = targetTheme;
        st.rafId = requestAnimationFrame(draw);
      },
      cancel() {
        stop();
      },
    }));

    useEffect(() => {
      let idleId = null;
      let warmTimer = null;
      const warm = () => {
        if (!glRef.current && canvasRef.current) {
          glRef.current = initGL(canvasRef.current);
        }
      };
      if (typeof window.requestIdleCallback === 'function') {
        idleId = window.requestIdleCallback(warm, { timeout: 2200 });
      } else {
        warmTimer = setTimeout(warm, 1800);
      }

      return () => {
        if (idleId !== null && typeof window.cancelIdleCallback === 'function') {
          window.cancelIdleCallback(idleId);
        }
        if (warmTimer !== null) clearTimeout(warmTimer);
        stop();
        const gls = glRef.current;
        if (gls?.gl) {
          if (gls.vao) gls.gl.deleteVertexArray(gls.vao);
          if (gls.prog) gls.gl.deleteProgram(gls.prog);
        }
        glRef.current = null;
      };
    }, []);

    return <canvas ref={canvasRef} className="venom-transition-canvas" aria-hidden="true" />;
  }),
);
