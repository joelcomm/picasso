import * as THREE from 'three';
import { Pen, ellipse } from './paint/pen.js';
import { Figure, Relief, limb, neck, shoe } from './characters.js';
import { styles, bare, bicorne } from './face.js';
import { reveal, archStones, doorway, lightPath } from './portal.js';
import { ARCH, RECT, HALF, TENT, ROSE_DOOR, LINE_DOOR, PANELS, APOTHEM, LINE_ANGLE } from './doors.js';
import { P, mix, tint, rng, smooth, clamp } from './palette.js';

/**
 * THE ROSE CIRCUS
 * A small tent at dusk, built round the centre of its ring (TENT in doors.js). Fourteen canvas panels; panel 0
 * holds the door from the Blue Room, panel 3 the door that is only a drawn line. Every corner in here is
 * rounded (Pen.soften) until the fold takes the roundness away.
 */
const WALL = APOTHEM - 0.25, H = 3.15, APEX = 7.7, STEP = Math.PI * 2 / PANELS, HALF_W = WALL * Math.tan(STEP / 2) + 0.02;
const RUST = mix(P.wine, P.umber, 0.4); // contour colour: warm, never black
const polar = (deg, r) => { const a = deg * Math.PI / 180; return [Math.sin(a) * r, Math.cos(a) * r]; };
const RING = 2.55, STRONG = [2.75, -4.45], POLE = [-2.55, -3.35];

export function createCircus(onFold) {
  const scene = new THREE.Scene(), set = new THREE.Group(); set.applyMatrix4(TENT.matrix()); scene.add(set);
  const figures = [], reliefs = [], obstacles = [], shadows = [];
  const room = { name: 'circus', scene, figures, reliefs, obstacles };
  const at = (x, y, z) => TENT.at(x, y, z);

  const person = (kind, [lx, lz], facing, o) => {
    const [x, z] = TENT.toWorld(lx, lz), f = new Figure({ name: kind, draw: draws[kind], face: FACES[kind], x, z, facing: TENT.yaw + facing, seed: 161 + figures.length * 4, calm: 0.5, lag: 0.45, soft: 1, ...o });
    f.look.soft = 1; figures.push(f); scene.add(f.group); obstacles.push([x, z, o.radius]); shadows.push([lx, lz, o.radius * 0.75, o.tall]); return f;
  };
  const acrobat = room.acrobat = person('acrobat', [0, 0], 0.35, { long: 1.08, radius: 0.85, bias: 0.12, tall: 1.5 });
  person('strongman', STRONG, -0.5, { radius: 0.95, bias: -0.12, tall: 1.6 });
  const harlequin = room.harlequin = person('harlequin', POLE, 0.7, { long: 1.12, bow: 0.12, radius: 0.55, bias: 0.15, tall: 1.8 });
  const dog = new Dog(); scene.add(dog.group); room.dog = dog;

  const prop = (lx, lz, draw, r, o = {}) => { const [x, z] = TENT.toWorld(lx, lz), q = new Relief({ x, z, draw: p => { p.soften = true; p.round = 1; draw(p); }, facing: TENT.yaw + (o.facing || 0), lag: o.lag ?? 0.42, seed: 340 + reliefs.length * 5 }); reliefs.push(q); scene.add(q.group); if (r) { obstacles.push([x, z, r]); shadows.push([lx, lz, r * 0.8, o.tall || 0.8]); } };
  for (const deg of [47, 108, -50, -78]) { const [x, z] = polar(deg, 5.7); prop(x, z, bench, 0.85, { facing: deg * Math.PI / 180 + Math.PI, lag: 0.75 }); }
  prop(...polar(-28, 5.4), drum, 0.5); prop(...polar(20, 5.9), hoops, 0.4);

  set.add(tent().mesh(), ground(shadows).mesh(), pole().mesh(), backdrop().mesh());
  const lanterns = [[0.9, 3.9, 1.3, 1], [-3.4, 3.1, 3.4, 0.8], [3.7, 3.2, -1.6, 0.85], [-0.6, 3.5, -4.3, 0.8], [4.0, 3.0, 4.0, 0.7]].map(([x, y, z, s], i) => { const l = lantern(i, s); l.position.set(x, y, z); set.add(l); return l; });

  const path = lightPath(460, 1, 0.2, 4.2, [mix(P.paper, P.blush, 0.35), P.paper]); path.applyMatrix4(LINE_DOOR.matrix()); path.position.y = 0.06; scene.add(path); let reach = 0.0001;

  // ---- light and air ---------------------------------------------------------------------
  const fold = { amount: 0, at: new THREE.Vector3(...at(0, 1.6, 0)) };
  const air = room.air = {
    time: 0, shatter: 99, fog: [0.80, 0.62, 0.53, 0.03], fogStart: 3.5, clear: '#c99c86', chalk: 1, fold, halo: 0.2,
    beam: [at(3.6, 5.6, -3.8), at(-1.6, 0, 1.2), 0.13], beamColor: [1.0, 0.78, 0.6],
    lamps: [{ at: [...at(0.9, 3.7, 1.3), 2.6], color: [1.0, 0.80, 0.56, 0.4] }, { at: [...at(0, 0.7, APOTHEM - 0.4), 1.5], color: [0.55, 0.68, 0.80, 0.5] }, { at: [...at(Math.sin(LINE_ANGLE) * 6.6, 0.8, Math.cos(LINE_ANGLE) * 6.6), 1.4], color: [0.98, 0.95, 0.90, 0.35] }, { at: [...at(-3.4, 2.9, 3.4), 2.0], color: [1.0, 0.78, 0.55, 0.35] }],
  };

  // ---- the tent remembers where it is going -------------------------------------------------
  let clock = 99, armed = true; const LENGTH = 9;
  room.fold = () => { if (clock < LENGTH) return false; clock = 0; armed = false; onFold?.(); return true; };
  Object.defineProperty(room, 'folding', { get: () => clock < LENGTH });
  Object.defineProperty(room, 'foldAmount', { get: () => fold.amount });

  room.update = (cam, dt, fwd, active) => {
    air.time += dt * 0.8; clock += dt; const t = air.time, [lx, lz] = TENT.toLocal(cam.x, cam.z), d = Math.hypot(lx, lz);
    if (active) { if (d > RING + 1.2) armed = true; if (armed && d < RING - 0.25 && clock > LENGTH) room.fold(); }
    fold.amount = clock < LENGTH ? smooth(0, 2.6, clock) * (1 - smooth(5.2, LENGTH - 0.2, clock)) : 0;
    const round = 1 - smooth(0.15, 0.8, fold.amount);
    for (const f of figures) { f.soft = Math.max(0.001, round); f.look.soft = round; }
    if (clock > LENGTH - 2.5 && clock < 90) room.beckon = true; air.lamps[2].color[3] += ((room.beckon ? 0.9 : 0.35) - air.lamps[2].color[3]) * Math.min(1, dt); air.lamps[2].at[3] = room.beckon ? 2.4 : 1.4;
    reach += ((room.beckon ? 1 : 0.0001) - reach) * Math.min(1, dt * 0.7); path.scale.z = reach; path.visible = reach > 0.01;
    lanterns.forEach((l, i) => { l.rotation.z = Math.sin(t * 0.9 + i * 1.7) * 0.07; l.rotation.x = Math.sin(t * 0.7 + i) * 0.05; l.scale.setScalar(1 - 0.97 * smooth(0.1, 0.7, fold.amount)); });
    air.lamps[0].color[3] = 0.4 + Math.sin(t * 3.1) * 0.02;
    for (const r of reliefs) r.update(cam);
    for (const f of figures) f.update(cam, t, dt, false, fwd);
    dog.update(cam, t, dt, round);
  };

  const walls = Array.from({ length: PANELS }, (_, i) => [Math.sin(i * STEP), Math.cos(i * STEP)]);
  room.collide = (x, z) => {
    [x, z] = doorway(ROSE_DOOR, -1, x, z, 1.6); [x, z] = doorway(LINE_DOOR, 1, x, z, 1.6);
    let [lx, lz] = TENT.toLocal(x, z);
    walls.forEach(([nx, nz], i) => { const over = lx * nx + lz * nz - (APOTHEM - 0.6), side = lx * nz - lz * nx; if (over > 0 && !((i === 0 || i === 3) && Math.abs(side) < 0.76)) { lx -= nx * over; lz -= nz * over; } });
    return TENT.toWorld(lx, lz);
  };
  return room;
}

// ---- the company -----------------------------------------------------------------------------
const FACES = {
  acrobat: { light: P.blush, dark: P.petal, accent: P.clay, iris: P.dusk, hair: P.wine, ...styles.bun(mix(P.wine, P.umber, 0.3)) },
  strongman: { light: P.dust, dark: P.clay, accent: P.petal, iris: P.umber, hair: P.wine, ...bare(P.dust) },
  harlequin: { light: P.chalk, dark: P.dust, accent: P.petal, iris: P.sage, hair: P.umber, ...bicorne(P.dusk, P.umber, P.chalk) },
};
const foot = (p, x, y, d, c) => p.poly([[x - 0.05, y + 0.07], [x + 0.045, y + 0.08], [x + 0.1 + d * 0.09, y + 0.02], [x + 0.07 + d * 0.09, y], [x - 0.05, y]], { c, s: 0.016, sc: RUST });
function palm(p, at, ang, c, s = 1) {
  p.push(at[0], at[1], 0.006, ang, s); const o = { c, s: 0.014, sc: RUST };
  p.poly([[-0.03, 0.035], [0.06, 0.045], [0.1, 0.01], [0.09, -0.035], [0.0, -0.045]], o);
  for (let i = 0; i < 3; i++) p.poly([[0.07, 0.036 - i * 0.026], [0.16 - i * 0.014, 0.034 - i * 0.034], [0.155 - i * 0.014, 0.01 - i * 0.034], [0.07, 0.012 - i * 0.026]], o); p.pop();
}
/** Fill a leaning quad [bottom-left, bottom-right, top-right, top-left] with a harlequin's diamonds. */
function diamonds(p, q, nx, ny, colors) {
  const f = (u, v) => { const a = [q[0][0] + (q[1][0] - q[0][0]) * u, q[0][1] + (q[1][1] - q[0][1]) * u], b = [q[3][0] + (q[2][0] - q[3][0]) * u, q[3][1] + (q[2][1] - q[3][1]) * u]; return [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v]; };
  const keep = p.soften; p.soften = false;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const u = (i + 0.5) / nx, v = (j + 0.5) / ny, w = 0.5 / nx, h = 0.5 / ny; p.poly([f(u - w, v), f(u, v + h), f(u + w, v), f(u, v - h)], { c: colors[(i + j) % colors.length], s: 0.009, sc: RUST, reg: 0, g: 0.08 }); }
  p.soften = keep;
}

const draws = {
  /** She keeps her balance on a star-painted ball, one arm out, a small parasol in the other hand. */
  acrobat(p, { a, t, fig }) {
    const sway = Math.sin(t * 0.9) * 0.09 + Math.sin(t * 1.7) * 0.03, roll = Math.sin(t * 0.9 - 0.6) * 0.3, R = 0.72, o = { s: 0.022, sc: RUST }, bx = -sway * 0.5;
    // The ball turns under her.
    p.disc(bx, R, R, R, { c: P.chalk, s: 0.028, sc: RUST, g: 0.28, ga: 0.8 }, 20);
    for (let i = 0; i < 4; i++) { const u = Math.sin(roll + i * 0.8 - 1.2), w = 0.16 * Math.cos(roll + i * 0.8 - 1.2) + 0.02; p.poly(ellipse(bx + u * R * 0.78, R, w * R, R * Math.sqrt(1 - u * u * 0.6) * 0.92, 14), { c: i % 2 ? P.petal : P.clay, s: 0.013, sc: RUST }); }
    const top = R * 2, hip = [sway * 0.35, top + 0.88], chest = [sway * 0.7, top + 1.38];
    // Long legs, one bent.
    limb(p, [hip[0] + 0.07, hip[1]], [bx + 0.2, top + 0.46], 0.075, 0.052, P.dusk, o); limb(p, [bx + 0.2, top + 0.46], [bx + 0.1, top + 0.03], 0.052, 0.032, P.dusk, o); foot(p, bx + 0.1, top - 0.03, 1, P.wine);
    limb(p, [hip[0] - 0.07, hip[1]], [bx - 0.09, top + 0.44], 0.075, 0.052, tint(P.dusk, 1.15), o); limb(p, [bx - 0.09, top + 0.44], [bx - 0.1, top + 0.03], 0.052, 0.032, tint(P.dusk, 1.15), o); foot(p, bx - 0.1, top - 0.03, -1, P.wine);
    // Tunic with a short full skirt.
    p.facet([[hip[0] - 0.12, hip[1] + 0.12], [hip[0] + 0.13, hip[1] + 0.12], [hip[0] + 0.3, hip[1] - 0.14], [hip[0] + 0.1, hip[1] - 0.2], [hip[0] - 0.1, hip[1] - 0.19], [hip[0] - 0.29, hip[1] - 0.12]], [P.petal, P.blush, P.clay], 2, { s: 0.024, sc: RUST, innerColor: P.clay });
    const x = a * 0.07; p.poly([[hip[0] - 0.12, hip[1] + 0.1], [hip[0] + x * 0.5, hip[1] + 0.08], [chest[0] + x, chest[1]], [chest[0] - 0.17, chest[1] - 0.05], [chest[0] - 0.16, chest[1] - 0.2]], { c: P.petal, ...o }); p.poly([[hip[0] + 0.13, hip[1] + 0.1], [hip[0] + x * 0.5, hip[1] + 0.08], [chest[0] + x, chest[1]], [chest[0] + 0.17, chest[1] - 0.05], [chest[0] + 0.17, chest[1] - 0.2]], { c: P.clay, ...o });
    neck(p, chest[1] - 0.02, 0.045, fig.look.light, a);
    fig.head(p, chest[0] + sway * 0.2, chest[1] + 0.295, 0.34, t, -sway * 0.6);
    p.push(0, 0, 0.05); const s = [chest[0], chest[1] - 0.08];
    limb(p, [s[0] - 0.05, s[1] - 0.01], [s[0] - 0.42, s[1] - 0.02 + sway * 0.6], 0.042, 0.034, P.blush, o); limb(p, [s[0] - 0.42, s[1] - 0.02 + sway * 0.6], [s[0] - 0.68, s[1] + 0.1 + sway], 0.034, 0.024, P.blush, o); palm(p, [s[0] - 0.7, s[1] + 0.11 + sway], 2.7, fig.look.light, 0.8);
    limb(p, [s[0] + 0.05, s[1] - 0.01], [s[0] + 0.4, s[1] - 0.06 - sway * 0.4], 0.042, 0.034, P.petal, o); const ph = [s[0] + 0.5, s[1] + 0.22 - sway * 0.5]; limb(p, [s[0] + 0.4, s[1] - 0.06 - sway * 0.4], ph, 0.034, 0.024, P.petal, o);
    // Parasol: ribs seen from below, rim seen from the side.
    p.push(ph[0], ph[1], 0.01, -0.18 - sway * 1.2); p.line([[0, -0.08], [0.0, 0.52]], 0.018, RUST);
    for (let i = 0; i < 6; i++) { const u0 = -0.42 + i * 0.14, u1 = u0 + 0.14, y = u => 0.4 - u * u * 0.5; p.poly([[0, 0.64], [u0, y(u0)], [(u0 + u1) / 2, y((u0 + u1) / 2) - 0.035], [u1, y(u1)]], { c: [P.chalk, P.petal, P.sage][i % 3], s: 0.014, sc: RUST }); }
    p.pop(); palm(p, ph, 1.4, fig.look.dark, 0.8); p.pop();
  },

  /** A very large, very quiet man on a bench, his weights beside him. */
  strongman(p, { a, t, fig }) {
    const br = Math.sin(t * 0.8) * 0.012, o = { s: 0.026, sc: RUST };
    p.poly([[-0.95, 0.56], [0.95, 0.58], [1.05, 0.42], [-1.05, 0.4]], { c: P.dust, ...o }); for (const x of [-0.8, 0.8]) p.poly([[x - 0.06, 0.42], [x + 0.06, 0.42], [x + 0.1, 0], [x - 0.05, 0]], { c: P.wine, ...o });
    // Barbell on the ground.
    p.line([[-1.25, 0.2], [-0.62, 0.22]], 0.04, RUST); for (const x of [-1.32, -0.6]) p.disc(x, 0.21, 0.2, 0.21, { c: x < -1 ? P.dusk : tint(P.dusk, 0.8), ...o }, 14);
    limb(p, [0.2, 0.66], [0.44, 0.62], 0.2, 0.17, P.clay, o); limb(p, [0.44, 0.64], [0.38, 0.1], 0.16, 0.1, P.dust, o); foot(p, 0.38, 0, 1, P.wine);
    limb(p, [-0.18, 0.66], [-0.42, 0.62], 0.2, 0.17, tint(P.clay, 0.88), o); limb(p, [-0.42, 0.64], [-0.36, 0.1], 0.16, 0.1, tint(P.dust, 0.92), o); foot(p, -0.36, 0, -1, P.wine);
    const x = a * 0.16;
    p.facet([[x * 0.4, 0.6], [-0.34, 0.6], [-0.5, 0.95], [-0.58, 1.32 + br], [-0.36, 1.52 + br], [x, 1.5 + br]], [P.clay, tint(P.clay, 1.12), P.petal], 2, { ...o, innerColor: P.wine }); p.facet([[x * 0.4, 0.6], [0.34, 0.6], [0.51, 0.95], [0.58, 1.31 + br], [0.35, 1.52 + br], [x, 1.5 + br]], [mix(P.clay, P.wine, 0.35), P.clay, mix(P.clay, P.wine, 0.5)], 2, { ...o, innerColor: P.wine });
    p.poly([[-0.3, 1.5 + br], [-0.12 + x, 1.24], [0.14 + x, 1.24], [0.3, 1.5 + br], [0.1 + x, 1.4], [-0.1 + x, 1.4]], { c: P.chalk, ...o });
    p.poly([[-0.17, 1.62], [0.17, 1.62], [0.27, 1.46], [0, 1.4], [-0.27, 1.46]], { c: fig.look.dark, ...o });
    fig.head(p, 0, 1.78 + br, 0.4, t, 0.02);
    p.push(0, 0, 0.05);
    for (const s of [-1, 1]) { const c = s < 0 ? P.dust : mix(P.dust, P.clay, 0.45); limb(p, [s * 0.46, 1.32 + br], [s * 0.7, 0.94], 0.155, 0.13, c, o); limb(p, [s * 0.7, 0.94], [s * 0.42, 0.72], 0.125, 0.075, c, o); palm(p, [s * 0.4, 0.71], s < 0 ? -0.5 : 3.6, c, 1.35); }
    p.pop();
  },

  /** Harlequin, all elbows, giving the pole some of his weight. */
  harlequin(p, { a, t, fig }) {
    const w = Math.sin(t * 0.55), lean = 0.15 + w * 0.02, o = { s: 0.02, sc: RUST }, suit = [P.petal, P.chalk, P.dusk, P.dust, P.sage];
    const leg = (hx, k, f, d) => { const q = [[k[0] - 0.062, k[1]], [k[0] + 0.062, k[1]], [hx + 0.085, 0.98], [hx - 0.085, 0.98]], r = [[f - 0.036, 0.09], [f + 0.04, 0.09], [k[0] + 0.062, k[1]], [k[0] - 0.062, k[1]]]; for (const z of [q, r]) { p.poly(z, { c: P.chalk, ...o }); diamonds(p, z, 2, 4, d ? suit : suit.slice(1)); p.poly(z, { c: null, ...o }); } foot(p, f, 0, d ? 1 : -1, P.wine); };
    leg(-0.09, [-0.17 - w * 0.03, 0.53], -0.14, 0); leg(0.08, [0.13 + w * 0.05, 0.55], 0.33 + w * 0.02, 1);
    p.push(0, 0.95, 0, lean); const br = Math.sin(t * 0.9) * 0.008, x = a * 0.08;
    const L = [[-0.17, -0.02], [x * 0.5, -0.03], [x, 0.56 + br], [-0.24, 0.5 + br]], R = [[x * 0.5, -0.03], [0.18, -0.02], [0.24, 0.5 + br], [x, 0.56 + br]];
    for (const [q, c] of [[L, suit], [R, [P.dusk, P.petal, P.dust, P.chalk]]]) { p.poly(q, { c: P.chalk, ...o }); diamonds(p, q, 3, 5, c); p.poly(q, { c: null, s: 0.026, sc: RUST }); }
    for (let i = 0; i < 9; i++) { const u = -0.2 + i * 0.05; p.poly([[u - 0.04, 0.6 + br], [u + 0.04, 0.6 + br], [u * 1.35 + 0.05, 0.47 + Math.abs(u) * 0.2], [u * 1.35 - 0.05, 0.48 + Math.abs(u) * 0.2]], { c: i % 2 ? P.chalk : tint(P.chalk, 0.88), s: 0.012, sc: RUST }); }
    p.poly([[-0.07, 0.5], [0.07, 0.5], [0.055, 0.76 + br], [-0.055, 0.76 + br]], { c: fig.look.dark, ...o });
    fig.head(p, 0, 0.86 + br, 0.38, t, -lean * 0.7);
    p.push(0, 0, 0.05);
    // Wherever he has turned to, his hand finds the real pole.
    const [ox, oz] = TENT.toWorld(-0.5, -0.2), ry = fig.group.rotation.y, px = clamp((ox - TENT.x) * Math.cos(ry) - (oz - TENT.z) * Math.sin(ry), -0.56, -0.2), hx = px + 0.66 * lean + 0.02, ex = Math.min(hx - 0.02, -0.34);
    limb(p, [-0.14, 0.42], [ex, 0.26], 0.055, 0.045, P.petal, o); limb(p, [ex, 0.26], [hx, 0.62], 0.045, 0.03, P.chalk, o); palm(p, [hx, 0.63], 1.75, fig.look.light, 0.9);      // hand on the pole
    limb(p, [0.16, 0.42], [0.44, 0.16], 0.055, 0.045, P.dusk, o); limb(p, [0.44, 0.16], [0.17, 0.02 + w * 0.01], 0.045, 0.03, P.dust, o); palm(p, [0.17, 0.02], 3.4, fig.look.dark, 0.9);    // hand on the hip
    p.pop(); p.pop();
  },
};

/** The dog has its own business in the ring. */
class Dog {
  constructor() { this.pen = new Pen(480, 3000); this.pen.soften = true; this.group = new THREE.Group(); this.group.add(this.pen.mesh(true)); this.face = 1; this.turn = 0; }
  update(cam, t, dt, round) {
    // Trot, stop, sniff: speed eases to nothing twice a lap.
    const s = t * 0.24, ang = s + Math.sin(s * 2) * 0.42, going = 1 + Math.cos(s * 2) * 0.84, r = 1.85 + Math.sin(s * 1.3) * 0.25;
    const [x, z] = TENT.toWorld(Math.sin(ang) * r, Math.cos(ang) * r), yaw = Math.atan2(cam.x - x, cam.z - z), hx = Math.cos(ang), hz = -Math.sin(ang);
    const [ax, az] = TENT.toWorld(0, 0), [bx, bz] = TENT.toWorld(hx, hz), side = (bx - ax) * Math.cos(yaw) - (bz - az) * Math.sin(yaw), want = side / Math.sqrt(side * side + 0.06);
    this.turn += (want - this.turn) * Math.min(1, dt * 3); this.x = x; this.z = z;
    const p = this.pen.begin(), g = t * 5.2, step = Math.min(1, going), k = this.turn, wide = 0.35 + 0.65 * Math.abs(k), d = k < 0 ? -1 : 1, o = { s: 0.018, sc: RUST }, sniff = 1 - smooth(0.1, 0.7, going); p.round = round;
    p.push(x, 0, z, 0, 1, 1, 0, yaw); p.push(0, 0, 0, 0, d * wide, 1);
    const leg = (hx, ph, c) => { const f = Math.sin(g + ph) * 0.07 * step; limb(p, [hx, 0.27], [hx + f * 0.4, 0.15], 0.032, 0.024, c, o); limb(p, [hx + f * 0.4, 0.15], [hx + f, 0.02 + Math.max(0, Math.cos(g + ph)) * 0.03 * step], 0.022, 0.018, c, o); };
    leg(-0.2, 0.6, P.dust); leg(0.17, 3.7, P.dust);
    p.poly([[-0.29, 0.3], [-0.26, 0.42], [0.0, 0.44], [0.22, 0.46], [0.27, 0.33], [0.15, 0.24], [-0.08, 0.27], [-0.24, 0.23]], { c: P.chalk, ...o }); p.poly([[-0.2, 0.42], [0.04, 0.44], [0.0, 0.32], [-0.16, 0.31]], { c: P.clay, s: 0.012, sc: RUST });
    leg(-0.22, 3.7, P.chalk); leg(0.2, 0.6, P.chalk);
    const wag = Math.sin(t * 7) * 0.05; p.line([[-0.27, 0.39], [-0.36, 0.47], [-0.4 + wag, 0.58]], 0.035, RUST);
    p.push(0.25, 0.44 - sniff * 0.12, 0.01, -sniff * 0.7 + Math.sin(t * 0.8) * 0.06);
    p.poly([[-0.07, -0.08], [-0.05, 0.12], [0.05, 0.17], [0.13, 0.1], [0.26, 0.04], [0.26, -0.02], [0.12, -0.05]], { c: P.chalk, ...o }); p.poly([[-0.03, 0.14], [-0.09, 0.06], [-0.08, -0.05], [-0.01, 0.0], [0.03, 0.1]], { c: P.clay, ...o }); p.disc(0.262, 0.015, 0.02, 0.02, { c: RUST, s: 0 }, 7);
    for (const [ex, ey, r2] of [[0.075, 0.085, 0.02], [0.135 - 0.05 * Math.abs(k), 0.062 + 0.05 * Math.abs(k), 0.015]]) { p.disc(ex, ey, r2 * 1.5, r2 * 1.2, { c: P.chalk, s: 0.008, sc: RUST }, 9); p.disc(ex, ey, r2 * 0.6, r2 * 0.7, { c: P.ink, s: 0 }, 7); }
    p.pop(); p.pop(); p.pop(); this.pen.end();
  }
}

// ---- furniture ---------------------------------------------------------------------------------
function bench(p) { // seat from above, legs from the front, end from the side
  const o = { s: 0.026, sc: RUST }; for (const x of [-0.66, 0.6]) { p.poly([[x - 0.07, 0.42], [x + 0.05, 0.42], [x + 0.08, 0], [x - 0.04, 0]], { c: P.clay, ...o }); p.poly([[x + 0.05, 0.42], [x + 0.15, 0.46], [x + 0.17, 0.07], [x + 0.08, 0]], { c: P.wine, ...o }); }
  p.poly([[-0.84, 0.4], [0.72, 0.4], [0.72, 0.5], [-0.84, 0.5]], { c: P.dust, ...o }); p.poly([[0.72, 0.4], [0.92, 0.48], [0.92, 0.58], [0.72, 0.5]], { c: P.clay, ...o }); p.poly([[-0.84, 0.5], [0.72, 0.5], [0.92, 0.63], [-0.64, 0.64]], { c: P.chalk, ...o }); p.line([[-0.7, 0.57], [0.78, 0.565]], 0.012, P.clay);
}
function drum(p) { const o = { s: 0.026, sc: RUST }; p.poly([[-0.34, 0.06], [0.34, 0.08], [0.36, 0.62], [-0.36, 0.6]], { c: P.petal, ...o }); for (let i = 0; i < 5; i++) p.poly([[-0.33 + i * 0.135, 0.1], [-0.265 + i * 0.135, 0.58], [-0.2 + i * 0.135, 0.1]], { c: i % 2 ? P.chalk : P.sage, s: 0.012, sc: RUST }); p.poly(ellipse(0, 0.63, 0.37, 0.14, 16), { c: P.chalk, ...o }); p.line([[-0.2, 0.7], [0.12, 0.62]], 0.026, P.clay); p.line([[0.2, 0.71], [-0.08, 0.6]], 0.026, P.clay); }
function hoops(p) { for (const [x, y, r, c] of [[-0.14, 0.46, 0.45, P.clay], [0.12, 0.41, 0.4, P.sage], [0.24, 0.33, 0.32, P.petal]]) { p.poly(ellipse(x, y, r * 0.8, r, 20), { c: null, s: 0.05, sc: RUST }); p.poly(ellipse(x, y, r * 0.8, r, 20), { c: null, s: 0.028, sc: c }); } }

function pole() {
  const p = new Pen(420), [x, z] = [POLE[0] - 0.5, POLE[1] - 0.2], top = 5.4;
  for (let f = 0; f < 6; f++) p.on(new THREE.Matrix4().makeRotationY(f * Math.PI / 3).setPosition(x + Math.sin(f * Math.PI / 3) * 0.13, 0, z + Math.cos(f * Math.PI / 3) * 0.13), k => { for (let i = 0; i < 15; i++) { const y = i * 0.38 + f * 0.063, c = i % 2 ? P.chalk : P.clay; k.poly([[-0.078, Math.max(0, y - 0.03)], [0.078, Math.max(0, y + 0.03)], [0.078, Math.min(top, y + 0.41)], [-0.078, Math.min(top, y + 0.35)]], { c, s: 0.01, sc: RUST, reg: 0 }); } });
  p.on(new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(x, 0.05, z), k => k.disc(0, 0, 0.32, 0.32, { c: P.wine, s: 0.025, sc: RUST }, 12));
  return p;
}
/** A painted cloth: nothing but a horizon. It hangs well away from the ring's centre. */
function backdrop() {
  const p = new Pen(430), a = -142 * Math.PI / 180, r = rng(14), W = 2.75;
  p.on(new THREE.Matrix4().makeRotationY(a + Math.PI).setPosition(Math.sin(a) * 6.15, 0.35, Math.cos(a) * 6.15), k => {
    const cloth = [[-W, 0], [W, 0.05], [W, 2.55], [-W, 2.6]]; k.poly(cloth, { c: P.chalk, s: 0.05, sc: RUST });
    k.poly([[-W + 0.1, 1.05], [W - 0.1, 1.12], [W - 0.1, 2.45], [-W + 0.1, 2.5]], { c: mix(P.dusk, P.blush, 0.62), s: 0, g: 0.35, ga: -1.57 });
    k.poly([[-W + 0.1, 1.03], [-1.6, 1.24], [-0.4, 1.12], [0.7, 1.3], [1.9, 1.14], [W - 0.1, 1.2], [W - 0.1, 0.9], [-W + 0.1, 0.88]], { c: mix(P.dusk, P.dust, 0.55), s: 0.016, sc: P.clay }); k.poly([[-W + 0.1, 0.12], [W - 0.1, 0.15], [W - 0.1, 1.02], [0.3, 0.96], [-W + 0.1, 1.0]], { c: P.dust, s: 0.018, sc: P.clay, g: 0.3, ga: 1.57 }); k.poly([[-W + 0.1, 0.12], [W - 0.1, 0.15], [1.2, 0.62], [-1.5, 0.52]], { c: P.petal, s: 0, g: 0.3 });
    for (let i = 0; i < 3; i++) k.line([[-2.3 + r(), 0.3 + i * 0.2], [1.2 + r(), 0.34 + i * 0.2]], 0.01, P.clay); k.disc(1.3, 1.82, 0.2, 0.2, { c: P.blush, s: 0.014, sc: P.clay }, 14);
    k.poly([[-W - 0.12, 2.52], [W + 0.12, 2.48], [W + 0.12, 2.62], [-W - 0.12, 2.68]], { c: P.clay, s: 0.03, sc: RUST });
  });
  return p;
}
function lantern(i, s) {
  const g = new THREE.Group(), p = new Pen(440 + i), o = { s: 0.018, sc: RUST }; p.soften = true; p.round = 1;
  for (let k = 0; k < 2; k++) p.on(new THREE.Matrix4().makeRotationY(k * Math.PI / 2 + i), q => { q.push(0, 0, 0, 0, s); q.line([[0, 0], [0.01, 2.6]], 0.016, RUST); q.poly([[-0.09, -0.02], [0.09, -0.02], [0.13, -0.09], [-0.13, -0.09]], { c: P.wine, ...o }); q.kind = 2; q.poly([[-0.13, -0.09], [0.13, -0.09], [0.19, -0.27], [0.12, -0.46], [-0.12, -0.46], [-0.19, -0.27]], { c: mix(P.candle, P.chalk, 0.35), ...o, g: 0.3 }); q.poly([[-0.045, -0.12], [0.045, -0.12], [0.07, -0.27], [0.045, -0.44], [-0.045, -0.44], [-0.07, -0.27]], { c: P.candle, s: 0.01, sc: P.ember }); q.kind = 0; q.poly([[-0.1, -0.46], [0.1, -0.46], [0.06, -0.53], [-0.06, -0.53]], { c: P.wine, ...o }); q.pop(); });
  g.add(p.mesh()); return g;
}

// ---- canvas ------------------------------------------------------------------------------------
function tent() {
  const p = new Pen(400, 16384), stripe = [[P.petal, P.blush], [P.chalk, mix(P.chalk, P.blush, 0.4)]];
  for (let i = 0; i < PANELS; i++) {
    const a = i * STEP, wall = new THREE.Matrix4().makeRotationY(a + Math.PI).setPosition(Math.sin(a) * WALL, 0, Math.cos(a) * WALL), W = HALF_W, door = i === 0 ? ARCH : i === 3 ? RECT : null;
    p.on(wall, k => {
      const n = 4;
      for (let j = 0; j < n; j++) { // cloth stripes, each secretly already cut into planes for the fold
        const x0 = -W + j * 2 * W / n, x1 = x0 + 2 * W / n, c = stripe[(i * n + j) % 2], sag = 0.03, y0 = door ? 2.52 : 0; k.z = 0;
        k.facet([[x0, y0], [x1, y0], [x1 + sag, 1.7 > y0 ? 1.7 : y0 + 0.05], [x1, H], [x0, H], [x0 + sag, 1.7 > y0 ? 1.7 : y0 + 0.05]], [c[0], mix(c[0], c[1], 0.25), tint(c[0], 0.97)], 3, { s: 0.024, sc: P.clay, inner: 0.02, innerColor: c[0], g: 0.14 }); // seams match the cloth until the fold inks them
      }
      if (door) { // the two halves of a panel either side of an opening
        const flip = q => q.map(([x, y]) => [-x, y]).reverse(), hole = flip(door), l = hole.slice(0, Math.ceil(hole.length / 2)), r = hole.slice(Math.floor(hole.length / 2)); k.z = 0;
        k.poly([[-W, 0], [hole[0][0], 0], ...l.slice(1), [l[l.length - 1][0], 2.54], [-W, 2.54]], { c: stripe[0][0], s: 0, g: 0.14 }); k.poly([r[0], ...r.slice(1), [W, 0], [W, 2.54], [r[0][0], 2.54]], { c: i === 3 ? stripe[1][0] : stripe[0][1], s: 0, g: 0.14 });
        if (i === 3) for (const s of [-1, 1]) k.poly([[s * 1.05, 0], [s * 1.62, 0], [s * 1.62, 2.54], [s * 1.05, 2.54]], { c: stripe[s < 0 ? 0 : 1][0], s: 0.02, sc: P.clay, g: 0.14 });
      }
      // Scalloped valance where wall meets roof.
      k.z = 0.03; for (let j = 0; j < 6; j++) { const x0 = -W + j * W / 3, w = W / 3; k.poly([[x0, H + 0.1], [x0 + w, H + 0.1], [x0 + w, H - 0.2], [x0 + w * 0.75, H - 0.33], [x0 + w * 0.25, H - 0.33], [x0, H - 0.2]], { c: (j + i) % 2 ? P.clay : P.chalk, s: 0.018, sc: RUST }); }
    });
    // Roof cloth: a triangle from the wall top to the king point.
    const n = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), up = new THREE.Vector3(0, APEX, 0).sub(new THREE.Vector3(n.x * WALL, H, n.z * WALL)), len = up.length(); up.normalize();
    const x = new THREE.Vector3(-Math.cos(a), 0, Math.sin(a)), z = new THREE.Vector3().crossVectors(x, up).normalize();
    p.on(new THREE.Matrix4().makeBasis(x, up, z).setPosition(n.x * WALL, H, n.z * WALL), k => {
      for (const s of [0, 1]) { const c = stripe[(i * 2 + s) % 2], b0 = s ? 0 : -W, b1 = s ? W : 0; k.z = 0; k.facet([[b0, 0], [b1, 0], [b1 * 0.52, len * 0.5], [b1 * 0.03, len * 0.985], [b0 * 0.03, len * 0.985], [b0 * 0.52, len * 0.5]], [tint(c[0], 0.9), mix(tint(c[0], 0.9), c[1], 0.25), tint(c[0], 0.86)], 3, { s: 0.022, sc: P.clay, inner: 0.024, innerColor: tint(c[0], 0.9), g: 0.24, ga: 1.57 }); }
    });
  }
  p.on(new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, WALL), k => { k.z = 0.02; archStones(k, 0.2, [P.dusk, P.chalk, P.dusk], 0.026); });
  p.on(new THREE.Matrix4().setPosition(0, 0, APOTHEM), k => reveal(k, -0.25, 0, P.dusk, tint(P.dusk, 0.8)));
  // The line door: one black line on the canvas, drawn by hand, corners overshooting.
  const a = LINE_ANGLE; p.on(new THREE.Matrix4().makeRotationY(a + Math.PI).setPosition(Math.sin(a) * WALL, 0, Math.cos(a) * WALL), k => { k.z = 0.03; k.line([[-0.62, 0.02], [-0.60, 0.8], [-0.63, 1.6], [-0.60, 2.44], [-0.2, 2.46], [0.25, 2.43], [0.62, 2.46], [0.60, 1.7], [0.63, 0.9], [0.61, 0.0]], 0.042, P.ink); k.line([[0.42, 1.12], [0.47, 1.15], [0.5, 1.1], [0.46, 1.06], [0.42, 1.09]], 0.026, P.ink); });
  p.on(new THREE.Matrix4().makeRotationY(a + Math.PI).setPosition(Math.sin(a) * APOTHEM, 0, Math.cos(a) * APOTHEM), k => reveal(k, 0, 0.25, P.paper, tint(P.paper, 0.92), RECT, 0));
  return p;
}
function ground(shadows) {
  const p = new Pen(410, 16384), r = rng(24);
  p.on(new THREE.Matrix4().makeRotationX(-Math.PI / 2), k => { // plane y is -z
    k.gap = 0.0005; const cols = [P.dust, mix(P.dust, P.chalk, 0.35), mix(P.dust, P.petal, 0.35), mix(P.dust, P.clay, 0.2)], S = 1.3, at = (i, j) => { const q = rng(i * 91 + j * 37 + 5); return [-9 + i * S + (q() - 0.5) * 0.8, -9 + j * S + (q() - 0.5) * 0.8]; };
    for (let i = 0; i < 14; i++) for (let j = 0; j < 14; j++) { const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; if (Math.hypot(q[0][0] + 0.6, q[0][1] + 0.6) > 8.6) continue; k.z = 0; k.poly(q, { c: r.pick(cols), s: 0.012, sc: P.clay, reg: 0, g: 0.18 }); }
    // Sawdust and its kerb.
    k.z = 0.006; k.gap = 0.0012; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, b = a + 6.283 / 12, R = RING; k.poly([[0, 0], [Math.cos(a) * R, Math.sin(a) * R], [Math.cos((a + b) / 2) * R * 1.02, Math.sin((a + b) / 2) * R * 1.02], [Math.cos(b) * R, Math.sin(b) * R]], { c: mix(P.ochreL, P.chalk, 0.35 + (i % 3) * 0.12), s: 0, g: 0.12, reg: 0 }); }
    for (let i = 0; i < 50; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 2.3, x = Math.cos(a) * d, y = Math.sin(a) * d; k.z = 0.024; k.poly([[x, y], [x + 0.05 + r() * 0.05, y + 0.02], [x + 0.03, y + 0.05]], { c: r.pick([P.ochre, P.dust, P.chalk]), s: 0 }); }
    for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283, b = a + 6.283 / 20 - 0.02, R0 = RING, R1 = RING + 0.3; k.z = 0.03; k.poly([[Math.cos(a) * R0, Math.sin(a) * R0], [Math.cos(a) * R1, Math.sin(a) * R1], [Math.cos((a + b) / 2) * R1 * 1.004, Math.sin((a + b) / 2) * R1 * 1.004], [Math.cos(b) * R1, Math.sin(b) * R1], [Math.cos(b) * R0, Math.sin(b) * R0]], { c: i % 2 ? P.clay : P.chalk, s: 0.022, sc: RUST }); }
    for (const [x, z, hw, len] of shadows) { const y = -z; k.z = 0.045; k.poly([[x - hw * 0.7, y - hw * 0.35], [x + hw * 0.7, y - hw * 0.3], [x + hw * 0.6 - len * 0.45, y - len * 0.55], [x - len * 0.55, y - len * 0.62], [x - hw * 0.6 - len * 0.45, y - len * 0.45]], { c: mix(P.wine, P.dust, 0.45), s: 0, g: 0.25 }); }
    // Blue from the room you came through.
    k.z = 0.05; k.poly([[-0.56, -7.0], [0.56, -7.0], [0.5, -5.9], [-0.35, -5.6]], { c: mix(P.dust, P.mist, 0.5), s: 0, g: 0.3 });
  });
  return p;
}
