import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import type { Tile, WorldIndex } from '../schema.gen.ts';
import { ITEM } from './mesh.ts';
import { buildTile } from './tile.ts';

const dir = new URL('../../../public/world/', import.meta.url);
const index: WorldIndex = JSON.parse(readFileSync(new URL('index.json', dir), 'utf8'));
const tiles = readdirSync(dir).filter((f) => f.startsWith('t_')).map((f) => ({ f, t: JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as Tile }));

test('every tile builds: finite numbers, valid triangles, no surprise size', () => {
  let triangles = 0, most = 0;
  for (const { f, t } of tiles) {
    const b = buildTile(f, t, index.treeKinds), before = triangles;
    for (const [s, p] of b.meshes) {
      const n = p.pos.length / 3;
      assert.ok(p.pos.every(Number.isFinite), `${f} ${s}`);
      assert.ok(p.idx.every((i) => i < n), `${f} ${s}`);
      assert.equal(p.nrm.length, n * 4);
      triangles += p.idx.length / 3;
    }
    for (const [name, l] of b.items) { assert.equal(l.length % ITEM, 0, name); assert.ok(l.every(Number.isFinite), `${f} ${name}`); }
    most = Math.max(most, triangles - before);
    assert.ok(b.solid.pos.every(Number.isFinite), f);
  }
  assert.ok(most < 70_000, `${most} triangles in one tile`);
  assert.ok(triangles > 3_000_000 && triangles < 12_000_000, `${triangles} triangles`);
});

test('walls face outward: the front of a house wall points away from its middle', () => {
  const { t } = tiles.find((q) => q.t.buildings.some((b) => b.roof === 0 && b.ring.length === 4 && b.material === 'plaster'))!;
  const b = t.buildings.find((q) => q.roof === 0 && q.ring.length === 4 && q.material === 'plaster')!;
  const p = buildTile('one', { ...t, buildings: [{ ...b, openings: [] }], fences: [], gates: [], kerbs: [], trees: [], props: {} }, []).meshes.find((q) => q[0] === 'plaster')![1];
  const cx = b.ring.reduce((s, q) => s + q[0], 0) / 4, cz = -b.ring.reduce((s, q) => s + q[1], 0) / 4;
  // The first four faces are the outer walls.
  let out = 0;
  for (let i = 0; i < 16; i += 4) if ((p.pos[i * 3] - cx) * p.nrm[i * 4] + (p.pos[i * 3 + 2] - cz) * p.nrm[i * 4 + 2] > 0) out++;
  assert.equal(out, 4);
});
