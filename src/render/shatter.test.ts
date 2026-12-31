import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Soup, soup } from './crumple.ts';
import { boxOf, crater, pieces } from './shatter.ts';

/** An upright sheet from x = 0 to `l`, `h` high, at z. */
function sheet(l: number, h: number, z = 0): Soup {
  const s = soup(4), c = [[0, 0], [l, 0], [l, h], [0, h]];
  for (const i of [0, 1, 2, 0, 2, 3]) { s.pos.push(c[i][0], c[i][1], z); s.nrm.push(0, 0, 1); s.col.push(0.8, 0.8, 0.8, 0.5); }
  return s;
}

test('separate planks are separate pieces', () => {
  const a = sheet(2, 0.2), b = sheet(2, 0.2, 1); a.pos.push(...b.pos); a.nrm.push(...b.nrm); a.col.push(...b.col);
  assert.equal(pieces(a).length, 2);
});

test('a crater goes in only round the blow, also in a long wall, and shows bricks', () => {
  const s = crater(sheet(30, 4), { x: 21, y: 0.8, z: 0, dx: 0, dz: -1, r: 1, deep: 0.3, seed: 3 }, false), b = boxOf(s);
  assert.ok(b[2] < -0.15 && b[2] > -0.45, `deepest ${b[2]}`);
  let far = 0, bare = 0;
  for (let i = 0; i < s.pos.length; i += 3) { if (Math.hypot(s.pos[i] - 21, s.pos[i + 1] - 0.8) > 1.05 && Math.abs(s.pos[i + 2]) > 1e-6) far++; if (s.col[(i / 3) * 4] < 0.5) bare++; }
  assert.equal(far, 0); assert.ok(bare > 30, `${bare} bare corners`); assert.ok(s.pos.length / 9 < 2500, `${s.pos.length / 9} triangles`);
});
