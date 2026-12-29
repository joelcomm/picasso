import * as THREE from 'three';
import { Pen, ellipse, cut } from './paint/pen.js';
import { P, mix, tint, rng, clamp, smooth } from './palette.js';

/**
 * FOLDING BUILDINGS
 * A façade is a folding screen of tall painted leaves. Seen from along the street the leaves zigzag,
 * so half of them turn toward you; stand in front and the screen opens flat. A side wall is hinged
 * at each end like a book page: it swings out to show the building's flank beside its front, and
 * closes as you pass. Roofs tip up when far away, so you see a roof from above and a wall face-on.
 */
export class Building {
  constructor(o) {
    Object.assign(this, { w: 6.5, h: 6.5, leaves: 3, seed: 1, colors: [P.ochre, P.ochreL, P.sand], side: [P.brown, P.sienna], shutter: P.green, roof: P.terracotta, flap: 2.2, fold: 0.42 }, o);
    const g = this.group = new THREE.Group();
    g.position.set(o.x, 0, o.z); g.rotation.y = o.ry; g.name = 'building';
    this.fx = Math.sin(o.ry); this.fz = Math.cos(o.ry);       // direction the façade faces
    const r = this.r = rng(this.seed);
    const n = this.leaves, lw = this.w / n;
    const tops = Array.from({ length: n + 1 }, () => this.h * r.range(0.9, 1.08));
    this.panels = []; this.lw = lw;
    for (let i = 0; i < n; i++) {
      const holder = new THREE.Group(), pen = new Pen(this.seed * 13 + i);
      pen.shard = (x, y) => [lw / 2, storey(y)];
      this.leaf(pen, i, lw, tops[i], tops[i + 1], r);
      holder.add(pen.mesh());
      const roof = new THREE.Group(), rp = new Pen(this.seed * 17 + i);
      const depth = r.range(1.3, 2.1), c = i % 2 ? tint(this.roof, 0.82) : this.roof;
      rp.facet([[-0.18, 0], [lw + 0.12, tops[i + 1] - tops[i]], [lw + r.range(-0.7, 0.3), tops[i + 1] - tops[i] + depth], [r.range(-0.2, 0.7), depth]], [c, tint(c, 1.15), tint(c, 0.85)], 1, { s: 0.075, inner: 0.03 });
      for (let k = 1; k < 5; k++) rp.line([[k * lw / 5, 0.1], [k * lw / 5 + 0.1, depth * 0.85]], 0.025, P.umber);
      roof.add(rp.mesh()); roof.position.set(0, tops[i], 0.04);
      holder.add(roof); g.add(holder);
      this.panels.push({ holder, roof });
    }
    this.flaps = [-1, 1].map(dir => {
      const hinge = new THREE.Group(), pen = new Pen(this.seed * 19 + dir), H = dir < 0 ? tops[0] : tops[n], F = this.flap;
      pen.shard = (x, y) => [dir * F / 2, storey(y)];
      const x = v => v * dir, box = [[x(0), 0], [x(F), 0], [x(F), H * 0.86], [x(F * 0.45), H * 1.06], [x(0), H * 0.97]];
      pen.facet(box, [this.side[0], this.side[1], tint(this.side[0], 1.2)], 3, { s: 0.085, inner: 0.03 });
      windowAt(pen, x(F * 0.5), H * 0.62, F * 0.36, H * 0.17, this.shutter, r, 0.12 * dir, 1);
      if (H > 5 && !this.plainFlap) windowAt(pen, x(F * 0.52), H * 0.3, F * 0.34, H * 0.16, this.shutter, r, -0.1 * dir, 0);
      hinge.add(pen.mesh()); g.add(hinge);
      return { hinge, dir };
    });
    // Something dark behind the gaps between leaves.
    const back = new Pen(this.seed * 23);
    back.push(0, 0, -1.25).poly([[-this.w / 2 - 0.1, 0], [this.w / 2 + 0.1, 0], [this.w / 2, this.h * 0.84], [-this.w / 2, this.h * 0.86]], { c: mix(this.side[0], P.brown, 0.4), s: 0.05 });
    g.add(back.mesh());
    this.extras?.(this);
  }

  leaf(pen, i, w, h0, h1, r) {
    const c = this.colors, base = c[i % c.length], cols = [base, mix(base, c[(i + 1) % c.length], 0.4), tint(base, 0.86), tint(base, 1.1)];
    pen.facet([[0, 0], [w, 0], [w, h1], [0, h0]], cols, 4, { s: 0.085, inner: 0.024 });
    // Plinth, and an arched door on one leaf.
    pen.poly([[0, 0], [w, 0], [w, 0.55 + r() * 0.2], [0, 0.45 + r() * 0.2]], { c: tint(mix(base, P.grey, 0.5), 0.8), s: 0.035 });
    const door = i === (this.door ?? 1), H = Math.min(h0, h1), floors = Math.max(1, Math.round((H - 2.9) / 2.3));
    if (this.ground) this.ground(pen, i, w, H, r);
    else if (door) doorAt(pen, w * 0.5, w * 0.27, 2.35, this.doorColor || this.shutter, r, this.openDoor);
    else windowAt(pen, w * 0.5, 1.75, w * 0.3, 1.0, this.shutter, r, r.range(-0.07, 0.07), 1, r() < 0.6);
    for (let f = 0; f < floors; f++) {
      const y = 3.65 + f * 2.15 + r.range(-0.12, 0.12);
      if (y + 0.9 > H) break;
      windowAt(pen, w * r.range(0.44, 0.56), y, w * 0.27, 1.12, this.shutter, r, r.range(-0.1, 0.1), i % 2, f === 0 && r() < 0.7);
    }
    pen.poly([[-0.04, h0 - 0.02], [w + 0.04, h1 - 0.02], [w + 0.04, h1 - 0.28], [-0.04, h0 - 0.24]], { c: mix(P.cream, base, 0.3), s: 0.045 });
  }

  update(cam) {
    const dx = cam.x - this.group.position.x, dz = cam.z - this.group.position.z;
    const out = dx * this.fx + dz * this.fz, along = dx * this.fz - dz * this.fx; // viewer in façade space
    const view = Math.atan2(along, Math.max(1.2, out));
    // Zigzag: closed-up when seen obliquely, opened flat from the front.
    const fold = 0.05 + this.fold * smooth(0.25, 1.25, Math.abs(view)), n = this.leaves;
    const step = this.lw * Math.cos(fold), depth = this.lw * Math.sin(fold);
    const dist = Math.hypot(dx, dz), tip = 0.25 + 0.75 * smooth(5, 24, dist);
    const first = view > 0 ? 1 : 0;   // nearest edge stays at the street line
    let k = this.phase ?? first; k += (first - k) * 0.06; this.phase = k;
    for (let i = 0; i < n; i++) {
      const { holder, roof } = this.panels[i], even = i % 2 === 0;
      // Both zigzag phases are blended so the switch from left to right viewing is a slow fold.
      const z0 = -(even ? 0 : 1) * depth, z1 = -(even ? 1 : 0) * depth, a = z0 + (z1 - z0) * k, b = z1 + (z0 - z1) * k;
      holder.position.set(-n * step / 2 + i * step, 0, a);
      holder.rotation.y = Math.atan2(a - b, step);
      holder.scale.x = Math.hypot(step, b - a) / this.lw;
      roof.rotation.x = -1.35 + tip * 0.95;
    }
    const last = this.panels[n - 1].holder, first0 = this.panels[0].holder;
    for (const { hinge, dir } of this.flaps) {
      const open = smooth(-0.55, 1.15, view * dir);        // how far round to this side you are
      const edge = dir < 0 ? first0.position.z : last.position.z - Math.sin(last.rotation.y) * this.lw * last.scale.x;
      hinge.position.set(dir * n * step / 2, 0, edge);
      // An alley you cannot enter should not look like one: as you come near, the two flanks either side
      // of it swing shut, one just behind the other, until the street wall is unbroken.
      const hx = dir * n * step / 2, wx = this.group.position.x + hx * this.fz, wz = this.group.position.z - hx * this.fx;
      const shut = 1 - smooth(5.6, 11.5, Math.hypot(cam.x - wx, cam.z - wz)), closed = -0.02;
      hinge.position.z = edge * (1 - shut) - shut * (dir < 0 ? 0.04 : 0.72);
      const swing = 1.32 - 0.98 * open; hinge.rotation.y = dir * (swing + (closed - swing) * shut);
    }
  }
}

/** When the picture shatters, each leaf breaks at its floors, so windows and doors stay whole. */
const storey = y => y < 2.65 ? 1.3 : 3.7 + 2.12 * Math.floor((y - 2.65) / 2.12);

/** A window seen from two places at once: the frame leans one way, the glass another. */
export function windowAt(pen, x, y, w, h, shutter, r, skew = 0, style = 0, flowers = false) {
  const k = skew * h;
  const q = (a, b) => [x + a * w + b * k, y + b * h * 0.5 + a * k * 0.5];
  pen.poly([q(-0.62, -1.12), q(0.62, -1.12), q(0.6, 1.14), q(-0.64, 1.1)], { c: P.cream, s: 0.045, reg: 0.03 });
  pen.poly([q(-0.48, -0.98), q(0.48, -0.98), q(0.46, 0.98), q(-0.5, 0.95)], { c: tint(P.blue, 0.55), s: 0.035, g: 0.4 });
  pen.poly([q(-0.48, -0.98), q(0.1, -0.98), q(-0.12, 0.95), q(-0.5, 0.95)], { c: style ? P.blue : P.blueL, s: 0.02, g: 0.3 });
  pen.line([q(0, -0.98), q(-0.02, 0.97)], 0.035, P.cream); pen.line([q(-0.48, 0.15), q(0.47, 0.2)], 0.03, P.cream);
  // One shutter frontal, the other swung open in perspective.
  pen.poly([q(-1.2, -1.05), q(-0.6, -1.08), q(-0.62, 1.1), q(-1.24, 1.02)], { c: shutter, s: 0.04 });
  pen.poly([q(0.6, -1.1), q(0.95, -1.28), q(0.97, 1.3), q(0.6, 1.12)], { c: tint(shutter, 0.72), s: 0.04 });
  for (let i = -3; i <= 3; i++) { pen.line([q(-1.13, i * 0.27), q(-0.68, i * 0.28)], 0.022, tint(shutter, 0.5)); pen.line([q(0.66, i * 0.28), q(0.91, i * 0.32)], 0.02, tint(shutter, 0.4)); }
  pen.poly([q(-0.72, -1.26), q(0.74, -1.24), q(0.68, -1.08), q(-0.68, -1.09)], { c: P.greyL, s: 0.035 });
  if (flowers) {
    pen.poly([q(-0.55, -1.5), q(0.55, -1.48), q(0.62, -1.22), q(-0.62, -1.24)], { c: P.terracotta, s: 0.035 });
    for (let i = 0; i < 6; i++) {
      const a = -0.5 + i * 0.2, b = -1.1 + r() * 0.28;
      pen.poly([q(a - 0.13, b - 0.2), q(a + 0.12, b - 0.18), q(a + 0.02, b + 0.22)], { c: i % 2 ? P.greenG : P.green, s: 0.022 });
      pen.poly([q(a - 0.08, b + 0.05), q(a + 0.09, b), q(a + 0.05, b + 0.2), q(a - 0.06, b + 0.22)], { c: i % 3 ? P.rose : P.roseL, s: 0.022 });
    }
  }
}

export function doorAt(pen, x, w, h, color, r, open) {
  const arch = (k, top = 0) => [[x - w * k, 0], [x + w * k, 0], [x + w * k, h * 0.72 + top], [x + w * k * 0.62, h * 0.94 + top], [x, h * (0.99 + k * 0.03) + top], [x - w * k * 0.66, h * 0.92 + top], [x - w * k, h * 0.7 + top]];
  pen.poly(arch(1.32, 0.12), { c: P.greyL, s: 0.05 });
  for (let i = 0; i < 5; i++) { const a = 0.4 + i * 0.58; pen.line([[x + Math.cos(a) * w, h * 0.72 + Math.sin(a) * h * 0.26], [x + Math.cos(a) * w * 1.28, h * 0.74 + Math.sin(a) * h * 0.34]], 0.025); }
  if (open) {
    pen.poly(arch(1), { c: tint(P.umber, 0.6), s: 0.045, g: 0.35 });
    pen.poly([[x - w, 0], [x - w * 0.45, 0.12], [x - w * 0.45, h * 0.88], [x - w, h * 0.7]], { c: color, s: 0.04 });
    pen.poly([[x + w * 0.1, 0.02], [x + w * 0.9, 0.02], [x + w * 0.45, 1.2], [x + w * 0.1, 0.9]], { c: P.sienna, s: 0, g: 0.3 });
    return;
  }
  const [a, b] = cut(arch(1), x + 0.02, 1, Math.PI / 2 + 0.04);
  pen.poly(a, { c: color, s: 0.045 }); pen.poly(b, { c: tint(color, 0.72), s: 0.045 });
  for (const s of [-0.55, 0.5]) for (const y of [0.35, 1.05]) pen.poly([[x + w * (s - 0.27), y], [x + w * (s + 0.27), y + 0.03], [x + w * (s + 0.25), y + 0.52], [x + w * (s - 0.28), y + 0.5]], { c: tint(color, s < 0 ? 1.25 : 0.95), s: 0.024 });
  pen.poly(ellipse(x + w * 0.16, 1.02, 0.05, 0.05, 7), { c: P.ochreL, s: 0.018 });
}

const GLYPH = { // hand-lettered strokes in a 1 x 1.4 box
  C: [[[0.9, 1.2], [0.5, 1.4], [0.1, 1.05], [0.05, 0.45], [0.4, 0.02], [0.92, 0.2]]],
  A: [[[0.0, 0], [0.45, 1.42], [0.95, 0]], [[0.18, 0.5], [0.8, 0.45]]],
  F: [[[0.12, 0], [0.1, 1.4], [0.9, 1.36]], [[0.12, 0.76], [0.7, 0.74]]],
  E: [[[0.9, 1.38], [0.12, 1.4], [0.1, 0.02], [0.92, 0]], [[0.12, 0.74], [0.7, 0.76]]],
  '´': [[[0.35, 1.58], [0.7, 1.85]]],
};
export function lettering(pen, text, x, y, s, w, c = P.ink) {
  for (const ch of text) { (GLYPH[ch] || []).forEach(st => pen.line(st.map(p => [x + p[0] * s, y + p[1] * s]), w, c)); if (ch !== '´') x += s * 1.22; }
}
