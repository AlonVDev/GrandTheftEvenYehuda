// Takes a piece out of the drawn town where a shop can be looked and walked into, and puts it back.
import * as THREE from 'three';
import { type Box, type Corner, near, rest, split } from '../world/cut.ts';

const P = new THREE.Vector3();

/** Whether a triangle looks out of the shop, to the street. */
function out(p: Float32Array, a: number, b: number, c: number, q: Box) {
  const ex = p[b] - p[a], ey = p[b + 1] - p[a + 1], ez = p[b + 2] - p[a + 2], fx = p[c] - p[a], fy = p[c + 1] - p[a + 1], fz = p[c + 2] - p[a + 2], x = ey * fz - ez * fy, y = ez * fx - ex * fz, z = ex * fy - ey * fx;
  return x * q.vx + z * q.vz < -0.6 * Math.hypot(x, y, z);
}

/** How deep behind the front something still belongs to it, and the slab, in metres from the front, into which all that is pressed. */
const FRONT = { deep: 1, to: [-0.08, 0.05] };
/** What looks out to the street beside the opening stays, as the wall: pressed flat, so that nothing of it stands in the room. */
function kept(tri: Corner[], [hole, room]: readonly [Box, Box]): Corner[][] | null {
  const a = split(tri, room), list = a.out.flatMap((p) => rest(p, [hole]) ?? [p]); if (!a.within) return rest(tri, [hole]);
  for (const p of rest(a.within, [{ ...room, u0: hole.u0, u1: hole.u1, y1: Math.min(hole.y1, room.y1) }]) ?? [a.within]) {
    const deep = (q: Corner) => (q[0] - room.x) * room.vx + (q[2] - room.z) * room.vz; if (p.some((q) => deep(q) > FRONT.deep)) continue;
    list.push(p.map((q) => { const v = deep(q), to = FRONT.to[0] + (v / FRONT.deep) * (FRONT.to[1] - FRONT.to[0]) - v; return [q[0] + room.vx * to, q[1], q[2] + room.vz * to, q[3], q[4], q[5]] as Corner; }));
  }
  return list;
}

export class Carved {
  private readonly holes: { idx: THREE.BufferAttribute; at: number; was: [number, number, number] }[] = [];
  private readonly rims: THREE.Mesh[] = [];

  /** `boxes`: front opening and room. */
  constructor(private readonly boxes: readonly Box[], /** Front and room of a shop: what looks out beside the opening is pressed flat instead of cut. */ private readonly press = true) {}

  /** Finds what stands in the way in this part of the town. It changes nothing yet. */
  look(root: THREE.Object3D) {
    const { boxes } = this;
    const c = boxes[0], far = Math.max(...boxes.map((b) => Math.hypot(Math.max(-b.u0, b.u1), Math.max(-b.v0, b.v1)))) + 1;
    root.updateWorldMatrix(true, false);
    root.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || !m.geometry.index) return;
      m.geometry.boundingSphere ?? m.geometry.computeBoundingSphere();
      P.copy(m.geometry.boundingSphere!.center).applyMatrix4(m.matrixWorld); if (Math.hypot(P.x - c.x, P.z - c.z) > m.geometry.boundingSphere!.radius * m.matrixWorld.getMaxScaleOnAxis() + far) return;
      this.mesh(m, boxes);
    });
  }

  private mesh(m: THREE.Mesh, boxes: readonly Box[]) {
    const g = m.geometry, idx = g.index!, I = idx.array, pos = g.getAttribute('position'), n = pos.count, at = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { P.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); at[i * 3] = P.x; at[i * 3 + 1] = P.y; at[i * 3 + 2] = P.z; }
    const back = m.matrixWorld.clone().invert(), names = Object.keys(g.attributes), data: Record<string, number[]> = Object.fromEntries(names.map((k) => [k, []])), tris: number[] = []; let count = 0;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, d = I[t + 2] * 3; if (a === b) continue;
      if (!boxes.some((q) => near(q, at[a], at[a + 1], at[a + 2], at[b], at[b + 1], at[b + 2], at[d], at[d + 1], at[d + 2]))) continue;
      const tri = [a, b, d].map((k, i) => [at[k], at[k + 1], at[k + 2], +(i === 0), +(i === 1), +(i === 2)] as Corner), left = this.press && out(at, a, b, d, boxes[0]) ? kept(tri, boxes as [Box, Box]) : rest(tri, boxes); if (!left) continue;
      this.holes.push({ idx, at: t, was: [I[t], I[t + 1], I[t + 2]] });
      for (const piece of left) {
        for (const q of piece) for (const k of names) { if (k === 'position') { P.set(q[0], q[1], q[2]).applyMatrix4(back); data[k].push(P.x, P.y, P.z); continue; } const s = g.getAttribute(k); for (let j = 0; j < s.itemSize; j++) data[k].push(s.getComponent(I[t], j) * q[3] + s.getComponent(I[t + 1], j) * q[4] + s.getComponent(I[t + 2], j) * q[5]); }
        for (let i = 2; i < piece.length; i++) tris.push(count, count + i - 1, count + i); count += piece.length;
      }
    }
    if (!tris.length) return;
    const rim = new THREE.BufferGeometry(); for (const k of names) rim.setAttribute(k, new THREE.Float32BufferAttribute(data[k], g.getAttribute(k).itemSize)); rim.setIndex(tris);
    const r = new THREE.Mesh(rim, m.material); r.name = ''; r.castShadow = m.castShadow; r.receiveShadow = m.receiveShadow; r.layers.mask = m.layers.mask; r.renderOrder = m.renderOrder; r.customDepthMaterial = m.customDepthMaterial; r.matrixAutoUpdate = false; r.matrix.copy(m.matrixWorld); r.matrixWorld.copy(m.matrixWorld); r.matrixWorldAutoUpdate = false; r.visible = m.visible;
    this.rims.push(r);
  }

  /** Open the town there, or close it again. */
  open(on: boolean, scene: THREE.Scene) {
    for (const { idx, at, was } of this.holes) { for (let i = 0; i < 3; i++) idx.array[at + i] = on ? was[0] : was[i]; idx.addUpdateRange(at, 3); idx.needsUpdate = true; }
    for (const r of this.rims) if (on) scene.add(r); else { r.removeFromParent(); r.geometry.dispose(); }
  }
}
