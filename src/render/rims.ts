// The rims of the cars that are made from others (src/game/carbook.ts), by name; our own drawings.
import * as THREE from 'three';
import { merge, packed } from './carshapes.ts';

type Rgb = [number, number, number];
const BLACK: Rgb = [0.008, 0.008, 0.009], STEEL: Rgb = [0.3, 0.31, 0.32];
function made(pos: number[], nrm: number[], idx: number[]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx); return g; }
/** A rim in a tyre of radius one: `hole` the radius inside the rubber, `half` half its width. The outer side is +x. */
export function rim(style: string, hole: number, half: number): { pos: number[]; nrm: number[]; col: number[]; srf: number[]; idx: number[] } {
  const all = { pos: [] as number[], nrm: [] as number[], col: [] as number[], srf: [] as number[], idx: [] as number[] }, dark: Rgb = [0.03, 0.031, 0.034], bright: Rgb = [0.55, 0.56, 0.58];
  const add = (g: THREE.BufferGeometry, c: Rgb, rough: number, metal: number) => { const n = all.pos.length / 3; g.computeVertexNormals(); all.pos.push(...g.getAttribute('position').array); all.nrm.push(...g.getAttribute('normal').array); for (let i = 0; i < g.getAttribute('position').count; i++) { all.col.push(...c); all.srf.push(rough, metal); } const idx = g.index; for (let i = 0; i < idx!.count; i++) all.idx.push(idx!.getX(i) + n); };
  const R = hole * 1.015, face = half * 0.8;
  add(new THREE.LatheGeometry([[R * 0.9, -half * 0.9], [R * 0.86, -half * 0.3], [R * 0.86, face * 0.6], [R * 0.93, face * 0.92], [R, face], [R * 1.01, face * 0.9]].map(([r, x]) => new THREE.Vector2(r, x)), 56).rotateZ(-Math.PI / 2), style === 'steel' ? STEEL : dark, 0.3, 0.8);
  add(new THREE.LatheGeometry([[R * 0.945, face * 0.95], [R * 0.975, face * 1.03], [R * 1.01, face * 0.96]].map(([r, x]) => new THREE.Vector2(r, x)), 56).rotateZ(-Math.PI / 2), bright, 0.2, 1);
  // The brake disc behind.
  add(new THREE.CylinderGeometry(R * 0.62, R * 0.62, 0.05, 36).rotateZ(Math.PI / 2).translate(-half * 0.1, 0, 0), [0.2, 0.2, 0.2], 0.35, 0.9);
  const spoke = (turn: number, a: number, b: number, skew: number, c: Rgb, dip = 0) => { const r0 = R * 0.12, r1 = R * 0.95, n = 5, pos: number[] = [], idx: number[] = []; for (let i = 0; i <= n; i++) { const t = i / n, r = r0 + (r1 - r0) * t, w = (a + (b - a) * t) * (1 + 0.5 * (2 * t - 1) ** 4), m = skew * t * t, x = face * (0.8 + 0.17 * t - dip * Math.sin(t * Math.PI)); for (const [e, d] of [[-1, -0.13], [-0.86, -0.012], [-0.3, 0], [0.3, 0], [0.86, -0.012], [1, -0.13]]) pos.push(x + d, r, m + e * w); } for (let i = 0; i < n; i++) for (let k = 0; k < 5; k++) { const o = i * 6 + k; idx.push(o, o + 6, o + 1, o + 1, o + 6, o + 7); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.rotateX(turn); add(g, c, 0.36, 0.7); };
  const T = Math.PI * 2, ring = (n: number, f: (a: number) => void) => { for (let i = 0; i < n; i++) f((i / n) * T); };
  if (style === 'five') ring(5, (a) => spoke(a, 0.1, 0.13, 0, bright, 0.05)); else if (style === 'six') ring(6, (a) => spoke(a, 0.09, 0.11, 0, bright)); else if (style === 'ten') ring(10, (a) => spoke(a, 0.042, 0.05, 0, bright, 0.04)); else if (style === 'multi') ring(16, (a) => spoke(a, 0.026, 0.03, 0, bright));
  else if (style === 'twin') ring(5, (a) => { spoke(a - 0.17, 0.035, 0.04, 0.05, bright); spoke(a + 0.17, 0.035, 0.04, -0.05, bright); }); else if (style === 'turbine') { ring(9, (a) => spoke(a, 0.075, 0.15, 0.2, dark)); ring(9, (a) => spoke(a + 0.02, 0.012, 0.02, 0.2, bright)); }
  else { add(new THREE.LatheGeometry([[0.04, face * 0.9], [R * 0.3, face * 0.95], [R * 0.55, face * 0.75], [R * 0.8, face * 0.88], [R * 0.93, face * 0.86]].map(([r, x]) => new THREE.Vector2(r, x)).reverse(), 40).rotateZ(-Math.PI / 2), STEEL, 0.35, 0.7); ring(10, (a) => add(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 12).rotateZ(Math.PI / 2).translate(face * 0.86, R * 0.68, 0).rotateX(a), BLACK, 0.8, 0)); }
  add(new THREE.CylinderGeometry(R * 0.15, R * 0.18, 0.06, 24).rotateZ(-Math.PI / 2).translate(face * 0.86, 0, 0), dark, 0.3, 0.6); ring(5, (a) => add(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 6).rotateZ(Math.PI / 2).translate(face * 0.86, R * 0.23, 0).rotateX(a + 0.6), STEEL, 0.3, 1));
  return all;
}

/** Puts a rim into the tyre; returns half the width of the wheel. */
export function drawRim(style: string, rubber: THREE.BufferGeometry[], half: number, put: (g: THREE.BufferGeometry) => void): number {
  const p = merge(rubber).getAttribute('position'); let hole = 1, side = 0;
  for (let i = 0; i < p.count; i++) { hole = Math.min(hole, Math.hypot(p.getY(i), p.getZ(i))); side = Math.max(side, Math.abs(p.getX(i))); }
  const r = rim(style, hole, side), g = made(r.pos, r.nrm, r.idx); g.setAttribute('color', new THREE.Float32BufferAttribute(r.col, 3)); g.setAttribute('surf', packed(r.srf)); put(g);
  return Math.max(side, Math.min(half, side));
}
