import * as THREE from 'three';
import { Pen } from './paint/pen.js';
import { windowAt } from './buildings.js';
import { uniforms } from './paint/material.js';
import { ARCH, RECT, HALF, BLUE_DOOR as DOOR } from './doors.js';
import { P, mix, tint, rng, smooth, clamp } from './palette.js';

/**
 * PORTALS
 * There is one camera and one player position in one shared coordinate system (see doors.js), so nothing
 * is ever teleported: walking through a door only changes which scene is drawn directly and which is
 * drawn inside the doorway, with the same camera, pixel for pixel.
 */
const smoothClamp = (lx, k) => clamp(lx, -(0.75 + (0.32 - 0.75) * k), 0.75 + (0.32 - 0.75) * k);

/** The four-sided reveal between a wall and the threshold plane. */
export function reveal(pen, z0, z1, a, b, outline = ARCH, s = 0.02) {
  for (let i = 0; i < outline.length - 1; i++) {
    const p = outline[i], q = outline[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy);
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(dx / l, dy / l, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(dy / l, -dx / l, 0)).setPosition(p[0], p[1], 0);
    pen.on(m, k => k.poly([[0, z0], [l, z0], [l, z1], [0, z1]], { c: i % 2 ? a : b, s }));
  }
}
export function archStones(pen, w, colors, s) {
  for (let i = 0; i < ARCH.length - 1; i++) {
    const p = ARCH[i], q = ARCH[i + 1], k = 1 + w / 0.58, out = ([x, y]) => [x * k, y < 0.01 ? 0 : y + w * (y > 2 ? 1 : 0.35)];
    const n = i === 0 || i === ARCH.length - 2 ? 3 : 1;
    for (let j = 0; j < n; j++) { const t = v => [p[0] + (q[0] - p[0]) * v, p[1] + (q[1] - p[1]) * v], u = v => { const a = out(p), b = out(q); return [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v]; }; pen.poly([t(j / n), t((j + 1) / n), u((j + 1) / n), u(j / n)], { c: colors[(i + j) % colors.length], s }); }
  }
}

/** The ochre house beside the café. Everything about it is warm except its door. */
export function portalHouse() {
  const group = new THREE.Group(); group.position.set(DOOR.x, 0, DOOR.z); group.rotation.y = DOOR.yaw;
  const pen = new Pen(2100), r = rng(21), L = -1.28, R = 1.16, oc = [P.ochre, P.ochreL, mix(P.ochre, P.sand, 0.4), tint(P.ochre, 0.88)], tc = [P.terracotta, mix(P.terracotta, P.ochre, 0.4), P.sienna, tint(P.terracotta, 1.1)];
  // Left leaf, with the opening.
  pen.push(0, 0, 0.25);
  pen.poly([[L, 0], ...ARCH, [R, 0], [R, 8.3], [L, 7.9]], { c: P.ochre, s: 0.085, g: 0.2 });
  pen.facet([[L, 2.9], [R, 2.8], [R, 8.3], [L, 7.9]], oc, 4, { s: 0, inner: 0.024 });
  pen.poly([[L + 0.03, 0.04], [-0.84, 0.04], [-0.84, 0.72], [L + 0.03, 0.66]], { c: mix(P.ochre, P.grey, 0.55), s: 0.026 }); pen.poly([[0.84, 0.04], [R - 0.03, 0.04], [R - 0.03, 0.8], [0.84, 0.74]], { c: mix(P.ochre, P.grey, 0.55), s: 0.026 });
  archStones(pen, 0.24, [P.ice, P.moon, P.mist], 0.04);
  windowAt(pen, -0.05, 4.05, 0.62, 1.12, P.green, r, 0.04, 1, true); windowAt(pen, -0.05, 6.3, 0.62, 1.12, P.green, r, -0.07, 0);
  pen.pop();
  reveal(pen, 0, 0.25, P.ice, P.mist);
  // Right leaf, turned a little away.
  const plane = (x, z, ry, fn) => pen.on(new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z), fn);
  plane(R, 0.25, 0.2, k => {
    const d0 = 0.59, d1 = 1.75; // the way out of the Line Room: a door somebody has only drawn
    k.poly([[0, 0], [d0, 0], [d0, 2.4], [d1, 2.4], [d1, 0], [2.35, 0], [2.35, 7.7], [0, 8.3]], { c: P.terracotta, s: 0.085, g: 0.2 });
    k.facet([[0, 2.75], [2.35, 2.7], [2.35, 7.7], [0, 8.3]], tc, 4, { s: 0, inner: 0.024 }); k.poly([[0.03, 0.03], [d0 - 0.12, 0.03], [d0 - 0.12, 0.66], [0.03, 0.6]], { c: mix(P.terracotta, P.grey, 0.5), s: 0.026 }); k.poly([[d1 + 0.12, 0.03], [2.32, 0.03], [2.32, 0.72], [d1 + 0.12, 0.68]], { c: mix(P.terracotta, P.grey, 0.5), s: 0.026 });
    k.poly([[d0 - 0.11, 0], [d0, 0], [d0, 2.4], [d1, 2.4], [d1, 0], [d1 + 0.12, 0], [d1 + 0.1, 2.52], [d0 - 0.12, 2.5]], { c: P.paper, s: 0.022, g: 0.05 });
    k.line([[d0 - 0.2, -0.0], [d0 - 0.17, 1.3], [d0 - 0.19, 2.58], [1.2, 2.61], [d1 + 0.2, 2.57], [d1 + 0.18, 1.2], [d1 + 0.21, 0.0]], 0.05);
    windowAt(k, 1.15, 4.05, 0.62, 1.1, P.green, r, 0.1, 0); windowAt(k, 1.15, 6.2, 0.62, 1.05, P.green, r, -0.05, 1);
  });
  plane(2.257, -0.227, 0.2, k => reveal(k, 0, 0.25, P.paper, tint(P.paper, 0.9), RECT, 0.018));
  const side = [P.sienna, P.brown, tint(P.sienna, 1.15)];
  plane(L - 1.75, -0.75, -0.52, k => { k.facet([[0, 0], [2.03, 0], [2.03, 7.9], [0, 7.2]], side, 3, { s: 0.085, inner: 0.03 }); windowAt(k, 0.95, 2.9, 0.55, 1.15, P.green, r, 0.14, 1); windowAt(k, 0.95, 5.3, 0.55, 1.1, P.green, r, -0.1, 0); });
  plane(3.45, -0.22, 0.95, k => k.facet([[0, 0], [1.7, 0], [1.7, 6.9], [0, 7.7]], side, 3, { s: 0.085, inner: 0.03 }));
  pen.on(new THREE.Matrix4().setPosition(0, 0, -1.6), k => k.poly([[-3.2, 0], [4.6, 0], [4.6, 6.8], [-3.2, 7]], { c: P.brown, s: 0.06 }));
  pen.on(new THREE.Matrix4().makeRotationX(-0.8).setPosition(0, 7.9, 0.3), k => { k.poly([[L - 0.15, 0], [R, 0.4], [R - 0.2, 2.2], [L + 0.3, 1.9]], { c: P.terracotta, s: 0.08 }); k.poly([[R, 0.4], [3.6, -0.2], [3.3, 1.6], [R - 0.2, 2.2]], { c: P.sienna, s: 0.08 }); });
  // Cold light lying on the warm street: only as much of it as the door lets out.
  const cold = new Pen(2160), spill = new THREE.Group();
  cold.on(new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0.066, 0), k => {
    k.gap = 0.0015;
    k.poly([[-0.6, -0.1], [0.6, -0.1], [1.5, -3.9], [-0.1, -4.6], [-1.35, -3.5]], { c: mix(P.mist, P.ice, 0.45), s: 0.026, sc: P.steel, g: 0.3, ga: 1.57 });
    k.poly([[-0.6, -0.1], [-0.12, -0.1], [-0.35, -4.2], [-1.35, -3.5]], { c: P.mist, s: 0.016, sc: P.steel, g: 0.3 });
    k.poly([[0.25, -0.1], [0.6, -0.1], [1.5, -3.9], [0.75, -4.2]], { c: mix(P.mist, P.tealL, 0.5), s: 0.016, sc: P.steel, g: 0.3 });
  });
  group.add(pen.mesh()); spill.add(cold.mesh()); group.add(spill);

  // Where the white door will be there is, at first, only wall and a shuttered window. It goes when you come out that way.
  const patch = new THREE.Group(), pp = new Pen(2180);
  pp.poly([[0.3, 0], [2.06, 0], [2.06, 2.74], [0.3, 2.74]], { c: P.terracotta, s: 0 }); pp.facet([[0.3, 0.7], [2.06, 0.7], [2.06, 2.74], [0.3, 2.74]], tc, 3, { s: 0, inner: 0.024 });
  pp.poly([[0.3, 0.03], [2.06, 0.03], [2.06, 0.71], [0.3, 0.62]], { c: mix(P.terracotta, P.grey, 0.5), s: 0.026 }); windowAt(pp, 1.15, 1.18, 0.62, 1.1, P.green, r, -0.06, 1);
  patch.position.set(R + 0.07 * Math.sin(0.2), 0, 0.25 + 0.07 * Math.cos(0.2)); patch.rotation.y = 0.2; patch.add(pp.mesh()); group.add(patch);

  // The leaf: shut from afar, swinging wide as you come.
  const leaf = new THREE.Group(), lp = new Pen(2140); leaf.position.set(-HALF, 0, 0.3);
  const body = ARCH.map(([x, y]) => [x + HALF, y]);
  lp.poly(body, { c: P.cobalt, s: 0.05, g: 0.3 }); lp.poly([[0.62, 0], [1.16, 0], [1.16, 1.84], [0.96, 2.26], [0.62, 2.42]], { c: P.deep, s: 0.03 });
  for (const [x, y, w, h] of [[0.12, 0.25, 0.4, 0.75], [0.12, 1.15, 0.4, 0.75], [0.68, 0.25, 0.38, 0.75], [0.68, 1.15, 0.36, 0.75]]) lp.poly([[x, y], [x + w, y + 0.03], [x + w - 0.02, y + h], [x + 0.02, y + h - 0.03]], { c: x < 0.5 ? P.steel : P.slate, s: 0.022 });
  lp.disc(1.04, 1.06, 0.05, 0.05, { c: P.moon, s: 0.018 }, 7);
  lp.on(new THREE.Matrix4().makeRotationY(Math.PI).setPosition(1.16, 0, -0.02), k => { // its inner face
    k.poly(body.map(([x, y]) => [1.16 - x, y]), { c: P.steel, s: 0.05, g: 0.3 }); for (const [y, h] of [[0.22, 0.62], [1.02, 0.95]]) k.poly([[0.16, y], [1.0, y + 0.04], [0.98, y + h], [0.18, y + h - 0.04]], { c: P.cobalt, s: 0.024 }); k.line([[0.16, 0.24], [1.0, 0.86]], 0.02, P.night);
  });
  leaf.add(lp.mesh()); group.add(leaf);

  const house = { group, open: 0, wall: 1 }; // open: the blue door. wall: 1 = the white door is not there yet
  house.update = (cam, dt) => {
    const d = Math.hypot(cam.x - DOOR.x, cam.z - DOOR.z), want = smooth(6.4, 3.7, d);
    house.open += (want - house.open) * Math.min(1, dt * 3.2); if (want === 0 && house.open < 0.004) house.open = 0; leaf.rotation.y = -2.2 * house.open; spill.scale.z = 0.05 + 0.95 * house.open;
    patch.visible = house.wall > 0.001; patch.scale.y = Math.max(0.001, house.wall);
  };
  house.update({ x: 0, z: 0 }, 1);
  return house;
}

/** A path of light lying on the floor in front of a door. scale.z = 0..1 lets it reach further into the room. */
export function lightPath(seed, side, lean, length, colors) {
  const p = new Pen(seed); p.kind = 2; p.gap = 0.0015; // kind 2: not dimmed by the room's fog
  p.on(new THREE.Matrix4().makeRotationX(-Math.PI / 2), k => { const y = -side; k.poly([[-0.56, 0.22 * y], [0.56, 0.22 * y], [0.95 + lean, length * 0.86 * y], [0.1 + lean, length * y], [-1.0 + lean, length * 0.9 * y]], { c: colors[0], s: 0, g: 0.35, ga: -1.57 * y }); k.poly([[-0.3, 0.22 * y], [0.4, 0.22 * y], [0.45 + lean, length * 0.8 * y], [-0.45 + lean, length * 0.74 * y]], { c: colors[1], s: 0, g: 0.35, ga: -1.57 * y }); });
  const m = p.mesh(); m.position.y = 0.052; m.frustumCulled = false; return m;
}

/** One doorway between room a (its +z side) and room b (its -z side). */
export class Portal {
  /**
   * o.outline  ARCH or RECT. o.a / o.b describe the doorway as seen from each room:
   *   cover    [near, far]: fully open closer than near, covered beyond far (metres). null = never covered
   *   beckon   optional () => bool: once true the cover opens from beckonFar instead, to say "this way"
   *   color    what the cover looks like (light behind canvas, paper, daylight)
   *   veil     optional (distance) => 0..1, a haze over the live picture
   *   gate     optional () => 0..1, an extra cover that a room can lift
   */
  constructor(frame, a, b, o) {
    Object.assign(this, { frame, a, b, o, side: 0 });
    const rect = o.outline === RECT, w = rect ? HALF * 2 : 1.36, h = rect ? 2.4 : 2.6;
    // A shallow box rather than a sheet: at the instant of crossing, the camera's near plane is already
    // inside it, so there is never a frame in which the doorway is clipped away.
    const surface = (room, z, look) => {
      const material = new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { tView: { value: null }, uSize: { value: new THREE.Vector2(1, 1) }, uVeil: { value: 0 }, uCover: { value: 1 }, uColor: { value: new THREE.Color().setRGB(...look.color) }, uBrush: uniforms.uBrush },
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform sampler2D tView, uBrush; uniform vec2 uSize; uniform float uVeil, uCover; uniform vec3 uColor; varying vec3 vP;
          void main(){
            vec4 b = texture2D(uBrush, vP.xy * vec2(0.22, 0.6)), c = texture2D(uBrush, vP.xy * 0.55 + 0.3);
            vec3 flatCol = uColor * (0.93 + (b.r - 0.5) * 0.4), col = flatCol;
            if (uCover < 0.999) {              // opens from the middle outward, in brush strokes
              float n = 0.62 * (1.0 - length(vP.xy / vec2(0.75, 1.5))) + 0.38 * c.r + 0.1 * b.r;
              col = mix(flatCol, mix(texture2D(tView, gl_FragCoord.xy / uSize).rgb, vec3(0.62, 0.78, 0.84), uVeil), uCover < 0.001 ? 1.0 : smoothstep(uCover - 0.06, uCover + 0.06, n * 0.9 + 0.08));
            }
            gl_FragColor = vec4(col, 1.0);
          }`,
      });
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.5), material);
      m.applyMatrix4(frame.matrix().multiply(new THREE.Matrix4().makeTranslation(0, rect ? 1.2 : 1.29, z))); room.scene.add(m); (room.surfaces ||= []).push(m); m.facing = () => z < 0 ? this.lz > 0 : this.lz <= 0; return m;
    };
    this.meshA = surface(a, -0.25, o.a); this.meshB = surface(b, 0.25, o.b);
    this.corners = [-0.7, 0.7].flatMap(x => [0, 2.6].flatMap(y => [-0.5, 0.5].map(z => new THREE.Vector3(...frame.at(x, y, z)))));
    const { S, C } = frame, d = S * frame.x + C * frame.z;
    this.keepB = [-S, 0, -C, d]; this.keepA = [S, 0, C, -d];
    this.v = new THREE.Vector4();
  }
  touches(room) { return room === this.a || room === this.b; }
  other(room) { return room === this.a ? this.b : this.a; }
  mesh(room) { return room === this.a ? this.meshA : this.meshB; }

  /** If the viewer has just stepped over this threshold out of `room`, return the room they are in now. */
  crossed(room, cam) {
    const [x, z] = this.frame.toLocal(cam.x, cam.z), was = this.lastZ; this.lx = x; this.lz = z; this.lastZ = z;
    if (was === undefined || Math.abs(x) > 0.75 || Math.abs(z - was) > 1) return room;
    if (room === this.a && was > 0 && z <= 0) return this.b;
    if (room === this.b && was <= 0 && z > 0) return this.a;
    return room;
  }

  /** Decide what the doorway shows from here. Returns true if the other room must be drawn. */
  look(room, camera, w, h) {
    const front = room === this.a ? this.lz > 0 : this.lz <= 0, look = room === this.a ? this.o.a : this.o.b, dist = Math.hypot(this.lx, this.lz), u = this.mesh(room).material.uniforms;
    const shut = look.closed?.(), cover = shut ? 1 : Math.max(look.cover ? smooth(look.cover[0], look.beckon?.() ? look.beckonFar : look.cover[1], dist) : 0, look.gate ? look.gate() : 0);
    this.mesh(room).visible = front; u.uCover.value = cover; const c = look.beckon?.() && look.beckonColor || look.color; u.uColor.value.setRGB(...c); u.uVeil.value = look.veil ? look.veil(dist) : 0; this.dist = dist;
    let on = front && cover < 0.999 && dist < 95, x0 = 1, x1 = -1, y0 = 1, y1 = -1;
    if (on && dist > 1.6) {
      const pv = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); let behind = 0;
      for (const c of this.corners) { const v = this.v.set(c.x, c.y, c.z, 1).applyMatrix4(pv); if (v.w < 0.1) { behind++; continue; } x0 = Math.min(x0, v.x / v.w); x1 = Math.max(x1, v.x / v.w); y0 = Math.min(y0, v.y / v.w); y1 = Math.max(y1, v.y / v.w); }
      if (behind === 8) on = false; else if (behind) { x0 = y0 = -1; x1 = y1 = 1; }
    } else { x0 = y0 = -1; x1 = y1 = 1; }
    x0 = clamp(x0, -1, 1); x1 = clamp(x1, -1, 1); y0 = clamp(y0, -1, 1); y1 = clamp(y1, -1, 1);
    // Only the doorway's own rectangle of the other room is drawn.
    this.rect = [Math.max(0, Math.floor((x0 + 1) / 2 * w) - 2), Math.max(0, Math.floor((y0 + 1) / 2 * h) - 2), Math.ceil((x1 - x0) / 2 * w) + 5, Math.ceil((y1 - y0) / 2 * h) + 5];
    return this.visible = on && x1 > x0 && y1 > y0;
  }
}

/** Draws neighbouring rooms into their doorways. Two pictures are enough: no room has more than two doors. */
export class PortalView {
  constructor(renderer) {
    this.renderer = renderer;
    this.targets = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { samples: 4, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }));
  }
  setSize(w, h) { this.w = w; this.h = h; for (const t of this.targets) t.setSize(w, h); }
  /** prepare(room, clip) must set that room's atmosphere and clear colour. */
  render(portals, room, camera, prepare) {
    let slot = 0;
    for (const p of portals) {
      if (!p.visible || slot > 1) continue;
      const there = p.other(room), target = this.targets[slot++], keep = there.surfaces.map(m => [m, m.visible, m.material.uniforms.uCover.value]);
      // Doors seen through a door show only their cover. They are always far enough away to be covered
      // for the visitor too, so stepping through changes nothing.
      for (const m of there.surfaces) { m.visible = m !== p.mesh(there) && !there.hideSurfacesFromOutside && m.facing(); m.material.uniforms.uCover.value = 1; }
      prepare(there, there === p.b ? p.keepB : p.keepA);
      target.scissorTest = true; target.scissor.set(...p.rect);
      this.renderer.setRenderTarget(target); this.renderer.render(there.scene, camera); this.renderer.setRenderTarget(null);
      for (const [m, v, c] of keep) { m.visible = v; m.material.uniforms.uCover.value = c; }
      const u = p.mesh(room).material.uniforms; u.tView.value = target.texture; u.uSize.value.set(this.w, this.h);
    }
  }
}

/** Keep a walker out of the wall round a doorway, but let them through the middle. side = +1 if the room is on +z. */
export function doorway(frame, side, x, z, wallHalf = 99, shut = false) {
  let [lx, lz] = frame.toLocal(x, z), q = lz * side;
  if (q > 0.6 || q < -0.8 || Math.abs(lx) > wallHalf) return [x, z];
  if (Math.abs(lx) < 0.75 && !shut) lx = smoothClamp(lx, smooth(0.6, 0.25, q)); else q = 0.6;
  return frame.toWorld(lx, q * side);
}
