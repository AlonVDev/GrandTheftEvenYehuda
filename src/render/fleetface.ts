// A light model of a car that is made out of another one: the stored shape bent (remake.ts), with new faces laid on (face.ts) in few points.
import * as THREE from 'three';
import type { CarShape } from './carmodel.ts';
import { type Style, deepOf, faces, floorOf, kept } from './face.ts';
import type { Remake } from './remake.ts';

const eye = (v: number) => Math.round(Math.min(1, Math.max(0, v)) ** (1 / 2.2) * 255);

/** `reach`: metres that the largest stored number stands for */
export function reshaped(from: THREE.BufferGeometry, make: Remake, style: Style | null, s: CarShape, reach: number): THREE.BufferGeometry {
  const p0 = from.getAttribute('position'), n0 = from.getAttribute('normal'), col = from.getAttribute('color').array as Uint8Array, n = p0.count, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = p0.getX(i) * reach; pos[i * 3 + 1] = p0.getY(i) * reach; pos[i * 3 + 2] = p0.getZ(i) * reach; nrm[i * 3] = n0.getX(i); nrm[i * 3 + 1] = n0.getY(i); nrm[i * 3 + 2] = n0.getZ(i); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setIndex(from.index!.clone()); make.shape(g);
  const P = [...pos], N = [...nrm], C = [...col], I = [...from.index!.array];
  if (style && style.lamp !== 'own') {
    // Glass has 2/3 as its alpha: windows are not painted over.
    const idx = from.index!, part = new Uint8Array(idx.count / 3), pane: number[] = [], body: number[] = [];
    for (let t = 0; t < idx.count; t += 3) { const a = idx.getX(t), list = col[a * 4 + 3] > 128 && col[a * 4 + 3] < 230 && pos[a * 3 + 1] > s.bb[4] * 0.6 ? pane : body; list.push(a, idx.getX(t + 1), idx.getX(t + 2)); }
    const of = (list: number[]) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', g.getAttribute('position')); q.setIndex(list); return q; };
    const made = faces([{ g: of(body), part, glass: false }, { g: of(pane), part, glass: true }], style, s.bb, floorOf(s), true, deepOf(s));
    I.length = 0; for (const t of pane) I.push(t); const q0 = of(body); for (const t of kept(q0, made.fields)) I.push(body[t * 3], body[t * 3 + 1], body[t * 3 + 2]);
    for (const t of body) P[t * 3 + 2] = pos[t * 3 + 2]; // moved below the faces
    for (const f of made.sheets) {
      const q = f.g.getAttribute('position'), m = f.g.getAttribute('normal'), c = f.g.getAttribute('color'), srf = f.g.getAttribute('surf'), own = new Uint32Array(q.count), known = new Map<number, number>();
      for (let i = 0; i < q.count; i++) {
        // Points of the same place and colour are one.
        const key = ((Math.round((q.getX(i) + 1.5) * 1000) * 4096 + Math.round(q.getY(i) * 1000)) * 16384 + Math.round((q.getZ(i) + 4) * 1000)) * 64 + (f.to === 'paint' ? 0 : Math.round(c.getX(i) * 7) * 8 + Math.round(c.getZ(i) * 7)), one = known.get(key);
        if (one !== undefined) { own[i] = one; continue; }
        own[i] = P.length / 3; known.set(key, own[i]);
        P.push(q.getX(i), q.getY(i), q.getZ(i)); N.push(m.getX(i), m.getY(i), m.getZ(i));
        if (f.to === 'paint') C.push(255, 255, 255, 255); else C.push(eye(c.getX(i)), eye(c.getY(i)), eye(c.getZ(i)), srf.getY(i) > 0.5 ? 85 : srf.getX(i) < 0.1 ? 170 : 0);
      }
      for (const i of f.g.index!.array) I.push(own[i]);
    }
  }
  const k = P.length / 3, A = new Int16Array(k * 4), B = new Int8Array(k * 4);
  for (let i = 0; i < k; i++) for (let e = 0; e < 3; e++) { A[i * 4 + e] = Math.round((P[i * 3 + e] / reach) * 32767); B[i * 4 + e] = Math.round(N[i * 3 + e] * 127); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(A, 4, true)); out.setAttribute('normal', new THREE.BufferAttribute(B, 4, true)); out.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(C), 4, true)); out.setIndex(new THREE.BufferAttribute(Uint16Array.from(I), 1));
  return out;
}
