// Bends the metal of a car where it was hit, by moving the points of its shapes. Done once per hit, not per frame.
import * as THREE from 'three';

/** Deepest a point can be pushed from its place, metres. */
const DEEPEST = 0.42;

export class Dents {
  private readonly whole = new Map<THREE.BufferGeometry, { pos: Float32Array; normal: THREE.BufferAttribute; color: Float32Array | null }>();

  /** Hits so far. */
  count = 0;

  /** at: where; dir: which way the metal goes (length one); depth and width in metres; all in the car's own frame. `seed` makes the folds of every hit its own.
   *  A narrow thing like a pole leaves a deep crease from top to bottom, a wall pushes the whole side in, a corner only the corner. */
  hit(shapes: Iterable<THREE.BufferGeometry>, at: THREE.Vector3, dir: THREE.Vector3, depth: number, width: number, seed: number) {
    const pole = width < 0.6, wide = pole ? 0.16 + width * 0.5 + depth * 0.7 : width * 0.56 + 0.12 + depth, high = (pole ? 0.62 : 0.4) + depth, deep = 0.45 + depth * 2, lean = Math.sin(seed * 7) * 0.35, slant = Math.sin(seed * 3) * 0.25;
    this.count++;
    for (const g of shapes) {
      const pos = g.getAttribute('position') as THREE.BufferAttribute, p = pos.array as Float32Array, paint = g.getAttribute('color') as THREE.BufferAttribute | undefined, moved = new Int32Array(p.length / 3), known = this.whole.get(g), was = known?.pos ?? p.slice();
      const worn = paint?.array instanceof Float32Array ? paint.array : null, clean = known ? known.color : worn?.slice() ?? null; let scraped = false, many = 0;
      for (let i = 0; i < p.length; i += 3) {
        const x = was[i] - at.x, y = was[i + 1] - at.y, z = was[i + 2] - at.z, into = x * dir.x + z * dir.z, along = x * dir.z - z * dir.x + y * slant;
        const r = (along / wide) ** 2 + (y / high) ** 2 + (into / deep) ** 2;
        if (r >= 1) continue;
        // Sheet metal folds: long waves across the panel and small sharp ones close to the blow, elsewhere in every hit.
        const wave = Math.sin(along * 6.3 / wide + seed) * Math.sin(y * 9 + seed * 2.1), fold = Math.sin(was[i] * 23 + was[i + 1] * 31 + seed * 5) * Math.sin(was[i + 2] * 27 - was[i + 1] * 17 + seed);
        const push = depth * (1 - r) ** (pole ? 1 : 1.3) * Math.max(0.2, 0.86 + (lean * along) / wide + wave * 0.2 + fold * 0.22);
        const dx = p[i] - was[i] + dir.x * push, dy = p[i + 1] - was[i + 1] - push * 0.12 + fold * push * 0.12, dz = p[i + 2] - was[i + 2] + dir.z * push, l = Math.max(1, Math.hypot(dx, dy, dz) / DEEPEST);
        if (!this.whole.has(g)) this.whole.set(g, { pos: was, normal: g.getAttribute('normal') as THREE.BufferAttribute, color: clean });
        p[i] = was[i] + dx / l; p[i + 1] = was[i + 1] + dy / l; p[i + 2] = was[i + 2] + dz / l;
        moved[i / 3] = ++many;
        // Paint is scraped where it touched.
        if (worn && r < 0.45 && depth > 0.03) { const k = 1 - (0.45 - r) * Math.min(1.3, depth * 7) * (0.7 + 0.5 * fold), n = (i / 3) * paint!.itemSize; for (let c = 0; c < 3; c++) worn[n + c] = Math.max(0.16, worn[n + c] * Math.min(1, k)); scraped = true; }
      }
      if (!many) continue;
      pos.needsUpdate = true; if (scraped) paint!.needsUpdate = true;
      this.shade(g, p, moved, many);
    }
  }

  /** New directions of the surface for the moved points: `moved` has the number of each, from one, or nought. */
  private shade(g: THREE.BufferGeometry, p: Float32Array, moved: Int32Array, many: number) {
    const idx = g.index!.array, sum = new Float64Array((many + 1) * 3), old = g.getAttribute('normal'), n = old.clone(), add = (k: number, x: number, y: number, z: number) => { sum[k * 3] += x; sum[k * 3 + 1] += y; sum[k * 3 + 2] += z; };
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t], b = idx[t + 1], c = idx[t + 2], ka = moved[a], kb = moved[b], kc = moved[c];
      if (!(ka | kb | kc)) continue;
      const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2], vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      // Number nought takes what belongs to nobody.
      add(ka, nx, ny, nz); add(kb, nx, ny, nz); add(kc, nx, ny, nz);
    }
    for (let i = 0; i < moved.length; i++) { const k = moved[i] * 3; if (!k) continue; const l = Math.hypot(sum[k], sum[k + 1], sum[k + 2]); if (l > 1e-12) n.setXYZ(i, sum[k] / l, sum[k + 1] / l, sum[k + 2] / l); }
    g.setAttribute('normal', n);
  }

  /** Every point back in its place. */
  mend() {
    for (const [g, w] of this.whole) { const pos = g.getAttribute('position') as THREE.BufferAttribute; (pos.array as Float32Array).set(w.pos); pos.needsUpdate = true; const c = g.getAttribute('color') as THREE.BufferAttribute | undefined; if (c && w.color) { (c.array as Float32Array).set(w.color); c.needsUpdate = true; } g.setAttribute('normal', w.normal); }
    this.whole.clear();
  }
}
