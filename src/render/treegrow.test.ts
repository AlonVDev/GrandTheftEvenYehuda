import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FAR, grow, leaves, MID, NEAR, wood } from './treegrow.ts';
import { KINDS } from './treekinds.ts';

const MOST = { NEAR: 22000, MID: 6500, FAR: 2500 };
for (const name of Object.keys(KINDS)) test(`a ${name} grows whole: sound numbers, roots in the earth, few enough triangles, the same every time`, () => {
  const t = grow(KINDS[name], 1);
  for (const [d, most] of [[NEAR, MOST.NEAR], [MID, MOST.MID], [FAR, MOST.FAR]] as const) {
    const w = wood(t, d), l = leaves(t, d), ys = w.pos.filter((_, i) => i % 3 === 1);
    for (const s of [w, l]) { assert.ok(s.idx.length && [...s.pos, ...s.nor, ...s.uv, ...s.col].every(Number.isFinite)); let top = 0; for (const i of s.idx) top = Math.max(top, i); assert.ok(top < s.pos.length / 3); }
    assert.ok(Math.min(...ys) < -0.02, 'the roots end below the ground');
    assert.ok((w.idx.length + l.idx.length) / 3 < most, `${(w.idx.length + l.idx.length) / 3}`);
  }
  assert.deepEqual(wood(grow(KINDS[name], 1), FAR).pos, wood(t, FAR).pos);
});
