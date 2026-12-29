import * as THREE from 'three';
import { uniforms } from './paint/material.js';
import { VOID, LINE_DOOR, EXIT_DOOR, HALF } from './doors.js';
import { P, rng, smooth, clamp, lerp } from './palette.js';

/**
 * THE LINE ROOM
 * Paper, a horizon, and six drawings, each made of ONE unbroken line in three dimensions: a drawing from the
 * front, a bent wire from the side. Every line is always N points, so any line can become any other one.
 */
const N = 460, R_WALK = 9.3;
const DOVE = 5;
/** Where things stand, in VOID space: [x, z, facing]. */
const SPOT = { guitarist: [4.7, -1.4, -2.55], acrobat: [1.7, 3.7, 3.05], chair: [6.4, 2.9, -2.3], harlequin: [6.5, -4.7, -2.05], dog: [4.0, 4.4, 2.3] };
const NAMES = ['guitarist', 'acrobat', 'chair', 'harlequin', 'dog'];
const abs = v => Math.sqrt(v * v + 0.03) - Math.sqrt(0.03) * (1 - Math.min(1, v * v)), pos = v => (v + abs(v)) / 2;

// ---- ink ---------------------------------------------------------------------------------------
const inkVertex = `
attribute vec3 aTan; attribute vec2 aSU; uniform float uWidth, uSeed; varying vec3 vWorld; varying vec2 vSU;
float h(float n){ return fract(sin(n * 127.1 + uSeed) * 43758.5); }
float noise(float x){ float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.0), f * f * (3.0 - 2.0 * f)); }
void main(){
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz, view = cameraPosition - wp; float d = length(view);
  vec3 side = cross(normalize(aTan + vec3(1e-5)), view / d); side /= max(length(side), 0.05);
  float w = uWidth * (0.55 + 0.75 * noise(aSU.y * 46.0) + 0.25 * noise(aSU.y * 190.0)) * clamp(d / 5.0, 0.38, 3.0);
  wp += side * aSU.x * w * 0.5; vWorld = wp; vSU = aSU; gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const inkFragment = `
uniform sampler2D uBrush; uniform vec4 uClip; uniform vec2 uWindow; uniform vec3 uInk; varying vec3 vWorld; varying vec2 vSU;
void main(){
  if (dot(uClip, vec4(vWorld, 1.0)) < 0.0 || vSU.y < uWindow.x || vSU.y > uWindow.y) discard;
  float n = texture2D(uBrush, vec2(vSU.y * 7.0, vSU.x * 0.06)).r, e = 1.0 - abs(vSU.x);
  gl_FragColor = vec4(uInk * (0.8 + n * 0.5), smoothstep(0.0, 0.3, e - (n - 0.45) * 0.35));
}`;

class InkLine {
  constructor(n = N, width = 0.03, seed = 1, ink = [0.09, 0.08, 0.075]) {
    this.n = n; const g = this.geo = new THREE.BufferGeometry(), su = new Float32Array(n * 4), idx = [];
    this.p = new Float32Array(n * 6); this.t = new Float32Array(n * 6); this.pts = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { su.set([-1, i / (n - 1), 1, i / (n - 1)], i * 4); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aTan', new THREE.BufferAttribute(this.t, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aSU', new THREE.BufferAttribute(su, 2)); g.setIndex(idx);
    this.window = new THREE.Vector2(0, 1);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, alphaToCoverage: true, vertexShader: inkVertex, fragmentShader: inkFragment, uniforms: { uBrush: uniforms.uBrush, uClip: uniforms.uClip, uWidth: { value: width }, uSeed: { value: seed * 3.7 }, uWindow: { value: this.window }, uInk: { value: new THREE.Vector3(...ink) } } }));
    this.mesh.frustumCulled = false;
  }
  /** Push this.pts to the GPU, with tangents. */
  flush() {
    const { n, pts, p, t } = this;
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3, k = i * 3, o = i * 6; for (let c = 0; c < 3; c++) { p[o + c] = p[o + 3 + c] = pts[k + c]; t[o + c] = t[o + 3 + c] = pts[b + c] - pts[a + c]; } }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.aTan.needsUpdate = true;
  }
  fixed(points) { resample(points, this.pts, this.n); this.flush(); return this; }
}

const tmp = new Float32Array(4096 * 3), len = new Float32Array(4096);
/** Smooth curve through control points, then evenly spaced samples. */
function resample(k, out, n) {
  const sub = 5; let m = 0;
  for (let i = 0; i < k.length - 1; i++) { const a = k[Math.max(0, i - 1)], b = k[i], c = k[i + 1], d = k[Math.min(k.length - 1, i + 2)]; for (let j = 0; j < sub; j++) { const t = j / sub, t2 = t * t, t3 = t2 * t; for (let q = 0; q < 3; q++) tmp[m * 3 + q] = 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3); m++; } }
  const e = k[k.length - 1]; for (let q = 0; q < 3; q++) tmp[m * 3 + q] = e[q]; m++;
  len[0] = 0; for (let i = 1; i < m; i++) len[i] = len[i - 1] + Math.hypot(tmp[i * 3] - tmp[i * 3 - 3], tmp[i * 3 + 1] - tmp[i * 3 - 2], tmp[i * 3 + 2] - tmp[i * 3 - 1]);
  const total = len[m - 1] || 1; let s = 0;
  for (let i = 0; i < n; i++) { const want = i / (n - 1) * total; while (s < m - 2 && len[s + 1] < want) s++; const f = clamp((want - len[s]) / (len[s + 1] - len[s] || 1), 0, 1); for (let q = 0; q < 3; q++) out[i * 3 + q] = tmp[s * 3 + q] + (tmp[s * 3 + 3 + q] - tmp[s * 3 + q]) * f; }
}

// ---- the face, now only a few strokes of the same line ---------------------------------------------
/**
 * a: -1..1, where you stand round the head (as on the street). psi: how far the head has turned to follow you.
 * One pass of the line draws skull, eye, bridge, eye, nose, lips and chin: two loops for eyes, never more.
 */
function head(cx, cy, cz, s, a, psi, tilt = 0) {
  const A = pos(a), B = pos(-a), X = a * 0.21, c = Math.cos(psi), n = Math.sin(psi), ct = Math.cos(tilt), st = Math.sin(tilt);
  const P3 = (x, y, z = 0) => { const u = x * ct - y * st, v = x * st + y * ct; return [cx + (u * c + z * n) * s, cy + v * s, cz + (-u * n + z * c) * s]; };
  const eye = (ex, ey, r) => [[-r, 0], [-r * 0.4, r * 0.62], [r * 0.5, r * 0.55], [r, 0], [r * 0.4, -r * 0.55], [-r * 0.5, -r * 0.45], [-r * 0.75, 0.0], [-r * 0.1, r * 0.3], [r * 0.32, 0.0], [0, -r * 0.3], [-r * 0.28, 0.02]].map(([x, y]) => P3(ex + x, ey + y, 0.06));
  const L = [-0.195 + 0.012 * A + 0.15 * B, 0.10 + 0.10 * A - 0.045 * B], R = [0.195 - 0.012 * B - 0.15 * A, 0.115 + 0.09 * B - 0.06 * A];
  return [
    P3(-0.12, -0.62), P3(-0.2 - 0.03 * A, -0.44), P3(-0.36 * (1 - 0.3 * B), -0.2), P3(-0.42 * (1 - 0.3 * B) - 0.07 * A, 0.08), P3(-0.36 * (1 - 0.25 * B) - 0.09 * A, 0.4), P3(-0.1 - a * 0.08, 0.58), P3(0.16 - a * 0.08, 0.57), P3(0.37 * (1 - 0.25 * A) + 0.09 * B, 0.38), P3(0.42 * (1 - 0.3 * A) + 0.07 * B, 0.2),
    P3(R[0] + 0.12, R[1] + 0.13, 0.05), ...eye(R[0], R[1], 0.11), P3(X + 0.05, 0.22, 0.08), P3(X - 0.03, 0.24, 0.08), P3(L[0] + 0.06, L[1] + 0.13, 0.05), ...eye(L[0], L[1], 0.11).reverse(),
    P3(X - 0.02, 0.17, 0.1), P3(X + 0.10 * a, 0.02, 0.14), P3(X + 0.25 * a + 0.02, -0.1, 0.2), P3(X + 0.08 * a - 0.02, -0.155, 0.12), P3(X + 0.03 * a, -0.18, 0.08),
    P3(X * 0.6 + 0.12, -0.27, 0.06), P3(X * 0.6, -0.245, 0.1), P3(X * 0.6 - 0.12, -0.275, 0.06), P3(X * 0.6, -0.32, 0.09), P3(X * 0.6 + 0.1, -0.28, 0.06), P3(X * 0.75 + 0.08, -0.37, 0.05), P3(X * 0.75, -0.48, 0.05), P3(0.08, -0.5, 0), P3(0.12, -0.62),
  ];
}
const loop = (cx, cy, cz, rx, ry, n = 10, from = 0, turns = 1, tz = 0) => Array.from({ length: n + 1 }, (_, i) => { const a = from + i / n * Math.PI * 2 * turns; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, cz + Math.sin(a) * tz]; });

// ---- six drawings: control points in their own space, front = +z ----------------------------------------
const DRAW = {
  guitarist(t, a, psi) {
    const beat = t * 1.5, s = Math.sin(beat), hum = Math.sin(t * 31) * 0.006 * Math.max(0, Math.cos(beat));
    return [[0.62, 0, 0.42], [0.4, 0.02, 0.3], [0.33, 0.1, 0.32], [0.38, 0.6, 0.42], [0.12, 0.56, 0.05], [0.24, 0.48, -0.12], [0.27, 0, -0.18], [-0.24, 0, -0.18], [-0.22, 0.48, -0.12], [-0.12, 0.56, 0.05], [-0.38, 0.6, 0.42], [-0.32, 0.1, 0.34], [-0.52, 0.0, 0.46], [-0.3, 0.05, 0.36], [-0.34, 0.5, 0.38], [-0.27, 0.72, 0.1], [-0.33, 1.08, 0.0], [-0.24, 1.3, 0.0],
      ...head(-0.02 + s * 0.006, 1.66, 0.04, 0.42, a, psi, 0.1),
      [0.22, 1.32, 0], [0.33, 1.2, 0.02], [0.52, 0.93, 0.16], [0.47, 1.06, 0.36], [0.52, 1.12, 0.4], [0.86, 1.26, 0.4], [0.9, 1.2, 0.4], [0.5, 1.03, 0.4], [0.24, 0.96, 0.42], [0.1, 1.06, 0.42], [-0.04, 1.0, 0.42], [-0.2, 1.06, 0.42], [-0.37, 0.95, 0.42], [-0.36, 0.76, 0.42], [-0.18, 0.67, 0.42], [-0.04, 0.74, 0.42], [0.12, 0.7, 0.42], [0.25, 0.82, 0.42], [0.18, 0.92, 0.42],
      ...loop(0.06, 0.86, 0.43, 0.06, 0.06, 7), [-0.24, 0.8 + hum, 0.44], [0.3, 0.965 - hum, 0.44], [0.0, 0.86 + s * 0.05, 0.47], [-0.06, 0.92 + s * 0.05, 0.47], [-0.12, 0.86 + s * 0.05, 0.45], [-0.5, 0.92, 0.2], [-0.36, 1.2, 0.03], [-0.2, 1.16, 0.08], [0.02, 1.12, 0.1], [0.16, 1.16, 0.08]];
  },
  acrobat(t, a, psi) {
    const w = Math.sin(t * 0.8) * 0.08, b = -w * 0.4, hx = w * 0.4, cx = w * 0.8;
    return [...loop(b, 0.52, 0, 0.52, 0.52, 16, -1.57, 1), ...loop(b, 0.52, 0, 0.5, 0.2, 14, -1.57, 1, 0.47).slice(2), [b + 0.12, 1.04, 0.05], [b + 0.28, 1.05, 0.14], [b + 0.12, 1.1, 0.03], [b + 0.2, 1.5, 0.16], [hx + 0.1, 1.86, 0.02], [hx + 0.34, 1.76, 0.2], [hx, 1.7, 0.26], [hx - 0.34, 1.76, 0.18], [hx - 0.1, 1.86, 0.0], [b - 0.1, 1.48, 0.1], [b - 0.1, 1.1, 0.0], [b - 0.26, 1.05, 0.1], [b - 0.08, 1.07, 0.04], [b - 0.03, 1.5, 0.05], [hx - 0.1, 1.9, 0.0], [cx - 0.16, 2.2, 0.0], [cx - 0.18, 2.32, 0], [cx - 0.5, 2.3 + w * 0.6, 0.06], [cx - 0.82, 2.42 + w, 0.1], [cx - 0.9, 2.46 + w, 0.1], [cx - 0.8, 2.36 + w, 0.1], [cx - 0.46, 2.24 + w * 0.6, 0.05], [cx - 0.12, 2.4, 0],
      ...head(cx, 2.68, 0.02, 0.34, a, psi, -w),
      [cx + 0.18, 2.36, 0], [cx + 0.48, 2.3 - w * 0.4, 0.08], [cx + 0.6, 2.56 - w * 0.4, 0.14], [cx + 0.62, 3.06, 0.14], [cx + 0.2, 2.86, 0.14], [cx + 0.32, 2.83, 0.3], [cx + 0.46, 2.9, 0.38], [cx + 0.62, 2.84, 0.42], [cx + 0.8, 2.9, 0.36], [cx + 0.94, 2.82, 0.28], [cx + 1.04, 2.86, 0.14], [cx + 0.94, 2.82, -0.04], [cx + 0.76, 2.9, -0.12], [cx + 0.6, 2.84, -0.16], [cx + 0.4, 2.9, -0.08], [cx + 0.24, 2.84, 0.06], [cx + 0.62, 3.07, 0.14], [cx + 0.62, 2.5, 0.14], [cx + 0.5, 2.24, 0.08], [cx + 0.2, 2.24, 0.02], [hx + 0.12, 1.92, 0.02]];
  },
  chair() {
    return [[-0.24, 0, 0.26], [-0.22, 0.46, 0.24], [0.22, 0.46, 0.24], [0.25, 0, 0.28], [0.22, 0.45, 0.23], [0.2, 0.46, -0.2], [0.24, 0, -0.26], [0.2, 0.46, -0.2], [0.23, 1.0, -0.27], [0.1, 1.1, -0.29], [-0.1, 1.1, -0.29], [-0.23, 1.0, -0.27], [-0.2, 0.46, -0.2], [-0.24, 0, -0.26], [-0.2, 0.46, -0.2], [-0.22, 0.46, 0.22], [-0.1, 0.48, 0.1], [0.12, 0.48, -0.05], [-0.02, 0.48, -0.16], [-0.1, 0.62, -0.22], [-0.14, 0.86, -0.25], [-0.03, 0.96, -0.27], [0.03, 0.8, -0.25], [-0.02, 0.66, -0.23], [0.06, 0.6, -0.22], [0.14, 0.78, -0.25], [0.1, 0.95, -0.27], [0.0, 1.02, -0.28], [-0.12, 0.98, -0.27]];
  },
  harlequin(t, a, psi) {
    const w = Math.sin(t * 0.5) * 0.03, zig = (x0, y0, x1, y1, k, d, z = 0.05) => Array.from({ length: k }, (_, i) => { const u = i / (k - 1); return [lerp(x0, x1, u) + (i % 2 ? d : -d), lerp(y0, y1, u), z + (i % 2 ? 0.03 : -0.03)]; });
    return [[0.5, 0, 0.2], [0.3, 0.02, 0.08], [0.27, 0.1, 0.02], ...zig(0.27, 0.14, 0.15 + w, 0.52, 5, 0.06), ...zig(0.15 + w, 0.56, 0.08, 0.92, 5, 0.075), [0.0, 0.9, 0.0], ...zig(-0.07, 0.88, -0.17, 0.54, 5, 0.07), ...zig(-0.17, 0.5, -0.14, 0.14, 5, 0.055), [-0.13, 0.05, 0.02], [-0.34, 0.0, 0.16], [-0.16, 0.06, 0.0], [-0.22, 0.52, -0.03], [-0.18, 0.95, 0],
      ...zig(0, 1.0, 0, 1.42, 7, 0.17, 0.08), [-0.22, 1.46, 0], [-0.5, 1.24, 0.04], [-0.46, 1.6, 0.1], [-0.42, 1.66, 0.1], [-0.46, 1.52, 0.08], [-0.44, 1.26, 0.0], [-0.16, 1.4, 0], [-0.24, 1.53, 0.08], [-0.12, 1.47, 0.12], [-0.06, 1.55, 0.13],
      ...head(w, 1.84, 0.02, 0.37, a, psi, 0.05 + w),
      [0.06, 1.55, 0.13], [0.14, 1.47, 0.12], [0.24, 1.53, 0.08], [0.14, 1.6, -0.05], [0.24, 1.44, 0], [0.48, 1.16, 0.06], [0.18, 1.0, 0.1], [0.36, 1.16, 0.02], [0.2, 1.36, 0], [0.26, 1.9, -0.04], [0.36, 2.0, 0], [0.18, 2.16, 0.02], [0.02, 2.3, 0.03], [-0.16, 2.18, 0.02], [-0.36, 2.02, 0], [-0.1, 2.05, 0.05], [0.1, 2.05, 0.05], [0.36, 2.0, 0]];
  },
  dog(t) {
    const w = Math.sin(t * 5) * 0.04, n = Math.sin(t * 0.7) * 0.03;
    return [[-0.52, 0.66 + w, 0.02], [-0.44, 0.56, 0], [-0.34, 0.46, 0], [-0.33, 0.3, 0.05], [-0.38, 0.14, 0.08], [-0.34, 0.0, 0.09], [-0.26, 0.0, 0.12], [-0.28, 0.16, 0.08], [-0.2, 0.28, 0.06], [0.0, 0.3, 0.08], [0.18, 0.27, 0.08], [0.2, 0.12, 0.09], [0.2, 0, 0.1], [0.29, 0, 0.13], [0.26, 0.14, 0.08], [0.3, 0.32, 0.04], [0.32, 0.42, 0.02], [0.44, 0.44 + n, 0.04], [0.6, 0.48 + n, 0.03], [0.62, 0.54 + n, 0.03], [0.5, 0.58 + n, 0.05],
      ...loop(0.42, 0.61 + n, 0.07, 0.03, 0.025, 6), [0.36, 0.7 + n, 0.0], ...loop(0.4, 0.61 + n, -0.07, 0.03, 0.025, 6), [0.32, 0.7 + n, -0.04], [0.24, 0.62 + n, -0.08], [0.2, 0.48 + n, -0.09], [0.26, 0.5 + n, -0.06], [0.24, 0.52, -0.02], [0.0, 0.48, -0.04], [-0.24, 0.5, -0.06], [-0.32, 0.4, -0.08], [-0.36, 0.14, -0.1], [-0.42, 0.0, -0.1], [-0.33, 0.0, -0.13], [-0.26, 0.2, -0.08], [0.02, 0.29, -0.09], [0.2, 0.26, -0.08], [0.13, 0.12, -0.1], [0.14, 0, -0.1], [0.23, 0, -0.13], [0.24, 0.2, -0.06], [0.34, 0.36, -0.01]];
  },
  dove(t) { // centred on its own body, flying toward +x
    const f = Math.sin(t * 4.6) * (0.65 + 0.35 * Math.sin(t * 0.9)), up = 0.5 + 0.42 * f, W = 0.62;
    const wing = z => [[0.14, 0.05, z * 0.06], [0.1, 0.05 + up * 0.5, z * W * 0.55], [-0.04, 0.05 + up * 0.95, z * W], [-0.17, 0.05 + up * 0.93, z * W * 1.02], [-0.15, 0.05 + up * 0.66, z * W * 0.78], [-0.3, 0.05 + up * 0.68, z * W * 0.8], [-0.22, 0.05 + up * 0.42, z * W * 0.55], [-0.36, 0.05 + up * 0.4, z * W * 0.5], [-0.18, 0.02, z * 0.08]];
    return [[0.66, 0.1, 0], [0.55, 0.17, 0.02], [0.45, 0.21, 0.03], [0.34, 0.16, 0.05], [0.25, 0.08, 0.06], ...wing(1), [-0.4, 0.02, 0.05], [-0.74, 0.07, 0.12], [-0.66, 0.0, 0.05], [-0.8, -0.05, 0], [-0.66, -0.08, -0.05], [-0.72, -0.16, -0.12], [-0.4, -0.08, -0.05], ...wing(-1).reverse(), [0.2, 0.0, -0.07], [0.0, -0.17, -0.05], [-0.14, -0.2, 0], [0.12, -0.21, 0.04], [0.33, -0.11, 0.05], [0.43, 0.0, 0.03], [0.5, 0.07, 0.01], [0.66, 0.1, 0]];
  },
};
/** What the lines become at the way out: the street, as six strokes round the exit door (EXIT_DOOR space). */
const wave = (x0, x1, y, k, h) => Array.from({ length: k }, (_, i) => [lerp(x0, x1, i / (k - 1)), y + (i % 2 ? h : 0), 0]);
const STREET = [
  [[-7.4, 0, 0.6], [-7.3, 3.0, 0.6], [-6.4, 4.1, 0.6], [-5.3, 3.1, 0.6], [-5.3, 1.9, 0.6], [-5.9, 1.9, 0.6], [-5.9, 2.6, 0.6], [-6.5, 2.6, 0.6], [-6.5, 1.8, 0.6], [-5.9, 1.8, 0.6], [-5.3, 1.7, 0.6], [-5.3, 0.0, 0.6], [-4.8, 0, 0.3], [-4.8, 4.0, 0.3], [-3.9, 5.1, 0.3], [-3.0, 4.0, 0.3], [-3.0, 0, 0.3]],
  [[-2.7, 0, 0.1], [-2.7, 3.7, 0.1], [-1.8, 4.7, 0.1], [-0.95, 3.8, 0.1], [-0.95, 2.6, 0.1], [-1.5, 2.6, 0.1], [-1.5, 3.3, 0.1], [-2.1, 3.3, 0.1], [-2.1, 2.5, 0.1], [-1.5, 2.5, 0.1], [-0.95, 2.4, 0.1], [-0.95, 0, 0.1], [-1.4, 0, 0.1], [-1.4, 1.3, 0.1], [-1.75, 1.7, 0.1], [-2.1, 1.3, 0.1], [-2.1, 0, 0.1]],
  [[-0.85, 0, 0], [-0.85, 4.6, 0], [0.1, 5.7, 0], [0.95, 4.5, 0], [0.95, 3.0, 0], [0.35, 3.0, 0], [0.35, 3.9, 0], [-0.35, 3.9, 0], [-0.35, 3.0, 0], [0.35, 2.95, 0], [0.95, 2.85, 0], [0.95, 0, 0]],
  [[1.2, 0, 0.1], [1.2, 2.3, 0.1], ...wave(1.2, 5.2, 2.0, 15, 0.26).map(([x, y]) => [x, y, 0.7]), [5.3, 2.7, 0.1], [1.2, 2.8, 0.1], [1.2, 4.1, 0.1], [3.2, 5.0, 0.1], [5.3, 4.1, 0.1], [5.3, 0, 0.1], [4.6, 0, 0.1], [4.6, 1.6, 0.1], [3.4, 1.6, 0.1], [3.4, 0, 0.1]],
  [[5.7, 0, 0.4], [5.7, 5.4, 0.4], [6.3, 7.0, 0.4], [6.3, 7.5, 0.4], [6.1, 7.3, 0.4], [6.5, 7.3, 0.4], [6.3, 7.0, 0.4], [6.95, 5.4, 0.4], [6.95, 4.0, 0.4], [6.55, 4.0, 0.4], [6.55, 4.7, 0.4], [6.3, 4.95, 0.4], [6.05, 4.7, 0.4], [6.05, 4.0, 0.4], [6.95, 3.95, 0.4], [6.95, 0, 0.4]],
  [...loop(-2.6, 7.0, 0.5, 0.62, 0.62, 12), ...Array.from({ length: 17 }, (_, i) => { const a = i / 16 * 6.283, r = i % 2 ? 1.25 : 0.72; return [-2.6 + Math.cos(a) * r, 7.0 + Math.sin(a) * r, 0.5]; })],
];

/** Extra points either side of each corner, so the curve through them turns sharply. */
const crisp = k => k.flatMap((p, i) => { if (!i || i === k.length - 1) return [p]; const step = q => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, s = Math.min(0.09, d * 0.3) / d; return p.map((v, n) => v + ((q[n] ?? 0) - v) * s); }; return [step(k[i - 1]), p, step(k[i + 1])]; });

// ---- the room ------------------------------------------------------------------------------------
export function createLineRoom(onUnspool) {
  const scene = new THREE.Scene(), obstacles = [], figures = [];
  const room = { name: 'line', scene, figures, obstacles, reliefs: [] };
  scene.add(paper());

  // Home shapes, one buffer per drawing; lines borrow them.
  const home = NAMES.map((name, i) => { const [lx, lz, f] = SPOT[name], [x, z] = VOID.toWorld(lx, lz); if (name !== 'dog') obstacles.push([x, z, name === 'chair' ? 0.4 : 0.55]); else obstacles.push([x, z, 0.4]); return { name, x, z, yaw: VOID.yaw + f, out: new Float32Array(N * 3), loose: new Float32Array(N * 3), a: 0, spool: 0, seed: i }; });
  const dove = { name: 'dove', out: new Float32Array(N * 3), loose: new Float32Array(N * 3), a: 0, spool: 0, seed: 9, x: 0, z: 0 };
  const shapes = [...home, dove];
  const lines = shapes.map((s, i) => { const l = new InkLine(N, 0.03, i + 1); l.from = l.to = i; l.m = 1; scene.add(l.mesh); return l; });
  // Targets for the way out.
  const target = STREET.map(k => { const o = new Float32Array(N * 3); resample(crisp(k).map(([x, y, z]) => { const [wx, wz] = EXIT_DOOR.toWorld(x, z); return [wx, y, wz]; }), o, N); return o; });
  // Loose line: a tangle that has slid to the floor.
  for (const s of shapes) { const r = rng(s.seed + 50), k = []; for (let i = 0; i < 26; i++) { const a = i * 1.1 + r() * 0.8, d = 0.35 + i * 0.045 + r() * 0.25; k.push([Math.cos(a) * d, 0.02 + r() * 0.05, Math.sin(a) * d]); } resample(k, s.loose, N); }

  // Doors: outlines only. You may walk round behind them.
  const frameLine = (f, side, seed) => { const h = HALF + 0.05, k = [[-h - 0.05, 0.0], [-h + 0.01, 0.9], [-h - 0.02, 1.7], [-h, 2.47], [-0.1, 2.49], [h, 2.46], [h - 0.02, 1.6], [h + 0.02, 0.8], [h, 0.0], [h + 0.13, 0.02], [h + 0.12, 1.2], [h + 0.14, 2.6], [0.1, 2.62], [-h - 0.14, 2.59], [-h - 0.12, 1.3], [-h - 0.16, 0]]; const l = new InkLine(300, 0.036, seed).fixed(crisp(k).map(([x, y]) => { const [wx, wz] = f.toWorld(x, side * 0.012); return [wx, y, wz]; })); scene.add(l.mesh); return l; };
  for (const f of [LINE_DOOR, EXIT_DOOR]) for (const s of [-1, 1]) obstacles.push([...f.toWorld(s * 0.65, 0), 0.05]);
  frameLine(LINE_DOOR, -1, 21); frameLine(EXIT_DOOR, -1, 22);
  { // the horizon, and a small mark where to stand
    const l = new InkLine(700, 0.05, 31, [0.62, 0.60, 0.56]), k = []; for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 2; k.push([VOID.x + Math.sin(a) * 38, 0.25 + Math.sin(a * 5) * 0.12 + Math.sin(a * 13) * 0.05, VOID.z + Math.cos(a) * 38]); } scene.add(l.fixed(k).mesh);
    scene.add(new InkLine(160, 0.016, 33, [0.5, 0.48, 0.45]).fixed(loop(VOID.x, 0, 0, 0.55, 0.55, 14, 0.3, 1.06).map(([x, , ], i) => { const a = 0.3 + i / 14 * 6.283 * 1.06; return [VOID.x + Math.cos(a) * 0.55, 0.012, VOID.z + Math.sin(a) * 0.55]; })).mesh);
  }

  const air = room.air = { time: 0, shatter: 99, fog: [0.94, 0.925, 0.88, 0], fogStart: 60, clear: '#efeadd', lamps: [] };

  // ---- unspooling ----------------------------------------------------------------------------
  let clock = 999, still = 0, last = [0, 0]; const FLOW = 6.2, STAY = 15;
  room.unspool = () => { if (clock < STAY + FLOW) return false; clock = 0; onUnspool?.(); return true; };
  room.reset = () => { clock = 999; };
  Object.defineProperty(room, 'unspooling', { get: () => clock < STAY + FLOW });
  /** 0 = the exit is still a blank page, 1 = the street has filled it. */
  room.color = 0;
  room.pickable = () => dove;

  let swapAt = 9, swap = null;
  room.update = (cam, dt, fwd, active) => {
    air.time += dt; clock += dt; const t = air.time, [vx, vz] = VOID.toLocal(cam.x, cam.z);
    // Three seconds of standing still in the middle.
    const moved = Math.hypot(cam.x - last[0], cam.z - last[1]); last = [cam.x, cam.z];
    still = active && Math.hypot(vx, vz) < 1.6 && moved < 0.004 ? still + dt : 0; if (still > 3) { still = 0; room.unspool(); }
    const flowing = clock < FLOW + STAY, back = clock > STAY;
    room.color = clamp(room.color + (flowing && !back ? smooth(2.6, 5.4, clock) - room.color : 0), 0, 1); if (!flowing || back) room.color += (0 - room.color) * Math.min(1, dt * 0.7);

    // 1. Redraw every shape for where the viewer stands.
    for (const s of home) {
      const rel = Math.atan2(Math.sin(Math.atan2(cam.x - s.x, cam.z - s.z) - s.yaw), Math.cos(Math.atan2(cam.x - s.x, cam.z - s.z) - s.yaw)), sn = Math.sin(rel + 0.12), want = -sn / Math.sqrt(sn * sn + 0.12);
      s.a += (want - s.a) * Math.min(1, dt * 3.2);
      resample(DRAW[s.name](t + s.seed, s.a, rel - 0.55 * Math.sin(rel)), s.out, N); place(s.out, s.x, 0, s.z, s.yaw, 1);
      const d = Math.hypot(cam.x - s.x, cam.z - s.z), pull = active === false ? 0 : 1 - smooth(1.25, 2.5, d); s.spool += (pull - s.spool) * Math.min(1, dt * (pull > s.spool ? 2.6 : 1.1));
    }
    { // the dove circles, and its line is only ever partly there
      const s = dove, u = t * 0.22, r = 3.6 + Math.sin(u * 1.7) * 0.9; const [x, z] = VOID.toWorld(Math.sin(u) * r + 0.4, Math.cos(u) * r - 0.4), y = 2.75 + Math.sin(u * 2.3) * 0.35, [x2, z2] = VOID.toWorld(Math.sin(u + 0.05) * r + 0.4, Math.cos(u + 0.05) * r - 0.4);
      s.x = x; s.z = z; s.y = y; resample(DRAW.dove(t), s.out, N); place(s.out, x, y, z, Math.atan2(-(z2 - z), x2 - x), 1.15);
    }
    // 2. Now and then two drawings trade lines.
    swapAt -= dt; if (swapAt < 0 && !swap && !flowing) { // never the drawing you are looking at: the two nearest are left alone
      const far = [0, 1, 2, 3, 4].sort((p, q) => Math.hypot(home[lines[q].to].x - cam.x, home[lines[q].to].z - cam.z) - Math.hypot(home[lines[p].to].x - cam.x, home[lines[p].to].z - cam.z)), i = far[0], j = far[1 + Math.floor((t * 3.1) % 2)]; swap = { i, j, k: 0 }; const a = lines[i], b = lines[j]; a.from = a.to; b.from = b.to; const q = a.to; a.to = b.to; b.to = q; a.m = b.m = 0; }
    if (swap) { swap.k += dt / 5.5; lines[swap.i].m = lines[swap.j].m = Math.min(1, swap.k); if (swap.k >= 1) { swap = null; swapAt = 13; } }

    // 3. Lay each line along its shape, its fall to the floor, and its way to the door.
    const run = flowing ? (back ? 1 - (clock - STAY) / FLOW : Math.min(1, clock / FLOW)) : 0;
    lines.forEach((l, i) => {
      const A = shapes[l.from], B = shapes[l.to], C = target[i], o = l.pts, isDove = i === DOVE;
      for (let n = 0; n < N; n++) {
        const k = n * 3, u = n / (N - 1); let x = B.out[k], y = B.out[k + 1], z = B.out[k + 2];
        if (l.m < 1) { const e = smooth(0, 1, l.m * 1.9 - u * 0.9), h = Math.sin(e * Math.PI) * (0.5 + 0.35 * Math.sin(u * 9 + i)); x = lerp(A.out[k], x, e); y = lerp(A.out[k + 1], y, e) + h; z = lerp(A.out[k + 2], z, e); }
        const sp = l.m < 1 ? lerp(A.spool, B.spool, l.m) : B.spool;
        if (sp > 0.002 && !isDove) { const e = smooth(0, 1, sp * 1.75 - (1 - u) * 0.75), w = Math.sin(e * Math.PI) * 0.18; x = lerp(x, B.x + B.loose[k], e) + Math.sin(u * 40 + t) * w; y = lerp(y, B.loose[k + 1], e); z = lerp(z, B.z + B.loose[k + 2], e) + Math.cos(u * 37 + t) * w; }
        if (run > 0) {
          const e = smooth(0, 1, run * 2.2 - u * 0.45 - [0.45, 0.15, 0.6, 0, 0.75, 0.3][i]), q = 1 - e, wob = Math.sin(e * Math.PI);
          // Down to the floor, across it in a loose ribbon, up into the outline.
          const mx = lerp(x, C[k], 0.5) + Math.sin(u * 4.5 + i * 2 + t * 0.9) * 0.5, mz = lerp(z, C[k + 2], 0.5) + Math.cos(u * 4 + i + t * 0.8) * 0.5, my = 0.55 + 0.35 * Math.sin(u * 5 - t * 1.4 + i);
          x = q * q * x + 2 * q * e * mx + e * e * C[k]; y = q * q * y + 2 * q * e * my + e * e * C[k + 1]; z = q * q * z + 2 * q * e * mz + e * e * C[k + 2]; if (wob < 0) x = 0;
        }
        o[k] = x; o[k + 1] = y; o[k + 2] = z;
      }
      if (isDove) { const p = (t / 8.5) % 1, full = smooth(0, 0.15, run); l.window.set(lerp(smooth(0.66, 0.98, p), 0, full), lerp(smooth(0.0, 0.36, p), 1, full)); }
      l.flush();
    });
  };
  room.dove = dove; room.shapes = shapes; room.lines = lines;

  room.collide = (x, z) => {
    let [lx, lz] = VOID.toLocal(x, z); const d = Math.hypot(lx, lz); if (d > R_WALK) { lx *= R_WALK / d; lz *= R_WALK / d; }
    return VOID.toWorld(lx, lz);
  };
  return room;
}

function place(o, x, y, z, yaw, s) { const c = Math.cos(yaw), n = Math.sin(yaw); for (let i = 0; i < o.length; i += 3) { const a = o[i] * s, b = o[i + 2] * s; o[i] = x + a * c + b * n; o[i + 1] = y + o[i + 1] * s; o[i + 2] = z - a * n + b * c; } }

/** Paper floor and paper sky, barely different, with fibres in both. */
function paper() {
  const g = new THREE.Group(), mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uBrush: uniforms.uBrush, uClip: uniforms.uClip },
    vertexShader: 'varying vec3 vW; void main(){ vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
    fragmentShader: `uniform sampler2D uBrush; uniform vec4 uClip; varying vec3 vW; void main(){ if (dot(uClip, vec4(vW, 1.0)) < 0.0) discard;
      bool f = vW.y < 0.01; vec2 p = f ? vW.xz * 0.16 : vec2(atan(vW.x - cameraPosition.x, vW.z - cameraPosition.z) * 1.6, vW.y * 0.03);
      vec4 a = texture2D(uBrush, p), b = texture2D(uBrush, p.yx * 2.7 + 0.4); float d = distance(vW.xz, cameraPosition.xz);
      vec3 c = mix(vec3(0.925, 0.905, 0.855), vec3(0.965, 0.95, 0.91), f ? smoothstep(0.0, 34.0, d) : 1.0); c *= 0.975 + (a.g - 0.5) * 0.05 + (b.r - 0.5) * 0.035; gl_FragColor = vec4(c, 1.0); }` });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(39, 48), mat); floor.rotation.x = -Math.PI / 2; const sky = new THREE.Mesh(new THREE.CylinderGeometry(39, 39, 70, 48, 1, true), mat); sky.position.y = 35.1; const lid = new THREE.Mesh(new THREE.CircleGeometry(39, 48), mat); lid.rotation.x = Math.PI / 2; lid.position.y = 60;
  for (const m of [floor, sky, lid]) { m.frustumCulled = false; g.add(m); } g.position.set(VOID.x, 0, VOID.z); return g;
}
