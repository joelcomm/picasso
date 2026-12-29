import * as THREE from 'three';
import { Pen } from './paint/pen.js';
import { P, rng, smooth, lerp } from './palette.js';
import { PLAZA, streetX } from './world.js';

/** Pigeons made of a few triangles. They potter about, then scatter when you come close. */
export class Pigeons {
  constructor(sound) {
    this.sound = sound; this.pen = new Pen(600, 6000); this.group = new THREE.Group(); this.group.add(this.pen.mesh(true));
    const r = this.r = rng(88);
    const spot = (x, z, n, s) => Array.from({ length: n }, () => ({ hx: x + r.range(-s, s), hz: z + r.range(-s, s) }));
    this.birds = [...spot(streetX(-31), -31, 6, 1.5), ...spot(PLAZA.x + 1.2, PLAZA.z + 5.8, 9, 1.9), ...spot(-6.2, -58.5, 5, 1.2)].map((b, i) => ({ ...b, x: b.hx, y: 0, z: b.hz, state: 0, t: r() * 9, dir: r() * 6.28, c: r.pick([P.grey, P.blue, P.greyL, P.greyD]), seed: i }));
  }
  /** Everybody back on the ground, as if nothing had happened. */
  settle(calm) { this.calm = calm; for (const b of this.birds) { b.state = 0; b.t = 0; } }
  update(cam, camYaw, t, dt) {
    const p = this.pen.begin(); let took = 0;
    for (const b of this.birds) {
      const d = Math.hypot(cam.x - b.x, cam.z - b.z); b.t += dt;
      if (b.state === 0 && d < 3.1 && !this.calm) { // take off, away from the viewer
        const a = Math.atan2(b.x - cam.x, b.z - cam.z) + this.r.range(-0.7, 0.7);
        Object.assign(b, { state: 1, t: -this.r() * 0.25, sx: b.x, sz: b.z, vx: Math.sin(a) * this.r.range(2.5, 5), vz: Math.cos(a) * this.r.range(2.5, 5), top: this.r.range(7, 11) }); took++;
      }
      let flap = 0, y = 0, face = Math.sin(b.dir - camYaw) > 0 ? 1 : -1;
      if (b.state === 1) { // up and out
        const u = Math.max(0, b.t) / 2.6; flap = 1;
        b.x = b.sx + b.vx * u * 1.6; b.z = b.sz + b.vz * u * 1.6; y = b.top * u * (1.6 - 0.6 * u); face = Math.sin(Math.atan2(b.vx, b.vz) - camYaw) > 0 ? -1 : 1;
        if (u >= 1) { b.state = 2; b.t = 0; b.ax = b.x; b.az = b.z; b.wait = this.r.range(4, 8); }
      } else if (b.state === 2) { // circle above the roofs until the coast is clear
        flap = 1; const a = b.t * 0.8; b.x = b.ax + Math.sin(a) * 3; b.z = b.az + (1 - Math.cos(a)) * 3; y = b.top + Math.sin(b.t * 1.3) * 0.5; face = Math.cos(a) > 0 ? 1 : -1;
        if (b.t > b.wait && Math.hypot(cam.x - b.hx, cam.z - b.hz) > 5) { b.state = 3; b.t = 0; b.sx = b.x; b.sz = b.z; b.sy = y; }
      } else if (b.state === 3) { // glide home
        const u = Math.min(1, b.t / 3.2), e = u * u * (3 - 2 * u); b.x = lerp(b.sx, b.hx, e); b.z = lerp(b.sz, b.hz, e); y = b.sy * (1 - e) * (1 - e * 0.2); flap = 1 - smooth(0.85, 1, u); face = b.hx > b.sx ? 1 : -1;
        if (u >= 1) { b.state = 0; b.t = 0; }
      } else { const step = Math.sin(t * 0.35 + b.seed * 2.1); b.x = b.hx + step * 0.35; b.z = b.hz + Math.cos(t * 0.27 + b.seed) * 0.3; b.dir = t * 0.12 + b.seed * 2.4; }
      const peck = b.state ? 0 : Math.max(0, Math.sin(t * 1.7 + b.seed * 3.7) - 0.55) * 2.2, beat = Math.sin(t * 21 + b.seed) * flap;
      p.push(b.x, y, b.z, 0, 1, 1, 0, camYaw); p.push(0, 0, 0, 0, face * 1.25, 1.25);
      p.id = b.seed * 20;
      if (!flap) { p.line([[-0.01, 0.07], [-0.02, 0]], 0.013, P.roseD); p.line([[0.04, 0.07], [0.05, 0]], 0.013, P.roseD); }
      p.poly([[-0.25, 0.13], [-0.1, 0.2], [0.08, 0.2], [0.13, 0.12], [0.04, 0.05], [-0.08, 0.06]], { c: b.c, s: 0.017 });
      p.push(0.09, 0.17, 0, -peck * 1.1);
      p.poly([[-0.03, -0.02], [0.05, -0.01], [0.06, 0.12], [0.0, 0.12]], { c: P.greenG, s: 0.015 }); p.poly([[0.0, 0.1], [0.07, 0.1], [0.06, 0.17], [0.01, 0.17]], { c: P.greyD, s: 0.015 }); p.poly([[0.065, 0.135], [0.12, 0.115], [0.065, 0.11]], { c: P.ochreL, s: 0.01 });
      p.pop();
      if (flap > 0.05) { p.poly([[-0.09, 0.17], [0.07, 0.18], [-0.06, 0.18 + beat * 0.27], [-0.2, 0.18 + beat * 0.2]], { c: P.greyL, s: 0.017 }); p.poly([[-0.05, 0.16], [0.08, 0.17], [0.09, 0.17 - beat * 0.2 + 0.08]], { c: P.grey, s: 0.015 }); }
      else p.poly([[-0.24, 0.13], [-0.02, 0.18], [0.03, 0.13], [-0.06, 0.09]], { c: P.greyL, s: 0.014 });
      p.pop(); p.pop();
    }
    this.pen.end();
    if (took > 1) this.sound?.flutter();
  }
}

/** The dove: one unbroken line. It draws itself in the air, circles the plaza, and settles. */
export class Dove {
  constructor() {
    this.pen = new Pen(700, 2000); this.group = new THREE.Group(); this.group.add(this.pen.mesh(true));
    this.perches = [[PLAZA.x - 4.8, 1.02, -65.85], [6.4, 0, -57.5], [streetX(-14) + 1.3, 0, -14], [-6.5, 0, -54]];
    this.i = 2; this.clock = 0; this.from = [streetX(-26), 7, -34]; this.length = 9;
    this.x = 0; this.y = 7; this.z = -30;
  }
  /** Send it on a visit; used by the tour so the landing happens on camera. */
  visit(from, perch, seconds = 7) { this.from = from; this.perches.push(perch); this.i = this.perches.length - 1; this.clock = 0; this.length = seconds; this.once = true; }
  /** Sit on perch i. With hold, stay there until released (the looping Tour needs a bird it can rely on). */
  perch(i, hold) { this.i = i; this.once = false; this.clock = this.length + 0.2; this.drawn = true; this.face = 1; this.hold = hold; [this.x, this.y, this.z] = this.perches[i]; }
  update(cam, camYaw, t, dt) {
    if (!this.hold) this.clock += dt;
    const p = this.perches[this.i], L = this.length, rest = this.once ? 40 : 7, u = Math.min(1, this.clock / L), near = Math.hypot(cam.x - this.x, cam.z - this.z) < 2.2 && Math.abs(this.y) < 2.5;
    if (u >= 1 && (this.clock > L + rest || (near && !this.once && this.clock > L + 1.2))) {
      if (this.once) { this.perches.pop(); this.once = false; this.i = 0; }
      this.from = [this.x, this.y, this.z]; this.i = (this.i + 1) % this.perches.length; this.clock = 0; this.length = 11; return;
    }
    const e = u * u * (3 - 2 * u), arc = Math.sin(e * Math.PI), sw = arc * 5.5;
    const ox = this.x, oz = this.z;
    this.x = lerp(this.from[0], p[0], e) + Math.sin(e * 5) * sw * 0.55; this.z = lerp(this.from[2], p[2], e) + Math.sin(e * 3.14) * sw * 0.4;
    this.y = lerp(this.from[1], p[1], e) + arc * 5.2;
    const fly = 1 - smooth(0.93, 1, u), vx = (this.x - ox) * Math.cos(camYaw) - (this.z - oz) * Math.sin(camYaw);
    if (Math.abs(vx) > 0.002 && !this.hold) this.face = lerp(this.face ?? 1, vx > 0 ? 1 : -1, 0.12);
    const f = Math.sin(t * 7.5) * fly * (0.55 + 0.45 * Math.sin(t * 1.1)), draw = smooth(0, 0.16, this.clock / L + (this.drawn ? 1 : 0)); if (u > 0.3) this.drawn = true;
    const line = doveLine(f, fly), n = Math.max(3, Math.floor(line.length * draw));
    const pen = this.pen.begin();
    pen.push(this.x, this.y, this.z, 0, 1, 1, 0, camYaw); const k = this.face ?? 1; pen.push(0, 0, 0, fly * 0.12, 1.25 * (Math.abs(k) < 0.15 ? 0.15 : k), 1.25);
    pen.stroke(line.slice(0, n), 0.08, P.ink, 0, 0, 0.25, 0.31, 0.5);
    pen.stroke(line.slice(0, n), 0.036, P.cream, 0.006, 0, 0.25, 0.31, 0.5);
    pen.pop(); pen.pop(); pen.end();
  }
}
/** Key points of the single stroke, beak to beak: crown, back, wing, tail, belly, breast. */
const FLY = [[.62,.30],[.52,.36],[.43,.40],[.33,.36],[.24,.28],[.15,.26],[.10,.26,.55],[-.05,.26,1.0],[-.17,.26,1.02],[-.15,.26,.74],[-.30,.26,.78],[-.22,.26,.5],[-.37,.26,.5],[-.2,.2,.1],[-.36,.2],[-.72,.27],[-.65,.18],[-.79,.12],[-.65,.08],[-.7,-.01],[-.38,.09],[-.14,-.03],[.12,-.04],[.32,.06],[.42,.18],[.48,.27],[.62,.30]];
const REST = [[.5,.50],[.42,.56],[.33,.6],[.24,.56],[.2,.46],[.1,.38],[.14,.22],[0,.12],[-.2,.12],[-.42,.13],[-.3,.21],[-.14,.31],[0,.37],[-.14,.34],[-.3,.23],[-.64,.13],[-.61,.08],[-.67,.04],[-.52,.02],[-.42,.04],[-.28,.03],[-.1,0],[.08,0],[.25,.1],[.33,.25],[.36,.42],[.5,.5]];
function doveLine(f, fly) {
  const wing = 0.42 + f * 0.5;
  const key = FLY.map(([x, y, w = 0], i) => [lerp(REST[i][0], x, fly), lerp(REST[i][1], y + w * wing, fly)]);
  const out = [];
  for (let i = 0; i < key.length - 1; i++) { // Catmull-Rom
    const a = key[Math.max(0, i - 1)], b = key[i], c = key[i + 1], d = key[Math.min(key.length - 1, i + 2)];
    for (let j = 0; j < 5; j++) { const t = j / 5, q = n => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t); out.push([q(0), q(1)]); }
  }
  out.push(key[key.length - 1]);
  return out;
}
