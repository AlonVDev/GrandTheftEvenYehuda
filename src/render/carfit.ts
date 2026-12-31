// Corrections to the shapes of the car files, made once when a car is loaded: arches that the wheels don't cut, round bodies instead of flat facets.
import * as THREE from 'three';

/** Furthest that a front wheel is drawn turned, radians; how far a wheel comes up into its arch; free room round the tyre, metres. */
export const ARCH = { steer: 0.5, up: 0.055, free: 0.012 };
const TURNS = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((k) => k * ARCH.steer);

/** Points of the body that a wheel would touch, turned or pressed up, go the shortest way out: up over the tyre, or in towards the engine.
 *  `wheels`: the middles, front ones first; `r` and `half`: the tyre's radius and half its width. Returns how many points moved. */
export function clearWheels(shapes: Iterable<THREE.BufferGeometry>, wheels: readonly (readonly number[])[], r: number, half: number): number {
  const R = r + ARCH.free, H = half + ARCH.free, reach = Math.hypot(R + ARCH.up, H) ** 2; let moved = 0;
  for (const g of shapes) {
    const a = g.getAttribute('position').array as Float32Array;
    for (let i = 0; i < a.length; i += 3) for (let k = 0; k < 4; k++) {
      const w = wheels[k], out = Math.sign(w[0]); let x = (a[i] - w[0]) * out, y = a[i + 1] - w[1], z = a[i + 2] - w[2];
      if (x * x + y * y + z * z > reach) continue;
      let any = false;
      for (let pass = 0; pass < 3; pass++) {
        let hit = false;
        for (const t of k < 2 ? TURNS : [0]) {
          const c = Math.cos(t), s = Math.sin(t), wx = c * x - s * z, wz = s * x + c * z;
          if (Math.abs(wx) >= H) continue;
          // From the wheel at rest to the wheel pressed up: the nearest of those middles.
          const my = Math.min(ARCH.up, Math.max(0, y)), d = Math.hypot(y - my, wz);
          if (d >= R) continue;
          hit = any = true;
          const inwards = wx + H, round = R - d;
          // What is near the hub has the axle for company; only what the tyre touches has to go up.
          if (inwards < round || d < R * 0.5) { const nx = -H - 1e-4; x = c * nx + s * wz; z = -s * nx + c * wz; }
          else { const f = (R + 1e-4) / Math.max(d, 1e-3), ny = my + (y - my) * f, nz = wz * f; y = ny; x = c * wx + s * nz; z = -s * wx + c * nz; }
        }
        if (!hit) break;
      }
      if (any) { a[i] = w[0] + x * out; a[i + 1] = w[1] + y; a[i + 2] = w[2] + z; moved++; }
    }
  }
  return moved;
}

/** Points at one place share one direction of the surface where the faces meet at a blunt angle: a body made of few faces looks round. */
export function smooth(g: THREE.BufferGeometry, blunt = 0.77) {
  const p = g.getAttribute('position'), idx = g.index!, at = new Map<string, number[]>(), n = idx.count / 3, face = new Float32Array(n * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const key = new Array<string>(p.count); for (let i = 0; i < p.count; i++) key[i] = `${Math.round(p.getX(i) * 2000)},${Math.round(p.getY(i) * 2000)},${Math.round(p.getZ(i) * 2000)}`;
  for (let t = 0; t < n; t++) {
    const i = idx.getX(t * 3), j = idx.getX(t * 3 + 1), k = idx.getX(t * 3 + 2); a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, j).sub(a); c.fromBufferAttribute(p, k).sub(a); b.cross(c).toArray(face, t * 3);
    for (const v of [i, j, k]) { const l = at.get(key[v]); if (l) l.push(t); else at.set(key[v], [t]); }
  }
  const out = new Float32Array(p.count * 3), own = new Float32Array(p.count * 3);
  for (let t = 0; t < n; t++) for (let q = 0; q < 3; q++) { const v = idx.getX(t * 3 + q) * 3; for (let e = 0; e < 3; e++) own[v + e] += face[t * 3 + e]; }
  for (let v = 0; v < p.count; v++) {
    a.fromArray(own, v * 3).normalize(); b.set(0, 0, 0);
    for (const t of at.get(key[v]) ?? []) { c.fromArray(face, t * 3); if (c.dot(a) > blunt * c.length()) b.add(c); }
    (b.lengthSq() > 1e-20 ? b.normalize() : a).toArray(out, v * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
}
