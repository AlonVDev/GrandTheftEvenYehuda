// A thing that comes apart: its planks, pipes and panels fly off as bodies of their own.
import * as THREE from 'three';
import { type Piece, shape } from '../render/broken.ts';
import type { Soup } from '../render/crumple.ts';
import { boxOf } from '../render/shatter.ts';
import type { Debris } from './debris.ts';

/** The `most` largest pieces become bodies, the small ones go with the nearest of them. (dx, dz): the way they are pushed, with `lost` metres per second; `mass`: of all. */
export function burst(debris: Debris, loose: Piece[], at: THREE.Vector3, mass: number, dx: number, dz: number, lost: number, most: number) {
  const all = loose.map((p) => { const b = boxOf(p.soup); return { p, x: (b[0] + b[3]) / 2, y: (b[1] + b[4]) / 2, z: (b[2] + b[5]) / 2, size: Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) }; }).sort((a, b) => b.size - a.size);
  const lead = all.slice(0, most).map((o) => ({ ...o, with: [o.p] })), R = () => Math.random() - 0.5;
  for (const o of all.slice(most)) { let best = lead[0], d = Infinity; for (const k of lead) { const e = Math.hypot(k.x - o.x, k.y - o.y, k.z - o.z); if (e < d) { d = e; best = k; } } best.with.push(o.p); }
  const whole = lead.reduce((s, o) => s + o.size, 0) || 1;
  for (const o of lead) {
    // Its body lies along the piece, however that stood in the street: a slanting board does not ride on a wide box.
    let xx = 0, zz = 0, xz = 0; for (let i = 0; i < o.p.soup.pos.length; i += 3) { const x = o.p.soup.pos[i] - o.x, z = o.p.soup.pos[i + 2] - o.z; xx += x * x; zz += z * z; xz += x * z; }
    const turn = -0.5 * Math.atan2(2 * xz, xx - zz), c = Math.cos(turn), s = Math.sin(turn), low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    const look = new THREE.Group(), by = new Map<THREE.Material, Soup[]>(), near = Math.max(0.25, 1 - Math.hypot(o.x - at.x, o.z - at.z) / 3), v = Math.min(14, lost) * near;
    for (const p of o.with) {
      const own = (from: number[], x: number, y: number, z: number) => { const out: number[] = []; for (let i = 0; i < from.length; i += 3) { const a = from[i] - x, b = from[i + 2] - z; out.push(a * c - b * s, from[i + 1] - y, a * s + b * c); } return out; }, pos = own(p.soup.pos, o.x, o.y, o.z);
      for (let i = 0; i < pos.length; i++) { low[i % 3] = Math.min(low[i % 3], pos[i]); high[i % 3] = Math.max(high[i % 3], pos[i]); }
      by.set(p.material, [...(by.get(p.material) ?? []), { ...p.soup, pos, nrm: own(p.soup.nrm, 0, 0, 0) }]);
    }
    for (const [material, list] of by) { const m = new THREE.Mesh(shape(list), material); m.castShadow = m.receiveShadow = true; look.add(m); }
    look.userData.own = true; look.position.set(o.x, o.y, o.z); look.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn);
    debris.add(look, new THREE.Vector3(high[0] - low[0], high[1] - low[1], high[2] - low[2]).multiplyScalar(0.9), new THREE.Vector3((high[0] + low[0]) / 2, (high[1] + low[1]) / 2, (high[2] + low[2]) / 2), Math.max(1.5, Math.min(120, (mass * o.size) / whole)), new THREE.Vector3(dx * v * 0.9 + R() * 2.5, 1 + Math.random() * v * 0.3, dz * v * 0.9 + R() * 2.5), new THREE.Vector3(R() * 7, R() * 5, R() * 7));
  }
}
