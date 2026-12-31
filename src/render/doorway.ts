// The front door of a house in the street: its leaf swings, and the piece of wall behind it goes away while it is open.
import * as THREE from 'three';
import type { Taken } from './propfield.ts';

const WALLS = new Set(['plaster', 'stone', 'wood']);

/** The leaf on its hinge, the one side of it fixed. */
export function leaf(t: Taken): { pivot: THREE.Group; dispose(): void } {
  const pivot = new THREE.Group(), own: THREE.Material[] = [], half = 0.5; let wide = half;
  for (const p of t.parts) { p.geometry.computeBoundingBox(); wide = -p.geometry.boundingBox!.min.x; }
  t.matrix.decompose(pivot.position, pivot.quaternion, pivot.scale);
  pivot.position.add(new THREE.Vector3(-wide, 0, 0).applyQuaternion(pivot.quaternion));
  const swing = new THREE.Group(); swing.name = 'leaf'; pivot.add(swing);
  for (const p of t.parts) { const m = (p.material as THREE.MeshStandardMaterial).clone(); m.color.multiply(new THREE.Color().setRGB(p.tint[0], p.tint[1], p.tint[2], THREE.LinearSRGBColorSpace)); own.push(m); const mesh = new THREE.Mesh(p.geometry, m); mesh.position.x = wide; mesh.castShadow = mesh.receiveShadow = true; swing.add(mesh); }
  return { pivot, dispose: () => own.forEach((m) => m.dispose()) };
}

/** Finds the piece of wall that fills the hole behind a door, so that it can be taken out and put back. */
export class Patch {
  private readonly found: { idx: THREE.BufferAttribute; at: number; was: [number, number, number] }[] = [];
  constructor(group: THREE.Object3D, x: number, y: number, z: number, nx: number, nz: number, wide: number, high: number) {
    for (const o of group.children) {
      const m = o as THREE.Mesh; if (!m.isMesh || !WALLS.has(m.name)) continue;
      const idx = m.geometry.index!, a = idx.array, pos = m.geometry.getAttribute('position').array;
      const mine = (v: number) => { const px = pos[v * 3] - x, py = pos[v * 3 + 1] - y, pz = pos[v * 3 + 2] - z; return Math.abs(px) < 2 && Math.abs(pz) < 2 && Math.abs(px * nx + pz * nz) < 0.02 && Math.abs(px * nz - pz * nx) < wide / 2 + 0.01 && py > -0.01 && py < high + 0.01; };
      for (let t = 0; t < a.length; t += 3) if (mine(a[t]) && mine(a[t + 1]) && mine(a[t + 2]) && a[t] !== a[t + 1]) this.found.push({ idx, at: t, was: [a[t], a[t + 1], a[t + 2]] });
    }
  }
  get any() { return this.found.length > 0; }
  open(on: boolean) { for (const { idx, at, was } of this.found) { for (let i = 0; i < 3; i++) idx.array[at + i] = on ? was[0] : was[i]; idx.addUpdateRange(at, 3); idx.needsUpdate = true; } }
}
