// The whole world is mixed from this one small paintbox.
export const HEX = {
  ochre: '#c8943f', ochreL: '#e2b96b', sand: '#dcc190', cream: '#f1e4c4',
  umber: '#5f3f27', brown: '#8d5f36', sienna: '#b0643a', terracotta: '#bd7449',
  grey: '#8d8a80', greyL: '#bfb9a8', greyD: '#55534f',
  green: '#6f7d57', greenD: '#414d3b', greenG: '#9ba688',
  rose: '#d58e84', roseL: '#ebbcab', roseD: '#a5504b',
  blue: '#71868d', blueL: '#a9b7b4', ink: '#1b1511', canvas: '#cdb88f',
  // The Blue Room's own tubes of paint, plus its two warm accents.
  night: '#0f1a2c', deep: '#1b3450', cobalt: '#2c5273', steel: '#4a7490', mist: '#7ea3b3', ice: '#b6cdd0',
  teal: '#2a5a60', tealL: '#5b8c8c', slate: '#3a4b61', moon: '#dfe8dc', paper: '#f3efe4', candle: '#f3b75c',
  // The Rose Circus.
  blush: '#ecc3b2', petal: '#dd9a8a', clay: '#b9674f', chalk: '#ead9c0', dust: '#d3a987', sage: '#a9ad92', dusk: '#8f8da0', wine: '#7f4640',
  ember: '#d67c3c',
};

const toRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
export const P = Object.fromEntries(Object.entries(HEX).map(([k, v]) => [k, toRgb(v)]));

export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const tint = (c, k) => c.map(v => Math.min(1, Math.max(0, v * k)));

/** Small seeded random generator, so the painting is the same every time. */
export function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  const f = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a, b) => a + (b - a) * f();
  f.pick = a => a[Math.floor(f() * a.length)];
  return f;
}

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
