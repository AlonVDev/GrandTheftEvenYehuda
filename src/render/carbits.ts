// The small things that break off a car one by one: mirrors, panes, bumpers. Which triangles they are is worked out when a car is loaded;
// breaking one empties those triangles where they stand, so that a wreck costs no more calls than a new car.
import * as THREE from 'three';

export const BITS = ['mirFL', 'mirFR', 'front', 'rear', 'gFL', 'gFR', 'gRL', 'gRR', 'left', 'right', 'bumperF', 'bumperR'] as const;
export type Bit = (typeof BITS)[number];
export const PANES: readonly Bit[] = ['front', 'rear', 'gFL', 'gFR', 'gRL', 'gRR', 'left', 'right'];
export type Ranges = [string, number, number][];
interface Frame { bb: readonly number[]; eye: readonly number[]; wheels: { fl: readonly number[]; rl: readonly number[] }; tireR: number }

/** For every triangle its place in BITS plus one, or 0. `glass`: a window; `ranges`: what the file says about this shape. */
export function bitsOf(name: string, g: THREE.BufferGeometry, ranges: Ranges, glass: boolean, s: Frame): Uint8Array {
  const n = g.index!.count / 3, out = new Uint8Array(n), id = (b: Bit) => BITS.indexOf(b) + 1, door = new Uint8Array(n);
  for (const [part, start, count] of ranges) {
    if (part !== 'shell') door.fill(1, start / 3, (start + count) / 3);
    const b = part[0] === 'm' ? (`mir${part.slice(1)}` as Bit) : (part as Bit); if (/^[mg][FR][LR]$/.test(part) && id(b)) out.fill(id(b), start / 3, (start + count) / 3);
  }
  const p = g.getAttribute('position'), idx = g.index!, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), high = s.bb[4] - s.bb[1], top = s.bb[1] + high * 0.4, front = s.wheels.fl[2] + s.tireR * 1.12, rear = s.wheels.rl[2] - s.tireR * 1.12;
  const shell = name.startsWith('body_') && !/lampF|lampR|lampx|load|bed/.test(name) && high < 2.15;
  if (!glass && !shell) return out;
  for (let t = 0; t < n; t++) {
    if (out[t]) continue;
    a.fromBufferAttribute(p, idx.getX(t * 3)); b.fromBufferAttribute(p, idx.getX(t * 3 + 1)); c.fromBufferAttribute(p, idx.getX(t * 3 + 2));
    const y = (a.y + b.y + c.y) / 3, z = (a.z + b.z + c.z) / 3, x = (a.x + b.x + c.x) / 3;
    if (glass) { b.sub(a); c.sub(a); b.cross(c).normalize(); if (Math.abs(b.x) > 0.62) out[t] = id(x > 0 ? 'left' : 'right'); else if (Math.abs(b.y) < 0.96) out[t] = id(z > s.eye[2] ? 'front' : 'rear'); }
    else if (!door[t] && (y < top || name.includes('plate'))) { if (z > front) out[t] = id('bumperF'); else if (z < rear) out[t] = id('bumperR'); }
  }
  return out;
}

export interface Held { mesh: THREE.Mesh; bits: Uint8Array }
export class Bits {
  private readonly was = new Map<Bit, { g: THREE.BufferGeometry; at: number[]; idx: number[] }[]>();
  private readonly marked = new Set<THREE.BufferGeometry>();
  /** The car has it. */
  private readonly count = new Map<Bit, number>();
  private readonly held: readonly Held[];
  constructor(held: readonly Held[]) { this.held = held; for (const { bits } of held) for (const b of bits) if (b) this.count.set(BITS[b - 1], (this.count.get(BITS[b - 1]) ?? 0) + 1); }

  has(b: Bit) { return (this.count.get(b) ?? 0) > 8 && !this.was.has(b); }

  /** Takes one off. It comes back in the car's frame round its own middle, with its size, or null when the car has none. */
  take(b: Bit): { look: THREE.Group; middle: THREE.Vector3; size: THREE.Vector3 } | null {
    if (!this.has(b)) return null;
    const k = BITS.indexOf(b) + 1, look = new THREE.Group(), box = new THREE.Box3(), v = new THREE.Vector3(), gone: { g: THREE.BufferGeometry; at: number[]; idx: number[] }[] = [];
    for (const { mesh, bits } of this.held) {
      const g = mesh.geometry, idx = g.index!.array, at: number[] = [], old: number[] = [], map = new Map<number, number>(), next: number[] = [];
      for (let t = 0; t < bits.length; t++) if (bits[t] === k) for (let q = 0; q < 3; q++) { const i = idx[t * 3 + q]; at.push(t * 3 + q); old.push(i); let n = map.get(i); if (n === undefined) map.set(i, (n = map.size)); next.push(n); }
      if (!at.length) continue;
      const own = new THREE.BufferGeometry(); own.setIndex(next);
      for (const [name, a] of Object.entries(g.attributes)) { const w = a.itemSize, f = new Float32Array(map.size * w); for (const [i, n] of map) for (let q = 0; q < w; q++) f[n * w + q] = a.getComponent(i, q); own.setAttribute(name, new THREE.BufferAttribute(f, w)); }
      for (const i of map.keys()) box.expandByPoint(v.fromBufferAttribute(g.getAttribute('position'), i));
      const m = new THREE.Mesh(own, mesh.material); m.castShadow = mesh.castShadow; m.receiveShadow = mesh.receiveShadow; m.renderOrder = mesh.renderOrder; look.add(m);
      for (const i of at) idx[i] = 0; g.index!.needsUpdate = true; gone.push({ g, at, idx: old });
    }
    this.was.set(b, gone);
    const middle = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    for (const m of look.children) (m as THREE.Mesh).geometry.translate(-middle.x, -middle.y, -middle.z);
    look.position.copy(middle); look.userData.own = true;
    return { look, middle, size };
  }

  /** The pane is full of cracks but holds: its points say so to the glass (carlook.ts). */
  craze(b: Bit) {
    const k = BITS.indexOf(b) + 1;
    for (const { mesh, bits } of this.held) {
      const s = mesh.geometry.getAttribute('surf') as THREE.BufferAttribute | undefined, idx = mesh.geometry.index!.array; if (!s || !(mesh.material as THREE.Material).userData.crazes) continue;
      for (let t = 0; t < bits.length; t++) if (bits[t] === k) for (let q = 0; q < 3; q++) s.setY(idx[t * 3 + q], 1);
      s.needsUpdate = true; this.marked.add(mesh.geometry);
    }
  }

  /** As new. */
  mend() {
    for (const list of this.was.values()) for (const { g, at, idx } of list) { at.forEach((i, n) => { g.index!.array[i] = idx[n]; }); g.index!.needsUpdate = true; }
    for (const g of this.marked) { const s = g.getAttribute('surf') as THREE.BufferAttribute; for (let i = 0; i < s.count; i++) s.setY(i, 0); s.needsUpdate = true; }
    this.was.clear(); this.marked.clear();
  }
}
