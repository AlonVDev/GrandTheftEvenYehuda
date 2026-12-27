// A greenhouse: clouded film between thin metal ribs, with arched spans on top.
import type { XY } from '../geom.ts';
import { type Meshes, type V3, rgb } from './mesh.ts';
import type { Wall } from './house.ts';
import { cap } from './roof.ts';

const FILM = rgb('#c3cfc6'), METAL = rgb('#a9b0b2'), SILL = rgb('#b9b3a6');
const RIB = 4, SPAN = 8, RISE = 1.7, STEPS = 6;

export function greenhouse(m: Meshes, W: Wall[], ring: readonly XY[], low: number, base: number, top: number) {
  for (const w of W) {
    if (w.l < 0.1) continue;
    const at = (t: number, z: number): V3 => [w.a[0] + w.ux * t, w.a[1] + w.uy * t, z], n: V3 = [w.nx, w.ny, 0];
    m.face('paint', [at(0, low), at(w.l, low), at(w.l, base + 0.35), at(0, base + 0.35)], SILL, n);
    m.face('glass', [at(0, base + 0.35), at(w.l, base + 0.35), at(w.l, top), at(0, top)], FILM, n);
    const ribs = Math.max(1, Math.round(w.l / RIB));
    for (let i = 0; i <= ribs; i++) { const p = at((w.l * i) / ribs, 0); m.box('paint', p[0], p[1], base, top, 0.05, 0.05, w.ux, w.uy, METAL); }
    const mid = at(w.l / 2, 0);
    for (const z of [base + 1.9, top - 0.08]) m.box('paint', mid[0], mid[1], z, z + 0.08, w.l / 2, 0.05, w.ux, w.uy, METAL, true);
  }
  if (ring.length !== 4) { cap(m, 'glass', ring, top, FILM); return; }
  // Arches run from side to side of the shorter way; the spans lie next to each other along the longer one.
  const long = W[0].l > W[1].l ? 0 : 1, [A, B, C, D] = [0, 1, 2, 3].map((i) => ring[(i + long) % 4]), spans = Math.max(1, Math.round(W[long].l / SPAN));
  const mix = (p: XY, q: XY, s: number): XY => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s];
  for (let k = 0; k < spans; k++) for (let i = 0; i < STEPS; i++) {
    const s0 = (k + i / STEPS) / spans, s1 = (k + (i + 1) / STEPS) / spans, rise = (j: number) => top + Math.sin((j / STEPS) * Math.PI) * RISE;
    const a = mix(A, B, s0), b = mix(A, B, s1), c = mix(D, C, s1), d = mix(D, C, s0), z0 = rise(i), z1 = rise(i + 1);
    m.face('glass', [[...a, z0], [...b, z1], [...c, z1], [...d, z0]], FILM);
    // The open ends under the arch.
    m.face('glass', [[...a, top], [...b, top], [...b, z1], [...a, z0]], FILM);
    m.face('glass', [[...c, top], [...d, top], [...d, z0], [...c, z1]], FILM);
  }
}
