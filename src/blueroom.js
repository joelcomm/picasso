import * as THREE from 'three';
import { Pen, ellipse, cut } from './paint/pen.js';
import { Figure, Relief, limb, neck, torso, shoe } from './characters.js';
import { styles, beard } from './face.js';
import { reveal, archStones, doorway, lightPath } from './portal.js';
import { ARCH, HALF, BLUE_DOOR as DOOR, ROSE_DOOR } from './doors.js';
import { P, mix, tint, rng, smooth, clamp } from './palette.js';

/**
 * THE BLUE ROOM
 * Built in door-local space (see portal.js): x across, z from 0 at the threshold to -9.2 at the window.
 * Everything here is taller, slower and colder. Two things are warm: a candle, and one lit window far away.
 */
export const ROOM = { x0: -2.45, x1: 2.45, z1: -8.35, w: 2.9, d: 9.2, h: 6.5 };
const toLocal = (x, z) => DOOR.toLocal(x, z), toWorld = (x, z) => DOOR.toWorld(x, z);
const GUITAR = [1.8, -4.7], SLEEP = [-1.55, -3.5], SHAWL = [-1.95, -7.55];
const yaw = DOOR.yaw, wood = [P.cobalt, P.deep, P.slate, P.steel];

export function createBlueRoom(onRemember) {
  const scene = new THREE.Scene(), set = new THREE.Group(); set.applyMatrix4(DOOR.matrix()); scene.add(set);
  const figures = [], reliefs = [], obstacles = [], shadows = [];
  const room = { scene, figures, reliefs, obstacles };

  const person = (kind, [lx, lz], facing, o) => {
    const [x, z] = toWorld(lx, lz), f = new Figure({ name: kind, draw: draws[kind], face: FACES[kind], x, z, facing: yaw + facing, seed: 61 + figures.length * 4, calm: 0.36, ...o });
    f.look.sad = 1; figures.push(f); scene.add(f.group); obstacles.push([x, z, o.radius]); shadows.push([lx, lz, o.radius * 0.7, o.tall]); return f;
  };
  const elder = person('elder', GUITAR, -0.45, { bow: 0.42, lag: 0.55, long: 1.2, radius: 0.72, lookDown: 1, bias: 0.1, tall: 3.1 });
  person('shawl', SHAWL, 2.0, { bow: 0.3, lag: 0.48, long: 1.26, radius: 0.5, bias: -0.15, tall: 3.4 });
  person('sleeper', SLEEP, 0.5, { long: 1.16, radius: 0.92, asleep: true, bias: 0.1, tall: 2.2 });
  room.elder = elder;

  const prop = (lx, lz, draw, r, o = {}) => { const [x, z] = toWorld(lx, lz), q = new Relief({ x, z, draw, facing: yaw + (o.facing || 0), lag: 0.42, seed: 240 + reliefs.length * 5 }); reliefs.push(q); scene.add(q.group); obstacles.push([x, z, r]); shadows.push([lx, lz, r * 0.8, o.tall || 2]); };
  prop(2.35, -2.3, wardrobe, 0.62, { facing: -1.2, tall: 3.6 });
  prop(-2.35, -5.7, washstand, 0.45, { facing: 1.2, tall: 2.2 });

  set.add(shell().mesh(), floor(shadows).mesh(), outside().mesh());
  const curtains = new Pen(2270); drapes(curtains); set.add(curtains.mesh());
  const walls = [new LeaningWall(-1), new LeaningWall(1)]; for (const w of walls) set.add(w.group);

  const rose = roseDoor(); scene.add(rose.group);
  room.name = 'blue';
  room.collide = (x, z) => {
    let [lx, lz] = toLocal(x, z); lx = clamp(lx, ROOM.x0, ROOM.x1); [x, z] = toWorld(lx, lz);
    [x, z] = doorway(DOOR, -1, x, z); return doorway(ROSE_DOOR, 1, x, z);
  };

  // Atmosphere: read by paint/material.js just before this scene is drawn.
  const at = (x, y, z) => { const [a, b] = toWorld(x, z); return [a, y, b]; };
  const memory = { radius: 0, strength: 0, at: new THREE.Vector3(...at(GUITAR[0], 1.1, GUITAR[1])) };
  const from = at(GUITAR[0], 1.1, GUITAR[1]), door = at(1.95, 1.2, -9.3);
  const air = room.air = {
    time: 0, shatter: 99, fog: [0.115, 0.215, 0.31, 0.082], fogStart: 2.2, halo: 0.3,
    beam: [at(-0.3, 3.5, -8.9), at(-1.25, 0, -4.0), 0.2], clear: '#16283d', memory,
    lamps: [{ at: [...at(SLEEP[0] - 0.42, 1.55, SLEEP[1] + 0.25), 1.15], color: [1.0, 0.66, 0.3, 0.8] }, { at: [...at(-0.35, 2.4, -8.4), 3.3], color: [0.62, 0.84, 0.88, 0.55] }, { at: [...at(0, 0.0, -0.1), 1.35], color: [0.95, 0.74, 0.48, 0.62] },
      { at: [...at(1.95, 0.4, -8.7), 1.5], color: [1.0, 0.62, 0.46, 0.6] }],
  };

  // ---- the room remembers colour ---------------------------------------------------------
  let clock = 99, armed = true; const LENGTH = 12;
  room.remember = () => { if (clock < LENGTH) return false; clock = 0; armed = false; onRemember?.(); return true; };
  Object.defineProperty(room, 'remembering', { get: () => clock < LENGTH });
  Object.defineProperty(room, 'memoryClock', { get: () => clock });

  room.update = (cam, dt, fwd, active) => {
    air.time += dt * 0.55; clock += dt; const t = air.time;                       // time itself runs slower in here
    const d = Math.hypot(cam.x - elder.group.position.x, cam.z - elder.group.position.z);
    if (active) { if (d > 3.4) armed = true; if (armed && d < 1.95 && clock > LENGTH) room.remember(); }
    // Out from the guitarist; then the colour does not fade, it is drawn across the room into the next door.
    if (clock < 7.4) { memory.at.set(...from); memory.radius = 0.2 + 13 * Math.pow(clamp(clock / 6.2, 0, 1), 1.5); }
    else { memory.at.set(...door); memory.radius = 13 * (1 - smooth(0, 1, (clock - 7.4) / (LENGTH - 7.4))) - 0.6; }
    memory.strength = clock < LENGTH ? smooth(0, 0.5, clock) : 0;
    if (clock > LENGTH - 2 && clock < 90) room.beckon = true; air.lamps[3].color[3] += ((room.beckon ? 0.95 : 0.6) - air.lamps[3].color[3]) * Math.min(1, dt); air.lamps[3].at[3] = room.beckon ? 2.3 : 1.5;
    for (const f of figures) { const g = 1 - 0.75 * memory.strength; f.look.sad += (g - f.look.sad) * Math.min(1, dt * 1.5); f.bow0 ??= f.bow; f.bow = f.bow0 * (0.35 + 0.65 * f.look.sad); }
    air.lamps[0].color[3] = 0.78 + Math.sin(t * 13) * 0.035 + Math.sin(t * 7.3 + 1) * 0.04;
    rose.update(cam, dt, room.beckon); for (const w of walls) w.update(cam, dt);
    for (const r of reliefs) r.update(cam);
    for (const f of figures) f.update(cam, t, dt, false, fwd);
  };
  return room;
}

// ---- the people ------------------------------------------------------------------------------
/** A bony hand: a narrow palm and four long jointed fingers. */
function bony(p, at, ang, c, s = 1, curl = 0.5) {
  p.push(at[0], at[1], 0.006, ang, s);
  p.poly([[-0.03, 0.04], [0.08, 0.05], [0.12, 0.015], [0.11, -0.035], [0.02, -0.045]], { c, s: 0.015 });
  for (let i = 0; i < 4; i++) {
    const y = 0.042 - i * 0.026, L = 0.12 - Math.abs(i - 1.3) * 0.016, a = 0.18 - i * 0.12, b = a - curl;
    const k = [0.1 + Math.cos(a) * L, y + Math.sin(a) * L], e = [k[0] + Math.cos(b) * L * 0.85, k[1] + Math.sin(b) * L * 0.85];
    p.poly([[0.09, y + 0.013], [k[0], k[1] + 0.013], e, [k[0] - 0.006, k[1] - 0.013], [0.09, y - 0.012]], { c: i % 2 ? c : tint(c, 0.85), s: 0.011 });
  }
  p.pop();
}
const FACES = {
  elder: { light: P.ice, dark: P.steel, accent: mix(P.mist, P.steel, 0.35), iris: P.slate, hair: P.slate, ...styles.brim(P.deep, P.slate, P.night), beard: beard(P.mist) },
  shawl: { light: P.mist, dark: P.teal, accent: mix(P.mist, P.tealL, 0.6), iris: P.cobalt, hair: P.night, ...styles.shawl(P.cobalt) },
  sleeper: { light: P.ice, dark: P.steel, accent: mix(P.steel, P.mist, 0.3), iris: P.slate, hair: P.night, ...styles.waves(P.night, P.steel) },
};

const draws = {
  /** The old guitarist, upright on a high stool, folded over a pale guitar that lies across his knees. */
  elder(p, { a, n, t, fig }) {
    const skinA = fig.look.light, skinB = fig.look.dark, breath = Math.sin(t * 1.3) * 0.008, beat = t * 1.05, strum = Math.sin(beat) * 0.6 + Math.sin(beat * 2) * 0.25;
    for (const x of [-0.2, 0.2]) p.poly([[x - 0.03, 0.72], [x + 0.03, 0.72], [x * 1.5 + 0.02, 0], [x * 1.5 - 0.03, 0]], { c: P.night, s: 0.018 });
    // Long coat falling past the stool.
    p.facet([[-0.3, 0.95], [0.3, 0.95], [0.46, 0.5], [0.4, 0.12], [0.1, 0.2], [-0.12, 0.1], [-0.44, 0.16], [-0.42, 0.55]], [P.deep, P.cobalt, P.slate], 3, { s: 0.028 });
    p.facet([[-0.36, 1.16], [-0.34, 1.52], [-0.18, 1.74], [0.12, 1.79], [0.32, 1.62], [0.37, 1.18]], [P.slate, P.deep, P.cobalt], 2, { s: 0.028 }); // the bent back, seen over his own shoulders
    torso(p, a, 0.72, 1.45 + breath, 0.26, 0.31, P.cobalt, P.deep, 2);
    p.poly([[-0.06 + a * 0.1, 1.45], [0.07 + a * 0.1, 1.45], [0.06 + a * 0.06, 0.9], [-0.05 + a * 0.06, 0.9]], { c: P.mist, s: 0.016 });
    for (const [s, c] of [[-1, P.slate], [1, P.teal]]) { limb(p, [s * 0.12, 0.8], [s * 0.34, 0.86], 0.1, 0.085, c); limb(p, [s * 0.34, 0.88], [s * 0.29, 0.08], 0.085, 0.045, tint(c, 1.15)); shoe(p, s * 0.29, s, P.night); }
    fig.head(p, a * 0.07 - 0.03, 1.5 + breath, 0.44, t, 0.13 * fig.look.sad + Math.sin(beat * 0.5) * 0.03);
    // Guitar: long, low, almost level; top seen from above, side seen from the front.
    p.push(0.12, 0.98 + breath, 0.05, -0.1);
    const o = 0.015 + 0.03 * n;
    p.facet([[-0.3, -o], [-0.27, -0.12 - o], [-0.12, -0.17 - o], [0.04, -0.12 - o], [0.2, -0.2 - o], [0.42, -0.17 - o], [0.5, -0.05 - o], [0.5, -o]], [P.steel, P.cobalt, P.tealL], 2, { s: 0.024 });
    p.facet([[-0.3, 0], [-0.24, 0.13], [-0.1, 0.16], [0.03, 0.11], [0.2, 0.2], [0.42, 0.18], [0.51, 0.06], [0.5, 0]], [P.mist, P.steel, mix(P.mist, P.ice, 0.4)], 2, { s: 0.024 });
    p.disc(0.02, 0.0, 0.062, 0.06, { c: P.night, s: 0.016, g: 0 }, 10); p.poly([[0.3, -0.07], [0.34, -0.07], [0.34, 0.07], [0.3, 0.07]], { c: P.night, s: 0.01 });
    p.poly([[-0.98, -0.018], [-0.08, -0.026], [-0.08, 0.03], [-0.98, 0.024]], { c: P.deep, s: 0.016 }); p.poly([[-1.2, -0.01], [-0.98, -0.032], [-0.98, 0.04], [-1.2, 0.07]], { c: P.slate, s: 0.018 });
    const buzz = Math.max(0, Math.cos(beat)) * 0.005; for (let i = 0; i < 4; i++) { const y = -0.016 + i * 0.012; p.line([[0.32, y * 1.8], [0.0, y * 1.2 + Math.sin(t * 70 + i) * buzz], [-0.5, y], [-1.1, y + 0.012]], 0.0045, P.moon); }
    p.pop();
    p.push(0, 0, 0.1);
    const ch = Math.sin(beat * 0.25), fx = -0.62 + ch * 0.07; // fretting hand wanders slowly along the neck
    limb(p, [-0.23, 1.4], [-0.6, 0.98], 0.075, 0.05, P.cobalt); limb(p, [-0.6, 0.98], [fx, 1.13], 0.05, 0.03, P.steel); bony(p, [fx, 1.1], 0.9, skinA, 1, 1.5);
    const hx = 0.12 + strum * 0.05, hy = 1.0 + strum * 0.07;
    limb(p, [0.23, 1.4], [0.66, 1.1], 0.075, 0.05, P.deep); limb(p, [0.66, 1.1], [hx + 0.14, hy + 0.05], 0.05, 0.03, P.slate); bony(p, [hx + 0.12, hy + 0.05], 3.5, skinB, 1, 0.7 + strum * 0.3);
    p.pop();
  },

  /** A woman by the window, held together by her shawl. */
  shawl(p, { a, t, fig }) {
    const sway = Math.sin(t * 0.7) * 0.012, skin = fig.look.light;
    p.facet([[-0.2, 1.0], [0.22, 1.0], [0.3, 0.4], [0.37, 0.02], [0.05, 0.0], [-0.34, 0.03], [-0.27, 0.45]], [P.slate, P.deep, P.teal], 3, { s: 0.028 });
    for (let i = 0; i < 4; i++) p.line([[-0.13 + i * 0.09, 0.8], [-0.23 + i * 0.16, 0.06]], 0.011, P.night);
    neck(p, 1.62, 0.06, fig.look.dark, a);
    const x = a * 0.09;
    p.facet([[x, 1.7], [-0.17, 1.68], [-0.33 + sway, 1.46], [-0.36 + sway, 1.0], [-0.26 + sway, 0.52], [-0.06, 0.72], [x * 0.5, 1.12]], [P.cobalt, P.steel, P.deep], 3, { s: 0.028 });
    p.facet([[x, 1.7], [0.18, 1.67], [0.34 - sway, 1.44], [0.37 - sway, 0.98], [0.24 - sway, 0.42], [0.04, 0.7], [x * 0.5, 1.12]], [P.teal, P.cobalt, P.tealL], 3, { s: 0.028 });
    for (let i = 0; i < 6; i++) p.line([[-0.25 + i * 0.03 + sway, 0.56 + i * 0.03], [-0.27 + i * 0.03 + sway * 2, 0.42 + i * 0.03]], 0.01, P.mist); // fringe
    fig.head(p, x * 0.2, 1.98, 0.42, t, 0.02);
    p.push(0, 0, 0.08);
    limb(p, [-0.29, 1.06], [-0.05, 1.28], 0.05, 0.03, P.steel); bony(p, [-0.05, 1.28], 0.7, skin, 1, 0.9);
    limb(p, [0.3, 1.0], [0.07, 1.2], 0.05, 0.03, P.teal); bony(p, [0.08, 1.19], 2.3, fig.look.dark, 1, -0.7);
    p.pop();
  },

  /** Asleep over a small high table: a glass, a candle, long arms for a pillow. */
  sleeper(p, { a, t, fig }) {
    const br = Math.sin(t * 1.1) * 0.014;
    p.poly([[-0.24, 0.5], [-0.27, 1.62], [0.25, 1.58], [0.22, 0.5]], { c: P.deep, s: 0.026 }); p.poly([[-0.15, 0.9], [-0.17, 1.5], [0.15, 1.48], [0.14, 0.9]], { c: P.night, s: 0.016 });
    limb(p, [-0.1, 0.62], [-0.2, 0.08], 0.09, 0.05, P.slate); limb(p, [0.12, 0.62], [0.24, 0.08], 0.09, 0.05, P.deep); shoe(p, -0.2, -1, P.night); shoe(p, 0.24, 1, P.night);
    torso(p, a, 0.6, 1.24 + br, 0.24, 0.33, P.teal, P.slate, 2);
    // Table: legs from the front, top from above.
    for (const [x, k] of [[-0.46, -0.04], [0.46, 0.05], [-0.3, 0], [0.34, 0]]) p.poly([[x - 0.022, 0.86], [x + 0.022, 0.86], [x + k + 0.015, 0], [x + k - 0.015, 0]], { c: P.night, s: 0.015 });
    const top = [[-0.56, 0.8], [0.52, 0.76], [0.64, 0.98], [-0.44, 1.04]], [q, r] = cut(top, 0.06, 0.9, 1.1);
    p.poly(top.map(([x, y]) => [x, y - 0.06]), { c: P.night, s: 0.022 }); p.poly(q, { c: P.steel, s: 0.016 }); p.poly(r, { c: P.cobalt, s: 0.016 }); p.poly(top, { c: null, s: 0.026 });
    limb(p, [0.27, 1.16 + br], [0.5, 0.93], 0.075, 0.05, P.slate); limb(p, [0.5, 0.93], [-0.02, 0.9], 0.05, 0.034, P.slate); bony(p, [0.0, 0.9], 3.2, fig.look.dark, 1, -0.2);
    fig.head(p, 0.04, 1.2 + br, 0.4, t, 0.62 - 0.1 * a);
    p.push(0, 0, 0.06);
    limb(p, [-0.27, 1.14 + br], [-0.44, 0.88], 0.075, 0.05, P.teal); limb(p, [-0.44, 0.88], [0.12, 0.86], 0.05, 0.034, P.tealL); bony(p, [0.1, 0.86], 0.0, fig.look.light, 1, 0.25);
    // Glass, nearly empty.
    p.poly([[0.38, 1.12], [0.5, 1.12], [0.475, 0.88], [0.4, 0.88]], { c: P.mist, s: 0.014 }); p.poly([[0.398, 0.95], [0.482, 0.96], [0.475, 0.885], [0.402, 0.885]], { c: P.tealL, s: 0.008 }); p.poly(ellipse(0.44, 1.12, 0.06, 0.018, 9), { c: P.moon, s: 0.01 });
    // Candle: the one warm thing in the room.
    const f = Math.sin(t * 13) * 0.008 + Math.sin(t * 8.1) * 0.01;
    p.poly(ellipse(-0.42, 0.965, 0.07, 0.022, 9), { c: P.slate, s: 0.014 }); p.poly([[-0.445, 0.97], [-0.4, 0.97], [-0.402, 1.25], [-0.44, 1.24]], { c: P.moon, s: 0.014 });
    p.poly([[-0.42, 1.26], [-0.455, 1.32], [-0.425 + f, 1.46 + f], [-0.39, 1.32]], { c: P.ember, s: 0.012, g: 0.1 }); p.poly([[-0.42, 1.28], [-0.438, 1.32], [-0.422 + f * 0.7, 1.4], [-0.404, 1.32]], { c: P.candle, s: 0, g: 0 });
    p.pop();
  },
};

// ---- furniture: front and flank together, pulled tall ------------------------------------------
function wardrobe(p) {
  p.poly([[-0.42, 0.08], [0.24, 0.04], [0.28, 3.3], [-0.46, 3.42]], { c: P.cobalt, s: 0.045 }); p.poly([[0.24, 0.04], [0.62, 0.3], [0.68, 3.05], [0.28, 3.3]], { c: P.night, s: 0.045 }); p.poly([[-0.52, 3.4], [0.3, 3.28], [0.74, 3.05], [0.6, 3.5], [-0.2, 3.72]], { c: P.steel, s: 0.045 });
  p.line([[-0.1, 0.08], [-0.09, 3.34]], 0.03); for (const [x, w] of [[-0.38, 0.23], [-0.05, 0.24]]) for (const [y, h] of [[0.3, 1.1], [1.65, 1.45]]) p.poly([[x, y], [x + w, y - 0.02], [x + w, y + h], [x, y + h + 0.03]], { c: x < -0.2 ? P.steel : P.deep, s: 0.022 });
  p.disc(-0.14, 1.52, 0.025, 0.03, { c: P.ice, s: 0.012 }, 6); p.disc(-0.05, 1.5, 0.025, 0.03, { c: P.ice, s: 0.012 }, 6);
}
function washstand(p) {
  for (const [x, k] of [[-0.24, -0.05], [0.24, 0.05], [0.02, 0]]) p.poly([[x - 0.02, 1.0], [x + 0.02, 1.0], [x + k + 0.012, 0], [x + k - 0.012, 0]], { c: P.night, s: 0.016 });
  p.poly([[-0.34, 0.96], [0.3, 0.94], [0.4, 1.12], [-0.26, 1.15]], { c: P.steel, s: 0.024 }); p.poly([[-0.2, 1.08], [0.02, 1.08], [0.02, 1.52], [-0.1, 1.62], [-0.23, 1.4]], { c: P.ice, s: 0.022 }); p.poly([[0.02, 1.08], [0.14, 1.09], [0.17, 1.38], [0.07, 1.62], [0.02, 1.52]], { c: P.tealL, s: 0.022 });
  p.line([[0.13, 1.5], [0.27, 1.46], [0.25, 1.22], [0.15, 1.2]], 0.026); p.poly([[-0.25, 2.0], [0.22, 2.05], [0.18, 2.95], [-0.22, 2.9]], { c: P.slate, s: 0.03 }); p.poly([[-0.17, 2.08], [0.14, 2.12], [0.02, 2.83], [-0.15, 2.82]], { c: P.mist, s: 0.014 });
}

// ---- the room itself ---------------------------------------------------------------------------
/** A side wall of tall leaves that breathe in and out as you pass; both walls lean the same way. */
class LeaningWall {
  constructor(side) {
    this.side = side; this.group = new THREE.Group(); this.group.rotation.z = -0.055; this.leaves = []; const n = 5, L = (ROOM.d + 0.3) / n; this.L = L; this.n = n; this.push = new Array(n + 1).fill(0.12);
    for (let i = 0; i < n; i++) {
      const pen = new Pen(2300 + i * 3 + side), r = rng(500 + i * 9 + side), h = ROOM.h + 0.5, c = r.pick([P.cobalt, P.steel, P.deep, P.teal]);
      pen.facet([[0, 0], [L, 0], [L, h], [0, h]], [c, tint(c, 0.8), mix(c, P.deep, 0.45), tint(c, 1.16)], 3, { s: 0.06, inner: 0.022, innerColor: P.night });
      pen.poly([[0, 0], [L, 0], [L, 1.02 + (i % 2) * 0.12], [0, 1.14 - (i % 2) * 0.12]], { c: mix(c, P.night, 0.5), s: 0.035 }); // dado
      if (side < 0 && i === 1) frame(pen, L * 0.5, 2.9, 0.34, 0.75, r); if (side < 0 && i === 3) niche(pen, L * 0.5); if (side > 0 && i === 2) coat(pen, L * 0.45); if (side > 0 && i === 4) shelf(pen, L * 0.5);
      for (let k = 0; k < 3; k++) pen.line([[L * (0.15 + k * 0.3), 1.6 + r()], [L * (0.13 + k * 0.32), 5.2 - r()]], 0.014, P.night);
      const holder = new THREE.Group(); holder.add(pen.mesh()); this.group.add(holder); this.leaves.push(holder);
    }
    const back = new Pen(2390 + side); back.on(new THREE.Matrix4().makeRotationY(-side * Math.PI / 2).setPosition(side * (ROOM.w + 0.5), 0, -ROOM.d / 2), k => k.poly([[-6, -0.2], [6, -0.2], [6, 8], [-6, 8]], { c: P.night, s: 0 })); this.group.add(back.mesh());
  }
  update(cam, dt) {
    const [, lz] = toLocal(cam.x, cam.z), s = this.side;
    for (let j = 0; j <= this.n; j++) { const z = 0.05 - j * this.L, near = 1 - smooth(0.5, 5, Math.abs(lz - z)), want = j === 0 || j === this.n ? 0 : (j % 2 ? 0.1 + 0.32 * (1 - near) : 0.16 * near); this.push[j] += (want - this.push[j]) * Math.min(1, dt * 0.9); }
    this.leaves.forEach((h, i) => { // run each leaf between its two joints
      const j0 = s < 0 ? i : i + 1, j1 = s < 0 ? i + 1 : i, z0 = 0.05 - j0 * this.L, z1 = 0.05 - j1 * this.L, x0 = s * (ROOM.w + this.push[j0]), x1 = s * (ROOM.w + this.push[j1]);
      h.position.set(x0, 0, z0); h.rotation.y = Math.atan2(-(z1 - z0), x1 - x0); h.scale.x = Math.hypot(x1 - x0, z1 - z0) / this.L;
    });
  }
}
function frame(pen, x, y, w, h, r) { pen.push(x, y, 0.01, r.range(-0.06, 0.06)); pen.poly([[-w, 0], [w, 0.04], [w * 0.94, h * 1.9], [-w * 1.04, h * 1.82]], { c: P.night, s: 0.04 }); pen.poly([[-w * 0.78, 0.14], [w * 0.78, 0.16], [w * 0.74, h * 1.72], [-w * 0.8, h * 1.68]], { c: P.steel, s: 0.022 }); pen.poly([[-w * 0.78, 0.14], [w * 0.78, 0.16], [w * 0.1, h * 0.9], [-w * 0.5, h * 0.6]], { c: P.tealL, s: 0.018 }); pen.disc(w * 0.2, h * 1.25, w * 0.24, w * 0.24, { c: P.ice, s: 0.018 }, 9); pen.pop(); }
function coat(pen, x) { // an empty coat on a hook
  pen.poly([[x - 0.03, 3.5], [x + 0.04, 3.5], [x + 0.03, 3.36], [x - 0.02, 3.36]], { c: P.ice, s: 0.02 });
  pen.poly([[x, 3.4], [x - 0.24, 3.15], [x - 0.33, 1.9], [x - 0.27, 1.35], [x - 0.02, 1.42], [x + 0.02, 2.5]], { c: P.slate, s: 0.034 }); pen.poly([[x, 3.4], [x + 0.25, 3.12], [x + 0.3, 1.8], [x + 0.36, 1.25], [x - 0.02, 1.42], [x + 0.02, 2.5]], { c: P.night, s: 0.034 }); pen.poly([[x, 3.4], [x - 0.13, 3.2], [x - 0.02, 2.75], [x + 0.13, 3.18]], { c: P.steel, s: 0.024 });
}
function shelf(pen, x) { // three tall bottles
  pen.poly([[x - 0.55, 2.3], [x + 0.55, 2.34], [x + 0.48, 2.46], [x - 0.48, 2.43]], { c: P.steel, s: 0.03 });
  for (const [dx, h, c] of [[-0.3, 0.8, P.tealL], [0.0, 1.05, P.mist], [0.28, 0.65, P.slate]]) pen.poly([[x + dx - 0.09, 2.44], [x + dx + 0.09, 2.44], [x + dx + 0.08, 2.44 + h * 0.6], [x + dx + 0.025, 2.44 + h * 0.75], [x + dx + 0.025, 2.44 + h], [x + dx - 0.03, 2.44 + h], [x + dx - 0.03, 2.44 + h * 0.75], [x + dx - 0.09, 2.44 + h * 0.6]], { c, s: 0.024 });
}
function niche(pen, x) { pen.poly([[x - 0.32, 1.5], [x + 0.32, 1.52], [x + 0.3, 3.3], [x, 3.8], [x - 0.34, 3.25]], { c: P.night, s: 0.04, g: 0.4 }); pen.poly([[x - 0.36, 1.42], [x + 0.36, 1.44], [x + 0.3, 1.56], [x - 0.3, 1.55]], { c: P.steel, s: 0.028 }); pen.poly([[x - 0.12, 1.55], [x + 0.02, 1.55], [x + 0.02, 2.4], [x - 0.05, 2.55], [x - 0.15, 1.9]], { c: P.mist, s: 0.022 }); pen.poly([[x + 0.02, 1.55], [x + 0.13, 1.56], [x + 0.15, 1.92], [x + 0.05, 2.55], [x + 0.02, 2.4]], { c: P.tealL, s: 0.022 }); }

const WIN = { x0: -1.15, x1: 0.45, y0: 1.25, y1: 4.7 };
/** Door wall, window wall and ceiling. */
function shell() {
  const pen = new Pen(2200), H = ROOM.h + 0.4, W = ROOM.w + 0.6;
  // Door wall, seen from inside. Its opening is the same arch as the street's.
  pen.on(new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, -0.25), p => {
    const hole = ARCH.map(([x, y]) => [-x, y]).reverse();
    p.poly([[-W, 0], ...hole, [W, 0], [W, H], [-W, H]], { c: P.deep, s: 0.06 });
    p.facet([[-W, 2.95], [W, 2.85], [W, H], [-W, H]], [P.cobalt, P.deep, P.slate, P.steel], 5, { s: 0, inner: 0.024, innerColor: P.night }); p.facet([[-W, 0], [-0.95, 0], [-0.95, 2.86], [-W, 2.95]], [P.deep, P.slate], 2, { s: 0, inner: 0.024, innerColor: P.night }); p.facet([[0.95, 0], [W, 0], [W, 2.85], [0.95, 2.88]], [P.slate, P.cobalt], 2, { s: 0, inner: 0.024, innerColor: P.night });
    archStones(p, 0.24, [P.steel, P.mist, P.tealL], 0.036);
  });
  reveal(pen, -0.25, 0, P.steel, P.mist);
  // Window wall in four pieces round a real opening.
  pen.on(new THREE.Matrix4().setPosition(0, 0, -ROOM.d + 0.25), p => {
    const { x0, x1, y0, y1 } = WIN, c = [P.deep, P.cobalt, P.slate];
    p.facet([[-W, 0], [x0, 0], [x0, H], [-W, H]], c, 3, { s: 0.05, inner: 0.024, innerColor: P.night }); const dx = 1.95, hole = ARCH.map(([x, y]) => [x + dx, y]); p.poly([[x1, 0], ...hole, [W, 0], [W, H], [x1, H]], { c: P.deep, s: 0.05 }); p.facet([[x1, 2.75], [W, 2.75], [W, H], [x1, H]], c, 3, { s: 0, inner: 0.024, innerColor: P.night, shift: 1 }); p.push(dx, 0, 0); archStones(p, 0.2, [P.steel, P.cobalt, P.slate], 0.034); p.pop(); p.facet([[x0, 0], [x1, 0], [x1, y0], [x0, y0]], [P.slate, P.deep], 1, { s: 0.05, inner: 0.024 }); p.poly([[x0, y1 - 0.5], [-0.35, y1], [x1, y1 - 0.55], [x1, H], [x0, H]], { c: P.cobalt, s: 0.05 });
    // Frame and bars, a little askew.
    p.push(0, 0, 0.05); const b = (q, k = P.mist) => p.poly(q, { c: k, s: 0.03 });
    b([[x0 - 0.12, y0 - 0.05], [x0 + 0.05, y0], [x0 + 0.05, y1 - 0.5], [x0 - 0.12, y1 - 0.44]]); b([[x1 - 0.05, y0], [x1 + 0.12, y0 - 0.04], [x1 + 0.12, y1 - 0.5], [x1 - 0.05, y1 - 0.56]], P.steel); b([[x0 - 0.12, y1 - 0.5], [-0.35, y1 - 0.06], [-0.35, y1 + 0.14], [x0 - 0.12, y1 - 0.34]]); b([[-0.35, y1 - 0.06], [x1 + 0.12, y1 - 0.56], [x1 + 0.12, y1 - 0.38], [-0.35, y1 + 0.14]], P.steel);
    b([[-0.39, y0], [-0.32, y0], [-0.3, y1 - 0.05], [-0.38, y1 - 0.05]], P.ice); b([[x0, 2.32], [x1, 2.42], [x1, 2.49], [x0, 2.39]], P.ice); b([[x0, 3.38], [x1, 3.3], [x1, 3.37], [x0, 3.45]], P.ice);
    b([[x0 - 0.32, y0 - 0.2], [x1 + 0.3, y0 - 0.16], [x1 + 0.2, y0 + 0.04], [x0 - 0.2, y0 + 0.02]], P.moon); p.pop();
  });
  // Ceiling, tipped, with beams.
  pen.on(new THREE.Matrix4().makeRotationX(Math.PI / 2).multiply(new THREE.Matrix4().makeRotationY(0.05)).setPosition(0, ROOM.h + 0.1, 0), p => { p.facet([[-W, -ROOM.d - 0.2], [W, -ROOM.d - 0.2], [W, 0.2], [-W, 0.2]], [P.night, P.deep, tint(P.night, 1.4)], 4, { s: 0.05, inner: 0.03, innerColor: P.night }); for (let i = 0; i < 4; i++) p.poly([[-W, -1.2 - i * 2.2], [W, -1.5 - i * 2.2], [W, -1.75 - i * 2.2], [-W, -1.45 - i * 2.2]], { c: P.slate, s: 0.04 }); });
  return pen;
}
function floor(shadows) {
  const pen = new Pen(2250), r = rng(33), W = ROOM.w + 0.5;
  pen.on(new THREE.Matrix4().makeRotationX(-Math.PI / 2), p => { // plane y is -z, so the far wall is +9.2
    p.gap = 0.0006; const cols = [P.cobalt, P.deep, P.slate, P.steel, P.teal], nx = 7, X = i => -W + i * (2 * W / nx);
    for (let i = 0; i < nx; i++) { let y = 0; while (y < ROOM.d) { const L = r.range(1.5, 3), y1 = Math.min(ROOM.d + 0.1, y + L), k = v => Math.sin(v * 0.9 + i) * 0.13; p.z = 0; p.poly([[X(i) + k(y), y], [X(i + 1) + k(y) * (i < nx - 1 ? 1 : 0), y + 0.12], [X(i + 1) + k(y1) * (i < nx - 1 ? 1 : 0), y1 + 0.12], [X(i) + k(y1), y1]], { c: r.pick(cols), s: 0.02, sc: P.night, g: 0.28, reg: 0 }); y = y1; } }
    // Moonlight through the window: long and cold, crossed by the bars.
    p.z = 0.004; p.gap = 0.0012;
    p.poly([[-1.2, 8.9], [0.5, 8.9], [-0.2, 3.9], [-2.3, 4.3]], { c: P.mist, s: 0.022, sc: P.cobalt, g: 0.5, ga: 1.57 }); p.poly([[-0.35, 8.9], [0.5, 8.9], [-0.2, 3.9], [-1.25, 4.1]], { c: P.ice, s: 0.014, sc: P.cobalt, g: 0.5, ga: 1.57 });
    for (const y of [5.2, 6.9]) p.poly([[-2.0 + (y - 5.2) * 0.23, y], [-0.03 + (y - 5.2) * 0.14, y - 0.1], [-0.01 + (y - 5.2) * 0.14, y + 0.05], [-1.97 + (y - 5.2) * 0.23, y + 0.18]], { c: P.cobalt, s: 0 });
    // Shadows run the length of the room, away from the window.
    for (const [x, z, hw, len] of shadows) { const dx = x < 0 ? -0.12 : 0.14, y = -z; p.z = 0.02; p.poly([[x - hw * 0.7, y + 0.12], [x + hw * 0.7, y + 0.16], [x + hw * 0.95 + dx * len, Math.max(0.35, y - len * 0.72)], [x + dx * len, Math.max(0.3, y - len)], [x - hw * 0.5 + dx * len, Math.max(0.4, y - len * 0.8)]], { c: P.night, s: 0.014, sc: P.night, g: 0.3 }); }
  });
  return pen;
}
/** Night outside: planes of sky, a cut moon, roofs, and one window where somebody is awake. */
function outside() {
  const pen = new Pen(2260), r = rng(9); pen.kind = 2;
  pen.on(new THREE.Matrix4().setPosition(-0.55, 0, -13), p => {
    const n = 7; for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) { const x = -6 + i * 1.8, y = -1 + j * 1.9, k = () => r.range(-0.3, 0.3); p.z = 0; for (const q of cut([[x + k(), y + k()], [x + 1.9 + k(), y + k()], [x + 1.9 + k(), y + 2 + k()], [x + k(), y + 2 + k()]], x + 1, y + 1, r() * 3)) p.poly(q, { c: mix(r.pick([P.cobalt, P.deep, P.steel, P.teal]), P.mist, j * 0.05), s: 0.035, sc: P.night, g: 0.25 }); }
    p.z = 0.1; const [a, b] = cut(ellipse(1.05, 4.35, 0.62, 0.62, 14), 1.1, 4.3, 1.9); p.poly(a, { c: P.moon, s: 0.05 }); p.poly(b.map(([x, y]) => [x + 0.06, y - 0.07]), { c: P.ice, s: 0.05 });
    for (let i = 0; i < 6; i++) { const x = -4.4 + i * 1.6, h = r.range(1.3, 2.3), c = r.pick([P.deep, P.slate, P.night]); p.poly([[x, -1], [x + 1.1, -1], [x + 1.1, h], [x, h + 0.1]], { c, s: 0.05 }); p.poly([[x + 1.1, -1], [x + 1.65, -1], [x + 1.65, h + 0.2], [x + 1.1, h]], { c: tint(c, 0.7), s: 0.05 }); p.poly([[x - 0.1, h + 0.1], [x + 1.1, h], [x + 1.7, h + 0.2], [x + 0.7, h + 0.85]], { c: P.cobalt, s: 0.05 }); }
    p.poly([[0.42, 1.2], [0.72, 1.22], [0.7, 1.75], [0.4, 1.72]], { c: P.candle, s: 0.04, g: 0.1 }); p.line([[0.56, 1.22], [0.55, 1.73]], 0.03);
  });
  return pen;
}
function drapes(pen) { // long pale curtains that hardly move
  pen.on(new THREE.Matrix4().setPosition(0, 0, -ROOM.d + 0.41), p => { p.sway = y => Math.max(0, 4.9 - y) * 0.09;
    for (const [x, s, c] of [[-1.5, 1, P.tealL], [0.74, -1, P.steel]]) { p.poly([[x - 0.32, 4.95], [x + 0.36, 4.95], [x + 0.14 + 0.05 * s, 2.7], [x + 0.3, 0.75], [x - 0.34, 0.7], [x - 0.15 + 0.05 * s, 2.8]], { c, s: 0.04, g: 0.3 }); for (let i = 0; i < 3; i++) p.line([[x - 0.18 + i * 0.17, 4.85], [x + 0.03 * i * s, 2.75], [x - 0.2 + i * 0.2, 0.85]], 0.018, P.deep); }
    p.sway = null; p.poly([[-2.05, 4.93], [1.25, 4.99], [1.25, 5.07], [-2.05, 5.01]], { c: P.night, s: 0.025 }); });
}

/** The door to the circus: shut and dark, with warm light finding every gap. It swings open as you come near. */
function roseDoor() {
  const group = new THREE.Group(); group.applyMatrix4(ROSE_DOOR.matrix());
  const still = new Pen(2410); reveal(still, 0, 0.25, P.clay, P.petal);
  group.add(still.mesh());
  const leaf = new THREE.Group(), p = new Pen(2420), body = ARCH.map(([x, y]) => [x + HALF, y]); leaf.position.set(HALF, 0, 0.23); leaf.scale.x = -1; // hinged on the right, so the gap faces the way you came in
  p.poly(body.map(([x, y]) => [0.58 + (x - 0.58) * 0.95, y * 0.985 + 0.02]), { c: P.slate, s: 0.05, g: 0.3 });
  for (const [x, y, w, h] of [[0.16, 0.28, 0.36, 0.72], [0.16, 1.15, 0.36, 0.72], [0.64, 0.28, 0.36, 0.72], [0.64, 1.15, 0.34, 0.7]]) p.poly([[x, y], [x + w, y + 0.03], [x + w - 0.02, y + h], [x + 0.02, y + h - 0.03]], { c: x < 0.5 ? P.cobalt : P.deep, s: 0.022 });
  p.disc(1.02, 1.06, 0.045, 0.045, { c: P.candle, s: 0.018 }, 7);
  p.on(new THREE.Matrix4().makeRotationY(Math.PI).setPosition(1.16, 0, -0.02), k => k.poly(body.map(([x, y]) => [1.16 - x, y]), { c: P.petal, s: 0.045, g: 0.35 }));
  leaf.add(p.mesh()); group.add(leaf);
  const glow = new Pen(2430); glow.kind = 2; // light in the gap: bright, and not dimmed by the room's fog
  const lit = [P.candle, P.petal, P.blush, P.candle, P.ember, P.petal];
  for (let i = 0; i < ARCH.length - 1; i++) { const q = ([x, y], k) => [x * k, y < 0.01 ? 0 : y + (k - 1) * 1.4], a = ARCH[i], b = ARCH[i + 1]; glow.poly([q(a, 0.93), q(b, 0.93), q(b, 1.05), q(a, 1.05)], { c: lit[i], s: 0, g: 0.25 }); }
  const g = glow.mesh(); g.position.z = 0.215; group.add(g);
  const path = lightPath(2440, 1, -1.5, 4.3, [mix(P.petal, P.steel, 0.42), mix(P.candle, P.petal, 0.55)]); group.add(path);
  let open = 0.05, reach = 0.16;
  return { group, update(cam, dt, ajar) { const d = Math.hypot(cam.x - ROSE_DOOR.x, cam.z - ROSE_DOOR.z), base = ajar ? 0.95 : 0.05, want = base + (2.15 - base) * (1 - smooth(3.0, 5.6, d)); open += (want - open) * Math.min(1, dt * 1.7); leaf.rotation.y = open; reach += ((ajar ? 1 : 0.16) - reach) * Math.min(1, dt * 0.7); path.scale.z = reach; } };
}
