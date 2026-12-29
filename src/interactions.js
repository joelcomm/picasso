import * as THREE from 'three';
import { uniforms } from './paint/material.js';
import { clamp, smooth } from './palette.js';
import { PLAZA } from './world.js';

export const EYE = 1.62;
export const START = [0.75, EYE, -4.7];
const WALK = 1.75; // metres per second: a tourist with nowhere to be

/** Walking and looking: keys + drag on desktop, on-screen stick + drag on touch. */
export class Walker {
  constructor(dom, world, onTap) {
    Object.assign(this, { dom, world, pos: new THREE.Vector3(...START), yaw: 0.34, pitch: 0.02, vel: new THREE.Vector2(), keys: new Set(), stick: new THREE.Vector2(), enabled: false, bob: 0, steps: 0 });
    this.tYaw = this.yaw; this.tPitch = this.pitch;
    const move = { KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, KeyQ: 1, KeyE: 1 };
    addEventListener('keydown', e => { if (move[e.code] && this.enabled && !e.metaKey && !e.ctrlKey) { this.keys.add(e.code); e.preventDefault(); } });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    let drag = null;
    dom.addEventListener('pointerdown', e => { if (!this.enabled || drag) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, touch: e.pointerType !== 'mouse' }; try { dom.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } });
    dom.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y, k = drag.touch ? 0.0052 : -0.0034; // mouse: view follows the pointer. touch: you pull the picture
      drag.x = e.clientX; drag.y = e.clientY; drag.far += Math.abs(dx) + Math.abs(dy);
      if (this.enabled) { this.tYaw += dx * k; this.tPitch = clamp(this.tPitch + dy * k, -0.6, 0.85); }
    });
    const up = e => { if (!drag || e.pointerId !== drag.id) return; if (e.type === 'pointerup' && drag.far < 8 && this.enabled) onTap(e.clientX, e.clientY); drag = null; };
    dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', up);

    const pad = document.getElementById('stick'), nub = pad.firstElementChild; let sid = null;
    const set = e => { const r = pad.getBoundingClientRect(), m = r.width / 2; let x = (e.clientX - r.left - m) / m, y = (e.clientY - r.top - m) / m; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.stick.set(x, -y); nub.style.transform = `translate(${x * m * 0.6}px,${y * m * 0.6}px)`; };
    pad.addEventListener('pointerdown', e => { sid = e.pointerId; try { pad.setPointerCapture(sid); } catch { /* fine */ } set(e); });
    pad.addEventListener('pointermove', e => { if (e.pointerId === sid) set(e); });
    for (const n of ['pointerup', 'pointercancel']) pad.addEventListener(n, e => { if (e.pointerId === sid) { sid = null; this.stick.set(0, 0); nub.style.transform = ''; } });
  }

  update(dt, camera, room) {
    const k = this.keys, has = (...c) => c.some(x => k.has(x)) ? 1 : 0;
    let fx = has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft') + this.stick.x, fy = has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown') + this.stick.y;
    const l = Math.hypot(fx, fy); if (l > 1) { fx /= l; fy /= l; }
    this.tYaw += (has('KeyQ') - has('KeyE')) * 1.3 * dt;
    const look = 1 - Math.exp(-dt * 16), go = 1 - Math.exp(-dt * 7);
    this.yaw += (this.tYaw - this.yaw) * look; this.pitch += (this.tPitch - this.pitch) * look;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const pace = this.pace = (this.pace ?? WALK) + ((WALK * (room.pace || 1)) - (this.pace ?? WALK)) * Math.min(1, dt * 1.5);
    this.vel.x += ((fx * c - fy * s) * pace - this.vel.x) * go; this.vel.y += ((-fx * s - fy * c) * pace - this.vel.y) * go;

    // Collision: slide along walls, get nudged round tables and people.
    let x = this.pos.x + this.vel.x * dt, z = this.pos.z + this.vel.y * dt;
    for (const [ox, oz, r] of room.obstacles) { const dx = x - ox, dz = z - oz, d = Math.hypot(dx, dz), R = r + 0.28; if (d < R) { const q = d || 1e-3; x = ox + dx / q * R; z = oz + dz / q * R; } }
    [x, z] = room.collide(x, z, this.pos.x, this.pos.z);
    const walked = Math.hypot(x - this.pos.x, z - this.pos.z); this.pos.x = x; this.pos.z = z;
    this.bob += walked * 3.4;
    camera.position.set(x, EYE + Math.sin(this.bob) * 0.018, z);
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}

/** The shatter: the shader throws every panel off its centre and brings it home (see paint/material.js). */
export class Shatter {
  constructor(world, post, sound, air) { Object.assign(this, { world, post, sound, air, t: 99, armed: true, mood: 0 }); }
  get busy() { return this.t < 3.6; }
  fire(x, y, z) {
    if (this.busy) return false;
    this.t = 0; this.turned = false; uniforms.uOrigin.value.set(x, y, z); this.sound?.shatter(); return true;
  }
  update(dt, cam, allowStep, here = true) {
    this.t += dt; this.air.shatter = this.t;
    const d = Math.hypot(cam.x - PLAZA.x, cam.z - PLAZA.z);
    if (allowStep) { if (d > 4.2) this.armed = true; if (this.armed && d < 1.9 && !this.busy) { this.armed = false; this.fire(PLAZA.x, 0.6, PLAZA.z - 2.5); } }
    this.post.material.uniforms.uBreak.value = 0.85 * smooth(0, 0.5, this.t) * (1 - smooth(0.9, 2.3, this.t));
    if (this.t > 0.95 && !this.turned && this.t < 5) { // while everything is in the air, the picture is re-composed
      this.turned = true; this.mood = (this.mood + 1) % 3; for (const f of this.world.figures) f.flip *= -1;
    }
    const m = this.post.material.uniforms.uMood; m.value += ((here ? this.mood : 0) - m.value) * Math.min(1, dt * 1.6);
  }
}

/** Which character, if any, is under the pointer? Tested as an upright capsule in screen space. */
export function pick(figures, camera, nx, ny) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(); let best = null, near = 22;
  for (const f of figures) {
    const g = f.group.position, d = camera.position.distanceTo(g); if (d > near) continue;
    a.set(g.x, 0.1, g.z).project(camera); b.set(g.x, 2.05, g.z).project(camera); if (a.z > 1) continue;
    const h = Math.abs(b.y - a.y), half = h * 0.27 / camera.aspect;
    if (Math.abs(nx - (a.x + b.x) / 2) < half && ny > Math.min(a.y, b.y) && ny < Math.max(a.y, b.y)) { best = f; near = d; }
  }
  return best;
}
