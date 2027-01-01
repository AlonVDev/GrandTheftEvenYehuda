// A light model of a car that is made out of another one: the stored shape bent (remake.ts).
import * as THREE from 'three';
import type { Remake } from './remake.ts';

/** `reach`: metres that the largest stored number stands for */
export function reshaped(from: THREE.BufferGeometry, make: Remake, reach: number): THREE.BufferGeometry {
  const p0 = from.getAttribute('position'), n0 = from.getAttribute('normal'), col = from.getAttribute('color').array as Uint8Array, n = p0.count, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = p0.getX(i) * reach; pos[i * 3 + 1] = p0.getY(i) * reach; pos[i * 3 + 2] = p0.getZ(i) * reach; nrm[i * 3] = n0.getX(i); nrm[i * 3 + 1] = n0.getY(i); nrm[i * 3 + 2] = n0.getZ(i); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setIndex(from.index!.clone()); make.shape(g);
  const k = n, A = new Int16Array(k * 4), B = new Int8Array(k * 4);
  for (let i = 0; i < k; i++) for (let e = 0; e < 3; e++) { A[i * 4 + e] = Math.round((pos[i * 3 + e] / reach) * 32767); B[i * 4 + e] = Math.round(nrm[i * 3 + e] * 127); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(A, 4, true)); out.setAttribute('normal', new THREE.BufferAttribute(B, 4, true)); out.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(col), 4, true)); out.setIndex(new THREE.BufferAttribute(Uint16Array.from(from.index!.array), 1));
  return out;
}
