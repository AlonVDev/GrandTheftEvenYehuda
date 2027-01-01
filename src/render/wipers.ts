// Windscreen wipers of the cars that are drawn in full: two arms at the foot of the windscreen, found from its shape, that swing while it rains.
import * as THREE from 'three';
import { BITS } from './carbits.ts';
import { LIT } from './lit.ts';

/** Seconds for one swing there and back in light and in hard rain; radians they swing. */
const SLOW = 2.6, QUICK = 1.05, SWING = 1.62;

/** `pieces`: the panes of the car in its own frame; `bit` says which pane a triangle belongs to. Null where there is no windscreen to wipe. */
export function wipers(pieces: readonly { g: THREE.BufferGeometry; bit: Uint8Array }[], material: THREE.Material): Wipers | null {
  const front = BITS.indexOf('front') + 1, n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), pts: THREE.Vector3[] = [];
  for (const { g, bit } of pieces) {
    const p = g.getAttribute('position'), idx = g.index!;
    for (let t = 0; t < bit.length; t++) {
      if (bit[t] !== front) continue;
      a.fromBufferAttribute(p, idx.getX(t * 3)); b.fromBufferAttribute(p, idx.getX(t * 3 + 1)); c.fromBufferAttribute(p, idx.getX(t * 3 + 2)); pts.push(a.clone(), b.clone(), c.clone());
      b.sub(a); c.sub(a); b.cross(c); if (b.z < 0) b.negate(); n.add(b);
    }
  }
  if (pts.length < 6) return null;
  n.x = 0; n.normalize(); if (n.y < 0.15 || n.z < 0.15) return null;
  const up = new THREE.Vector3(0, n.z, -n.y), high = pts.map((p) => p.dot(up)), low = Math.min(...high), top = Math.max(...high), foot = pts.filter((_, i) => high[i] < low + (top - low) * 0.3), wide = Math.max(...foot.map((p) => Math.abs(p.x)));
  if (top - low < 0.25 || wide < 0.35) return null;
  /** How far out the glass stands at a place, along its own normal: a windscreen is bent. */
  const out = (x: number, h: number) => { let best = -Infinity, near = Infinity; pts.forEach((p, i) => { const d = Math.hypot(p.x - x, high[i] - h); if (d < near) { near = d; best = p.dot(n); } }); return best; };
  return new Wipers(n, up, [[wide * 0.62, low + 0.015], [-wide * 0.12, low + 0.01]], Math.min((top - low) * 0.9, wide * 0.78), out, material);
}

export class Wipers {
  readonly mesh: THREE.InstancedMesh;
  private readonly at: THREE.Vector3[];
  private readonly base: THREE.Quaternion;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly one = new THREE.Vector3(1, 1, 1);
  private t = 0;
  private was = NaN;

  constructor(n: THREE.Vector3, up: THREE.Vector3, feet: number[][], long: number, out: (x: number, h: number) => number, material: THREE.Material) {
    // Lying along x: the arm, a little over the glass, and the rubber on it.
    const box = (x0: number, x1: number, half: number, z0: number, z1: number) => { const g = new THREE.BoxGeometry(x1 - x0, half * 2, z1 - z0); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2); return g; };
    const parts = [box(-0.02, 0.03, 0.017, 0, 0.03), box(0, long * 0.58, 0.0065, 0.022, 0.03), box(long * 0.16, long, 0.005, 0.006, 0.022)], pos: number[] = [], nor: number[] = [], idx: number[] = [];
    for (const g of parts) { const k = pos.length / 3; pos.push(...g.getAttribute('position').array); nor.push(...g.getAttribute('normal').array); for (const i of g.index!.array) idx.push(i + k); g.dispose(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(0.014), 3)); g.setIndex(idx);
    this.mesh = new THREE.InstancedMesh(g, material, 2); this.mesh.name = 'wipers'; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    const side = new THREE.Vector3().crossVectors(up, n); this.base = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, up, n));
    this.at = feet.map(([x, h]) => new THREE.Vector3(x, 0, 0).addScaledVector(up, h).addScaledVector(n, out(x, h) + 0.004));
    // The blade must not cut into the glass where it bends: it stands as far out as the middle of its way needs.
    const bow = feet.map(([x, h]) => Math.max(0, ...[0.35, 0.7, 1].map((k) => out(x, h + long * k * 0.8) - out(x, h)))); this.at.forEach((p, i) => p.addScaledVector(n, Math.min(0.05, bow[i])));
    this.pose(0);
  }

  private pose(k: number) {
    if (k === this.was) return; this.was = k;
    // They rest along the foot of the glass and swing up together.
    for (let i = 0; i < 2; i++) { this.q.setFromAxisAngle(Z, Math.PI - 0.07 - k * SWING).premultiply(this.base); this.mesh.setMatrixAt(i, this.m.compose(this.at[i], this.q, this.one)); }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Once a frame. They finish their swing when the rain is over. */
  update(dt: number, on: boolean) {
    const rain = LIT.uWet.value.z;
    if ((!on || rain < 0.05) && this.t === 0) return;
    const next = this.t + dt / (SLOW + (QUICK - SLOW) * Math.min(1, rain)); this.t = next >= 1 ? (on && rain >= 0.05 ? next % 1 : 0) : next;
    this.pose(0.5 - 0.5 * Math.cos(this.t * Math.PI * 2));
  }
}
const Z = new THREE.Vector3(0, 0, 1);
