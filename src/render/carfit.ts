// Corrections to the shapes of the car files, made once when a car is loaded: arches that the wheels don't cut, round bodies instead of flat facets.
import * as THREE from 'three';
import { packed } from './carshapes.ts';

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

/** Half circle and a bit, over which a wheel well is lined, from the front of the wheel over its top to the back; metres between the pressed-up tyre and the lining; how far the lining stays inside the body. */
const WELL = { from: -0.45, to: Math.PI + 0.45, air: 0.03, inside: 0.012 };
/** Black plastic wells over the wheels, so that nobody looks through the car past a tyre. They end inside the skin of the body, wherever that is. `shapes`, `wheels`, `r` and `half` as above. */
export function wells(shapes: Iterable<THREE.BufferGeometry>, wheels: readonly (readonly number[])[], r: number, half: number, steps: number): THREE.BufferGeometry {
  const R = r + ARCH.free + ARCH.up + WELL.air, pos: number[] = [], nrm: number[] = [], angle = (i: number) => WELL.from + ((WELL.to - WELL.from) * i) / steps;
  // How far out the skin reaches at each step of the arch.
  const skin = wheels.map(() => new Float32Array(steps + 1).fill(-1)), ys = Array.from({ length: steps + 1 }, (_, i) => Math.sin(angle(i)) * R), zs = Array.from({ length: steps + 1 }, (_, i) => Math.cos(angle(i)) * R);
  for (const g of shapes) {
    const a = g.getAttribute('position').array, idx = g.index!.array;
    for (let t = 0; t < idx.length; t += 3) {
      const i = idx[t] * 3, j = idx[t + 1] * 3, k = idx[t + 2] * 3;
      for (let w = 0; w < wheels.length; w++) {
        const [wx, wy, wz] = wheels[w], out = Math.sign(wx), z0 = a[i + 2] - wz, z1 = a[j + 2] - wz, z2 = a[k + 2] - wz; if (a[i] * out < 0 || Math.min(z0, z1, z2) > R || Math.max(z0, z1, z2) < -R) continue;
        const y0 = a[i + 1] - wy, y1 = a[j + 1] - wy, y2 = a[k + 1] - wy, d = (y1 - y2) * (z0 - z2) + (z2 - z1) * (y0 - y2); if (Math.min(y0, y1, y2) > R || Math.abs(d) < 1e-9) continue;
        for (let n = 0; n <= steps; n++) {
          const u = ((y1 - y2) * (zs[n] - z2) + (z2 - z1) * (ys[n] - y2)) / d, v = ((y2 - y0) * (zs[n] - z2) + (z0 - z2) * (ys[n] - y2)) / d; if (u < 0 || v < 0 || u + v > 1) continue;
          const x = (u * a[i] + v * a[j] + (1 - u - v) * a[k]) * out; if (x > skin[w][n]) skin[w][n] = x;
        }
      }
    }
  }
  wheels.forEach(([wx, wy, wz], w) => {
    const out = Math.sign(wx), x = Math.abs(wx), deep = x - half - (w < 2 ? r * Math.sin(ARCH.steer) + 0.02 : 0.05), edge = (i: number) => Math.max(deep, Math.min(skin[w][i] - WELL.inside, x + half));
    const put = (px: number, i: number, k: number, nx: number, ny: number, nz: number) => { pos.push(px * out, wy + ys[i] * k, wz + zs[i] * k); nrm.push(nx * out, ny, nz); };
    // Old racing cars have wheels in the open, and below the bumpers there is nothing either: no skin over the tyre, no well.
    for (let i = 0; i < steps; i++) {
      if (Math.min(skin[w][i], skin[w][i + 1]) < x) continue;
      const j = i + 1, quad = (n: number, far: boolean) => put(far ? edge(n) : deep, n, 1, 0, -ys[n] / R, -zs[n] / R), side: [number, boolean][] = [[i, false], [j, false], [j, true], [i, false], [j, true], [i, true]];
      for (const [n, far] of out > 0 ? side : side.reverse()) quad(n, far);
      const wall: [number, number][] = [[i, 0], [j, 1], [i, 1]]; for (const [n, k] of out > 0 ? wall : wall.reverse()) put(deep, n, k, 1, 0, 0);
    }
  });
  // The other side as well: some cabins are open at the feet, and there one would see the tyre.
  for (let i = 0, n = pos.length; i < n; i += 9) for (const k of [0, 6, 3]) { pos.push(pos[i + k], pos[i + k + 1], pos[i + k + 2]); nrm.push(-nrm[i + k], -nrm[i + k + 1], -nrm[i + k + 2]); }
  const g = new THREE.BufferGeometry(), n = pos.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(0.016), 3)); g.setAttribute('surf', packed(Array.from({ length: n * 2 }, (_, i) => (i % 2 ? 0 : 0.92)))); g.setIndex(Array.from({ length: n }, (_, i) => i));
  return g;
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
