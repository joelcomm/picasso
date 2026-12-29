import * as THREE from 'three';
import { P, rng } from '../palette.js';
import { paint } from './material.js';

/**
 * Pen draws flat painted shapes into one GPU buffer: a colour fill plus a hand-drawn ink contour.
 * Shapes are 2D (metres) on a plane; `at()` tilts that plane in 3D. Each new shape sits a few
 * millimetres in front of the last, exactly like layers of paint.
 *
 *   Static scenery: draw once, then `mesh()`.
 *   Living things:  `begin()`, redraw, `end()` every frame on the same `mesh(true)`.
 */
const LAYOUT = { position: 3, aOff: 3, aCenter: 3, aColor: 3, aUv: 2, aMeta: 4 };

export class Pen {
  constructor(seed = 1, verts = 4096) {
    this.seed = seed;
    this.alloc(verts, verts * 3);
    this.gap = 0.004;   // spacing between paint layers
    this.round = 0;     // 0 = hard corners, 1 = every corner softened (the Rose Circus)
    this.lineScale = 1; // global contour width multiplier
    this.kind = 0;
    this.shard = null;  // optional (x, y) => centre: shapes sharing a centre shatter as one piece
    this.sway = null;   // optional (y) => amount, for cloth
    this.begin();
  }

  alloc(v, i) {
    const old = this.buf, oldIdx = this.idx;
    this.buf = {};
    for (const k in LAYOUT) { this.buf[k] = new Float32Array(v * LAYOUT[k]); if (old) this.buf[k].set(old[k]); }
    this.idx = new Uint32Array(i);
    if (oldIdx) this.idx.set(oldIdx);
    this.vcap = v; this.icap = i;
    this.grown = true;
  }

  begin() {
    this.nv = 0; this.ni = 0; this.id = 0; this.z = 0;
    this.m = new THREE.Matrix4(); this.stack = [];
    return this;
  }

  // ---- transforms -------------------------------------------------------------------------
  push(x = 0, y = 0, z = 0, rz = 0, sx = 1, sy = sx, rx = 0, ry = 0) {
    this.stack.push([this.m, this.z]);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
    this.m = this.m.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z + this.z), q, new THREE.Vector3(sx, sy, 1)));
    this.z = 0;
    return this;
  }
  pop() {
    const depth = this.z, [m, z] = this.stack.pop();
    this.m = m; this.z = z + depth;
    return this;
  }
  /** Draw on an arbitrary plane given by a Matrix4. */
  on(matrix, fn) {
    this.stack.push([this.m, this.z]);
    this.m = this.m.clone().multiply(matrix); this.z = 0;
    fn(this);
    [this.m, this.z] = this.stack.pop();
    return this;
  }

  // ---- vertices ---------------------------------------------------------------------------
  room(v, i) {
    if (this.nv + v > this.vcap || this.ni + i > this.icap) this.alloc(Math.max(this.vcap * 2, this.nv + v), Math.max(this.icap * 2, this.ni + i));
  }
  vert(x, y, z, ox, oy, u, v, color, shade, kind, seed, cx, cy) {
    const e = this.m.elements, b = this.buf, n = this.nv++, a = n * 3;
    b.position[a] = e[0] * x + e[4] * y + e[8] * z + e[12];
    b.position[a + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    b.position[a + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    b.aOff[a] = e[0] * ox + e[4] * oy; b.aOff[a + 1] = e[1] * ox + e[5] * oy; b.aOff[a + 2] = e[2] * ox + e[6] * oy;
    let px = e[0] * cx + e[4] * cy + e[8] * z + e[12], py = e[1] * cx + e[5] * cy + e[9] * z + e[13], pz = e[2] * cx + e[6] * cy + e[10] * z + e[14];
    if (this.shard) { [px, py] = this.shard(px, py); pz = 0; const h = Math.sin(this.seed * 12.99 + px * 7.1 + py * 78.23) * 43758.5; seed = h - Math.floor(h); }
    b.aCenter[a] = px; b.aCenter[a + 1] = py; b.aCenter[a + 2] = pz;
    b.aColor[a] = color[0]; b.aColor[a + 1] = color[1]; b.aColor[a + 2] = color[2];
    b.aUv[n * 2] = u; b.aUv[n * 2 + 1] = v;
    const k = n * 4;
    b.aMeta[k] = shade; b.aMeta[k + 1] = kind; b.aMeta[k + 2] = seed; b.aMeta[k + 3] = this.sway ? this.sway(y) : 0;
    return n;
  }

  // ---- shapes -----------------------------------------------------------------------------
  /**
   * Filled polygon with an ink contour.
   * o: c colour | g gradient strength | ga gradient angle | s contour width (0 = none)
   *    sc contour colour | reg off-register shift of the fill | open skip contour
   */
  poly(pts, o = {}) {
    if (this.soften && pts.length < 13) pts = chaikin(pts, 0.02 + 0.2 * this.round);
    const id = ++this.id, r = rng(this.seed * 131 + id * 17);
    const { c = P.ochre, g = 0.16, ga = r() * 6.28, s = 0.022, sc = P.ink, reg = s * 0.55, brush = r() * 3.14 } = o;
    let cx = 0, cy = 0;
    for (const p of pts) { cx += p[0]; cy += p[1]; }
    cx /= pts.length; cy /= pts.length;
    let rad = 0.001;
    for (const p of pts) rad = Math.max(rad, Math.hypot(p[0] - cx, p[1] - cy));
    const seed = r(), z = (this.z += this.gap);
    if (c) {
      const a = r() * 6.28, dx = Math.cos(a) * reg, dy = Math.sin(a) * reg;
      const gx = Math.cos(ga) / rad, gy = Math.sin(ga) / rad, bc = Math.cos(brush), bs = Math.sin(brush);
      const us = o.brushScale || 1;
      this.room(pts.length, pts.length * 3);
      const base = this.nv;
      for (const p of pts) {
        this.vert(p[0] + dx, p[1] + dy, z, 0, 0, (p[0] * bc + p[1] * bs) * us + seed * 9, (p[1] * bc - p[0] * bs) * us + seed * 5,
          c, g * ((p[0] - cx) * gx + (p[1] - cy) * gy), this.kind, seed, cx, cy);
      }
      if (pts.length === 3) { this.idx[this.ni++] = base; this.idx[this.ni++] = base + 1; this.idx[this.ni++] = base + 2; }
      else {
        this.triangulate(pts, base);
      }
    }
    if (s) this.contour(pts, s, sc, true, z + this.gap * 0.5, cx, cy, seed);
    this.trace?.(id, cx, cy, c, pts.length);
    return this;
  }

  /** Ear clipping, allocation-light because it runs for every living shape on every frame. */
  triangulate(p, base) {
    const v = p.map((_, i) => i), I = this.idx;
    const area = (a, b, c) => (p[b][0] - p[a][0]) * (p[c][1] - p[a][1]) - (p[c][0] - p[a][0]) * (p[b][1] - p[a][1]);
    let sum = 0;
    for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; sum += p[i][0] * q[1] - q[0] * p[i][1]; }
    const w = sum < 0 ? -1 : 1;
    while (v.length > 3) {
      let ear = -1;
      for (let i = 0; i < v.length && ear < 0; i++) {
        const a = v[(i + v.length - 1) % v.length], b = v[i], c = v[(i + 1) % v.length];
        if (area(a, b, c) * w <= 0) continue;
        ear = i;
        for (const k of v) {
          if (k === a || k === b || k === c) continue;
          if (area(a, b, k) * w >= 0 && area(b, c, k) * w >= 0 && area(c, a, k) * w >= 0) { ear = -1; break; }
        }
      }
      if (ear < 0) ear = 0; // degenerate shape: clip anyway and move on
      I[this.ni++] = base + v[(ear + v.length - 1) % v.length]; I[this.ni++] = base + v[ear]; I[this.ni++] = base + v[(ear + 1) % v.length];
      v.splice(ear, 1);
    }
    I[this.ni++] = base + v[0]; I[this.ni++] = base + v[1]; I[this.ni++] = base + v[2];
  }

  /** Free ink line through points. */
  line(pts, s = 0.02, sc = P.ink, closed = false) {
    const id = ++this.id, r = rng(this.seed * 131 + id * 17), mid = pts[pts.length >> 1];
    this.contour(pts, s, sc, closed, (this.z += this.gap), mid[0], mid[1], r());
    return this;
  }

  /** Split a path at its corners and draw each run as its own stroke, slightly overshooting. */
  contour(pts, w, color, closed, z, cx, cy, seed) {
    const n = pts.length, at = i => pts[(i + n) % n], corner = [];
    for (let i = 0; i < n; i++) {
      if (!closed && (i === 0 || i === n - 1)) { corner.push(i); continue; }
      const a = at(i - 1), b = at(i), c = at(i + 1);
      const d = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
      if (Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) > (this.soften ? 1.1 : 0.62)) corner.push(i);
    }
    if (closed && !corner.length) corner.push(0);
    const runs = closed ? corner.length : corner.length - 1;
    for (let k = 0; k < runs; k++) {
      const a = corner[k];
      let b = corner[(k + 1) % corner.length];
      if (closed && b <= a) b += n;
      const run = [];
      for (let i = a; i <= b; i++) run.push(at(i));
      const h = (seed * 97.13 + a * 0.61803) % 1; // line weight belongs to the corner it starts from
      this.stroke(run, w * (0.8 + h * 0.45), color, z, cx, cy, seed, (h * 7.7) % 1);
    }
  }

  stroke(run, w, color, z, cx, cy, seed, r) {
    // Long straight edges get extra points so the line can waver.
    if (run.length === 2) {
      const [a, b] = run, len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = len > w * 14 ? 5 : 2;
      const bow = (r - 0.5) * Math.min(len * 0.012, w * 0.9), nx = -(b[1] - a[1]) / (len || 1), ny = (b[0] - a[0]) / (len || 1);
      run = [];
      for (let i = 0; i <= n; i++) { const t = i / n, k = Math.sin(t * 3.14) * bow; run.push([a[0] + (b[0] - a[0]) * t + nx * k, a[1] + (b[1] - a[1]) * t + ny * k]); }
    }
    const n = run.length;
    this.room(n * 2, n * 6);
    let along = r * 10;
    for (let i = 0; i < n; i++) {
      const p = run[i], a = run[Math.max(0, i - 1)], b = run[Math.min(n - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1];
      const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      if (i) along += Math.hypot(p[0] - run[i - 1][0], p[1] - run[i - 1][1]);
      const ends = i === 0 ? -1 : i === n - 1 ? 1 : 0;
      const half = w * this.lineScale * 0.5 * (ends ? 0.7 : 0.95 + 0.35 * Math.sin(r * 40 + along / (w * 7)));
      const x = p[0] + tx * ends * w * 0.45, y = p[1] + ty * ends * w * 0.45;
      const v = this.vert(x, y, z, -ty * half, tx * half, along, -1, color, 0, this.kind === 2 ? 3 : 1, seed, cx, cy);
      this.vert(x, y, z, ty * half, -tx * half, along, 1, color, 0, this.kind === 2 ? 3 : 1, seed, cx, cy);
      if (i) { const q = v - 2, I = this.idx; I[this.ni++] = q; I[this.ni++] = q + 1; I[this.ni++] = v; I[this.ni++] = q + 1; I[this.ni++] = v + 1; I[this.ni++] = v; }
    }
  }

  /** Break a polygon into flat facets of related colours, then ink its outer contour. */
  facet(pts, colors, cuts, o = {}) {
    // Each facet is named by which side of every cut it lies on (one bit per cut). Colour and brushwork
    // hang off that name, so a morphing shape can gain or lose a sliver without its neighbours changing.
    const start = this.id, r = rng(this.seed * 977 + start * 31 + 5);
    let parts = [{ q: pts, key: 1 }];
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    for (let k = 0; k < cuts; k++) {
      const px = x0 + (x1 - x0) * r.range(0.2, 0.8), py = y0 + (y1 - y0) * r.range(0.2, 0.8), a = r() * 3.14, pick = r(), only = pick < 0.45 && k ? (pick < 0.225 ? 0 : 1) : -1;
      parts = parts.flatMap(({ q, key }) => (only >= 0 && key % 2 === only ? [{ q, key: key * 2 }] : cut(q, px, py, a, true).map(([poly, side]) => ({ q: poly, key: key * 2 + side }))));
    }
    for (const { q, key } of parts) {
      this.id = start + key;
      this.poly(q, { g: 0.2, ...o, c: colors[(key + (key >> 2) + (o.shift || 0)) % colors.length], s: o.inner ?? 0.012, sc: o.innerColor || P.umber, reg: 0 });
    }
    this.id = start + (2 << cuts);
    if (o.s !== 0) this.poly(pts, { c: null, s: o.s || 0.03, sc: o.sc });
    return this;
  }

  disc(x, y, rx, ry = rx, o = {}, n = 14, rot = 0) { return this.poly(ellipse(x, y, rx, ry, n, rot), o); }

  /** Parallel shading lines, the engraver's shadow. */
  hatch(x, y, w, h, n, angle, s = 0.01, c = P.ink) {
    const dx = Math.cos(angle) * h, dy = Math.sin(angle) * h;
    for (let i = 0; i < n; i++) { const t = (i / Math.max(1, n - 1)) * w; this.line([[x + t, y], [x + t + dx, y + dy]], s, c); }
    return this;
  }

  // ---- output -----------------------------------------------------------------------------
  attach(geo, dynamic) {
    for (const k in LAYOUT) {
      const attr = new THREE.BufferAttribute(dynamic ? this.buf[k] : this.buf[k].slice(0, this.nv * LAYOUT[k]), LAYOUT[k]);
      if (dynamic) attr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(k, attr);
    }
    geo.setIndex(new THREE.BufferAttribute(dynamic ? this.idx : this.idx.slice(0, this.ni), 1));
    if (dynamic) geo.index.setUsage(THREE.DynamicDrawUsage);
    this.grown = false;
  }
  mesh(dynamic = false) {
    const geo = new THREE.BufferGeometry();
    this.attach(geo, dynamic);
    const mesh = new THREE.Mesh(geo, paint);
    if (dynamic) { this.live = mesh; mesh.frustumCulled = false; } else { geo.computeBoundingSphere(); geo.boundingSphere.radius += 3; }
    return mesh;
  }
  end() {
    let geo = this.live.geometry;
    if (this.grown) { geo.dispose(); geo = this.live.geometry = new THREE.BufferGeometry(); this.attach(geo, true); }
    for (const k in LAYOUT) {
      const a = geo.attributes[k];
      a.clearUpdateRanges(); a.addUpdateRange(0, this.nv * LAYOUT[k]); a.needsUpdate = true;
    }
    geo.index.clearUpdateRanges(); geo.index.addUpdateRange(0, this.ni); geo.index.needsUpdate = true;
    geo.setDrawRange(0, this.ni);
  }
}

/** Cut every corner once. q near 0 leaves the shape as it was, so softness can be turned down smoothly. */
export function chaikin(p, q) {
  const out = [], n = p.length;
  for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1]; out.push([a[0] + dx * q, a[1] + dy * q], [b[0] - dx * q, b[1] - dy * q]); }
  return out;
}

export function ellipse(x, y, rx, ry, n = 14, rot = 0) {
  const c = Math.cos(rot), s = Math.sin(rot);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, u = Math.cos(a) * rx, v = Math.sin(a) * ry;
    return [x + u * c - v * s, y + u * s + v * c];
  });
}

/** Cut a polygon with a line through (px,py) at angle a. Returns one or two polygons. */
export function cut(poly, px, py, a, sides = false) {
  const nx = -Math.sin(a), ny = Math.cos(a), A = [], B = [];
  const d = poly.map(p => (p[0] - px) * nx + (p[1] - py) * ny);
  for (let i = 0; i < poly.length; i++) {
    const j = (i + 1) % poly.length;
    (d[i] >= 0 ? A : B).push(poly[i]);
    if ((d[i] >= 0) !== (d[j] >= 0)) {
      const t = d[i] / (d[i] - d[j]), q = [poly[i][0] + (poly[j][0] - poly[i][0]) * t, poly[i][1] + (poly[j][1] - poly[i][1]) * t];
      A.push(q); B.push(q);
    }
  }
  if (sides) return [[A, 1], [B, 0]].filter(q => q[0].length > 2);
  return [A, B].filter(q => q.length > 2);
}
