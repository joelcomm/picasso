import * as THREE from 'three';

/**
 * WHERE THE DOORS ARE
 * All four rooms share one coordinate system. A Frame is a doorway: x to the right as you walk in,
 * +z back the way you came, z = 0 the threshold. Because each room is its own THREE.Scene, rooms may
 * overlap in space, and that is what lets the chain bend back on itself and close.
 *
 *            BLUE_DOOR            ROSE_DOOR             LINE_DOOR            EXIT_DOOR
 *   street ------------> Blue Room -------> Rose Circus --------> Line Room ---------> street
 */
export class Frame {
  constructor(x, z, yaw) { this.x = x; this.z = z; this.yaw = yaw; this.S = Math.sin(yaw); this.C = Math.cos(yaw); }
  toLocal(x, z) { const dx = x - this.x, dz = z - this.z; return [dx * this.C - dz * this.S, dx * this.S + dz * this.C]; }
  toWorld(lx, lz) { return [this.x + lx * this.C + lz * this.S, this.z - lx * this.S + lz * this.C]; }
  at(lx, y, lz) { const [x, z] = this.toWorld(lx, lz); return [x, y, z]; }
  matrix() { return new THREE.Matrix4().makeRotationY(this.yaw).setPosition(this.x, 0, this.z); }
  child(lx, lz, yaw = 0) { const [x, z] = this.toWorld(lx, lz); return new Frame(x, z, this.yaw + yaw); }
}

export const BLUE_DOOR = new Frame(-8.46, -69.94, 0.541);            // the ochre house beside the café
export const ROSE_DOOR = BLUE_DOOR.child(1.95, -9.2);                // far wall of the Blue Room
export const TENT = ROSE_DOOR.child(0, -7.2);                        // centre of the ring
export const PANELS = 14, APOTHEM = 7.2, LINE_ANGLE = 3 / PANELS * Math.PI * 2;
export const LINE_DOOR = TENT.child(Math.sin(LINE_ANGLE) * APOTHEM, Math.cos(LINE_ANGLE) * APOTHEM, LINE_ANGLE + Math.PI);
export const VOID = BLUE_DOOR.child(6, -8);                          // centre of the Line Room
export const EXIT_DOOR = BLUE_DOOR.child(2.257, -0.227, 0.2);        // same house, the other leaf

/** Outlines of the two kinds of opening, foot to foot. */
export const HALF = 0.58;
export const ARCH = [[-HALF, 0], [-HALF, 1.86], [-0.36, 2.28], [0.02, 2.46], [0.38, 2.26], [HALF, 1.84], [HALF, 0]];
export const RECT = [[-HALF, 0], [-HALF, 2.4], [HALF, 2.4], [HALF, 0]];
