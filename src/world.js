import * as THREE from 'three';
import { Pen, ellipse, cut } from './paint/pen.js';
import { Building, lettering, doorAt } from './buildings.js';
import { createFigure, Relief, bottle, glass } from './characters.js';
import { portalHouse, doorway } from './portal.js';
import { BLUE_DOOR, EXIT_DOOR } from './doors.js';
import { P, mix, tint, rng, clamp, smooth } from './palette.js';

export const STREET = { z0: 3, z1: -46, half: 3.0 };
export const PLAZA = { x: 0, z: -58, r: 11.6 };
/** Centre of the street: a gentle S that ends square on to the plaza. */
export const streetX = z => 1.5 * Math.sin(clamp(-z, 0, 46) * 0.1366) * smooth(-48, -36, z);
const SUN = [0.42, 0.30]; // ground offset of a shadow per metre of height

export function createWorld() {
  const root = new THREE.Group(), buildings = [], figures = [], reliefs = [], obstacles = [], shadows = [];
  const w = { root, buildings, figures, reliefs, obstacles, shadows, poles: [] };
  const add = o => { root.add(o.group || o); return o; };

  // ---- street houses ---------------------------------------------------------------------
  const skins = [
    { colors: [P.ochreL, P.sand, P.ochre], side: [P.sienna, P.brown], shutter: P.green, roof: P.terracotta },
    { colors: [P.roseL, P.cream, P.rose], side: [P.roseD, P.brown], shutter: P.blue, roof: P.sienna },
    { colors: [P.greyL, P.cream, P.greenG], side: [P.greyD, P.green], shutter: P.roseD, roof: P.terracotta },
    { colors: [P.ochre, P.terracotta, P.ochreL], side: [P.umber, P.brown], shutter: P.greenD, roof: P.brown },
    { colors: [P.cream, P.sand, P.greyL], side: [P.ochre, P.sienna], shutter: P.green, roof: P.sienna },
    { colors: [P.greenG, P.sand, P.greyL], side: [P.green, P.greyD], shutter: P.sienna, roof: P.terracotta },
  ];
  const street = (side, z, o, skin) => {
    const slope = (streetX(z - 0.5) - streetX(z + 0.5)), x = streetX(z) + side * 3.75;
    buildings.push(add(new Building({ x, z, ry: -side * Math.PI / 2 + Math.atan(slope), ...skins[skin], seed: Math.round(20 + z * -3 + side * 7), ...o })));
  };
  street(-1, 0.5, { w: 6.6, h: 6.4, leaves: 3 }, 0);   street(1, 1.2, { w: 6.2, h: 7.3, leaves: 3 }, 1);
  street(-1, -8.2, { w: 6.6, h: 7.4, leaves: 3, openDoor: true, door: 1 }, 1);
  street(1, -7.6, { w: 6.9, h: 5.9, leaves: 3 }, 2);
  street(-1, -16.6, { w: 6.2, h: 5.8, leaves: 3 }, 4); street(1, -16.4, { w: 6.6, h: 8.2, leaves: 3 }, 3);
  street(-1, -24.8, { w: 6.4, h: 8.0, leaves: 3 }, 5); street(1, -25.0, { w: 6.4, h: 6.2, leaves: 3, plainFlap: true }, 0);
  street(-1, -33.2, { w: 6.6, h: 6.3, leaves: 3 }, 3); street(1, -33.4, { w: 6.4, h: 7.2, leaves: 3 }, 4);
  street(-1, -41.4, { w: 6.2, h: 7.0, leaves: 3 }, 2); street(1, -41.6, { w: 6.2, h: 6.4, leaves: 3 }, 1);

  // ---- plaza ring ------------------------------------------------------------------------
  const ring = (deg, o, skin, R = 14.3) => {
    const a = deg * Math.PI / 180;
    buildings.push(add(new Building({ x: PLAZA.x + Math.sin(a) * R, z: PLAZA.z + Math.cos(a) * R, ry: a + Math.PI, door: 1, flap: 1.9, fold: 0.34, ...skins[skin], seed: 300 + deg, ...o })));
  };
  ring(44, { w: 8, h: 7.4, leaves: 3 }, 5); ring(82, { w: 8.4, h: 6.3, leaves: 4 }, 0); ring(119, { w: 7.6, h: 8.4, leaves: 3 }, 1);
  ring(149, { w: 4.6, h: 10.4, leaves: 2, door: 0 }, 2, 15.2); // at -149 stands the house with the blue door
  ring(-118, { w: 7.8, h: 6.6, leaves: 3 }, 4); ring(-44, { w: 8, h: 6.8, leaves: 3 }, 3);
  ring(180, { w: 11, h: 6.6, leaves: 4, flap: 1.6, fold: 0.2, ...skins[0], ground: cafeFront, extras: cafeExtras }, 0, 14.2);
  closeStreetEnd(root);

  const house = add(portalHouse()); w.house = house;

  // ---- people ----------------------------------------------------------------------------
  const person = (kind, x, z, facing, o = {}) => { const f = add(createFigure(kind, { x, z, facing, seed: 11 + figures.length * 2, ...o })); figures.push(f); obstacles.push([x, z, o.radius || 0.62]); shadows.push([x, z, 0.36, o.tall || 1.9]); return f; };
  const doorX = streetX(-8.2) - 3.18;
  person('fan', doorX + 0.12, -8.15, Math.PI / 2, { maxYaw: 1.05, bias: 0.12 });
  person('cane', streetX(-21) + 2.1, -20.9, -Math.PI / 2, { maxYaw: 0.95, bias: -0.1, radius: 0.95, tall: 1.6 });
  person('guitar', -3.6, -55.4, 0.75, { bias: 0.15, lookDown: 1, tall: 1.7 });
  person('cup', 2.5, -65.95, 0.35, { bias: -0.2, tall: 1.7 });
  person('chin', 4.55, -63.75, -0.3, { bias: 0.2, tall: 1.7 });
  person('waiter', -1.7, -68.5, 0.1, { bias: 0.1, tall: 2 });

  // ---- props -----------------------------------------------------------------------------
  const prop = (x, z, draw, o = {}) => { reliefs.push(add(new Relief({ x, z, draw, seed: 40 + reliefs.length * 3, ...o }))); if (o.r !== 0) obstacles.push([x, z, o.r || 0.5]); shadows.push([x, z, o.sw || 0.4, o.sh || 0.9]); };
  prop(3.35, -64.55, pen => table(pen, 0), { r: 0.6 });
  prop(5.3, -67.7, pen => table(pen, 1), { r: 0.6 }); prop(4.4, -68.1, emptyChair, { r: 0.4 }); prop(6.2, -68.1, emptyChair, { r: 0.4 });
  prop(6.9, -62.2, pen => table(pen, 2), { r: 0.6 }); prop(7.75, -62.6, emptyChair, { r: 0.4 });
  prop(8.0, -54.2, pen => tree(pen, 1), { r: 0.5, sw: 1.3, sh: 4.6 }); prop(-8.4, -62.0, pen => tree(pen, 2), { r: 0.5, sw: 1.3, sh: 4.2 });
  for (const [z, s, k] of [[-3.4, 1, 0], [-12.4, -1, 1], [-12.0, 1, 2], [-20.7, -1, 0], [-29.2, 1, 1], [-29.0, -1, 2], [-37.4, -1, 0], [-37.6, 1, 2], [-4.4, -1, 2]]) prop(streetX(z) + s * 2.5, z, pen => pot(pen, k), { r: 0.42, sw: 0.3, sh: 1 });
  prop(streetX(-15) - 2.7, -15.4, barrel, { r: 0.5 });

  add(laundry(-13.2, 5.0, 1)); add(laundry(-29.6, 5.4, 2)); add(laundry(-45.6, 5.6, 3));
  add(ground(shadows, buildings)); add(backRow()); add(seaView()); add(hill()); add(sky());

  w.update = (cam, t, dt, fwd) => {
    for (const b of buildings) b.update(cam);
    house.update(cam, dt); for (const r of reliefs) r.update(cam);
    for (const f of figures) f.dist = f.update(cam, t, dt, false, fwd);
  };
  return w;
}

/** Slide-friendly test: may a tourist stand here? */
export function walkable(x, z) {
  const d = Math.hypot(x - PLAZA.x, z - PLAZA.z);
  if (d < PLAZA.r) return true;
  const [lx, lz] = BLUE_DOOR.toLocal(x, z); // the apron in front of the two doors
  if (lz > 0.55 && lz < 5.2 && lx > -1.1 - lz * 0.3 && lx < 3.4) return true;
  for (const f of [BLUE_DOOR, EXIT_DOOR]) { const [a, b] = f.toLocal(x, z); if (Math.abs(a) < 0.76 && b > -0.8 && b < 1.5) return true; }
  return z < STREET.z0 && z > STREET.z1 - 4 && Math.abs(x - streetX(z)) < STREET.half - 0.35;
}

/** Slide along walls, squeeze through doors. (px, pz) is where the walker came from. */
/** The white door only exists once you have come out of it. */
export const exitDoor = { open: false };
export function streetCollide(x, z, px, pz) {
  if (!walkable(x, z)) { if (walkable(px, z)) x = px; else if (walkable(x, pz)) z = pz; else { x = px; z = pz; } }
  let q = doorway(BLUE_DOOR, 1, x, z, 0.98); q = doorway(EXIT_DOOR, 1, q[0], q[1], 0.98, !exitDoor.open);
  return walkable(q[0], q[1]) ? q : [px, pz];
}

// ---- the café ------------------------------------------------------------------------------
function cafeFront(pen, i, w, H, r) {
  if (i === 1) return doorAt(pen, w * 0.5, w * 0.3, 2.35, P.greenD, r, true);
  pen.poly([[w * 0.08, 0.5], [w * 0.92, 0.46], [w * 0.9, 2.3], [w * 0.1, 2.36]], { c: P.greenD, s: 0.05 });
  pen.poly([[w * 0.16, 0.95], [w * 0.84, 0.92], [w * 0.82, 2.2], [w * 0.18, 2.24]], { c: tint(P.blue, 0.6), s: 0.035, g: 0.4 });
  pen.poly([[w * 0.16, 0.95], [w * 0.55, 0.94], [w * 0.36, 2.23], [w * 0.18, 2.24]], { c: P.ochreL, s: 0.02, g: 0.35 });
  for (let k = 0; k < 3; k++) bottle(pen, w * (0.3 + k * 0.17), 0.98, 1.7 - k * 0.2, [P.green, P.roseD, P.ochre][k]);
}
function cafeExtras(b) {
  const pen = new Pen(808);
  pen.shard = (x, y) => y > 2.95 ? [0, 3.6] : [Math.round(x / 1.45) * 1.45, 2.3]; // the sign stays in one piece
  // Awning: stripes seen from above, scalloped edge seen from the front.
  pen.push(0, 2.92, 0.1, 0, 1, 1, -1.05);
  for (let i = 0; i < 14; i++) { const a = -5.0 + i * 0.715; pen.poly([[a, 0], [a + 0.72, 0], [a + 0.78, -1.75], [a - 0.05, -1.75]], { c: i % 2 ? P.cream : P.rose, s: 0.035 }); }
  pen.pop();
  pen.push(0, 2.05, 1.6);
  for (let i = 0; i < 14; i++) { const a = -5.05 + i * 0.724; pen.poly([[a, 0.03], [a + 0.73, 0.03], [a + 0.7, -0.2], [a + 0.37, -0.36], [a + 0.04, -0.2]], { c: i % 2 ? P.sand : P.roseD, s: 0.03 }); }
  pen.pop();
  // The sign, on a plank that leans out.
  pen.push(0, 3.42, 0.24, 0.02);
  pen.facet([[-2.3, -0.42], [2.25, -0.36], [2.4, 0.95], [-2.45, 0.86]], [P.greenD, P.green, tint(P.greenD, 0.8)], 2, { s: 0.07 });
  lettering(pen, 'CAF´E', -1.52, -0.12, 0.62, 0.14, P.cream);
  pen.pop();
  b.group.add(pen.mesh());
}

function table(pen, k) {
  pen.poly([[-0.04, 0.72], [0.05, 0.72], [0.04, 0.1], [-0.03, 0.1]], { c: P.greyD, s: 0.018 });
  for (const s of [-1, 1]) pen.poly([[0, 0.16], [s * 0.26, 0.03], [s * 0.27, 0], [0, 0.07]], { c: P.greyD, s: 0.018 });
  // Top tipped toward you: the still-life trick of showing plan and elevation together.
  const top = ellipse(0, 0.84, 0.5, 0.21, 16);
  pen.poly(top.map(p => [p[0], p[1] - 0.05]), { c: P.umber, s: 0.025 });
  const [a, b] = cut(top, 0.06, 0.84, 1.2);
  pen.poly(a, { c: P.cream, s: 0.02 }); pen.poly(b, { c: [P.roseL, P.greyL, P.ochreL][k], s: 0.02 });
  pen.poly(top, { c: null, s: 0.03 });
  if (k === 0) {
    pen.poly([[-0.38, 0.8], [-0.12, 0.7], [0.0, 0.82], [-0.24, 0.93]], { c: P.sand, s: 0.016 });
    for (let i = 0; i < 4; i++) pen.line([[-0.31 + i * 0.045, 0.82 + i * 0.022], [-0.13 + i * 0.03, 0.745 + i * 0.022]], 0.009, P.greyD);
    bottle(pen, 0.04, 0.88, 1.1, P.green); glass(pen, 0.24, 0.8, 0.95);
  } else if (k === 1) { bottle(pen, -0.16, 0.86, 1.15, P.roseD); glass(pen, 0.05, 0.8, 1, P.ochre); pear(pen, 0.24, 0.82); }
  else { glass(pen, -0.2, 0.84, 1.1); pear(pen, 0.02, 0.8); pear(pen, 0.18, 0.86); }
}
function pear(pen, x, y) { pen.push(x, y); pen.poly([[-0.06, 0], [-0.075, 0.06], [-0.025, 0.12], [-0.01, 0.17], [0.0, 0]], { c: P.ochreL, s: 0.016 }); pen.poly([[0, 0], [-0.01, 0.17], [0.03, 0.12], [0.07, 0.05], [0.05, 0]], { c: P.greenG, s: 0.016 }); pen.line([[0, 0.17], [0.03, 0.23]], 0.016); pen.pop(); }
function emptyChair(pen) {
  pen.poly([[-0.2, 0.44], [-0.25, 1.0], [0.24, 1.03], [0.2, 0.44]], { c: P.ochre, s: 0.028 });
  pen.poly([[-0.13, 0.56], [-0.16, 0.9], [0.16, 0.92], [0.13, 0.56]], { c: P.brown, s: 0.018 });
  for (const [x, k] of [[-0.2, -0.05], [0.18, 0.05], [-0.08, 0], [0.1, 0]]) pen.poly([[x - 0.02, 0.45], [x + 0.03, 0.45], [x + k + 0.02, 0], [x + k - 0.02, 0]], { c: P.umber, s: 0.016 });
  pen.poly([[-0.26, 0.48], [0.24, 0.5], [0.3, 0.38], [-0.3, 0.36]], { c: P.ochreL, s: 0.024 });
}
function pot(pen, k) {
  pen.poly([[-0.2, 0], [0.02, 0], [0.02, 0.44], [-0.27, 0.42]], { c: P.terracotta, s: 0.03 }); pen.poly([[0.02, 0], [0.19, 0.02], [0.27, 0.44], [0.02, 0.44]], { c: P.sienna, s: 0.03 });
  pen.poly([[-0.31, 0.4], [0.31, 0.42], [0.3, 0.54], [-0.31, 0.52]], { c: tint(P.terracotta, 1.15), s: 0.03 });
  const r = rng(k + 5);
  for (let i = 0; i < 9; i++) { const a = 0.35 + i * 0.3, l = r.range(0.5, 0.85), x = Math.cos(a) * l * 0.75, y = 0.52 + Math.sin(a) * l; pen.poly([[0, 0.5], [x * 0.45 - 0.1, 0.5 + (y - 0.5) * 0.6], [x, y], [x * 0.6 + 0.08, 0.5 + (y - 0.5) * 0.45]], { c: r.pick([P.green, P.greenG, P.greenD]), s: 0.024 }); }
  if (k) for (let i = 0; i < 7; i++) { const x = r.range(-0.42, 0.42), y = r.range(0.85, 1.32); pen.poly([[x - 0.09, y], [x, y - 0.08], [x + 0.1, y + 0.01], [x + 0.02, y + 0.1]], { c: k === 1 ? r.pick([P.rose, P.roseL]) : r.pick([P.roseD, P.cream]), s: 0.022 }); }
}
function barrel(pen) {
  pen.facet([[-0.3, 0], [0.3, 0], [0.4, 0.5], [0.32, 1.0], [-0.32, 1.0], [-0.4, 0.5]], [P.brown, P.ochre, P.umber], 3, { s: 0.035 });
  pen.poly([[-0.38, 0.28], [0.38, 0.3], [0.39, 0.38], [-0.39, 0.36]], { c: P.greyD, s: 0.02 }); pen.poly([[-0.38, 0.7], [0.37, 0.72], [0.36, 0.8], [-0.37, 0.78]], { c: P.greyD, s: 0.02 });
  pen.poly(ellipse(0, 1.0, 0.33, 0.13, 12), { c: P.ochreL, s: 0.03 }); pear(pen, -0.08, 1.0); pear(pen, 0.1, 0.96);
}
function tree(pen, k) {
  pen.poly([[-0.17, 0], [0.02, 0], [0.04, 1.6], [-0.3, 2.7], [-0.36, 2.6], [-0.1, 1.5]], { c: P.brown, s: 0.045 });
  pen.poly([[0.02, 0], [0.2, 0.02], [0.16, 1.5], [0.42, 2.6], [0.3, 2.7], [0.04, 1.7]], { c: P.umber, s: 0.045 });
  const r = rng(k * 9);
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4, l = Math.sqrt(i / 17), x = Math.cos(a) * l * 1.35, y = 3.6 + Math.sin(a) * l * 1.0, s = r.range(0.5, 0.8), t = r() * 3;
    pen.push(x, y, 0.03, t);
    pen.poly([[-s, -s * 0.3], [s * 0.2, -s * 0.7], [s, s * 0.1], [s * 0.1, s * 0.6]], { c: r.pick([P.green, P.greenG, P.greenD, P.green, mix(P.greenG, P.ochreL, 0.5)]), s: 0.04, g: 0.28 });
    pen.line([[-s * 0.7, -s * 0.15], [s * 0.75, s * 0.08]], 0.025, P.greenD);
    pen.pop();
  }
}

// ---- washing lines across the street -------------------------------------------------------
function laundry(z, y, k) {
  const pen = new Pen(500 + k), x0 = streetX(z) - 3.9, x1 = streetX(z) + 3.9, sag = u => y - Math.sin(u * Math.PI) * 0.55, r = rng(k * 7), g = new THREE.Group();
  g.position.set(0, 0, z);
  pen.line(Array.from({ length: 15 }, (_, i) => [x0 + (x1 - x0) * i / 14, sag(i / 14)]), 0.035);
  let u = 0.1;
  while (u < 0.84) {
    const wd = r.range(0.65, 1.15), x = x0 + (x1 - x0) * u, top = sag(u), h = r.range(0.75, 1.25), c = r.pick([P.cream, P.rose, P.roseL, P.blueL, P.ochreL, P.cream]);
    pen.sway = yy => Math.max(0, top - yy);
    if (r() < 0.4) pen.poly([[x, top], [x + wd, top - 0.04], [x + wd + 0.28, top - 0.42], [x + wd + 0.05, top - 0.5], [x + wd - 0.02, top - h], [x + 0.03, top - h + 0.03], [x - 0.05, top - 0.48], [x - 0.27, top - 0.38]], { c, s: 0.045 });
    else pen.facet([[x, top], [x + wd, top - 0.04], [x + wd - 0.05, top - h], [x + 0.04, top - h * 0.94]], [c, tint(c, 0.85)], 1, { s: 0.045 });
    pen.sway = null;
    u += (wd + r.range(0.5, 0.7)) / (x1 - x0);
  }
  g.add(pen.mesh());
  return g;
}

/** An arch closes the street behind the starting point. */
function closeStreetEnd(root) {
  const pen = new Pen(77);
  pen.on(new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, 5.2), p => {
    p.facet([[-5, 0], [5, 0], [5.2, 6.4], [1, 7.4], [-5.2, 6.8]], [P.sand, P.ochreL, P.ochre, P.greyL], 6, { s: 0.09, inner: 0.03 });
    doorAt(p, 0, 1.35, 3.6, P.greenD, rng(3));
  });
  root.add(pen.mesh());
}

// ---- ground: one broken plane --------------------------------------------------------------
function ground(shadows, buildings) {
  const pen = new Pen(900), r = rng(12), flat = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
  const inShade = (x, z) => {
    for (const b of buildings) for (let h = 0.4; h < b.h; h += 0.8) {
      const dx = x + SUN[0] * h * -1 - b.x, dz = z + SUN[1] * h * -1 - b.z, along = dx * b.fz - dz * b.fx, out = dx * b.fx + dz * b.fz;
      if (Math.abs(along) < b.w / 2 && out < 0.1 && out > -4) return true;
    }
    return false;
  };
  pen.on(flat, p => {
    p.gap = 0.0006;
    const S = 1.55, X = 13, nx = Math.ceil(36 / S), nz = Math.ceil(90 / S);
    const at = (i, j) => { const q = rng(i * 734 + j * 91 + 7); return [-18 + i * S + (q() - 0.5) * S * 0.85, -8 + j * S + (q() - 0.5) * S * 0.85]; };
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const quad = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      const cx = quad.reduce((s, q) => s + q[0], 0) / 4, cz = -quad.reduce((s, q) => s + q[1], 0) / 4;
      const pd = Math.hypot(cx - PLAZA.x, cz - PLAZA.z), onStreet = Math.abs(cx - streetX(cz)) < 13 && cz > -50;
      if (!onStreet && pd > 17) continue;
      for (const t of r() < 0.6 ? cut(quad, cx, -cz, r() * 3.14) : [quad]) {
        const mx = t.reduce((s, q) => s + q[0], 0) / t.length, mz = -t.reduce((s, q) => s + q[1], 0) / t.length;
        const plaza = Math.hypot(mx - PLAZA.x, mz - PLAZA.z) < 13;
        let c = plaza ? r.pick([P.sand, P.cream, P.ochreL, P.greyL, P.roseL, P.sand]) : r.pick([P.ochreL, P.sand, P.greyL, P.greyL, P.roseL, P.sand, P.ochre, P.greenG]);
        if (inShade(mx, mz)) c = mix(c, r.pick([P.umber, P.greyD, P.brown]), 0.52);
        p.z = 0; // tiles sit side by side, not on top of each other
        p.poly(t, { c, s: 0.02, sc: P.umber, g: 0.2, reg: 0.02, brushScale: 0.6 });
      }
    }
    // A rosette marks the middle of the plaza.
    p.gap = 0.0015; p.z = 0.004;
    const cx = PLAZA.x, cy = -PLAZA.z, cols = [P.rose, P.cream, P.greenG, P.ochre, P.cream, P.blueL, P.roseD, P.sand];
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * 6.283, b = (i + 1) / 16 * 6.283, o = i % 2 ? 2.7 : 3.15;
      p.poly([[cx + Math.cos(a) * 1.25, cy + Math.sin(a) * 1.25], [cx + Math.cos(a) * o, cy + Math.sin(a) * o], [cx + Math.cos(b) * (5.85 - o), cy + Math.sin(b) * (5.85 - o)], [cx + Math.cos(b) * 1.25, cy + Math.sin(b) * 1.25]], { c: cols[i % 8], s: 0.045 });
      p.poly([[cx, cy], [cx + Math.cos(a) * 1.25, cy + Math.sin(a) * 1.25], [cx + Math.cos(b) * 1.25, cy + Math.sin(b) * 1.25]], { c: cols[(i * 3 + 1) % 8], s: 0.035 });
    }
    // Painted shadows of people and things.
    for (const [x, z, hw, h] of shadows) {
      const dx = SUN[0] * h, dy = -SUN[1] * h, y = -z;
      p.z = 0.062;
      p.poly([[x - hw * 0.5, y - hw * 0.7], [x + hw * 0.6, y + hw * 0.6], [x + dx + hw * 0.8, y + dy + hw * 0.5], [x + dx * 1.12, y + dy * 1.12 - hw * 0.4], [x + dx * 0.8 - hw * 0.6, y + dy - hw * 0.7]], { c: mix(P.umber, P.ochre, 0.32), s: 0.02, sc: P.umber, g: 0.25 });
    }
  });
  return pen.mesh();
}

/** Plain gable ends behind the street, so every gap between houses holds another picture plane. */
function backRow() {
  const pen = new Pen(930), r = rng(71), cols = [P.greyL, P.sand, P.greenG, P.roseL, P.ochreL, P.grey];
  for (const side of [-1, 1]) for (let i = 0; i < 9; i++) {
    const z = 4 - i * 4.9, x = side * r.range(9.5, 12), w = r.range(2.4, 3.2), h = r.range(5, 8.5), c = r.pick(cols);
    pen.on(new THREE.Matrix4().makeRotationY(-side * r.range(1.1, 1.9)).setPosition(x, 0, z), p => {
      p.facet([[-w, 0], [w, 0], [w, h], [w * r.range(-0.3, 0.3), h + r.range(0.8, 1.8)], [-w, h * 0.95]], [c, tint(c, 0.86), mix(c, P.ochre, 0.4), tint(c, 1.08)], 4, { s: 0.09, inner: 0.03 });
      for (const wy of [2.0, 4.4]) p.poly([[-0.9, wy], [0.2, wy + 0.05], [0.15, wy + 1.4], [-0.95, wy + 1.3]], { c: r.pick([P.greyD, P.blue, P.umber]), s: 0.06 });
    });
  }
  return pen.mesh();
}

// ---- the open side of the plaza ------------------------------------------------------------
function seaView() {
  const pen = new Pen(950), a = -82 * Math.PI / 180, at = R => new THREE.Matrix4().makeRotationY(a + Math.PI).setPosition(PLAZA.x + Math.sin(a) * R, 0, PLAZA.z + Math.cos(a) * R);
  pen.on(at(13), p => {
    for (let i = 0; i < 7; i++) { const x = -5.2 + i * 1.5; p.facet([[x, 0], [x + 1.5, 0], [x + 1.48, 0.86 + (i % 2) * 0.08], [x + 0.02, 0.92 - (i % 2) * 0.08]], [P.greyL, P.sand, P.cream], 1, { s: 0.045 }); }
    p.poly([[-5.4, 0.86], [5.5, 0.9], [5.5, 1.08], [-5.4, 1.05]], { c: P.cream, s: 0.045 });
  });
  pen.on(at(55), p => {
    const r = rng(8);
    for (let j = 0; j < 7; j++) for (let i = 0; i < 16; i++) { const x = -48 + i * 6 + r() * 3, y = -7 + j * 1.4; p.poly([[x, y], [x + 7, y + r.range(-0.3, 0.3)], [x + 6.5, y + 1.6], [x - 0.5, y + 1.5]], { c: mix(r.pick([P.blue, P.blueL, P.green, P.blue]), P.greenG, r() * 0.4), s: 0.07, sc: P.greyD }); }
    for (const [x, s] of [[-7, 1], [9, 0.7]]) { p.push(x, 2.2, 1, 0, s); p.poly([[0, 0.6], [0.1, 6], [3, 1.1]], { c: P.cream, s: 0.14 }); p.poly([[-0.2, 0.7], [0, 5], [-2, 1]], { c: P.roseL, s: 0.14 }); p.poly([[-2.4, 0.5], [3.2, 0.6], [2.2, -0.5], [-1.6, -0.5]], { c: P.umber, s: 0.14 }); p.pop(); }
  });
  return pen.mesh();
}

/** Stacked houses climb the hill behind the plaza, each a front, a side and a roof on one plane. */
function hill() {
  const pen = new Pen(970), r = rng(31);
  const house = (x, y, z, s) => pen.on(new THREE.Matrix4().makeRotationY(Math.atan2(PLAZA.x - x, PLAZA.z + 20 - z)).setPosition(x, y, z), p => {
    const w = s * r.range(0.8, 1.2), h = s * r.range(0.9, 1.6), d = s * r.range(0.4, 0.7), k = r.range(0.15, 0.4) * s, f = r() < 0.5 ? 1 : -1, c = r.pick([P.sand, P.ochreL, P.cream, P.roseL, P.greyL, P.ochre]);
    const m = q => q.map(([a, b]) => [a * f, b]);
    p.poly(m([[0, 0], [w, 0], [w, h], [0, h * 1.05]]), { c, s: 0.12 });
    p.poly(m([[0, 0], [-d, k], [-d, h * 0.95 + k], [0, h * 1.05]]), { c: tint(mix(c, P.brown, 0.4), 0.9), s: 0.12 });
    p.poly(m([[0, h * 1.05], [w, h], [w - d * 0.7, h + k * 1.5], [-d, h * 0.95 + k]]), { c: r.pick([P.terracotta, P.sienna, P.rose, P.brown]), s: 0.12 });
    p.poly(m([[w * 0.3, h * 0.45], [w * 0.55, h * 0.45], [w * 0.55, h * 0.75], [w * 0.3, h * 0.77]]), { c: P.greyD, s: 0.07 });
  });
  const slab = (R, y0, y1, cols, seed) => { // faceted hillside
    const q = rng(seed);
    for (let i = 0; i < 22; i++) {
      const a = Math.PI * (0.42 + i * 0.053), x = PLAZA.x + Math.sin(a) * R, z = PLAZA.z + Math.cos(a) * R, env = Math.pow(Math.sin(i / 21 * Math.PI), 0.7);
      pen.on(new THREE.Matrix4().makeRotationY(a + Math.PI).setPosition(x, 0, z), p => p.facet([[-R * 0.1, y0], [R * 0.1, y0], [R * 0.1, 4 + y1 * env * q.range(0.75, 1.05)], [-R * 0.1, 4 + y1 * env * q.range(0.75, 1.05)]], cols, 3, { s: 0.14, inner: 0.05 }));
    }
  };
  slab(58, -2, 23, [mix(P.greenG, P.blueL, 0.5), P.greyL, mix(P.ochre, P.grey, 0.5)], 4);
  slab(42, -2, 12, [P.greenG, P.ochre, P.green, P.sand], 5);
  slab(29, -2, 6, [P.green, P.ochre, P.brown, P.greenG], 6);
  for (let row = 0; row < 5; row++) for (let i = 0; i < 13; i++) {
    const a = Math.PI * (0.56 + (i + r() * 0.7) * 0.068), R = 26 + row * 5.5, env = Math.sin(clamp((a / Math.PI - 0.5), 0, 1) * Math.PI);
    if (row > 2 && env < 0.6) continue;
    house(PLAZA.x + Math.sin(a) * R, 2.5 + row * 3.3 * env, PLAZA.z + Math.cos(a) * R, r.range(2.6, 3.8));
  }
  // Bell tower
  pen.on(new THREE.Matrix4().setPosition(5.5, 5, PLAZA.z - 29), p => {
    p.poly([[0, 0], [3, 0], [3, 13], [0, 13.6]], { c: P.ochreL, s: 0.15 }); p.poly([[0, 0], [-1.7, 1], [-1.7, 13], [0, 13.6]], { c: P.sienna, s: 0.15 });
    p.poly([[0.8, 9.4], [2.2, 9.4], [2.2, 11.6], [1.5, 12.3], [0.8, 11.7]], { c: P.greyD, s: 0.12 }); p.poly([[1.1, 10], [1.9, 10], [1.7, 11.2], [1.3, 11.2]], { c: P.ochre, s: 0.08 });
    p.poly([[-0.1, 13.6], [3.2, 13], [1.2, 18]], { c: P.terracotta, s: 0.15 }); p.poly([[-0.1, 13.6], [-1.8, 13], [1.2, 18]], { c: P.roseD, s: 0.15 });
    p.line([[1.2, 18], [1.25, 20]], 0.16); p.line([[0.6, 19.2], [1.9, 19.3]], 0.14);
  });
  for (let i = 0; i < 9; i++) { // cypresses
    const a = Math.PI * (0.6 + i * 0.1), R = 24 + (i % 3) * 4, h = r.range(7, 10);
    pen.on(new THREE.Matrix4().makeRotationY(a + Math.PI).setPosition(Math.sin(a) * R, 1, PLAZA.z + Math.cos(a) * R), p => { p.poly([[-0.9, 0], [0, 0], [0.1, h], [-0.7, h * 0.5]], { c: P.green, s: 0.12 }); p.poly([[0, 0], [0.9, 0.2], [0.8, h * 0.45], [0.1, h]], { c: P.greenD, s: 0.12 }); });
  }
  return pen.mesh();
}

/** The sky is a dome of overlapping planes around a sun that has been broken and re-set. */
function sky() {
  const pen = new Pen(990, 16384), r = rng(55), R = 150; pen.kind = 2; pen.gap = 0.05;
  const cols = [P.blueL, P.greyL, P.sand, P.cream, mix(P.blueL, P.cream, 0.5), P.roseL, P.ochreL], at = (i, j) => { const q = rng((i % 22) * 57 + j * 333 + 3); return [(i + (q() - 0.5) * 0.7) / 22 * Math.PI * 2, j === 0 ? -0.12 : j === 7 ? 1.5 : (j + (q() - 0.5) * 0.6) * 0.21]; };
  const plane = (az, el, fn) => { const n = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), n, new THREE.Vector3(0, 1, 0)).setPosition(n.multiplyScalar(R).add(new THREE.Vector3(0, 0, -30))); pen.on(m, fn); };
  for (let i = 0; i < 22; i++) for (let j = 0; j < 7; j++) {
    const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; for (const k of [1, 2]) if (q[k][0] < q[0][0] - 3) q[k] = [q[k][0] + Math.PI * 2, q[k][1]];
    const az = q.reduce((s, p) => s + p[0], 0) / 4, el = q.reduce((s, p) => s + p[1], 0) / 4;
    plane(az, el, p => {
      const poly = q.map(([a, e]) => [Math.sin(a - az) * Math.cos(e) * R * 1.06, (Math.sin(e) * Math.cos(el) - Math.cos(e) * Math.sin(el) * Math.cos(a - az)) * R * 1.06]);
      const low = clamp(1 - el / 0.7, 0, 1);
      for (const f of r() < 0.55 ? cut(poly, 0, 0, r() * 3.14) : [poly]) p.poly(f, { c: mix(r.pick(cols), r.pick([P.cream, P.ochreL, P.roseL]), low * 0.55), s: 0.28, sc: mix(P.grey, P.umber, 0.4), g: 0.16, reg: 0.2, brushScale: 0.05 });
    });
  }
  plane(2.72, 0.42, p => {
    p.push(0, 0, 4);
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, l = i % 2 ? 24 : 18; p.poly([[Math.cos(a) * 11.5, Math.sin(a) * 11.5], [Math.cos(a + 0.24) * l, Math.sin(a + 0.24) * l], [Math.cos(a + 0.42) * 11.5, Math.sin(a + 0.42) * 11.5]], { c: i % 2 ? P.ochreL : P.roseL, s: 0.32, brushScale: 0.05 }); }
    const [a, b] = cut(ellipse(0, 0, 10, 10, 18), 1, 0, 1.1);
    p.poly(a, { c: P.cream, s: 0.4, brushScale: 0.05 }); p.poly(b.map(([x, y]) => [x + 0.9, y - 1.1]), { c: P.ochreL, s: 0.4, brushScale: 0.05 });
    p.pop();
  });
  const m = pen.mesh(); m.frustumCulled = false; m.renderOrder = 5;
  return m;
}
