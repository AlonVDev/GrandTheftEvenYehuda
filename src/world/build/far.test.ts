import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { FarTown, WorldIndex } from '../schema.gen.ts';
import { FAR_TREE, buildFar } from './far.ts';

const read = (n: string) => JSON.parse(readFileSync(new URL('../../../public/world/' + n, import.meta.url), 'utf8'));
const index: WorldIndex = read('index.json'), far: FarTown = read('far.json');

test('the distant copy of the town: finite, inside the area, facing up, every tile has its ground', () => {
  const b = buildFar(far, index, 3, 32);
  for (const m of [...b.houses, ...b.land]) {
    const n = m.pos.length / 3;
    assert.ok(m.pos.every(Number.isFinite)); assert.ok(m.idx.every((i) => i < n)); assert.equal(m.ranges.length % 5, 0);
    if (b.houses.includes(m)) for (let i = 0; i < n; i++) assert.ok(m.pos[i * 3] > index.x0 - 60 && m.pos[i * 3] < index.x1 + 60 && -m.pos[i * 3 + 2] > index.y0 - 60 && -m.pos[i * 3 + 2] < index.y1 + 60);
  }
  const { pos, idx } = b.land[0], [p, q, r] = [idx[0], idx[1], idx[2]].map((i) => [pos[i * 3], pos[i * 3 + 2]]);
  assert.ok((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) < 0, 'the ground looks up');
  const tiles = new Set<number>();
  for (const { ranges } of b.land) for (let i = 0; i < ranges.length; i += 5) tiles.add((ranges[i] + 100) * 1000 + ranges[i + 1]);
  const w = (index.x1 - index.x0) / index.size, h = (index.y1 - index.y0) / index.size;
  assert.equal(tiles.size, (w + 18) * (h + 18), 'one sheet per tile, and nine rows of plain land on every side');
  const trees = b.trees.reduce((s, t) => s + t.length / FAR_TREE, 0), triangles = b.houses.reduce((s, h) => s + h.idx.length / 3, 0);
  assert.ok(trees > 25_000, `${trees} trees`); assert.ok(triangles > 100_000 && triangles < 700_000, `${triangles} triangles`);
  console.log(`houses ${b.houses.length} blocks ${triangles} triangles, land ${b.land.reduce((s, h) => s + h.idx.length / 3, 0)}, trees ${trees}`);
});
