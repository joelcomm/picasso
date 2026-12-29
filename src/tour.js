import { BLUE_DOOR, ROSE_DOOR, TENT, LINE_DOOR, VOID, EXIT_DOOR } from './doors.js';
import { streetX } from './world.js';

/**
 * THE TOUR: one unbroken move through all four rooms that ends exactly where it began.
 * Cubic splines through timed keys (position, yaw, pitch), at rest at both ends, so the last frame runs into the
 * first. Because the rooms share one coordinate system, the path is a single curve; the doors need no special case.
 *      t      position                 looking at
 */
const b = (x, y, z) => BLUE_DOOR.at(x, y, z), r = (x, y, z) => TENT.at(x, y, z), v = (x, y, z) => VOID.at(x, y, z), d = (f, x, y, z) => f.at(x, y, z);
const START = [[0.7, 1.75, -15.5], [1.1, 1.72, -26]];
const KEYS = [
  [0,     ...START],
  [5,     [0.95, 1.6, -18.9],      [streetX(-21) + 2.1, 1.5, -20.9]],     // the old man with the cane
  [8.5,   [0.6, 1.64, -22.4],      [1.3, 1.75, -28]],
  [13,    [-0.7, 1.85, -31.2],     [-0.9, 2.1, -46]],
  [18,    [-1.0, 1.95, -42.0],     [-2.4, 2.0, -57]],
  [23,    [-1.2, 1.85, -52.6],     [-4.6, 1.8, -62]],
  [27.5,  [-3.1, 1.72, -61.0],     b(0.1, 1.75, 0)],                      // toward the one cold door
  [31,    b(-0.1, 1.66, 4.4),      b(0.05, 1.65, -2)],
  [33.6,  b(0, 1.62, 1.35),        b(0.1, 1.65, -6)],
  [35.8,  b(0, 1.62, -0.7),        b(0.0, 1.7, -7)],                      // BLUE ROOM
  [39,    b(-0.1, 1.6, -2.3),      b(-0.9, 1.5, -5)],
  [42.5,  b(-0.05, 1.56, -3.5),    b(1.6, 1.5, -4.75)],                   // he remembers colour
  [47.5,  b(-0.1, 1.58, -3.9),    b(1.35, 1.6, -5.0)],
  [51.5,  b(-0.45, 1.68, -5.2),    b(-1.5, 1.85, -8)],                    // the woman, the window
  [55,    b(0.1, 1.68, -6.7),      b(1.5, 1.5, -9.2)],
  [58,    b(1.55, 1.63, -7.95),    b(1.92, 1.6, -12)],                    // the only warm light in the room
  [60.6,  b(1.95, 1.62, -9.8),     r(0, 1.9, -1)],                        // ROSE CIRCUS
  [64,    r(-0.3, 1.66, 4.7),      r(-0.1, 2.0, 0)],
  [68,    r(-1.75, 1.72, 3.3),     r(-0.1, 2.1, 0)],                      // the tent folds
  [73,    r(-2.35, 1.8, 0.9),      r(-0.35, 2.05, -0.5)],
  [77.5,  r(-1.75, 1.7, -1.75),    r(-2.5, 1.75, -3.6)],                  // the harlequin
  [82,    r(0.1, 1.72, -3.4),      r(4.3, 1.95, -6.3)],
  [86,    r(3.1, 1.7, -1.9),       r(7.0, 1.6, 1.0)],
  [89.6,  d(LINE_DOOR, 0, 1.63, 1.4),  d(LINE_DOOR, 0.05, 1.62, -4)],
  [91.8,  d(LINE_DOOR, 0, 1.63, -0.7), d(LINE_DOOR, 0.1, 1.65, -8)],      // LINE ROOM
  [95.5,  v(4.2, 1.66, -6.4),      v(6.3, 1.6, -4.6)],                    // a harlequin, one line
  [99.5,  v(3.0, 1.66, -4.0),      v(4.5, 1.45, -1.5)],                   // a guitarist, one line
  [103.5, v(1.5, 1.74, -1.7),      v(2.0, 1.8, 3.4)],                     // the acrobat, one line
  [108,   v(0.2, 1.82, 0.3),       v(-0.6, 1.9, 5.5)],                    // every line lets go
  [113,   v(-1.3, 1.78, 3.2),      d(EXIT_DOOR, 0, 1.9, 0)],
  [116.6, d(EXIT_DOOR, 0, 1.64, -1.5), d(EXIT_DOOR, 0, 1.7, 5)],
  [118.8, d(EXIT_DOOR, 0, 1.63, 0.75), d(EXIT_DOOR, 0, 1.75, 8)],         // STREET, still only outlines
  [122.5, [-4.0, 1.75, -67.6],     [3.4, 1.9, -62.5]],
  [126.5, [-1.7, 1.95, -62.3],     [4.4, 1.9, -67.5]],                    // colour comes back
  [131,   [-0.6, 2.25, -54.6],     [-0.3, 2.2, -68]],
  [137,   [-0.9, 2.3, -41.0],      [-1.6, 2.2, -58]],
  [143.5, [-0.3, 2.0, -25.6],      [-0.2, 2.0, -40]],
  [150,   ...START],
];
/** t0 lets the clocks of rooms you have left be wound to where they will have to be at the end. */
export const TOUR = { length: 150, memoryAt: 42.8, foldAt: 68, unspoolAt: 104, rewindAt: 97 };

function spline(ts, vs) { // cubic spline through every key, standing still at both ends
  const n = ts.length, m = new Array(n).fill(0), u = new Array(n).fill(0), h0 = ts[1] - ts[0], h1 = ts[n - 1] - ts[n - 2];
  m[0] = -0.5; u[0] = 3 / h0 * ((vs[1] - vs[0]) / h0);
  for (let i = 1; i < n - 1; i++) {
    const s = (ts[i] - ts[i - 1]) / (ts[i + 1] - ts[i - 1]), p = s * m[i - 1] + 2; m[i] = (s - 1) / p;
    const d = (vs[i + 1] - vs[i]) / (ts[i + 1] - ts[i]) - (vs[i] - vs[i - 1]) / (ts[i] - ts[i - 1]); u[i] = (6 * d / (ts[i + 1] - ts[i - 1]) - s * u[i - 1]) / p;
  }
  m[n - 1] = (3 / h1 * (-(vs[n - 1] - vs[n - 2]) / h1) - 0.5 * u[n - 2]) / (0.5 * m[n - 2] + 1);
  for (let i = n - 2; i >= 0; i--) m[i] = m[i] * m[i + 1] + u[i];
  return t => {
    let k = 0; while (k < n - 2 && t > ts[k + 1]) k++;
    const h = ts[k + 1] - ts[k], a = (ts[k + 1] - t) / h, b = (t - ts[k]) / h;
    return a * vs[k] + b * vs[k + 1] + ((a ** 3 - a) * m[k] + (b ** 3 - b) * m[k + 1]) * h * h / 6;
  };
}
const ts = KEYS.map(k => k[0]);
const pos = [0, 1, 2].map(i => spline(ts, KEYS.map(k => k[1][i])));
// Aim is splined as angles, not as a point, so a pan never whips when the target passes close by.
const yaws = KEYS.map(([, p, q]) => Math.atan2(p[0] - q[0], p[2] - q[2]));
for (let i = 1; i < yaws.length; i++) yaws[i] += Math.round((yaws[i - 1] - yaws[i]) / (2 * Math.PI)) * 2 * Math.PI; // always the short way round
const pitches = KEYS.map(([, p, q]) => Math.atan2(q[1] - p[1], Math.hypot(q[0] - p[0], q[2] - p[2])));
const yaw = spline(ts, yaws), pitch = spline(ts, pitches);

export function tourCamera(t, camera) {
  camera.position.set(pos[0](t), pos[1](t), pos[2](t));
  camera.rotation.set(pitch(t), yaw(t), 0, 'YXZ');
}
