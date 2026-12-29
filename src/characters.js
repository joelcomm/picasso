import * as THREE from 'three';
import { Pen, ellipse } from './paint/pen.js';
import { drawFace, styles } from './face.js';
import { P, mix, tint, rng, smooth, clamp } from './palette.js';

const wrap = v => Math.atan2(Math.sin(v), Math.cos(v));

/**
 * A figure is a shallow painted relief. It turns to follow you, but lags by up to 0.4 rad, so its
 * layers slide over each other as you circle. The face gets the true viewing angle and re-composes.
 */
export class Figure {
  constructor(o) {
    Object.assign(this, { bias: 0, facing: 0, maxYaw: 0, radius: 0.55, headY: 1.7, turn: 0, near: 0, flip: 1, calm: 1, bow: 0, long: 1, lag: 0.4 }, o);
    this.pen = new Pen(o.seed, 5000);
    this.pen.shard = (x, y) => [0, y < 0.72 ? 0.35 : y < 1.27 ? 1 : 1.65]; // legs, body, head
    this.group = new THREE.Group();
    this.group.position.set(o.x, o.y || 0, o.z);
    this.group.add(this.pen.mesh(true));
    this.group.name = o.name;
    this.rnd = rng(o.seed + 99);
    this.nextBlink = 1 + this.rnd() * 3; this.blinkT = 9;
    this.look = { gx: 0, gy: 0, blink: 0, bias: o.seed % 2 ? 1 : -1, ...o.face };
    this.vTurn = 0; this.vNear = 0; this.fresh = true; this.poke = 9;
  }

  update(cam, t, dt, force, fwd) {
    const dx = cam.x - this.group.position.x, dz = cam.z - this.group.position.z, dist = Math.hypot(dx, dz);
    const rel = wrap(Math.atan2(dx, dz) - this.facing), s = Math.sin(rel + this.bias);
    // Viewing angle to profile amount: fast through the middle, settled at the sides.
    const turn = -this.flip * s / Math.sqrt(s * s + 0.09), near = smooth(7.5, 1.7, dist);
    if (this.fresh || force) { this.turn = turn; this.near = near; this.fresh = false; }
    // Critically damped springs: the planes glide, and never overshoot or snap.
    const spring = (k, target, w) => {
      const v = 'v' + k[0].toUpperCase() + k.slice(1);
      for (let n = Math.ceil(dt / 0.02), h = dt / Math.max(1, n), i = 0; i < n; i++) {
        this[v] += (w * w * (target - this[k]) - 2 * w * this[v]) * h; this[k] += this[v] * h;
      }
    };
    spring('turn', turn, 6 * this.calm); spring('near', near, 5 * this.calm);

    const lagged = rel - this.lag * Math.sin(rel);
    this.group.rotation.y = this.facing + (this.maxYaw ? this.maxYaw * Math.tanh(lagged / this.maxYaw) : lagged);

    // Blink, and shift the gaze from the street to you as you come closer.
    const beat = 3.1 + (this.seed % 7) * 0.41, bt = (((t + this.seed * 1.37) % beat) + beat) % beat;
    this.look.blink = this.neverBlink ? 0 : Math.max(0, 1 - Math.abs(bt - 0.09) / 0.09);
    const idle = 1 - smooth(9, 5, dist);
    if (this.asleep) this.look.blink = 1;
    this.look.gx = Math.sin(t * 0.5 + this.seed) * 0.8 * idle + clamp(-this.turn * 0.15, -0.3, 0.3);
    this.look.gy = -0.5 * idle * (this.lookDown || 0) - 0.45 * (this.look.sad || 0);
    if (this.gaze) { this.look.gx += this.gaze[0]; this.look.gy += this.gaze[1]; }
    this.poke += dt;

    // Nobody repaints what is behind the viewer.
    this.group.visible = !fwd || dist < 3 || -dx * fwd.x - dz * fwd.z > -1;
    if (!this.group.visible) return dist;
    this.pen.begin(); if (this.soft) { this.pen.soften = true; this.pen.round = this.soft; }
    this.draw(this.pen, { a: this.turn, n: this.near, t, fig: this });
    this.pen.end();
    return dist;
  }

  head(p, x, y, size, t, tilt = 0) {
    const nod = Math.sin(t * 0.9 + this.seed) * 0.018, hop = Math.max(0, 1 - this.poke / 0.6) * Math.sin(this.poke * 16) * 0.12;
    p.push(x - this.turn * 0.02, y + nod * 0.4, 0.05, tilt + nod + hop - this.turn * (0.05 + this.bow), size, size * (this.long + (this.long - 1) * 0.6 * this.near), 0, this.turn * 0.14);
    p.gap = 0.0035;
    drawFace(p, this.turn, this.near, this.look, t);
    p.gap = 0.004;
    p.pop();
  }
}

// ---- body parts ------------------------------------------------------------------------------
export function limb(p, a, b, w0, w1, c, o = {}) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  a = [a[0] - ny * w0 * 0.45, a[1] + nx * w0 * 0.45]; b = [b[0] + ny * w1 * 0.4, b[1] - nx * w1 * 0.4]; // overlap at the joints
  p.poly([[a[0] + nx * w0, a[1] + ny * w0], [b[0] + nx * w1, b[1] + ny * w1], [b[0] - nx * w1, b[1] - ny * w1], [a[0] - nx * w0, a[1] - ny * w0]], { c, s: 0.022, ...o });
  p.poly([[a[0], a[1]], [b[0], b[1]], [b[0] - nx * w1 * 0.95, b[1] - ny * w1 * 0.95], [a[0] - nx * w0 * 0.95, a[1] - ny * w0 * 0.95]], { c: tint(c, 0.76), s: 0, g: 0.2, reg: 0 });
}
function arm(p, sh, el, ha, w, c, skin) {
  limb(p, sh, el, w, w * 0.8, c); limb(p, el, ha, w * 0.8, w * 0.55, c);
  hand(p, ha, Math.atan2(ha[1] - el[1], ha[0] - el[0]), skin);
}
function hand(p, at, ang, skin, s = 1) {
  p.push(at[0], at[1], 0.006, ang, s);
  p.poly([[-0.03, 0.045], [0.06, 0.055], [0.1, 0.02], [0.095, -0.035], [0.03, -0.055], [-0.03, -0.04]], { c: skin, s: 0.018 });
  for (let i = 0; i < 3; i++) p.poly([[0.07, 0.045 - i * 0.034], [0.155 - i * 0.012, 0.04 - i * 0.04], [0.15 - i * 0.012, 0.012 - i * 0.04], [0.07, 0.014 - i * 0.034]], { c: skin, s: 0.013 });
  p.pop();
}
/** Torso as two planes either side of a sliding centre line, the same idea as the face. */
export function torso(p, a, y0, y1, wb, wt, cA, cB, seedCuts = 1) {
  const x = a * wt * 0.45, h = y1 - y0;
  p.facet([[x, y1 - 0.02], [-wt * 0.5, y1 + 0.01], [-wt - 0.02 * a, y1 - 0.09], [-wt * 0.86, y0 + h * 0.4], [-wb, y0], [x * 0.6, y0 - 0.03]], [cA, tint(cA, 1.16), tint(cA, 0.82)], seedCuts, { s: 0.028 });
  p.facet([[x, y1 - 0.02], [wt * 0.5, y1 - 0.01], [wt - 0.02 * a, y1 - 0.11], [wt * 0.88, y0 + h * 0.36], [wb, y0 + 0.02], [x * 0.6, y0 - 0.03]], [cB, tint(cB, 0.8), tint(cB, 1.18)], seedCuts, { s: 0.028 });
}
export function neck(p, y, w, c, a) {
  p.poly([[-w - a * 0.02, y + 0.2], [w - a * 0.02, y + 0.2], [w * 1.25, y - 0.05], [0, y - 0.12], [-w * 1.25, y - 0.05]], { c, s: 0.022 });
  p.poly([[a * 0.03, y + 0.2], [w - a * 0.02, y + 0.2], [w * 1.2, y - 0.04], [0, y - 0.11]], { c: tint(c, 0.72), s: 0, reg: 0 });
}
function chair(p, c) {
  p.poly([[-0.3, 0.42], [-0.34, 1.12], [-0.27, 1.13], [-0.23, 0.42]], { c, s: 0.02 });
  p.poly([[0.24, 0.42], [0.28, 1.08], [0.35, 1.07], [0.3, 0.42]], { c, s: 0.02 });
  p.poly([[-0.34, 1.12], [0.35, 1.08], [0.34, 0.95], [-0.33, 0.98]], { c: tint(c, 1.2), s: 0.02 });
  p.poly([[-0.33, 0.8], [0.33, 0.77], [0.33, 0.7], [-0.32, 0.73]], { c, s: 0.018 });
  for (const [x, k] of [[-0.31, -0.05], [0.29, 0.05]]) p.poly([[x - 0.03, 0.44], [x + 0.04, 0.44], [x + k + 0.03, 0], [x + k - 0.02, 0]], { c: tint(c, 0.7), s: 0.018 });
  p.facet([[-0.36, 0.5], [0.34, 0.52], [0.42, 0.36], [-0.42, 0.34]], [P.ochreL, P.ochre], 1, { s: 0.022 });
}
export function shoe(p, x, d, c = P.ink) { p.poly([[x - 0.06, 0.1], [x + 0.06, 0.1], [x + 0.07 + 0.09 * d, 0.03], [x + 0.05 + 0.09 * d, 0], [x - 0.07, 0]], { c: mix(c, P.umber, 0.5), s: 0.018 }); }

// ---- the cast --------------------------------------------------------------------------------
const draws = {
  /** A woman in a doorway with a fan. */
  fan(p, { a, t, fig }) {
    p.facet([[-0.2, 1.0], [0.21, 1.0], [0.36, 0.5], [0.47, 0.03], [0.1, 0.0], [-0.42, 0.03], [-0.33, 0.5]], [P.rose, P.roseL, P.roseD, P.sienna], 3, { s: 0.03, inner: 0.014 });
    for (let i = 0; i < 5; i++) p.line([[-0.2 + i * 0.1 + a * 0.03, 0.75], [-0.33 + i * 0.16, 0.06]], 0.012, P.umber);
    torso(p, a, 0.95, 1.45, 0.2, 0.3, P.greenG, P.green);
    neck(p, 1.42, 0.075, fig.look.light, a);
    p.poly([[-0.24, 1.36], [0.02 + a * 0.05, 1.1], [0.3, 1.32], [0.15, 1.45], [0.02 + a * 0.05, 1.28], [-0.14, 1.46]], { c: P.ochreL, s: 0.022 });
    arm(p, [0.2, 1.34], [0.5, 1.08], [0.24, 0.94], 0.075, P.green, fig.look.dark);
    fig.head(p, 0.0, 1.76, 0.5, t, 0.04);
    const f = Math.sin(t * 5.2) * 0.22 * (0.6 + 0.4 * Math.sin(t * 0.7));
    p.push(0, 0, 0.06);
    limb(p, [-0.2, 1.33], [-0.47, 1.06], 0.075, 0.06, P.greenG); limb(p, [-0.47, 1.06], [-0.36, 1.2], 0.06, 0.045, P.greenG);
    p.push(-0.35, 1.22, 0.01, 0.35 + f);
    for (let i = 0; i < 7; i++) {
      const b = 0.55 + i * 0.3, r = 0.36;
      p.poly([[0, 0], [Math.cos(b) * r, Math.sin(b) * r], [Math.cos(b + 0.16) * r * 1.05, Math.sin(b + 0.16) * r * 1.05], [Math.cos(b + 0.31) * r, Math.sin(b + 0.31) * r]], { c: [P.cream, P.rose, P.ochreL][i % 3], s: 0.014 });
    }
    p.pop();
    hand(p, [-0.36, 1.18], 1.3, fig.look.light);
    p.pop();
  },

  /** An old man on a bench, both hands on his cane. */
  cane(p, { a, t, fig }) {
    p.poly([[-0.75, 0.98], [0.78, 1.02], [0.79, 0.85], [-0.76, 0.82]], { c: P.green, s: 0.024 });
    p.poly([[-0.75, 0.76], [0.78, 0.79], [0.79, 0.64], [-0.76, 0.6]], { c: P.greenG, s: 0.024 });
    for (const x of [-0.62, 0.62]) p.poly([[x - 0.05, 0.5], [x + 0.05, 0.5], [x + 0.08, 0], [x - 0.04, 0]], { c: P.greenD, s: 0.02 });
    p.facet([[-0.82, 0.52], [0.82, 0.54], [0.9, 0.38], [-0.9, 0.36]], [P.green, P.greenG, P.greenD], 2, { s: 0.026 });
    torso(p, a, 0.5, 1.28, 0.3, 0.34, P.blue, P.greyD);
    p.poly([[-0.07 + a * 0.1, 1.24], [0.08 + a * 0.1, 1.24], [0.07 + a * 0.07, 0.6], [-0.05 + a * 0.07, 0.6]], { c: P.cream, s: 0.018 });
    neck(p, 1.26, 0.085, fig.look.dark, a);
    for (const [s, c] of [[-1, P.brown], [1, P.umber]]) {
      limb(p, [s * 0.14, 0.58], [s * 0.3, 0.52], 0.13, 0.11, c); limb(p, [s * 0.3, 0.54], [s * 0.27, 0.08], 0.11, 0.07, tint(c, 1.12)); shoe(p, s * 0.27, s);
    }
    fig.head(p, 0.0, 1.58, 0.5, t, -0.05);
    p.push(0, 0, 0.07, Math.sin(t * 0.8) * 0.02);
    p.poly([[-0.02, 0.98], [0.03, 0.98], [0.05, 0], [0.01, 0]], { c: P.ochre, s: 0.018 });
    p.line([[0.0, 0.97], [0.0, 1.05], [0.06, 1.09], [0.13, 1.06], [0.14, 1.0]], 0.045, P.umber);
    arm(p, [-0.25, 1.17], [-0.42, 0.82], [-0.07, 0.9], 0.085, P.blue, fig.look.light);
    arm(p, [0.25, 1.15], [0.42, 0.8], [0.1, 0.96], 0.085, P.greyD, fig.look.dark);
    p.pop();
  },

  /** The guitarist: the instrument is taken apart and put back together slightly wrong. */
  guitar(p, { a, n, t, fig }) {
    const beat = (t * 0.55) % 1, strum = Math.sin(beat * 6.283), buzz = Math.exp(-beat * 5);
    for (const x of [-0.2, 0.22]) p.poly([[x - 0.03, 0.45], [x + 0.03, 0.45], [x * 1.4 + 0.03, 0], [x * 1.4 - 0.03, 0]], { c: P.umber, s: 0.018 });
    p.poly([[-0.33, 0.5], [0.33, 0.52], [0.36, 0.4], [-0.36, 0.38]], { c: P.brown, s: 0.022 });
    torso(p, a, 0.48, 1.3, 0.27, 0.34, P.greyD, P.umber, 2);
    neck(p, 1.28, 0.08, fig.look.light, a);
    p.poly([[-0.16, 1.32], [0.0, 1.2], [0.17, 1.31], [0.05 + a * 0.03, 1.08], [-0.05 + a * 0.03, 1.08]], { c: P.roseD, s: 0.018 });
    limb(p, [0.14, 0.56], [0.36, 0.56], 0.14, 0.11, P.greenD); limb(p, [0.36, 0.58], [0.4, 0.08], 0.11, 0.07, P.green); shoe(p, 0.4, 1);
    limb(p, [-0.12, 0.6], [-0.32, 0.66], 0.14, 0.11, P.green); limb(p, [-0.32, 0.68], [-0.22, 0.1], 0.11, 0.07, P.greenD); shoe(p, -0.22, -1);
    fig.head(p, -0.02 + strum * 0.008, 1.63, 0.5, t, -0.12);
    const tap = strum * 0.012;
    p.push(-0.06, 0.86 + tap, 0.05, 0.42);
    // Body in two halves, each seen from its own angle.
    const o = 0.02 + 0.03 * n;
    p.facet([[0.0, -0.22 - o], [-0.2, -0.25 - o], [-0.38, -0.17 - o], [-0.42, 0.0 - o * 0.5], [0.24, 0.0 - o * 0.5], [0.3, -0.1 - o], [0.2, -0.19 - o], [0.08, -0.13 - o]], [P.sienna, P.brown, P.umber], 2, { s: 0.028 });
    p.facet([[-0.42, 0], [-0.37, 0.18], [-0.2, 0.25], [-0.02, 0.21], [0.08, 0.13], [0.18, 0.19], [0.29, 0.13], [0.27, 0]], [P.ochreL, P.ochre, P.sand], 2, { s: 0.028 });
    p.disc(0.02, 0.0, 0.075, 0.07, { c: P.ink, s: 0.018, g: 0 }, 12);
    p.disc(0.02, 0.0, 0.1, 0.095, { c: null, s: 0.012 }, 14);
    p.poly([[-0.3, -0.07], [-0.25, -0.07], [-0.25, 0.07], [-0.3, 0.07]], { c: P.ink, s: 0.01 });
    p.poly([[0.1, -0.028], [0.82, -0.022], [0.82, 0.03], [0.1, 0.032]], { c: P.umber, s: 0.02 });
    p.poly([[0.82, -0.04], [1.02, -0.02], [1.03, 0.07], [0.82, 0.045]], { c: P.brown, s: 0.022 });
    for (let i = 0; i < 6; i++) p.line([[0.2 + i * 0.1, -0.026], [0.2 + i * 0.1, 0.03]], 0.008, P.ochreL);
    for (let i = 0; i < 4; i++) {
      const y = -0.018 + i * 0.012, v = Math.sin(t * 90 + i) * 0.006 * buzz;
      p.line([[-0.27, y * 1.8], [0.05, y * 1.3 + v], [0.4, y + v * 0.6], [0.95, y + 0.01]], 0.005, P.cream);
    }
    for (let i = 0; i < 3; i++) p.disc(0.87 + i * 0.06, 0.075 + i * 0.006, 0.014, 0.02, { c: P.ochreL, s: 0.01 }, 6);
    p.pop();
    p.push(0, 0, 0.11);
    // Fretting arm walks between two chords; strumming arm loops.
    const chord = Math.sin(t * 0.55 * 1.5708) > 0 ? 1 : 0, q = fig.chord = (fig.chord ?? 0) + (chord - (fig.chord ?? 0)) * 0.06;
    arm(p, [0.25, 1.17], [0.62, 0.92], [0.5 - q * 0.1, 1.08 - q * 0.05], 0.085, P.umber, fig.look.light);
    const hy = 0.88 + strum * 0.075, hx = -0.1 + strum * 0.02;
    arm(p, [-0.25, 1.17], [-0.52, 0.94 + strum * 0.02], [hx, hy], 0.085, P.greyD, fig.look.dark);
    p.pop();
  },

  /** A patron who lifts his cup, sips, thinks about it. */
  cup(p, { a, t, fig }) {
    chair(p, P.brown);
    torso(p, a, 0.48, 1.26, 0.27, 0.33, P.sand, P.ochre, 2);
    neck(p, 1.25, 0.08, fig.look.light, a);
    p.poly([[-0.12, 1.3], [0, 1.2], [0.13, 1.29], [0.05 + a * 0.05, 0.9], [-0.05 + a * 0.05, 0.92]], { c: P.greenD, s: 0.018 });
    for (const [s, c] of [[-1, P.greyD], [1, P.umber]]) { limb(p, [s * 0.12, 0.56], [s * 0.25, 0.52], 0.13, 0.1, c); limb(p, [s * 0.25, 0.54], [s * 0.22, 0.08], 0.1, 0.07, tint(c, 1.15)); shoe(p, s * 0.22, s); }
    fig.head(p, 0, 1.6, 0.5, t, 0.03);
    const u = (t % 9) / 9, lift = smooth(0.1, 0.26, u) * (1 - smooth(0.5, 0.66, u));
    const m = [fig.turn * 0.075, 1.47];
    const hx = -0.34 + (m[0] - 0.1 + 0.34) * lift, hy = 0.9 + (m[1] - 0.07 - 0.9) * lift;
    p.push(0, 0, 0.07);
    arm(p, [0.25, 1.13], [0.47, 0.82], [0.27, 0.8], 0.08, P.ochre, fig.look.dark);
    limb(p, [-0.25, 1.13], [-0.52, 0.86 + lift * 0.14], 0.08, 0.065, P.sand); limb(p, [-0.52, 0.86 + lift * 0.14], [hx - 0.05, hy], 0.065, 0.045, P.sand);
    p.push(hx + 0.05, hy, 0.01, -0.5 * smooth(0.24, 0.32, u) * (1 - smooth(0.44, 0.5, u)));
    p.poly([[-0.06, 0.06], [0.07, 0.065], [0.05, -0.05], [-0.04, -0.055]], { c: P.cream, s: 0.018 });
    p.poly(ellipse(0.005, 0.064, 0.066, 0.022, 10), { c: P.umber, s: 0.013 });
    p.line([[-0.055, 0.035], [-0.1, 0.03], [-0.095, -0.02], [-0.045, -0.025]], 0.016);
    p.pop();
    hand(p, [hx - 0.04, hy - 0.01], 0.35, fig.look.light);
    p.pop();
  },

  /** Her companion, chin on hand. */
  chin(p, { a, t, fig }) {
    chair(p, P.umber);
    p.facet([[-0.26, 0.6], [0.26, 0.6], [0.4, 0.34], [0.34, 0.05], [-0.3, 0.05], [-0.4, 0.36]], [P.blueL, P.blue, P.greyL], 3, { s: 0.028 });
    shoe(p, -0.14, -1); shoe(p, 0.16, 1);
    torso(p, a, 0.55, 1.26, 0.2, 0.29, P.roseL, P.rose, 2);
    neck(p, 1.25, 0.07, fig.look.light, a);
    for (let i = 0; i < 7; i++) p.disc(-0.12 + i * 0.04, 1.235 - Math.sin((i / 6) * 3.14) * 0.07, 0.02, 0.02, { c: P.cream, s: 0.01, g: 0.1 }, 7);
    p.push(0, 0, -0.02); limb(p, [0.2, 1.12], [0.5, 0.86], 0.07, 0.06, P.rose); p.pop();
    fig.head(p, 0, 1.6, 0.5, t, 0.09 + Math.sin(t * 0.45) * 0.03);
    p.push(0, 0, 0.07);
    limb(p, [0.5, 0.86], [0.21, 1.33], 0.06, 0.042, P.rose); hand(p, [0.19, 1.36], 2.2, fig.look.dark);
    arm(p, [-0.21, 1.13], [-0.42, 0.83], [-0.16, 0.79], 0.07, P.roseL, fig.look.light);
    p.pop();
  },

  /** The waiter, tray up. */
  waiter(p, { a, t, fig }) {
    for (const s of [-1, 1]) { limb(p, [s * 0.1, 0.95], [s * 0.13, 0.08], 0.11, 0.075, s < 0 ? P.greyD : P.ink); shoe(p, s * 0.13, s); }
    torso(p, a, 0.9, 1.48, 0.23, 0.32, P.cream, P.greyL);
    p.poly([[-0.3, 1.42], [-0.1 + a * 0.08, 1.46], [-0.03 + a * 0.08, 0.95], [-0.24, 0.92]], { c: P.greyD, s: 0.022 });
    p.poly([[0.3, 1.4], [0.12 + a * 0.08, 1.45], [0.04 + a * 0.08, 0.95], [0.24, 0.93]], { c: P.ink, s: 0.022 });
    p.facet([[-0.25, 0.98], [0.25, 0.99], [0.31, 0.36], [0.02, 0.3], [-0.3, 0.35]], [P.cream, P.greyL, P.sand], 2, { s: 0.026 });
    neck(p, 1.46, 0.075, fig.look.light, a);
    p.poly([[a * 0.03, 1.4], [-0.09 + a * 0.03, 1.45], [-0.09 + a * 0.03, 1.35]], { c: P.roseD, s: 0.015 }); p.poly([[a * 0.03, 1.4], [0.09 + a * 0.03, 1.45], [0.09 + a * 0.03, 1.35]], { c: P.roseD, s: 0.015 });
    arm(p, [-0.24, 1.36], [-0.42, 1.06], [-0.2, 0.96], 0.075, P.cream, fig.look.light);
    p.poly([[-0.34, 1.02], [-0.16, 1.03], [-0.14, 0.62], [-0.3, 0.6]], { c: P.roseL, s: 0.018 });
    fig.head(p, 0, 1.82, 0.5, t, -0.04);
    p.push(0, 0, 0.07);
    const s = Math.sin(t * 0.8) * 0.02;
    limb(p, [0.24, 1.35], [0.56, 1.14], 0.075, 0.062, P.greyL); limb(p, [0.56, 1.14], [0.6, 1.42 + s], 0.062, 0.045, P.cream); hand(p, [0.6, 1.43 + s], 1.5, fig.look.dark);
    p.push(0.62, 1.58 + s, 0.02, s * 1.5);
    p.poly(ellipse(0, 0, 0.28, 0.07, 14), { c: P.ochreL, s: 0.022 });
    bottle(p, -0.09, 0.0, 0.8, P.green); glass(p, 0.1, -0.01, 0.8);
    p.pop(); p.pop();
  },
};

export function bottle(p, x, y, s, c) {
  p.push(x, y, 0.01, 0, s);
  p.poly([[-0.05, 0], [-0.055, 0.2], [-0.02, 0.27], [-0.02, 0.36], [0.0, 0.36], [0.0, 0]], { c, s: 0.018 });
  p.poly([[0.0, 0], [0.0, 0.36], [0.022, 0.355], [0.022, 0.26], [0.055, 0.19], [0.05, 0.01]], { c: tint(c, 0.6), s: 0.018 });
  p.poly([[-0.05, 0.05], [0.035, 0.06], [0.03, 0.14], [-0.05, 0.13]], { c: P.cream, s: 0.012 });
  p.pop();
}
export function glass(p, x, y, s, c = P.roseD) {
  p.push(x, y, 0.01, 0, s);
  p.poly([[-0.045, 0.16], [0.05, 0.155], [0.035, 0], [-0.03, 0]], { c: P.greyL, s: 0.015 });
  p.poly([[-0.04, 0.09], [0.042, 0.1], [0.035, 0.01], [-0.03, 0.01]], { c, s: 0.008 });
  p.poly(ellipse(0.002, 0.158, 0.048, 0.017, 9), { c: P.cream, s: 0.011 });
  p.pop();
}

export const FACES = {
  fan: { light: P.ochreL, dark: P.rose, accent: P.rose, iris: P.green, hair: P.ink, ...styles.bun(mix(P.ink, P.umber, 0.35)) },
  cane: { light: P.sand, dark: P.grey, accent: P.sienna, iris: P.blue, hair: P.greyL, moustache: true, ...styles.cap(P.greenD, P.greyL) },
  guitar: { light: P.ochreL, dark: P.sienna, accent: P.rose, iris: P.umber, hair: P.ink, ...styles.waves(mix(P.ink, P.umber, 0.25)) },
  cup: { light: P.roseL, dark: P.brown, accent: P.terracotta, iris: P.greenD, hair: P.umber, moustache: true, ...styles.brim(P.grey, P.umber, P.ink) },
  chin: { light: P.cream, dark: P.greenG, accent: P.rose, iris: P.blue, hair: P.sienna, ...styles.waves(P.sienna) },
  waiter: { light: P.sand, dark: P.terracotta, accent: P.rose, iris: P.umber, hair: P.ink, ...styles.bun(P.ink), },
};
// The waiter's hair is the same construction without the bun.
{ const b = styles.bun(mix(P.ink, P.greyD, 0.3)); FACES.waiter.back = (p, a, n) => { p.push(0, 0); p.poly([[-0.43 - a * 0.13, 0.4], [0.43 - a * 0.13, 0.4], [0.44 - a * 0.14, -0.05], [-0.44 - a * 0.14, -0.05]], { c: mix(P.ink, P.greyD, 0.3), s: 0.026 }); p.pop(); }; FACES.waiter.front = b.front; }

export function createFigure(kind, o) { return new Figure({ name: kind, draw: draws[kind], face: FACES[kind], ...o }); }

/** Things that are not people but also turn to be looked at: tables, trees, pots. */
export class Relief {
  constructor({ x, y = 0, z, facing = 0, lag = 0.3, seed = 1, draw, tilt = 0 }) {
    const pen = new Pen(seed); draw(pen);
    this.group = new THREE.Group(); this.group.position.set(x, y, z); this.group.add(pen.mesh());
    Object.assign(this, { facing, lag, tilt });
  }
  update(cam) {
    const g = this.group, th = Math.atan2(cam.x - g.position.x, cam.z - g.position.z), rel = wrap(th - this.facing);
    g.rotation.y = this.facing + rel - this.lag * Math.sin(rel);
  }
}
