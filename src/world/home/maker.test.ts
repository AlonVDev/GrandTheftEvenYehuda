import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FITTINGS, kitchen } from './fittings.ts';
import { Maker } from './maker.ts';
import { Paint, type V } from './paint.ts';
import { type Kit, PIECES, type Piece, curtains } from './pieces.ts';
import { styleOf } from './shell.ts';
import { LEG } from './stuff.ts';
import { rgb } from '../build/mesh.ts';

/** Collects corners without a house round them. */
class Loose extends Paint {
  at: V[] = []; n: V[] = []; tris: [number, number, number][] = [];
  constructor() { super({ rooms: [], ox: 0, oy: 0, c: 1, s: 0 } as never, 0, {} as never); }
  override corner(q: V, n: V) { this.at.push(q); this.n.push(n); return this.at.length - 1; }
  override tri(a: number, b: number, c: number) { this.tris.push([a, b, c]); }
}
const all: [string, Piece][] = [...Object.entries(PIECES), ...Object.entries(FITTINGS), ['kitchen', kitchen(4.2, [], 'wood')], ['curtains', { w: 1, d: 0, h: 0, make: (q, k) => curtains(q, k, 1.4, 2.4) }]];

test('every side of a piece can be seen from outside, and none is broken', () => {
  for (const fine of [true, false]) for (const [name, piece] of all) {
    const p = new Loose(), q = new Maker(p, fine), st = styleOf(0.3); let n = 7; const kit: Kit = { st, cloth: rgb('#888888'), second: rgb('#996644'), leg: LEG, rnd: () => (n = (n * 16807) % 2147483647) / 2147483647 };
    piece.make(q, kit); let wrong = 0, most = 0;
    for (const v of [...p.at, ...p.n]) assert.ok(v.every(Number.isFinite), `${name}: a corner is nowhere`);
    for (const [a, b, c] of p.tris) {
      const [A, B, C] = [p.at[a], p.at[b], p.at[c]], u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(f[0], f[1], f[2]); if (l < 1e-7) continue;
      const g = [0, 1, 2].map((i) => p.n[a][i] + p.n[b][i] + p.n[c][i]), k = Math.hypot(g[0], g[1], g[2]); if (k < 1e-6) continue; most += l; if ((f[0] * g[0] + f[1] * g[1] + f[2] * g[2]) / l / k < -0.05) wrong += l;
    }
    assert.ok(wrong < most * 0.01, `${name}${fine ? '' : ', coarse'}: ${((wrong / most) * 100).toFixed(1)} % of it faces inwards`);
    assert.ok(p.tris.length < (name === 'double' ? 26000 : 22000), `${name}: ${p.tris.length} triangles`);
  }
});
