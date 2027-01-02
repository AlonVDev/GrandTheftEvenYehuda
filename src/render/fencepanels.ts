// Panels that stand on garden walls, made in code: mats of reed and white pickets. Each is 1.2 m long and 1 m high, from x 0 along x, and takes its colour from the fence.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { painted } from './lampposts.ts';

const LONG = 1.2;
const box = (x: number, y: number, z: number, w: number, h: number, d: number, css: string) => painted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), css);
const grey = (v: number) => `#${Math.round(v * 255).toString(16).padStart(2, '0').repeat(3)}`;

/** Reeds side by side, no two of one length or colour, held by wires and a post. Flat ones have no ridge: half the triangles. */
function reed(stalks: number, flat = false): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], w = LONG / stalks; let seed = 91;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < stalks; i++) {
    const x = i * w, top = 0.94 + rnd() * 0.07, z = (rnd() - 0.5) * 0.012, tone = 130 + rnd() * 125, lean = (rnd() - 0.5) * w * (flat ? 0.2 : 0.9), across = flat ? [[0, 0.006], [w * 1.04, 0.006]] : [[0, 0], [w / 2, 0.009], [w * 1.02, 0]];
    // A ridge along the middle of each, seen from both sides.
    for (const s of [1, -1]) {
      const n = pos.length / 3;
      for (const [u, d] of across) for (const y of [0, top]) { pos.push(x + u + (y ? lean : 0), y, z + d * s); nor.push(d ? 0 : (u ? 0.6 : -0.6), 0, s * (d ? 1 : 0.8)); const t = tone * (y ? 1 : 0.72); col.push(t, t, t * 0.97); }
      for (const a of flat ? [0] : [0, 2]) { const q = n + a; if (s > 0) idx.push(q, q + 2, q + 3, q, q + 3, q + 1); else idx.push(q, q + 3, q + 2, q, q + 1, q + 3); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(col, (v) => Math.min(255, v)), 3, true)); g.setIndex(idx);
  return mergeGeometries([g, box(0.03, 0.5, 0, 0.045, 1.03, 0.045, grey(0.62)), ...[0.2, 0.78].map((y) => box(LONG / 2, y, 0, LONG, 0.016, 0.032, grey(0.5)))].map((q) => q.toNonIndexed()));
}

/** Upright white boards with a bevelled top on two rails. */
function picket(boards: number, fine: boolean): THREE.BufferGeometry {
  const parts = [0.2, 0.76].map((y) => box(LONG / 2, y, -0.022, LONG, 0.07, 0.025, grey(0.9))), step = LONG / boards, wide = step * 0.64;
  for (let i = 0; i < boards; i++) {
    const s = new THREE.Shape([[-wide / 2, 0], [wide / 2, 0], [wide / 2, 0.93], [wide / 5, 1], [-wide / 5, 1], [-wide / 2, 0.93]].map(([x, y]) => new THREE.Vector2(x, y)));
    parts.push(painted(fine ? new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false }).translate((i + 0.5) * step, 0.02, 0) : new THREE.BoxGeometry(wide, 0.96, 0.02).translate((i + 0.5) * step, 0.5, 0.01), '#ffffff'));
  }
  return mergeGeometries(parts.map((q) => (q.index ? q.toNonIndexed() : q)));
}

/** Near and far version of each. */
export const FENCE_PANELS: Record<string, [THREE.BufferGeometry, THREE.BufferGeometry]> = { ey_fen3_reed: [reed(44), reed(19, true)], ey_fen3_picket: [picket(9, true), picket(9, false)] };
