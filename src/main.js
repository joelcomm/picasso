import * as THREE from 'three';
import { applyAtmosphere } from './paint/material.js';
import { createWorld, streetCollide, exitDoor, PLAZA } from './world.js';
import { createBlueRoom } from './blueroom.js';
import { createCircus } from './circus.js';
import { createLineRoom } from './lineroom.js';
import { Portal, PortalView } from './portal.js';
import { BLUE_DOOR, ROSE_DOOR, LINE_DOOR, EXIT_DOOR, TENT, VOID, ARCH, RECT } from './doors.js';
import { Post } from './post.js';
import { Pigeons, Dove } from './birds.js';
import { Walker, Shatter, START, pick } from './interactions.js';
import { Sound } from './audio.js';
import { TOUR, tourCamera } from './tour.js';
import { HEX, P, smooth, clamp } from './palette.js';

const $ = id => document.getElementById(id), params = new URLSearchParams(location.search), hash = location.hash;
const canvas = $('view');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: params.has('capture') }); }
catch { $('hint').textContent = 'This painting needs WebGL, which this browser has switched off.'; $('enter').remove(); throw new Error('WebGL unavailable'); }
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the paintbox is already in display colours

const camera = new THREE.PerspectiveCamera(62, 1, 0.12, 260), post = new Post(renderer), view = new PortalView(renderer), sound = new Sound();

// ---- four rooms, four doors, one loop (map in doors.js) ---------------------------------------------
const world = createWorld(), pigeons = new Pigeons(sound), dove = new Dove();
const street = { name: 'street', scene: new THREE.Scene(), figures: world.figures, obstacles: world.obstacles, collide: streetCollide, hideSurfacesFromOutside: true,
  air: { time: 0, shatter: 99, fog: [0.86, 0.75, 0.6, 0.0075], fogStart: 12, clear: HEX.canvas, sketch: 0, lamps: [{ at: [...BLUE_DOOR.at(0, 0.7, 0.9), 2.3], color: [0.66, 0.84, 0.92, 0.6] }] } };
street.scene.add(world.root, pigeons.group, dove.group);
const blue = createBlueRoom(() => sound.swell()), circus = createCircus(() => sound.creak()), line = createLineRoom(() => sound.whisper());
blue.pace = 0.74; circus.pace = 0.85; line.pace = 0.9;
const rooms = { street, blue, circus, line };
for (const r of Object.values(rooms)) r.clear = new THREE.Color().setStyle(r.air.clear, THREE.LinearSRGBColorSpace);

const doors = {
  blue: new Portal(BLUE_DOOR, street, blue, { outline: ARCH, a: { color: P.mist, closed: () => world.house.open < 0.01, veil: d => 0.4 * smooth(4, 18, d) }, b: { color: [0.86, 0.74, 0.54], cover: [5.2, 8.6] } }),
  rose: new Portal(ROSE_DOOR, blue, circus, { outline: ARCH, a: { color: P.petal, cover: [3.4, 6.2], beckon: () => blue.beckon, beckonFar: 9.2, beckonColor: P.blush }, b: { color: P.mist, cover: [5.0, 8.0] } }),
  line: new Portal(LINE_DOOR, circus, line, { outline: RECT, a: { color: [0.94, 0.84, 0.75], cover: [2.7, 5.4], beckon: () => circus.beckon, beckonFar: 8.8, beckonColor: [1, 0.99, 0.96] }, b: { color: P.blush, cover: [4.5, 8.5] } }),
  exit: new Portal(EXIT_DOOR, street, line, { outline: RECT, a: { color: P.paper, closed: () => !exitDoor.open, cover: [2.8, 6.5] }, b: { color: P.paper, cover: [40, 41], gate: () => Math.min(1 - line.color, smooth(2.2, 4.6, doors.exit.dist ?? 9)) } }),
};
const portals = Object.values(doors);
let room = street;
const shatter = new Shatter(world, post, sound, street.air);

const tap = (x, y) => {
  const nx = x / innerWidth * 2 - 1, ny = 1 - y / innerHeight * 2;
  if (room === line) { const d = line.dove, v = new THREE.Vector3(d.x, d.y + 0.2, d.z).project(camera); if (v.z < 1 && Math.hypot((v.x - nx) * camera.aspect, v.y - ny) < 0.28) line.unspool(); return; }
  const f = pick(room.figures, camera, nx, ny); if (!f) return;
  if (room === blue) { if (f === blue.elder) blue.remember(); } else if (room === circus) { if (f === circus.acrobat) circus.fold(); } else if (shatter.fire(f.group.position.x, 1.4, f.group.position.z)) f.poke = 0;
};
const walker = new Walker(canvas, world, tap);

/** Put the viewer somewhere without walking there. */
const enter = r => { room = r; for (const p of portals) p.lastZ = undefined; for (const q of Object.values(rooms)) for (const f of q.figures) f.fresh = true; };

// ---- modes: title -> walk <-> tour ---------------------------------------------------------------------
const pointer = [0, 0], gaze = [0, 0], hostess = world.figures[0]; // the woman in the doorway greets you on the title card
let mode = 'title', time = 0, tourT = 0, fade = 0, held = null, knew = false, fired = {}, tourClock = 0, blueClock = 0;
const setMode = m => { mode = m; document.body.dataset.mode = m; walker.enabled = m === 'walk'; walker.keys.clear(); walker.stick.set(0, 0); };
function startTour() {
  held = mode === 'walk' ? room : street; knew = exitDoor.open; hostess.gaze = null; document.activeElement?.blur(); setMode('tour'); fade = params.has('capture') ? 0 : 1; tourClock = time = 40; blueClock = blue.air.time; beginLap();
}
/** One lap. Everything the first frame shows is put in a known state, so the last frame can match it. */
function beginLap() {
  tourT = 0; fired = {}; time = tourClock; shatter.t = 99; shatter.mood = 0; post.material.uniforms.uMood.value = 0; street.air.sketch = 0; sketchClock = 99; enter(street); line.reset(); exitDoor.open = false; world.house.wall = 1; blue.beckon = circus.beckon = false; pigeons.settle(false); dove.perch(3, false);
  tourCamera(0, camera); camera.updateMatrixWorld(); for (let i = 0; i < 120; i++) world.update(camera.position, time, 0.05, null);
}
function endTour() { fade = 1; exitDoor.open = knew; setMode('walk'); pigeons.settle(false); dove.hold = false; line.reset(); street.air.sketch = 0; sketchClock = 99; enter(held); shatter.armed = false; }
// Entering is the click browsers wait for before they allow sound, so the music starts with it.
const music = () => { if (!sound.on) $('sound').click(); };
$('enter').onclick = () => { music(); hostess.gaze = null; fade = 0.9; enter(street); setMode('walk'); };
$('tourA').onclick = $('tourB').onclick = e => { e.stopPropagation(); if (mode === 'title') music(); startTour(); };
$('sound').onclick = () => { const on = sound.toggle(); $('sound').setAttribute('aria-pressed', on); $('sound').querySelector('span').textContent = on ? 'Sound on' : 'Sound off'; };
addEventListener('pointermove', e => { pointer[0] = e.clientX / innerWidth * 2 - 1; pointer[1] = 1 - e.clientY / innerHeight * 2; });
canvas.addEventListener('pointerup', () => { if (mode === 'tour' && tourT > 1) endTour(); });
addEventListener('keydown', e => { if (e.repeat) return; if (e.code === 'Escape' && mode === 'tour') endTour(); else if (e.code === 'KeyT' && mode === 'walk') startTour(); else if (e.code === 'KeyM' && mode !== 'title') $('sound').click(); });

// ---- size and adaptive sharpness -----------------------------------------------------------------------
let ratio = Math.min(devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.5 : 2);
function resize() {
  const w = innerWidth, h = innerHeight, W = Math.round(w * ratio), H = Math.round(h * ratio);
  renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); post.setSize(W, H); view.setSize(W, H);
  camera.aspect = w / h; camera.fov = w < h ? 74 : 60; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
let slow = 0, settled = 0;
function adapt(dt) { // drop resolution, never smoothness
  settled += dt; if (settled < 2 || dt > 0.2) return;
  slow = slow * 0.96 + (dt > 1 / 48 ? 0.04 : 0);
  if (slow > 0.6 && ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.84); slow = 0; settled = 0; resize(); }
}

// ---- one frame -----------------------------------------------------------------------------------------
let cameFrom = null, tick = 0, sketchClock = 99, sketchFrom = 0;
const go = next => { if (room === line && next === street) { exitDoor.open = true; sketchClock = 0; sketchFrom = street.air.sketch; } room = next; };
const owed = { blue: 0, circus: 0, line: 0 };
const paperColor = new THREE.Color().setRGB(...P.paper), blank = new THREE.Color();
const prepare = (r, clip) => { applyAtmosphere(r.air, clip); renderer.setClearColor(r.air.sketch ? blank.copy(r.clear).lerp(paperColor, Math.min(1, r.air.sketch * 1.4)) : r.clear); };

export function frame(dt) {
  time += dt; tick++;
  if (mode === 'tour') {
    tourT += dt;
    if (tourT >= TOUR.length - 1e-6) { tourT = 0; beginLap(); }
    if (!fired.memory && tourT > TOUR.memoryAt) fired.memory = blue.remember() || true;
    if (!fired.fold && tourT > TOUR.foldAt) fired.fold = circus.fold() || true;
    if (!fired.unspool && tourT > TOUR.unspoolAt) fired.unspool = line.unspool() || true;
    if (!fired.rewind && tourT > TOUR.rewindAt) { // out of sight: wind the street and the Blue Room to meet the first frame
      fired.rewind = true; time = tourClock - (TOUR.length - tourT); blue.air.time = blueClock - (TOUR.length - tourT) * 0.55; pigeons.settle(true); dove.perch(3, true); for (const f of world.figures) f.fresh = true;
    }
    tourCamera(tourT, camera);
  } else if (mode === 'title') {
    // Sway slowly round her: the face re-composes behind the title, and her eyes follow the pointer.
    const g = hostess.group.position, a = hostess.facing + 0.12 + Math.sin(time * 0.42) * 0.55, tall = camera.aspect < 1, R = tall ? 2.7 : 2.05;
    camera.position.set(g.x + Math.sin(a) * R, 1.6, g.z + Math.cos(a) * R);
    camera.rotation.set(tall ? 0.2 : 0.1, a + (tall ? 0 : Math.atan(0.42 * camera.aspect * Math.tan(camera.fov * Math.PI / 360))), 0, 'YXZ');
    const at = tall ? 0 : 0.42; for (let i = 0; i < 2; i++) gaze[i] += ((pointer[i] - (i ? 0 : at)) * 0.75 - gaze[i]) * Math.min(1, dt * 7); hostess.gaze = gaze;
  } else walker.update(dt, camera, room);
  fade = Math.max(0, fade - dt * 0.9); post.material.uniforms.uFade.value = smooth(0, 1, fade);

  camera.updateMatrixWorld();
  const cam = camera.position, d = camera.matrixWorld.elements, yaw = Math.atan2(d[8], d[10]), fwd = { x: -d[8], z: -d[10] };

  // Which room are we in, and which neighbours can we see?
  let next = room; for (const p of portals) { const r = p.crossed(room, cam); if (r !== room) { next = r; cameFrom = p; } }
  if (next !== room) go(next);
  const seen = new Set([room]);
  for (const p of portals) { p.visible = false; if (p.touches(room) && p.look(room, camera, view.w, view.h)) seen.add(p.other(room)); }

  // Leaving the Line Room, the street is ink for a moment before its colour comes back.
  if (sketchClock > 0 || room !== street) sketchClock += dt; else sketchClock = dt;
  if (room === line) street.air.sketch = 0.42 * line.color + (1 - line.color); else street.air.sketch = sketchClock < 9 ? Math.max(sketchFrom * (1 - smooth(0, 1.4, sketchClock)), smooth(0.1, 1.1, sketchClock) * (1 - smooth(2.4, 7.5, sketchClock))) : 0;

  // Rooms you cannot see stand still; ones seen from afar run at half rate.
  // The white door stays once you have used it. In the Tour the wall closes over it again, far behind you, ready for the next lap.
  world.house.wall = mode === 'tour' && tourT > 134 ? smooth(134, 139, tourT) : room === line || exitDoor.open ? 0 : 1;
  shatter.update(dt, cam, mode === 'walk' && room === street, room === street); // the new light after a shatter belongs to the street alone
  if (seen.has(street)) { street.air.time = time; world.update(cam, time, dt, fwd); street.air.lamps[0].color[3] = 0.6 * world.house.open; pigeons.update(cam, yaw, time, dt); dove.update(cam, yaw, time, dt); }
  for (const r of [blue, circus, line]) {
    owed[r.name] += dt; if (!seen.has(r)) continue;
    if (r !== room && tick % 2 && portals.some(p => p.visible && p.other(room) === r && p.dist > 7)) continue;
    r.update(cam, Math.min(owed[r.name], 0.1), fwd, r === room && mode === 'walk' ? true : r === room ? null : false); owed[r.name] = 0;
  }

  { const u = post.material.uniforms.uVignette; u.value += ((room === line ? 0.2 : 0.5) - u.value) * Math.min(1, dt * 0.8); }

  // Music crossfades over the last few steps before a door and the first few after it; exactly level on the threshold.
  const mix = { street: 0, blue: 0, circus: 0, line: 0 }; mix[room.name] = 1;
  for (const p of portals) if (p.touches(room) && (p !== doors.exit || room === line || exitDoor.open)) {
    // Once you are through, the room behind you also fades with time, so lingering by the door never leaves two tunes playing.
    const near = Math.hypot(Math.max(0, Math.abs(p.lx) - 0.6), p.lz); p.gone = clamp((p.gone || 0) + (near < 0.45 ? -dt / 0.4 : cameFrom === p ? dt / 2.6 : -dt), 0, 1);
    const k = 0.5 * (1 - smooth(0, 2.4, near)) * (1 - smooth(0, 1, p.gone)); mix[room.name] -= k; mix[p.other(room).name] += k; }
  sound.warm = blue.remembering; sound.odd = circus.foldAmount; sound.update(cam, mix);

  view.render(portals.filter(p => p.touches(room)), room, camera, prepare);
  prepare(room); post.render(room.scene, camera);
}

// ---- diagnostics, all behind the address bar --------------------------------------------------------------
// #fps  live readout   #bench  flat-out timing   #blue #circus #line #plaza  start there   (combine: #bench-circus)
let meter = null, frames = 0, since = 0, worst = 0;
const badge = () => { const o = document.body.appendChild(document.createElement('output')); o.style.cssText = 'position:fixed;left:10px;bottom:10px;background:#1b1511;color:#f1e4c4;padding:4px 10px;font:16px monospace'; return o; };
if (hash.startsWith('#fps')) meter = badge();
function measure(dt) { frames++; since += dt; worst = Math.max(worst, dt); if (since > 1) { meter.textContent = `${(frames / since).toFixed(0)} fps, worst ${(worst * 1000).toFixed(0)} ms, ${canvas.width}x${canvas.height}, music ${Object.keys({ ...sound.files, ...sound.buffers }).length}/4 ${Object.keys(sound.voices).join('+')}`; frames = since = worst = 0; } }
const SPAWN = { blue: [blue, BLUE_DOOR.toWorld(-0.2, -5.6), BLUE_DOOR.yaw - 0.35], circus: [circus, TENT.toWorld(-0.6, 5.2), TENT.yaw - 0.1], line: [line, VOID.toWorld(0, 2.6), VOID.yaw - 0.4], plaza: [street, BLUE_DOOR.toWorld(1, 5.6), BLUE_DOOR.yaw] };
for (const [k, [r, [x, z], y]] of Object.entries(SPAWN)) if (hash.includes(k)) { setMode('walk'); hostess.gaze = null; enter(r); walker.pos.set(x, START[1], z); walker.yaw = walker.tYaw = y; }

let last = performance.now();
function loop(now) { const dt = (now - last) / 1000; last = now; if (meter) measure(dt); adapt(dt); frame(Math.min(dt, 0.05)); }
frame(0.016);
if (!params.has('capture')) renderer.setAnimationLoop(loop);
window.picasso = { exitDoor, frame, startTour, setMode, enter, enterQuiet: r => { go(r); for (const p of portals) p.lastZ = undefined; }, walker, world, shatter, camera, renderer, dove, pigeons, sound, view, doors, rooms, street, blue, circus, line, TENT, VOID, post, TOUR, tourCamera, get room() { return room.name; }, get mode() { return mode; }, get tourTime() { return tourT; }, get ratio() { return ratio; }, get time() { return time; } };
if (hash.startsWith('#bench')) setTimeout(() => {
  const gl = renderer.getContext(), px = new Uint8Array(4), run = n => { const t = performance.now(); for (let i = 0; i < n; i++) frame(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return (performance.now() - t) / n; };
  run(20); const ms = run(60); badge().textContent = `${ms.toFixed(1)} ms per frame = ${(1000 / ms).toFixed(0)} fps possible, ${canvas.width}x${canvas.height}`;
}, 1500);
window.ready = true;
