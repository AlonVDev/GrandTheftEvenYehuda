// Bends the metal of a car where it was hit, by moving the points of its shapes. Done once per hit, not per frame.
import * as THREE from 'three';

/** Deepest a point can be pushed from its place, metres. */
const DEEPEST = 0.42;

export class Dents {
  private readonly whole = new Map<THREE.BufferGeometry, { pos: Float32Array; normal: THREE.BufferAttribute }>();

  /** at: where; dir: which way the metal goes (length one); depth and width in metres; all in the car's own frame. */
  hit(shapes: Iterable<THREE.BufferGeometry>, at: THREE.Vector3, dir: THREE.Vector3, depth: number, width: number) {
    const wide = Math.max(0.35, width * 0.62) + depth, high = 0.42 + depth, deep = 0.5 + depth * 2;
    for (const g of shapes) {
      const pos = g.getAttribute('position') as THREE.BufferAttribute, p = pos.array as Float32Array, moved = new Set<number>(), was = this.whole.get(g)?.pos ?? p.slice();
      for (let i = 0; i < p.length; i += 3) {
        const x = was[i] - at.x, y = was[i + 1] - at.y, z = was[i + 2] - at.z, into = x * dir.x + z * dir.z, along = x * dir.z - z * dir.x;
        const r = (along / wide) ** 2 + (y / high) ** 2 + (into / deep) ** 2;
        if (r >= 1) continue;
        // Sheet metal folds: some places give more than others.
        const fold = 0.72 + 0.3 * Math.sin(was[i] * 17 + was[i + 1] * 23) * Math.sin(was[i + 2] * 19 - was[i + 1] * 11), push = depth * (1 - r) ** 1.4 * fold;
        const dx = p[i] - was[i] + dir.x * push, dy = p[i + 1] - was[i + 1] - push * 0.12, dz = p[i + 2] - was[i + 2] + dir.z * push, l = Math.max(1, Math.hypot(dx, dy, dz) / DEEPEST);
        if (!this.whole.has(g)) this.whole.set(g, { pos: was, normal: g.getAttribute('normal') as THREE.BufferAttribute });
        p[i] = was[i] + dx / l; p[i + 1] = was[i + 1] + dy / l; p[i + 2] = was[i + 2] + dz / l;
        moved.add(i / 3);
      }
      if (!moved.size) continue;
      pos.needsUpdate = true;
      this.shade(g, p, moved);
    }
  }

  /** New directions of the surface for the moved points. */
  private shade(g: THREE.BufferGeometry, p: Float32Array, moved: Set<number>) {
    const idx = g.index!.array, sum = new Map<number, [number, number, number]>(), old = g.getAttribute('normal'), n = old.clone();
    for (const i of moved) sum.set(i, [0, 0, 0]);
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t], b = idx[t + 1], c = idx[t + 2];
      if (!moved.has(a) && !moved.has(b) && !moved.has(c)) continue;
      const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2], vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const i of [a, b, c]) { const s = sum.get(i); if (s) { s[0] += nx; s[1] += ny; s[2] += nz; } }
    }
    for (const [i, s] of sum) { const l = Math.hypot(...s); if (l > 1e-12) n.setXYZ(i, s[0] / l, s[1] / l, s[2] / l); }
    g.setAttribute('normal', n);
  }

  /** Every point back in its place. */
  mend() {
    for (const [g, w] of this.whole) { const pos = g.getAttribute('position') as THREE.BufferAttribute; (pos.array as Float32Array).set(w.pos); pos.needsUpdate = true; g.setAttribute('normal', w.normal); }
    this.whole.clear();
  }
}
