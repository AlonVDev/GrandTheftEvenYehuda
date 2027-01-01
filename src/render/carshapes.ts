// Shapes of our own that a car file may lack: a steering wheel, a tyre; and how shapes are coloured and joined.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** A steering wheel for a file without one: flat above and below, 37 x 33 cm. */
export function standIn(at: readonly number[], axis: readonly number[]): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(0.17, 0.014, 8, 48), p = g.getAttribute('position'), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const a = Math.atan2(v.y, v.x), k = (Math.abs(Math.cos(a)) ** 4 + Math.abs(Math.sin(a)) ** 4) ** -0.25; p.setXYZ(i, v.x * k, v.y * k * 0.88, v.z); }
  g.computeVertexNormals();
  const bar = new THREE.BoxGeometry(0.33, 0.045, 0.022).translate(0, -0.005, -0.012), hub = new THREE.CylinderGeometry(0.055, 0.06, 0.035, 24).rotateX(Math.PI / 2).translate(0, 0, -0.008), all = merge([g, bar, hub].map((q) => { q.deleteAttribute('uv'); tint(q, [0.022, 0.022, 0.024]); return q; }));
  return all.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v.set(0, 0, 1), new THREE.Vector3(...(axis as [number, number, number])).normalize())).translate(at[0], at[1], at[2]);
}

/** A tyre round a rim: `hole` is the rim's radius and `half` half the width; the radius of the tyre is one. */
export function tyreRound(hole: number, half: number): THREE.BufferGeometry {
  const P = [[hole, 0.8], [hole + 0.04, 0.93], [0.72, 1], [0.86, 0.99], [0.95, 0.92], [0.985, 0.82], [1, 0.62], [1, 0]], profile = [...P.map(([r, x]) => new THREE.Vector2(r, -x * half)), ...P.slice(0, -1).reverse().map(([r, x]) => new THREE.Vector2(r, x * half))];
  const g = new THREE.LatheGeometry(profile, 48).rotateZ(-Math.PI / 2); g.deleteAttribute('uv'); tint(g, [0.022, 0.0215, 0.021]); surf(g, 0.84, 0); return g;
}


/** One colour for every point, times the colours that the file has for them; with an `alpha` under one, how solid it is as well. */
export function tint(g: THREE.BufferGeometry, [r, gr, b]: number[], alpha = 1, own?: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
  const n = g.getAttribute('position').count, w = alpha < 1 ? 4 : 3, a = new Float32Array(n * w);
  for (let i = 0; i < n; i++) { a[i * w] = r * (own ? own.getX(i) : 1); a[i * w + 1] = gr * (own ? own.getY(i) : 1); a[i * w + 2] = b * (own ? own.getZ(i) : 1); if (w > 3) a[i * w + 3] = alpha; }
  g.setAttribute('color', new THREE.BufferAttribute(a, w));
}

/** Roughness, metal and how closed in each point is, for carlook.ts. */
export function surf(g: THREE.BufferGeometry, rough: number, metal: number, /** On the outside, where gaps between the panels show. */ skin = false) {
  const n = g.getAttribute('position').count, ao = g.getAttribute('ao'), a = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { a[i * 4] = rough * 255; a[i * 4 + 1] = metal * 255; a[i * 4 + 2] = ao ? ao.getX(i) * 255 : 0; a[i * 4 + 3] = skin ? 255 : 0; }
  g.deleteAttribute('ao'); g.setAttribute('surf', new THREE.BufferAttribute(a, 4, true));
}

/** The pale grey parts inside a lamp are its reflectors: polished metal. Shapes that `surf` has been through. */
export function reflectors(g: THREE.BufferGeometry) {
  const c = g.getAttribute('color'), f = g.getAttribute('surf');
  for (let i = 0; i < c.count; i++) { const r = c.getX(i), b = c.getZ(i); if (r > 0.25 && r > b * 0.8) { f.setXY(i, 0.14, 1); } }
}

/** Roughness and metal of every point, as carlook.ts reads them. */
export function packed(v: number[]) { const a = new Uint8Array(v.length * 2); for (let i = 0; i < v.length / 2; i++) { a[i * 4] = v[i * 2] * 255; a[i * 4 + 1] = v[i * 2 + 1] * 255; } return new THREE.BufferAttribute(a, 4, true); }

export function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (list.length === 1) return list[0];
  const first = list[0].attributes, same = (k: string) => list.every(({ attributes: { [k]: a } }) => a && !(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute && a.array.constructor === first[k].array.constructor && a.itemSize === first[k].itemSize && a.normalized === first[k].normalized), ready = new Set(Object.keys(first).filter(same));
  for (const g of list) for (const [k, a] of Object.entries(g.attributes)) {
    if (ready.has(k)) continue;
    // Packed normals come four wide.
    const wide = k === 'normal' ? 3 : a.itemSize, f = new Float32Array(a.count * wide);
    for (let i = 0; i < a.count; i++) for (let j = 0; j < wide; j++) f[i * wide + j] = a.getComponent(i, j);
    g.setAttribute(k, new THREE.BufferAttribute(f, wide));
  }
  const out = mergeGeometries(list);
  if (!out) throw new Error('car parts do not fit together: ' + list.map((g) => Object.keys(g.attributes)).join(' | '));
  return out;
}
