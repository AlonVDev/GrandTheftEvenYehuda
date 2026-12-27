// The leafy outside of a hedge: sprigs sticking out of a rounded body, as one repeated piece of BAY metres.
import * as THREE from 'three';
import type { Level } from './propfield.ts';
import type { Quality } from './quality.ts';

/** Height the piece is made for; it is stretched to the hedge's own height. */
const HEIGHT = 1.4;
/** Corner of the sprig used, in the picture of six. */
const CELL: [number, number, number, number] = [0.03, 0.5, 0.27, 0.99];

export function hedgeLevels(leaf: THREE.Material, q: Quality, bay: number): Level[][] {
  const tint = new THREE.Color('#5f6a3e').multiplyScalar(6.4), part = (count: number, size: number, to: number): Level[] => [{ geometry: sprigs(count, size, bay), material: leaf, to, shadow: false, tint }];
  return q.phone ? [part(20, 0.62, 26)] : [part(84, 0.36, q.treeNear), part(40, 0.5, q.treeMid * 0.9)];
}

/** No leaf reaches further from the middle of a hedge than this, so none comes through the wall in front of it. */
const LEAF_OUT = 0.52;
function sprigs(count: number, size: number, bay: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const out = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3(), at = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    // Round the body from one foot over the top to the other.
    const a = ((i + rnd()) / count) * Math.PI * 1.24 - 0.12 * Math.PI, c = Math.cos(a), s = Math.sin(a), w = 0.42 * Math.sign(c) * Math.abs(c) ** 0.4;
    at.set(((i * 0.618034) % 1) * bay, s > 0 ? HEIGHT * (0.5 + 0.38 * s ** 0.6) - (1 - s) * rnd() * HEIGHT * 0.42 : HEIGHT * (0.08 + rnd() * 0.3), w);
    out.set((rnd() - 0.5) * 0.5, Math.max(s, 0) * 0.9 + 0.1, c).normalize();
    up.copy(out).multiplyScalar(0.62).add(v.set((rnd() - 0.5) * 1.3, 0.55 + rnd() * 0.3, (rnd() - 0.5) * 0.4)).normalize();
    side.crossVectors(up, out).normalize().applyAxisAngle(up, (rnd() - 0.5) * 1.6);
    const h = size * (0.8 + rnd() * 0.4), half = h * 0.36, tone = (0.62 + 0.38 * Math.min(1, at.y / HEIGHT + 0.15)) * (0.85 + rnd() * 0.3), n = pos.length / 3;
    for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      v.copy(at).addScaledVector(side, x * half).addScaledVector(up, (y - 0.12) * h); v.z = Math.max(-LEAF_OUT, Math.min(LEAF_OUT, v.z));
      pos.push(v.x, v.y / HEIGHT, v.z); nor.push(out.x, out.y, out.z);
      uv.push(CELL[x < 0 ? 0 : 2], CELL[y ? 3 : 1]);
      const t = tone * (y ? 1 : 0.6); col.push(t, t, t);
    }
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
