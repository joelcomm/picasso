import { P, mix, tint } from './palette.js';
import { ellipse } from './paint/pen.js';

/**
 * THE FACE
 * One drawing, redrawn every frame from two numbers:
 *
 *   turn  -1..1  where you stand around the head. 0 = facing you, +1 / -1 = profile right / left.
 *   near   0..1  how close you are. Closer = the planes pull further apart.
 *
 * Every coordinate below is a continuous function of those numbers, so nothing can pop. There are
 * exactly two eye calls in the file, which is why there can never be a third eye.
 *
 * The trick is the PROFILE LINE: forehead, nose, lips, chin. Seen from the front it runs down the
 * middle and splits the face into a light and a dark half. As you walk round, it slides to the edge
 * and becomes the outline of the head in profile, while both eyes stay on the side you left behind.
 */
const EPS = 0.03;
const abs = v => Math.sqrt(v * v + EPS) - Math.sqrt(EPS) * (1 - Math.min(1, v * v)); // soft |v|
const pos = v => (v + abs(v)) / 2;                                                     // soft max(v, 0)

const PROFILE = [ // y, how far it sticks out in profile
  [0.50, -0.04], [0.36, 0.03], [0.22, 0.05], [0.15, 0.0], [0.04, 0.09], [-0.09, 0.25], [-0.15, 0.06],
  [-0.195, 0.10], [-0.255, 0.035], [-0.305, 0.09], [-0.36, 0.02], [-0.42, 0.07], [-0.50, 0.03],
];
const SIDE = [[0.56, 0.1], [0.45, 0.30], [0.24, 0.41], [0.0, 0.40], [-0.2, 0.33], [-0.38, 0.2], [-0.5, 0.05]];

export function drawFace(pen, turn, near, look, t) {
  const a = turn, A = pos(a), B = pos(-a), f = 1 - Math.min(1, abs(a)), n = near, k = look;
  const X = a * 0.21;                                // where the profile line stands
  const ln = 0.026, thin = 0.013, sad = k.sad || 0;    // sad: lids sink, brows and mouth corners give way

  // ---- hair or hat mass behind the skull; swings to the back of the head
  k.back?.(pen, a, n);

  // ---- the two halves of the face
  const left = SIDE.map(([y, x]) => [-x * (1 - 0.32 * B) - (y > 0 ? 0.09 * A : -0.02 * A), y + 0.02 * n]);
  const right = SIDE.map(([y, x]) => [x * (1 - 0.32 * A) + (y > 0 ? 0.09 * B : -0.02 * B), y - 0.02 * n]);
  const line = PROFILE.map(([y, out]) => [X + out * a, y]);
  const halfL = front => pen.poly(front ? [...line, ...left.slice().reverse()] : [[0.06, 0.5], [0.06, -0.48], ...left.slice().reverse()], { c: k.light, ga: 2.4, g: 0.17, s: ln, reg: 0.012 });
  const halfR = front => pen.poly(front ? [...line, ...right.slice().reverse()] : [[-0.06, 0.5], [-0.06, -0.48], ...right.slice().reverse()], { c: k.dark, ga: -0.5, g: 0.2, s: ln, reg: 0.012 });
  // The half you are looking at owns the profile line. At turn = 0 the line is straight and the
  // two orders look identical, so swapping them here is invisible.
  const id = pen.id;
  if (a >= 0) { pen.id = id + 1; halfR(false); pen.id = id; halfL(true); } else { pen.id = id; halfL(false); pen.id = id + 1; halfR(true); }
  pen.id = id + 2;

  // ---- flat planes laid over the halves: brow, cheeks, chin
  const L = i => left[i], R = i => right[i];
  pen.poly([[X * 0.7, 0.47], [X * 0.9 - 0.03, 0.24], [L(2)[0] + 0.05, 0.22 + 0.05 * n], [L(1)[0] + 0.04, 0.42]], { c: mix(k.light, P.cream, 0.45), s: thin, ga: 1, sc: P.umber });
  pen.poly([[L(3)[0] + 0.03, -0.02], [X * 0.5 - 0.08 - 0.05 * A, -0.06], [X * 0.6 - 0.05, -0.24], [L(4)[0] + 0.05, -0.22]], { c: mix(k.light, k.accent, 0.62), s: thin, sc: P.umber, ga: 4 });
  pen.poly([[R(3)[0] - 0.03, 0.0], [X * 0.5 + 0.09 + 0.05 * B, -0.05], [X * 0.6 + 0.07, -0.25], [R(4)[0] - 0.04, -0.21]], { c: mix(k.dark, P.umber, 0.25), s: thin, sc: P.umber, ga: 2 });
  pen.poly([[X * 0.8 - 0.1, -0.35], [X * 0.8 + 0.1, -0.36], [X * 0.7 + 0.06, -0.475], [X * 0.7 - 0.07, -0.475]], { c: mix(k.light, k.dark, 0.5), s: thin, sc: P.umber });
  const hx = R(3)[0] - 0.05 - 0.45 * A * 0.4;
  for (let i = 0; i < 4; i++) pen.line([[hx - i * 0.03, -0.11 - i * 0.035], [hx - 0.09 - i * 0.022, -0.2 - i * 0.03]], 0.011, P.umber);

  // ---- ears: the near one slides in, the far one tucks away
  ear(pen, -0.42 + 0.20 * A + 0.1 * B, 0.03, 1 - 0.95 * B, -1, k);
  ear(pen, 0.42 - 0.20 * B - 0.1 * A, 0.01, 1 - 0.95 * A, 1, k);

  k.beard?.(pen, a, n);

  // ---- mouth: dragged toward the profile edge and tilted
  pen.push(X * 0.62 + 0.03 * k.bias, -0.275 - 0.012 * n, 0.01, 0.2 * a + 0.05 * k.bias, 1 + 0.12 * n);
  const mw = 0.125 - 0.02 * abs(a), open = 0.006 + (k.talk || 0) * (0.5 + 0.5 * Math.sin(t * 5));
  pen.poly([[-mw, -0.035 * sad], [-0.045, 0.042], [0.0, 0.024], [0.05, 0.045], [mw, 0.004 - 0.035 * sad], [0, -0.008 - open]], { c: P.roseD, s: 0.013, reg: 0.008 });
  pen.poly([[-mw * 0.85, -0.006 - open], [mw * 0.85, -0.004 - open], [0.045, -0.055 - open], [-0.035, -0.058 - open]], { c: P.rose, s: 0.013, reg: 0.008 });
  pen.pop();
  if (k.moustache) {
    pen.push(X * 0.8, -0.2, 0.01, 0.12 * a);
    pen.poly([[0, 0.035], [0.17 + 0.02 * A, -0.045], [0.06, -0.03], [0, -0.012], [-0.06, -0.03], [-0.17 - 0.02 * B, -0.04]], { c: k.hair, s: 0.014 });
    pen.pop();
  }

  // ---- nose: a wedge from the front, a beak from the side, always two flat planes
  const nl = X - 0.095 - 0.15 * B, nr = X + 0.095 + 0.15 * A, base = [X + 0.05 * a, -0.155];
  const ridge = [X + 0.012 * f + 0.17 * a, -0.095];
  pen.push(0, 0, 0.012 + 0.02 * n);
  pen.poly([[X, 0.21], ridge, base, [nl, -0.09]], { c: mix(k.light, P.cream, 0.3), s: 0.02, ga: 2 });
  pen.poly([[X, 0.21], [nr, -0.09], base, ridge], { c: mix(k.dark, k.accent, 0.35), s: 0.02, ga: 5 });
  for (const s of [-1, 1]) pen.line([[X + 0.07 * a + s * 0.052, -0.112], [X + 0.07 * a + s * 0.03, -0.122]], 0.02);
  pen.pop();

  // ---- the two eyes. Profile right: both on the left half. Profile left: both on the right half.
  // They ride on the topmost plane, so an eye crossing the nose is never cut in half.
  const lid = 1 - 0.9 * k.blink, calm = (1 - 0.5 * sad) * (1 - 0.35 * (k.soft || 0));
  pen.push(0, 0, 0.022 + 0.02 * n);
  eye(pen, -0.195 + 0.012 * A + 0.15 * B, 0.10 + ((0.085 + 0.03 * n) * A - 0.045 * B) * calm, 0.108 + 0.022 * A - 0.012 * B, 0.10 + 0.16 * A - 0.1 * B, lid, k, 0);
  eye(pen, 0.195 - 0.012 * B - 0.15 * A, 0.115 + ((0.075 + 0.03 * n) * B - 0.06 * A) * calm, 0.108 + 0.022 * B - 0.012 * A, -0.10 - 0.16 * B + 0.1 * A, lid, k, 1);
  pen.pop();
  pen.z += 0.03 + 0.02 * n;

  // ---- fringe, hat brim, glasses...
  k.front?.(pen, a, n);
}

function eye(pen, x, y, w, rot, lid, k, style) {
  const sad = k.sad || 0, h = w * 0.62 * lid + 0.004, slope = (style ? 1 : -1) * w * 0.42 * sad;
  pen.push(x, y, 0.014, rot);
  pen.poly([[-w, -0.01], [-w * 0.55, h * 0.72], [0, h], [w * 0.55, h * 0.68], [w, 0.012], [w * 0.5, -h * 0.62], [0, -h * 0.8], [-w * 0.55, -h * 0.6]],
    { c: P.cream, s: 0.02, g: 0.08, reg: 0.006 });
  const r = Math.min(w * 0.46, h * 0.82), px = k.gx * w * 0.42, py = k.gy * h * 0.3;
  if (r > 0.012) {
    pen.disc(px, py, w * 0.44, r, { c: style ? k.iris : tint(k.iris, 0.7), s: 0.012, g: 0.1, reg: 0 }, 12);
    pen.disc(px, py, w * 0.23, r * 0.55, { c: P.ink, s: 0, g: 0, reg: 0 }, 10);
    pen.disc(px + w * 0.1, py + r * 0.3, w * 0.075, r * 0.17, { c: P.cream, s: 0, g: 0, reg: 0 }, 6);
  } else pen.id += 3; // keep shape identities stable through a blink
  const drop = 0.95 * sad * (lid > 0.5 ? 1 : 0); // how far the upper lid has sunk
  if (sad > 0.02 && lid > 0.5) pen.poly([[-w * 1.02, 0], [-w * 0.55, h * 0.8], [0, h * 1.08], [w * 0.55, h * 0.76], [w * 1.04, 0.01], [w * 0.5, h * (0.76 - drop * 0.8)], [0, h * (1.06 - drop)], [-w * 0.5, h * (0.8 - drop * 0.8)]], { c: tint(style ? k.dark : k.light, 0.86), s: 0.008, reg: 0 });
  else pen.id++;
  pen.line([[-w * 1.08, 0], [-w * 0.55, h * (0.78 - drop * 0.8)], [0, h * (1.06 - drop)], [w * 0.55, h * (0.74 - drop * 0.8)], [w * 1.12, 0]], 0.028);     // upper lid
  pen.line([[-w * 0.95, w * 0.62 + slope], [-w * 0.2, w * 1.08], [w * 0.95, w * 0.72 - slope]], 0.034, k.hair);                       // brow
  pen.pop();
}

function ear(pen, x, y, s, dir, k) {
  if (s < 0.08) { pen.id += 2; return; }
  pen.push(x, y, 0, 0, s * dir, s);
  pen.poly([[-0.02, 0.09], [0.05, 0.1], [0.075, 0.03], [0.045, -0.08], [-0.015, -0.1], [-0.04, 0]], { c: k.accent, s: 0.018 });
  pen.line([[0.0, 0.05], [0.04, 0.04], [0.02, -0.04]], 0.012, P.umber);
  pen.pop();
}

/** A strongman's shaved head and waxed moustache. */
export const bare = c => ({
  back(pen, a) { pen.poly([[-0.46 - a * 0.05, 0.08], [-0.42 - a * 0.05, 0.42], [-0.18, 0.62], [0.18, 0.62], [0.42 - a * 0.05, 0.42], [0.46 - a * 0.05, 0.08], [0.3, -0.35], [-0.3, -0.35]], { c, s: 0.026 }); },
  front(pen, a) { const x = a * 0.17; for (const s of [-1, 1]) pen.poly([[x, -0.17], [x + s * 0.14, -0.2], [x + s * 0.27, -0.15], [x + s * 0.31, -0.05], [x + s * 0.33, -0.17], [x + s * 0.18, -0.265], [x + s * 0.03, -0.225]], { c: P.wine, s: 0.016 }); pen.line([[-0.2 + a * 0.05, 0.44], [0.0 + a * 0.05, 0.47], [0.2 + a * 0.05, 0.43]], 0.013, P.clay); },
});
/** Harlequin's two-cornered hat. */
export const bicorne = (c, hair, trim) => ({
  back(pen, a) { const s = -a * 0.12; pen.poly([[-0.43 + s, 0.34], [0.43 + s, 0.34], [0.45 + s, -0.08], [0.33 + s, -0.26], [-0.33 + s, -0.26], [-0.45 + s, -0.08]], { c: hair, s: 0.026 }); },
  front(pen, a) { const s = -a * 0.05; pen.facet([[-0.74 + s, 0.34], [-0.4 + s, 0.62], [-0.08 + s, 0.9], [0.14 + s, 0.88], [0.44 + s, 0.6], [0.76 + s, 0.36], [0.3 + s, 0.41], [-0.28 + s, 0.4]], [c, tint(c, 0.8), tint(c, 1.15)], 2, { s: 0.026 }); pen.poly([[-0.7 + s, 0.35], [-0.27 + s, 0.41], [0.29 + s, 0.42], [0.72 + s, 0.37], [0.3 + s, 0.48], [-0.28 + s, 0.47]], { c: trim, s: 0.016 }); pen.disc(0.02 + s, 0.63, 0.055, 0.055, { c: trim, s: 0.016 }, 8); },
});

/** A long beard hangs from the chin and swings a little behind the turn. */
export const beard = c => (pen, a) => {
  const x = a * 0.13;
  pen.facet([[-0.34 + x, -0.13], [-0.17 + x, -0.17], [x * 1.4, -0.12], [0.17 + x, -0.17], [0.34 + x, -0.12], [0.24 + x * 0.7, -0.55], [0.03 + x * 0.3, -0.86], [-0.2 + x * 0.7, -0.56]], [c, tint(c, 0.8), tint(c, 1.18)], 2, { s: 0.024 });
  for (let i = 0; i < 4; i++) pen.line([[-0.16 + x + i * 0.1, -0.38], [-0.08 + x * 0.6 + i * 0.05, -0.68]], 0.011, P.night);
};

/** Hair and hats. `a` is the turn, so everything swings with the head. */
export const styles = {
  bun: c => ({
    back(pen, a) {
      const s = -a * 0.15;
      pen.disc(s * 2.5, 0.60, 0.17, 0.15, { c, s: 0.026 }, 9);
      pen.facet([[-0.46 + s, 0.1], [-0.42 + s, 0.46], [-0.16 + s, 0.68], [0.18 + s, 0.68], [0.43 + s, 0.44], [0.46 + s, 0.08], [0.34 + s, -0.3], [-0.34 + s, -0.32]], [c, tint(c, 1.35), tint(c, 0.75)], 2, { s: 0.028 });
    },
    front(pen, a) {
      const x = a * 0.14, A = pos(a), B = pos(-a);
      pen.poly([[x, 0.42], [-0.2 + x * 0.6, 0.35 + 0.09 * A], [-0.42 - 0.05 * A + 0.1 * B, 0.14 + 0.2 * B + 0.22 * A], [-0.4 - 0.06 * A + 0.07 * B, 0.46], [-0.16, 0.64], [0.02, 0.65]], { c, s: 0.024 });
      pen.poly([[x, 0.42], [0.22 + x * 0.6, 0.34 + 0.09 * B], [0.42 + 0.05 * B - 0.1 * A, 0.12 + 0.2 * A + 0.22 * B], [0.4 + 0.06 * B - 0.07 * A, 0.45], [0.18, 0.63], [0.02, 0.65]], { c: tint(c, 1.4), s: 0.024 });
      for (let i = 0; i < 4; i++) pen.line([[x - 0.03 - i * 0.05, 0.45 + i * 0.005], [-0.18 - i * 0.06, 0.58 - i * 0.05]], 0.011, P.brown);
    },
  }),
  waves: (c, streak = P.ochre) => ({
    back(pen, a) {
      const s = -a * 0.16;
      pen.facet([[-0.44 + s, 0.42], [-0.15 + s, 0.68], [0.2 + s, 0.67], [0.46 + s, 0.4], [0.56 + s, 0.0], [0.46 + s, -0.2], [0.6 + s, -0.5], [0.3, -0.62], [-0.3, -0.62], [-0.6 + s, -0.48], [-0.46 + s, -0.2], [-0.57 + s, 0.02]], [c, tint(c, 1.3), tint(c, 0.72)], 3, { s: 0.028 });
    },
    front(pen, a) {
      const x = -0.16 + a * 0.12, A = pos(a), B = pos(-a);
      pen.poly([[x, 0.45], [x + 0.3, 0.33 + 0.13 * B], [0.43 + 0.05 * B - 0.12 * A, 0.06 + 0.26 * A + 0.32 * B], [0.46 + 0.06 * B - 0.1 * A, 0.42], [0.2, 0.67], [-0.1, 0.68]], { c: tint(c, 1.25), s: 0.024 });
      pen.poly([[x, 0.45], [-0.3 + a * 0.03, 0.33 + 0.13 * A], [-0.43 - 0.05 * A + 0.12 * B, 0.05 + 0.28 * B + 0.32 * A], [-0.45 - 0.06 * A + 0.1 * B, 0.42], [-0.1, 0.68]], { c, s: 0.024 });
      for (let i = 0; i < 4; i++) pen.line([[x + 0.08 + i * 0.07, 0.42 - i * 0.02], [0.02 + i * 0.09, 0.62 - i * 0.03]], 0.011, streak);
    },
  }),
  cap: (c, hair) => ({
    back(pen, a) {
      const s = -a * 0.13;
      pen.poly([[-0.43 + s, 0.32], [0.43 + s, 0.32], [0.42 + s, -0.12], [0.2 + s, -0.25], [-0.2 + s, -0.25], [-0.42 + s, -0.12]], { c: hair, s: 0.026 });
    },
    front(pen, a) {
      pen.facet([[-0.5 - a * 0.1, 0.36], [-0.44 - a * 0.1, 0.62], [-0.1 - a * 0.1, 0.78], [0.3 - a * 0.1, 0.72], [0.5 - a * 0.1, 0.5], [0.44, 0.33], [0, 0.40]], [c, tint(c, 1.3), tint(c, 0.75)], 2, { s: 0.026 });
      pen.poly([[-0.3 + a * 0.22, 0.40], [0.32 + a * 0.22, 0.39], [0.26 + a * 0.36, 0.29], [-0.24 + a * 0.36, 0.30]], { c: tint(c, 0.6), s: 0.024 });
    },
  }),
  shawl: c => ({
    back(pen, a) {
      const s = -a * 0.1;
      pen.facet([[-0.5 + s, -0.05], [-0.44 + s, 0.44], [-0.12 + s, 0.74], [0.2 + s, 0.72], [0.47 + s, 0.42], [0.52 + s, -0.08], [0.74, -0.72], [0.36, -1.02], [0.02, -0.8], [-0.38, -1.04], [-0.74, -0.7]], [c, tint(c, 1.25), tint(c, 0.75)], 3, { s: 0.028 });
    },
    front(pen, a) {
      const s = a * 0.05, A = pos(a), B = pos(-a);
      pen.poly([[s, 0.52], [-0.3 + 0.03 * a, 0.42 + 0.04 * A], [-0.41 + 0.1 * B, 0.1 + 0.2 * B + 0.24 * A], [-0.4 + 0.1 * B, -0.3], [-0.52 + 0.08 * B, -0.3], [-0.5 + 0.06 * B, 0.36], [-0.14, 0.74], [0.04, 0.73]], { c: tint(c, 1.2), s: 0.024 });
      pen.poly([[s, 0.52], [0.3 + 0.03 * a, 0.42 + 0.04 * B], [0.41 - 0.1 * A, 0.1 + 0.2 * A + 0.24 * B], [0.4 - 0.1 * A, -0.3], [0.52 - 0.08 * A, -0.3], [0.5 - 0.06 * A, 0.35], [0.2, 0.72], [0.04, 0.73]], { c: tint(c, 0.85), s: 0.024 });
    },
  }),
  brim: (c, hair, band) => ({
    back(pen, a) {
      const s = -a * 0.13;
      pen.poly([[-0.42 + s, 0.34], [0.42 + s, 0.34], [0.46 + s, -0.1], [0.34 + s, -0.34], [-0.34 + s, -0.34], [-0.46 + s, -0.1]], { c: hair, s: 0.026 });
    },
    front(pen, a) {
      const s = -a * 0.06;
      pen.facet([[-0.33 + s, 0.42], [-0.27 + s, 0.82], [-0.02 + s, 0.76], [0.26 + s, 0.86], [0.35 + s, 0.42]], [c, tint(c, 0.78), tint(c, 1.2)], 2, { s: 0.026 });
      pen.poly([[-0.34 + s, 0.42], [-0.32 + s, 0.54], [0.33 + s, 0.55], [0.35 + s, 0.42]], { c: band, s: 0.02 });
      pen.poly([[-0.7 + a * 0.08, 0.36], [-0.4 + s, 0.47], [0.4 + s, 0.48], [0.72 + a * 0.08, 0.41], [0.42 + a * 0.05, 0.335], [-0.35 + a * 0.05, 0.31]], { c: tint(c, 0.88), s: 0.028 });
    },
  }),
};
