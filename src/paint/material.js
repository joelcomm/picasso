import * as THREE from 'three';
import { brushTexture } from './brush.js';

/** Uniforms shared by every painted surface. `uShatter` is seconds since the last shatter began. */
export const uniforms = {
  uBrush: { value: brushTexture() },
  uTime: { value: 0 },
  uShatter: { value: 99 },
  uOrigin: { value: new THREE.Vector3() },
  uSun: { value: new THREE.Vector3(0.5, 0.62, 0.6).normalize() },
  uFog: { value: new THREE.Vector4(0.86, 0.75, 0.6, 0.0075) },   // rgb, density
  uFogStart: { value: 12 },
  uLamp: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 1)) },      // position, reach
  uLampColor: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(1, 1, 1, 0)) }, // rgb, strength
  uClip: { value: new THREE.Vector4(0, 0, 0, 1) },               // plane; keeps the side it points to
  uMemory: { value: new THREE.Vector2(0, 0) },                   // radius and strength of the rose wash
  uBeam: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uBeamPower: { value: 0 }, uBeamColor: { value: new THREE.Vector3(0.55, 0.78, 0.86) }, uHalo: { value: 0 }, // light hanging in the air
  uMemoryAt: { value: new THREE.Vector3() },
  uFold: { value: 0 }, uFoldAt: { value: new THREE.Vector3() },   // the circus breaking into Cubist planes
  uChalk: { value: 0 },                                          // 1 = softer, drier, chalkier paint
  uSketch: { value: 0 },                                         // 1 = only the outlines are left
};

/** Each room owns an atmosphere: its fog, lamps, clock and colour memory. Set right before drawing it. */
export function applyAtmosphere(a, clip) {
  uniforms.uTime.value = a.time; uniforms.uShatter.value = a.shatter; uniforms.uFog.value.fromArray(a.fog); uniforms.uFogStart.value = a.fogStart;
  for (let i = 0; i < 4; i++) { const l = a.lamps[i]; uniforms.uLampColor.value[i].w = 0; if (l) { uniforms.uLamp.value[i].fromArray(l.at); uniforms.uLampColor.value[i].fromArray(l.color); } }
  uniforms.uFold.value = a.fold ? a.fold.amount : 0; if (a.fold) uniforms.uFoldAt.value.copy(a.fold.at); uniforms.uSketch.value = a.sketch || 0; uniforms.uChalk.value = a.chalk || 0;
  uniforms.uHalo.value = a.halo || 0; if (a.beamColor) uniforms.uBeamColor.value.fromArray(a.beamColor); else uniforms.uBeamColor.value.set(0.55, 0.78, 0.86); uniforms.uBeamPower.value = a.beam ? a.beam[2] : 0; if (a.beam) for (const i of [0, 1]) uniforms.uBeam.value[i].fromArray(a.beam[i]);
  uniforms.uMemory.value.set(a.memory ? a.memory.radius : 0, a.memory ? a.memory.strength : 0); if (a.memory) uniforms.uMemoryAt.value.copy(a.memory.at);
  if (clip) uniforms.uClip.value.fromArray(clip); else uniforms.uClip.value.set(0, 0, 0, 1);
}

const vertexShader = /* glsl */`
attribute vec3 aOff, aCenter, aColor;
attribute vec2 aUv;
attribute vec4 aMeta;            // shade, kind (1 = ink line, 2 = far/no haze), seed, sway
uniform float uTime, uShatter, uFold;
uniform vec3 uOrigin, uFoldAt;
varying vec3 vColor, vWorld;
varying vec2 vUv;
varying vec3 vMeta;
varying float vFold, vStage;

vec3 hash3(float n){ return fract(sin(vec3(n, n + 17.3, n + 41.7)) * vec3(43758.5, 22578.1, 19642.3)); }
vec3 spin(vec3 v, vec3 k, float a){ return v*cos(a) + cross(k, v)*sin(a) + k*dot(k, v)*(1.0 - cos(a)); }

void main(){
  vec3 base = (modelMatrix * vec4(position, 1.0)).xyz;
  // Ink lines thicken with distance so contours stay bold far away.
  float reach = distance(base, cameraPosition);
  vec3 wp = base + mat3(modelMatrix) * aOff * clamp(reach / 11.0, 1.0, 3.2);
  vec3 wc = (modelMatrix * vec4(aCenter, 1.0)).xyz;

  // Cloth on the washing lines.
  float w = uTime * 1.4 + wc.x * 1.7 + wc.z;
  wp.z += aMeta.w * (sin(w) * 0.16 + sin(w * 2.3 + position.x * 5.0) * 0.05);

  // Shatter: a wave leaves uOrigin; every panel spins off about its own centre, then returns home.
  if (uShatter < 6.0) {
    vec3 h = hash3(aMeta.z * 91.7 + 3.1);
    float d = distance(wc, uOrigin);
    float t = uShatter - min(d, 60.0) * 0.012 - h.x * 0.16;
    float e = smoothstep(0.0, 0.62, t) * (1.0 - smoothstep(1.05, 2.55, t));
    vec3 dir = normalize(wc - uOrigin + vec3(0.0, 0.4, 0.0));
    vec3 axis = normalize(h - 0.5 + vec3(0.001));
    float mag = (0.3 + h.y * 0.9) * min(0.35 + d * 0.13, 5.0);
    wp = wc + spin(wp - wc, axis, e * (h.z - 0.5) * 1.7) + (dir * mag + vec3(0.0, h.x * 0.55, 0.0)) * e;
  }
  // Fold: a slower, gentler cousin of the shatter. Planes lean out of the surface and stay whole.
  vFold = 0.0; vStage = 0.0;
  if (uFold > 0.001) {
    vec3 h = hash3(aMeta.z * 77.3 + 1.7); float d = distance(wc, uFoldAt);
    vFold = smoothstep(0.0, 0.7, uFold * 1.9 - d * 0.1 - h.x * 0.15);
    float far = smoothstep(1.6, 4.5, d); vStage = smoothstep(0.95, 1.5, distance(wc.xz, uFoldAt.xz));
    wp = wc + spin(wp - wc, normalize(h - 0.5 + vec3(0.001)), vFold * (h.z - 0.5) * 0.95 * far) + (normalize(uFoldAt - wc) * h.y * 1.1 + vec3(0.0, (h.x - 0.5) * 0.4, 0.0)) * vFold * far;
  }
  vWorld = wp; vColor = aColor; vUv = aUv; vMeta = aMeta.xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const fragmentShader = /* glsl */`
uniform sampler2D uBrush;
uniform vec3 uSun, uMemoryAt;
uniform vec4 uFog, uClip, uLamp[4], uLampColor[4];
uniform float uFogStart;
uniform vec2 uMemory;
uniform vec3 uBeam[2];
uniform float uBeamPower, uHalo;
varying vec3 vColor, vWorld;
varying vec2 vUv;
varying vec3 vMeta;
varying float vFold, vStage;
uniform float uSketch, uChalk;
uniform vec3 uBeamColor;

void main(){
  if (dot(uClip, vec4(vWorld, 1.0)) < 0.0) discard;
  vec3 col = vColor;
  float alpha = 1.0;
  if (vMeta.y == 1.0) {
    // Ink: ragged edges and the odd dry patch.
    vec4 b = texture2D(uBrush, vec2(vUv.x * 0.7, vUv.y * 0.06 + vMeta.z * 7.3));
    float edge = 1.0 - abs(vUv.y);
    alpha = smoothstep(0.0, 0.22, edge - (b.a - 0.35) * 0.28);
    alpha *= 1.0 - smoothstep(0.66, 0.8, b.r) * 0.6;
    col += (b.r - 0.5) * 0.1;
  } else {
    vec4 b = texture2D(uBrush, vUv * 0.55);
    vec4 c = texture2D(uBrush, vUv * 1.9 + 0.37);
    vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    if (dot(n, cameraPosition - vWorld) < 0.0) n = -n;
    float lit = vMeta.y == 2.0 ? 1.0 : mix(0.8, 1.1, dot(n, uSun) * 0.5 + 0.5);
    col *= lit * (1.0 + vMeta.x);
    float hair = (b.r - 0.5) * 0.62 + (c.r - 0.5) * 0.4;
    col *= 1.0 + hair * mix(0.55, 0.26, uChalk);
    // Warm and cool pigments that never fully mixed.
    col = mix(col, col * vec3(1.13, 1.0, 0.84), smoothstep(0.42, 0.75, b.g) * (1.0 - 0.75 * uChalk));
    col = mix(col, col * vec3(0.9, 0.99, 1.08), smoothstep(0.55, 0.25, b.g) * 0.8 * (1.0 - 0.7 * uChalk));
    // Dry brush: ridges catch a lighter paint.
    col = mix(col, col * 1.12 + 0.07, smoothstep(0.58, 0.72, c.r) * 0.5);
    col = mix(col, col * vec3(1.015, 0.965, 0.985) + 0.018, uChalk);
  }
  for (int i = 0; i < 4; i++) {                      // painted light: tints what it reaches
    float r = distance(vWorld, uLamp[i].xyz) / uLamp[i].w, k = uLampColor[i].w * exp(-r * r);
    col = mix(col, uLampColor[i].rgb * (dot(col, vec3(0.3, 0.59, 0.11)) * 1.25 + 0.08), k * (vMeta.y == 1.0 ? 0.4 : 1.0));
  }
  if (vMeta.y < 1.5) {
    float haze = 1.0 - exp(-max(distance(vWorld, cameraPosition) - uFogStart, 0.0) * uFog.a);
    col = mix(col, uFog.rgb, haze * (uFogStart < 5.0 ? 1.0 : vMeta.y == 1.0 ? 0.75 : 0.9));
  }
  if (uBeamPower > 0.0) {
    // Moonlight and candle glow in the air between you and the surface: how close did this sight line pass?
    vec3 u = vWorld - cameraPosition, v = uBeam[1] - uBeam[0], w = cameraPosition - uBeam[0];
    float a = dot(u, u), b = dot(u, v), c = dot(v, v), d = dot(u, w), e = dot(v, w), den = max(a * c - b * b, 1e-4);
    float s = clamp((b * e - c * d) / den, 0.0, 1.0), t = clamp((b * s + e) / c, 0.0, 1.0); s = clamp((b * t - d) / a, 0.0, 1.0);
    vec3 q = w + u * s - v * t; float reach = mix(0.35, 0.8, t);
    col += uBeamColor * uBeamPower * exp(-dot(q, q) / reach) * smoothstep(0.0, 0.15, t + 0.05);
    float h = clamp(dot(uLamp[0].xyz - cameraPosition, u) / a, 0.0, 1.0); vec3 g = cameraPosition + u * h - uLamp[0].xyz;
    col += uLampColor[0].rgb * uHalo * exp(-dot(g, g) * 9.0);
  }
  if (uMemory.y > 0.001 && vMeta.y < 1.5) {                // the night outside stays blue
    // Every blue has a warm twin (its channels reversed). The wash turns one into the other.
    float n = texture2D(uBrush, vWorld.xz * 0.11 + vWorld.y * 0.07).g + texture2D(uBrush, vUv * 0.55).r * 0.35;
    float edge = uMemory.x - distance(vWorld, uMemoryAt) - (n - 0.6) * 2.4, m = smoothstep(0.0, 1.1, edge) * uMemory.y * 0.88;
    float l = dot(col, vec3(0.3, 0.59, 0.11));
    vec3 twin = mix(col * 1.35, col.bgr * vec3(1.75, 1.6, 1.95), smoothstep(-0.04, 0.05, col.b - col.r)) + 0.05; // what was already warm stays itself
    twin = mix(vec3(dot(twin, vec3(0.333))), twin, 1.5);
    vec3 ramp = l < 0.3 ? mix(vec3(0.50, 0.20, 0.25), vec3(0.89, 0.50, 0.53), l / 0.3) : mix(vec3(0.89, 0.50, 0.53), vec3(1.0, 0.85, 0.79), min(1.0, (l - 0.3) / 0.4));
    vec3 rose = min(mix(twin, ramp * (0.94 + 0.12 * n), 0.52), vec3(0.95, 0.88, 0.84));
    if (vMeta.y == 1.0) rose = mix(rose, vec3(0.20, 0.07, 0.08), 0.75);
    col = mix(col, rose, m) + vec3(0.30, 0.13, 0.08) * smoothstep(0.0, 0.5, edge) * (1.0 - smoothstep(0.5, 1.7, edge)) * uMemory.y * (vMeta.y == 1.0 ? 0.3 : 1.0);
  }
  if (vFold > 0.001) {
    // Rose gives way to the browns and greys of the street.
    float l = dot(col, vec3(0.3, 0.59, 0.11)); vec3 block = vMeta.z < 0.3 ? vec3(0.50, 0.36, 0.23) : vMeta.z < 0.58 ? vec3(0.55, 0.54, 0.50) : vMeta.z < 0.82 ? vec3(0.77, 0.58, 0.33) : vec3(0.36, 0.33, 0.30);
    col = mix(col, vMeta.y == 1.0 ? vec3(0.09, 0.07, 0.06) : mix(vec3(0.92, 0.68, 0.56), mix(vec3(dot(block, vec3(0.333))), block, 0.72) * 0.95, vStage) * (l * mix(0.75, 0.6, vStage) + mix(0.42, 0.58, vStage)), vFold * mix(0.6, 0.86, vStage));
  }
  if (uSketch > 0.001) {
    // Colour drains to paper and leaves the ink.
    float n = texture2D(uBrush, vUv * 0.4 + 0.2).r, m = smoothstep(0.0, 0.4, uSketch * 1.4 - n * 0.55);
    vec3 paper = vec3(0.95, 0.935, 0.89) * (0.965 + n * 0.06);
    col = vMeta.y == 1.0 || vMeta.y == 3.0 ? mix(col, vMeta.y == 3.0 ? vec3(0.62) : vec3(0.09), m) : mix(col, paper, m);
  }
  gl_FragColor = vec4(col, alpha);
}`;

export const paint = new THREE.ShaderMaterial({
  uniforms, vertexShader, fragmentShader, side: THREE.DoubleSide, alphaToCoverage: true,
});
