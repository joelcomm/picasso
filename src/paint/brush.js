import * as THREE from 'three';
import { rng } from '../palette.js';

/** Tileable value noise with separate frequencies per axis (stretching it makes brush hairs). */
function layer(size, fx, fy, seed) {
  const r = rng(seed), grid = Float32Array.from({ length: fx * fy }, () => r());
  const out = new Float32Array(size * size), s = t => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const gx = (x / size) * fx, gy = (y / size) * fy;
    const x0 = gx | 0, y0 = gy | 0, tx = s(gx - x0), ty = s(gy - y0);
    const x1 = (x0 + 1) % fx, y1 = (y0 + 1) % fy;
    const a = grid[y0 * fx + x0] * (1 - tx) + grid[y0 * fx + x1] * tx;
    const b = grid[y1 * fx + x0] * (1 - tx) + grid[y1 * fx + x1] * tx;
    out[y * size + x] = a * (1 - ty) + b * ty;
  }
  return out;
}

/** r = brush hairs, g = soft blotches, b = canvas weave, a = fine grain. */
export function brushTexture(size = 512) {
  const h1 = layer(size, 5, 64, 1), h2 = layer(size, 11, 170, 2), h3 = layer(size, 3, 20, 3);
  const b1 = layer(size, 5, 5, 4), b2 = layer(size, 13, 13, 5), g = layer(size, 256, 256, 6);
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = i % size, y = (i / size) | 0;
    const thread = Math.sin((x / size) * Math.PI * 2 * 128) * 0.5 + Math.sin((y / size) * Math.PI * 2 * 128) * 0.5;
    data[i * 4] = 255 * (h1[i] * 0.42 + h2[i] * 0.33 + h3[i] * 0.25);
    data[i * 4 + 1] = 255 * (b1[i] * 0.65 + b2[i] * 0.35);
    data[i * 4 + 2] = 255 * (0.5 + thread * 0.25 + (g[i] - 0.5) * 0.4);
    data[i * 4 + 3] = 255 * g[i];
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
