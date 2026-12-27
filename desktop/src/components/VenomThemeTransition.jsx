import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

/*
 * VenomThemeTransition — Unified Procedural WebGL2 Symbiote Tendril & Face Engine.
 *
 * Preserves the existing 4-corner braided tendril/web streams AND the existing
 * centered eye SVG (`venom-eyes-flash` in App.jsx) without replacing or duplicating it.
 *
 * Coordinate alignment:
 * - Face-local space `f` maps 1:1 onto the preserved eye SVG's viewBox (1000x600,
 *   centered on screen at width `min(64vw, 620px)`).
 * - Left eye sits at  (-350, -90) -> (-52, +70)
 * - Right eye sits at (+350, -90) -> (+52, +70)
 * - Every cranial arch, brow cord, eye socket, cheekbone, snarling jaw, gumline,
 *   muscle strand, and sharp irregular fang is procedurally grown and merged via
 *   smooth-min (`smin`) SDFs into one living glossy obsidian-black creature face.
 *
 * Material:
 * - Glossy wet obsidian-black symbiote with graphite fresnel & dual clearcoat specular.
 * - Restrained dark blood-red inner mouth cavity, gums, and jaw-bridging strands.
 * - Sharp asymmetric wet ivory fangs along curved upper and lower dental arches.
 *
 * Performance:
 * - Single-pass analytical WebGL2 (ZERO ray-march loops, ZERO external libraries).
 * - Pre-compiled on idle; gracefully falls back to instant swap if WebGL2 is unavailable.
 */

const DURATION_MS = 1650;
const SWAP_AT = 0.48;
const SCALE = 0.72;
const PER_CORNER = 6;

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
uniform float uFaceScale;
uniform float uProg;
uniform float uHead;
uniform float uTail;
uniform float uFade;
uniform float uTime;
uniform float uSeed;
uniform vec3 uTint;

out vec4 outC;

const float PI = 3.14159265;

float clamp01(float v) { return clamp(v, 0.0, 1.0); }

float easeOutCubic(float t) {
  float c = clamp01(t);
  return 1.0 - pow(max(0.0001, 1.0 - c), 3.0);
}

float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / max(k, 1e-4);
  return min(a, b) - h * h * k * 0.25;
}

float smax(float a, float b, float k) {
  return -smin(-a, -b, k);
}

float hash1(float n) {
  return fract(sin(n * 127.1 + 311.7) * 43758.5453123);
}

float hash2(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash2(i);
  float b = hash2(i + vec2(1.0, 0.0));
  float c = hash2(i + vec2(0.0, 1.0));
  float d = hash2(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float sdSegment(vec2 p, vec2 a, vec2 b, out float tOut) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0.0, 1.0);
  tOut = h;
  return length(pa - ba * h);
}

// Fast approximate quadratic Bezier SDF (6 piecewise segments — crisp & very cheap).
float sdTendril(
  vec2 p,
  vec2 a,
  vec2 b,
  vec2 c,
  float rStart,
  float rMid,
  float rEnd,
  float growth,
  float seed,
  out float ridgeOut
) {
  float dMin = 1e5;
  ridgeOut = 0.0;
  if (growth <= 0.01) return dMin;

  float tMax = clamp01(growth);
  vec2 prev = a;
  const int SEGS = 6;
  for (int i = 1; i <= SEGS; i++) {
    float t1 = (float(i) / float(SEGS)) * tMax;
    float it = 1.0 - t1;
    vec2 cur = it * it * a + 2.0 * it * t1 * b + t1 * t1 * c;
    // Living subtle organic writhe along the curve
    vec2 dir = normalize(c - a + vec2(1e-4));
    vec2 nrm = vec2(-dir.y, dir.x);
    float wig = sin(t1 * 10.5 - uTime * 3.8 + seed) * 9.0 * sin(t1 * PI);
    cur += nrm * wig;

    float segT = 0.0;
    float dSeg = sdSegment(p, prev, cur, segT);
    float u = mix((float(i - 1) / float(SEGS)) * tMax, t1, segT);
    float rad = u < 0.5
      ? mix(rStart, rMid, u * 2.0)
      : mix(rMid, rEnd, (u - 0.5) * 2.0);
    // Taper growing tip cleanly so strands feel like shooting tendrils
    rad *= smoothstep(tMax + 0.02, max(0.0, tMax - 0.14), u) * 0.85 + 0.15;
    rad *= (0.86 + 0.14 * sin(u * 16.0 - uTime * 4.5 + seed * 1.7));

    float dLocal = dSeg - rad;
    if (dLocal < dMin) {
      dMin = dLocal;
      ridgeOut = clamp01(1.0 - (dSeg / max(rad, 1.0)));
    }
    prev = cur;
  }
  return dMin;
}

// Sharp curved fang SDF pointing along dir from base origin.
float sdFang(vec2 p, vec2 origin, vec2 dir, float len, float baseW, float curve, out float shadeT) {
  vec2 d = normalize(dir);
  vec2 n = vec2(-d.y, d.x);
  vec2 rel = p - origin;
  float h = dot(rel, d);
  float t = clamp(h / max(len, 1.0), 0.0, 1.0);
  float side = dot(rel, n) - curve * t * t * len;
  float w = baseW * pow(max(0.0001, 1.0 - t), 1.35);
  shadeT = t;
  if (h < -baseW * 0.5 || h > len + baseW * 0.4) return 1e5;
  return max(abs(side) - w, max(-h - baseW * 0.25, h - len));
}

// Preserved 4-corner braided tendril/web streams entering from all screen corners.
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

  if (s < uTail - 0.14 || s > uHead + 0.14) return;
  float envW = mix(58.0, min(uRes.x, uRes.y) * 0.44, smoothstep(0.0, 0.90, s)) + 84.0;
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
      ? (11.5 + r1 * 8.5)
      : (isFine > 0.5 ? (2.0 + r2 * 2.1) : (5.2 + r4 * 4.8));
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
    * 0.22;
  streakSum = max(streakSum, stVal);
}

// Evaluates the organic eye socket cutouts aligned 1:1 with the preserved eye SVG:
// Left eye path:  M150,210 C255,212 375,260 448,370 C362,380 248,342 185,274 Z
// Relative to (500,300): (-350,-90) -> (-52,+70)
float evalEyeSocketSDF(vec2 f) {
  vec2 q = vec2(abs(f.x), f.y);
  // Swept almond curve approximating the exact preserved lens silhouette
  vec2 a = vec2(52.0, 72.0);
  vec2 b = vec2(354.0, -90.0);
  vec2 ba = b - a;
  float lenBA = length(ba);
  vec2 u = ba / lenBA;
  // Flip perpendicular so +y points UP (toward the brow) in screen coordinates (Y-down).
  vec2 v = vec2(u.y, -u.x);
  vec2 rel = q - a;
  float x = dot(rel, u);
  float y = dot(rel, v);
  float t = clamp(x / lenBA, 0.0, 1.0);
  // Upper brow curve arches up (+y); lower curve sweeps downward (-y)
  float upper = sin(pow(max(t, 0.0001), 0.85) * PI) * 58.0;
  float lower = -sin(pow(max(t, 0.0001), 1.15) * PI) * 44.0;
  float dy = y > 0.0 ? (y - upper) : (lower - y);
  float dx = max(-x, x - lenBA);
  return max(dx, dy);
}

void main() {
  if (uFade <= 0.004) discard;
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);

  float dCorner = 1e5;
  float bestW = 1.0;
  float bestGradX = 0.0;
  float bestShade = 0.72;
  vec2 bestPerp = vec2(0.0, 1.0);
  float streak = 0.0;

  // 1. Existing 4-corner braided tendril/web streams entering from all sides
  vec2 cBL = vec2(-uRes.x * 0.03, uRes.y * 1.03);
  vec2 cBR = vec2(uRes.x * 1.03, uRes.y * 1.03);
  vec2 cTL = vec2(-uRes.x * 0.03, -uRes.y * 0.03);
  vec2 cTR = vec2(uRes.x * 1.03, -uRes.y * 0.03);
  vec2 screenCenter = uRes * 0.5;

  evalCornerStream(p, cBL, mix(screenCenter, cTR, 0.60), 1.0, dCorner, bestW, bestGradX, bestShade, bestPerp, streak);
  evalCornerStream(p, cBR, mix(screenCenter, cTL, 0.60), 2.0, dCorner, bestW, bestGradX, bestShade, bestPerp, streak);
  evalCornerStream(p, cTL, mix(screenCenter, cBR, 0.60), 3.0, dCorner, bestW, bestGradX, bestShade, bestPerp, streak);
  evalCornerStream(p, cTR, mix(screenCenter, cBL, 0.60), 4.0, dCorner, bestW, bestGradX, bestShade, bestPerp, streak);

  // 2. Procedural Tendril-Based Venom Face (aligned pixel-for-pixel to preserved eye SVG!)
  // Subtle breathing scale matching venomEyesPulse in venom.css
  float eyeScale = 1.0;
  if (uProg < 0.24) {
    eyeScale = 0.84;
  } else if (uProg < 0.46) {
    eyeScale = mix(0.84, 1.0, easeOutCubic((uProg - 0.24) / 0.22));
  } else if (uProg < 0.66) {
    eyeScale = mix(1.0, 1.02, (uProg - 0.46) / 0.20);
  } else {
    eyeScale = mix(1.02, 1.14, (uProg - 0.66) / 0.34);
  }

  vec2 f = (p - screenCenter) / max(uFaceScale * eyeScale, 0.001);
  // Subtle natural organic asymmetry so face feels living, never mirrored-plastic
  float asymNoise = (vnoise(f * 0.008 + vec2(uSeed, uTime * 0.35)) - 0.5) * 24.0;
  vec2 fa = vec2(f.x + sin(f.y * 0.009 + uTime * 1.4) * 5.0 + asymNoise * 0.45, f.y + cos(f.x * 0.007) * 4.0);
  vec2 fm = vec2(abs(fa.x), fa.y);

  // Growth curves for progressive tendril assembly (0.04 -> 0.52)
  float gSkull = easeOutCubic((uProg - 0.04) / 0.34);
  float gBrows = easeOutCubic((uProg - 0.12) / 0.34);
  float gCheeks = easeOutCubic((uProg - 0.16) / 0.34);
  float gJaw = easeOutCubic((uProg - 0.22) / 0.34);
  float gMouth = easeOutCubic((uProg - 0.30) / 0.28);
  float gNeck = easeOutCubic((uProg - 0.06) / 0.40);
  float gSec = easeOutCubic((uProg - 0.26) / 0.40);

  // Bound box early-out for face assembly
  float dFace = 1e5;
  float ridgeSum = 0.0;
  float mouthAlpha = 0.0;
  float gumAlpha = 0.0;
  float fangAlpha = 0.0;
  float fangShade = 0.0;
  float strandBridge = 0.0;

  if (length(vec2(f.x * 0.96, (f.y - 60.0) * 0.76)) < 720.0 && gSkull > 0.01) {
    float rTmp = 0.0;

    // A. Slim, sculpted predator skull core (narrow temples, hollow cheeks, tapered V-jaw)
    float coreThick = mix(0.32, 1.0, gSkull);
    float dCranium = length(vec2(fa.x / (256.0 * coreThick), (fa.y + 140.0) / (252.0 * coreThick))) - 1.0;
    dCranium *= 240.0;
    float dMidFace = length(vec2(fa.x / (228.0 * coreThick), (fa.y - 80.0) / (238.0 * coreThick))) - 1.0;
    dMidFace *= 220.0;
    float dLowerHead = length(vec2(fa.x / (180.0 * coreThick), (fa.y - 318.0) / (208.0 * coreThick))) - 1.0;
    dLowerHead *= 185.0;
    dFace = smin(dCranium, dMidFace, 58.0);
    dFace = smin(dFace, dLowerHead, 52.0);

    // Subtle organic skull surface ripples (tightened so silhouette stays sleek & sharp)
    float organicDisp = (vnoise(fa * 0.024 + vec2(0.0, -uTime * 0.6)) - 0.5) * 14.0
      + (vnoise(fa * 0.060 + vec2(uTime * 0.5, 3.1)) - 0.5) * 6.5;
    dFace += organicDisp * (0.45 + 0.55 * gSkull);

    // B. Sleek cranial crown & temple interlocking tendrils hugging close to the skull
    float dCrown1 = sdTendril(fm, vec2(0.0, -346.0), vec2(168.0, -342.0), vec2(286.0, -135.0), 32.0, 38.0, 20.0, gSkull, 1.1, rTmp);
    ridgeSum = max(ridgeSum, rTmp);
    float dCrown2 = sdTendril(fm, vec2(26.0, -296.0), vec2(192.0, -288.0), vec2(328.0, -68.0), 22.0, 30.0, 14.0, gSkull, 2.7, rTmp);
    ridgeSum = max(ridgeSum, rTmp);
    float dCrown3 = sdTendril(fa, vec2(-246.0, -242.0), vec2(-10.0, -396.0), vec2(240.0, -238.0), 16.0, 34.0, 16.0, gSkull, 4.3, rTmp);
    ridgeSum = max(ridgeSum, rTmp);

    // C. Razor-sculpted supraorbital brow cords hugging the preserved eye SVGs tightly
    float dBrowUpper = sdTendril(fm, vec2(10.0, 34.0), vec2(146.0, -98.0), vec2(360.0, -108.0), 24.0, 32.0, 15.0, gBrows, 5.9, rTmp);
    ridgeSum = max(ridgeSum, rTmp);
    float dBrowInner = sdTendril(fm, vec2(0.0, -124.0), vec2(52.0, -32.0), vec2(40.0, 92.0), 24.0, 26.0, 15.0, gBrows, 7.2, rTmp);
    ridgeSum = max(ridgeSum, rTmp);
    float dEyeLower = sdTendril(fm, vec2(42.0, 88.0), vec2(204.0, 108.0), vec2(356.0, -56.0), 18.0, 24.0, 12.0, gBrows, 8.8, rTmp);
    ridgeSum = max(ridgeSum, rTmp);

    // D. Lean hollowed cheekbone & temple cords pulling sharply inward toward the jaw
    float dCheek1 = sdTendril(fm, vec2(316.0, -98.0), vec2(302.0, 82.0), vec2(236.0, 258.0), 20.0, 30.0, 22.0, gCheeks, 10.4, rTmp);
    ridgeSum = max(ridgeSum, rTmp);
    float dCheek2 = sdTendril(fm, vec2(168.0, 94.0), vec2(246.0, 150.0), vec2(256.0, 286.0), 18.0, 26.0, 18.0, gCheeks, 12.1, rTmp);
    ridgeSum = max(ridgeSum, rTmp);
    float dSnarlNose = sdTendril(fm, vec2(0.0, 50.0), vec2(42.0, 106.0), vec2(114.0, 178.0), 20.0, 19.0, 14.0, gCheeks, 13.7, rTmp);
    ridgeSum = max(ridgeSum, rTmp);

    // E. Tapered V-shaped upper & lower jaw muscle ridges
    float dJawTop = sdTendril(fm, vec2(0.0, 172.0), vec2(142.0, 168.0), vec2(262.0, 246.0), 24.0, 30.0, 20.0, gJaw, 15.2, rTmp);
    ridgeSum = max(ridgeSum, rTmp);
    float dJawLow = sdTendril(fm, vec2(258.0, 272.0), vec2(184.0, 468.0), vec2(0.0, 506.0), 24.0, 30.0, 28.0, gJaw, 16.9, rTmp);
    ridgeSum = max(ridgeSum, rTmp);
    float dJawSide = sdTendril(fm, vec2(292.0, 170.0), vec2(242.0, 368.0), vec2(116.0, 514.0), 16.0, 24.0, 18.0, gJaw, 18.3, rTmp);
    ridgeSum = max(ridgeSum, rTmp);

    // F. Lean anchoring neck & shoulder cords extending to viewport bottom (never floats!)
    float dNeck1 = sdTendril(fm, vec2(118.0, 480.0), vec2(162.0, 615.0), vec2(248.0, 825.0), 28.0, 38.0, 34.0, gNeck, 20.1, rTmp);
    float dNeck2 = sdTendril(fm, vec2(32.0, 498.0), vec2(52.0, 650.0), vec2(88.0, 860.0), 32.0, 44.0, 38.0, gNeck, 21.8, rTmp);
    float dNeck3 = sdTendril(fm, vec2(198.0, 405.0), vec2(276.0, 585.0), vec2(382.0, 795.0), 18.0, 28.0, 22.0, gNeck, 23.4, rTmp);

    // G. Secondary living tendrils whipping outward from temples, cheeks & jaw
    float dSec1 = sdTendril(fm, vec2(304.0, -148.0), vec2(455.0, -248.0), vec2(620.0, -330.0), 14.0, 9.0, 2.2, gSec, 25.0, rTmp);
    float dSec2 = sdTendril(fm, vec2(306.0, 18.0), vec2(475.0, 6.0), vec2(640.0, 92.0), 13.0, 8.0, 2.0, gSec, 27.3, rTmp);
    float dSec3 = sdTendril(fm, vec2(268.0, 225.0), vec2(435.0, 285.0), vec2(595.0, 425.0), 13.0, 8.5, 2.0, gSec, 29.1, rTmp);
    float dSec4 = sdTendril(fa, vec2(-16.0, -334.0), vec2(-102.0, -468.0), vec2(-276.0, -552.0), 13.0, 8.5, 2.0, gSec, 31.4, rTmp);
    float dSec5 = sdTendril(fa, vec2(24.0, -334.0), vec2(126.0, -460.0), vec2(298.0, -540.0), 12.0, 8.0, 2.0, gSec, 33.7, rTmp);

    // Merge all anatomical tendrils cleanly with tighter radii to preserve sculpted form
    dFace = smin(dFace, dCrown1, 24.0);
    dFace = smin(dFace, dCrown2, 22.0);
    dFace = smin(dFace, dCrown3, 24.0);
    dFace = smin(dFace, dBrowUpper, 20.0);
    dFace = smin(dFace, dBrowInner, 18.0);
    dFace = smin(dFace, dEyeLower, 18.0);
    dFace = smin(dFace, dCheek1, 22.0);
    dFace = smin(dFace, dCheek2, 20.0);
    dFace = smin(dFace, dSnarlNose, 18.0);
    dFace = smin(dFace, dJawTop, 20.0);
    dFace = smin(dFace, dJawLow, 22.0);
    dFace = smin(dFace, dJawSide, 20.0);
    dFace = smin(dFace, dNeck1, 30.0);
    dFace = smin(dFace, dNeck2, 32.0);
    dFace = smin(dFace, dNeck3, 26.0);
    dFace = smin(dFace, dSec1, 16.0);
    dFace = smin(dFace, dSec2, 16.0);
    dFace = smin(dFace, dSec3, 16.0);
    dFace = smin(dFace, dSec4, 14.0);
    dFace = smin(dFace, dSec5, 14.0);

    // Subtle muscle striations / tendril veins carved onto the merged face surface
    float vein = sin(fa.x * 0.105 + vnoise(fa * 0.032) * 4.5 + uTime * 1.1);
    ridgeSum = clamp01(ridgeSum * 0.72 + (vein * 0.5 + 0.5) * 0.35);

    // Recess eye sockets tightly around preserved SVG eyes so they sit inside the skull
    float dEye = evalEyeSocketSDF(fa);
    float socketCarve = smoothstep(22.0, -8.0, dEye) * gBrows;
    ridgeSum = mix(ridgeSum, 0.08, socketCarve * 0.85);

    // H. Procedural Mouth Opening, Red Gums, Saliva Bridges & Sharp Irregular Fangs
    if (gMouth > 0.01 && fa.y > 130.0 && fa.y < 515.0 && abs(fa.x) < 270.0) {
      float mx = fa.x / 226.0;
      float edgeMask = 1.0 - clamp01(mx * mx);
      float mouthOpen = gMouth * mix(0.60, 1.0, edgeMask);
      // Curved upper lip arch (tightened to fit narrow snarling jaw)
      float upperY = 212.0 + mx * mx * 64.0 - sin(fa.x * 0.022 + 0.6) * 7.0;
      // Sharp deep lower jaw grin
      float lowerY = 212.0 + (248.0 * mouthOpen) * pow(max(0.0001, edgeMask), 0.72) + mx * mx * 62.0;
      float halfOpen = (lowerY - upperY) * 0.5;
      float midY = (lowerY + upperY) * 0.5;
      float dMouth = max(abs(fa.y - midY) - halfOpen, abs(fa.x) - 228.0);
      dMouth += (vnoise(fa * 0.048 + vec2(uTime * 0.5, 1.3)) - 0.5) * 11.0;

      // Dark wet blood-red mouth cavity mask
      mouthAlpha = smoothstep(9.0, -9.0, dMouth) * gMouth;

      // Gumline rims along upper & lower jaw borders
      float dGumUpper = abs(fa.y - upperY) - 15.0;
      float dGumLower = abs(fa.y - lowerY) - 13.0;
      gumAlpha = max(
        smoothstep(7.0, -5.0, dGumUpper) * step(abs(fa.x), 222.0),
        smoothstep(7.0, -5.0, dGumLower) * step(abs(fa.x), 216.0)
      ) * mouthAlpha;

      // Stretching organic red/glossy jaw strands linking upper and lower corners
      float strandD = 1e5;
      for (int s = 0; s < 4; s++) {
        float fs = float(s);
        float sx = (fs < 2.0 ? -1.0 : 1.0) * (128.0 + mod(fs, 2.0) * 52.0);
        float tS = 0.0;
        float topY = 212.0 + (sx / 226.0) * (sx / 226.0) * 64.0;
        float botY = 212.0 + 232.0 * mouthOpen * pow(max(0.0001, 1.0 - (sx / 226.0) * (sx / 226.0)), 0.72) + (sx / 226.0) * (sx / 226.0) * 62.0;
        float sd = sdSegment(fa, vec2(sx, topY), vec2(sx * 0.96, botY), tS);
        float thickS = mix(8.5, 2.6, sin(tS * PI)) * gMouth;
        strandD = min(strandD, sd - thickS);
      }
      strandBridge = smoothstep(2.6, -1.8, strandD) * mouthAlpha;

      // Individual sharp irregular teeth along upper & lower arches
      float dTeeth = 1e5;
      float tBest = 0.0;
      const int UPPER_COUNT = 10;
      for (int i = 0; i < UPPER_COUNT; i++) {
        float fi = float(i);
        float norm = (fi / float(UPPER_COUNT - 1)) * 2.0 - 1.0; // -1..1
        float tx = norm * 194.0;
        float ty = 208.0 + (tx / 226.0) * (tx / 226.0) * 64.0;
        float isCanine = (i == 2 || i == 7) ? 1.0 : 0.0;
        float isOuter = (i == 0 || i == 9) ? 1.0 : 0.0;
        float h1 = hash1(fi * 7.3 + 2.1);
        float len = (isCanine > 0.5 ? 88.0 : (isOuter > 0.5 ? 50.0 : (56.0 + h1 * 22.0))) * gMouth;
        float w = isCanine > 0.5 ? 16.0 : (12.0 + h1 * 3.5);
        float tilt = -norm * 0.16 + (h1 - 0.5) * 0.11;
        float st = 0.0;
        float df = sdFang(fa, vec2(tx, ty), vec2(tilt, 1.0), len, w, -norm * 0.12, st);
        if (df < dTeeth) {
          dTeeth = df;
          tBest = st;
        }
      }

      const int LOWER_COUNT = 9;
      for (int i = 0; i < LOWER_COUNT; i++) {
        float fi = float(i);
        float norm = (fi / float(LOWER_COUNT - 1)) * 2.0 - 1.0;
        float tx = norm * 174.0 + 4.0;
        float mxT = tx / 226.0;
        float emT = 1.0 - clamp01(mxT * mxT);
        float ty = 216.0 + (248.0 * mouthOpen) * pow(max(0.0001, emT), 0.72) + mxT * mxT * 62.0;
        float isCanine = (i == 1 || i == 7) ? 1.0 : 0.0;
        float h1 = hash1(fi * 11.7 + 5.4);
        float len = (isCanine > 0.5 ? 80.0 : (48.0 + h1 * 20.0)) * gMouth;
        float w = isCanine > 0.5 ? 15.0 : (11.0 + h1 * 3.0);
        float tilt = -norm * 0.15 + (h1 - 0.5) * 0.12;
        float st = 0.0;
        float df = sdFang(fa, vec2(tx, ty), vec2(tilt, -1.0), len, w, norm * 0.10, st);
        if (df < dTeeth) {
          dTeeth = df;
          tBest = st;
        }
      }

      // Keep mouth cavity, gums, and fangs strictly inside the merged jaw silhouette
      mouthAlpha *= smoothstep(10.0, -8.0, dFace);
      gumAlpha *= mouthAlpha;
      fangAlpha = smoothstep(2.5, -1.8, dTeeth) * mouthAlpha;
      fangShade = tBest;
    }
  }

  // Merge corner braided tendrils seamlessly into the living creature face!
  float dFacePx = dFace * max(uFaceScale * eyeScale, 0.001);
  float dTotal = smin(dCorner, dFacePx, 24.0);

  // Compute screen-space derivatives in uniform control flow BEFORE any per-fragment discard.
  float aa = max(1.0, fwidth(dTotal) * 1.15);
  vec2 grad = vec2(dFdx(dTotal), dFdy(dTotal));
  float cov = smoothstep(aa, -aa, dTotal);
  float faceCov = smoothstep(aa, -aa, dFacePx);
  float shadow = smoothstep(28.0, 0.0, max(dTotal, 0.0)) * 0.34;
  float totalAlpha = max(max(cov, shadow), streak) * uFade;
  if (totalAlpha <= 0.004) discard;

  // Sculptural 3D normal derived from screen-space SDF gradient + ridge detail
  float gLen = max(length(grad), 1e-4);
  vec2 gradDir = grad / gLen;
  float faceDepth = clamp01(-dFace / 120.0);
  float nNorm = clamp(bestGradX / max(bestW, 1.0), -0.98, 0.98);
  vec2 xyN = mix(
    bestPerp * nNorm,
    gradDir * (0.85 - 0.55 * faceDepth) + vec2(sin(fa.x * 0.06), cos(fa.y * 0.05)) * 0.14,
    faceCov
  );
  vec3 N = normalize(vec3(xyN, sqrt(max(0.05, 1.0 - min(0.95, dot(xyN, xyN))))));
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 keyDir = normalize(vec3(-0.38, -0.58, 0.72));
  vec3 rimDir = normalize(vec3(0.62, 0.38, 0.68));
  vec3 Hkey = normalize(keyDir + V);
  vec3 Hrim = normalize(rimDir + V);

  float fresnel = pow(max(0.0001, 1.0 - max(0.0, N.z)), 3.0);
  float specKey = pow(max(dot(N, Hkey), 0.0001), 58.0) * 1.55;
  float specWide = pow(max(dot(N, Hkey), 0.0001), 16.0) * 0.24;
  float specRim = pow(max(dot(N, Hrim), 0.0001), 28.0) * 0.62;

  // Obsidian-black glossy symbiote material with subtle dark graphite muscle sheen
  float shadeVar = mix(bestShade, 0.42 + 0.58 * ridgeSum, faceCov);
  vec3 obsidian = vec3(0.011, 0.012, 0.017) * shadeVar
    + vec3(0.11, 0.12, 0.15) * specWide * shadeVar
    + vec3(0.94, 0.97, 1.0) * specKey * 0.85
    + uTint * (specRim * 0.46 + fresnel * 0.34) * shadeVar;

  // Subtle dark crimson-black mouth interior, gums, and wet muscle strands
  if (mouthAlpha > 0.005) {
    float throat = smoothstep(0.0, 1.0, vnoise(fa * 0.03 + vec2(0.0, uTime * 0.4)));
    vec3 mouthCol = vec3(0.04, 0.004, 0.008) + vec3(0.20, 0.020, 0.032) * (gumAlpha * 0.88 + throat * 0.28);
    mouthCol += vec3(0.88, 0.72, 0.74) * pow(max(dot(N, Hkey), 0.0001), 32.0) * 0.28 * gumAlpha;
    mouthCol = mix(mouthCol, vec3(0.32, 0.04, 0.06) + vec3(0.92, 0.85, 0.86) * 0.35 * specKey, strandBridge * 0.85);
    obsidian = mix(obsidian, mouthCol, mouthAlpha);
  }

  // Sharp wet ivory-to-bone irregular fangs with dark blood-red root transition
  if (fangAlpha > 0.005) {
    vec3 toothRoot = vec3(0.28, 0.05, 0.06);
    vec3 toothBody = vec3(0.86, 0.84, 0.78);
    vec3 toothTip = vec3(0.99, 0.99, 0.96);
    vec3 fangCol = mix(toothRoot, toothBody, smoothstep(0.0, 0.26, fangShade));
    fangCol = mix(fangCol, toothTip, smoothstep(0.55, 0.98, fangShade));
    fangCol *= (0.72 + 0.28 * smoothstep(-0.3, 0.8, N.z));
    fangCol += vec3(1.0) * specKey * 0.55;
    obsidian = mix(obsidian, fangCol, fangAlpha);
  }

  vec3 streakCol = vec3(0.007, 0.008, 0.012);
  vec3 outCol = mix(streakCol, obsidian, cov / max(max(cov, streak), 1e-4));
  outCol *= mix(0.36, 1.0, max(cov, streak * 0.6));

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
    uFaceScale: gl.getUniformLocation(prog, 'uFaceScale'),
    uProg: gl.getUniformLocation(prog, 'uProg'),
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
  venom: [0.84, 0.88, 0.94],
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

      const head = 1.24 * easeOutCubic(Math.min(1, prog / 0.56));
      const tail = prog < 0.58 ? -0.05 : 1.18 * easeInQuad((prog - 0.58) / 0.42);
      const fade = prog < 0.78 ? 1.0 : Math.max(0, 1.0 - Math.pow((prog - 0.78) / 0.22, 1.2));

      const { gl } = gls;
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(gls.uProg, prog);
      gl.uniform1f(gls.uHead, head);
      gl.uniform1f(gls.uTail, tail);
      gl.uniform1f(gls.uFade, fade);
      gl.uniform1f(gls.uTime, prog * 3.4);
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

        // Exact 1:1 scale match with `.venom-eyes-flash svg { width: min(64vw, 620px) }` viewBox 0..1000
        const svgW = Math.min(vw * 0.64, 620);
        const faceScale = (svgW / 1000) * SCALE;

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
        gl.uniform1f(gls.uFaceScale, faceScale);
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
