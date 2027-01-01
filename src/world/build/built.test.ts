import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Tile } from '../schema.gen.ts';
import { boxes } from './built.ts';
import { Meshes, Solid } from './mesh.ts';

test('small painted things get their own mesh, stay solid and can be broken', () => {
  const m = new Meshes(), near = new Meshes(), solid = new Solid();
  boxes({ boxes: { paint: [[5, 5, 10, 0.3, 0.3, 0.3, 0, '#888888'], [9, 5, 10, 3, 0.3, 0.3, 0, '#888888']], stone: [[5, 9, 10, 0.3, 0.3, 0.3, 0, '#888888']] } } as unknown as Tile, m, solid, near);
  assert.deepEqual([[...near.parts.keys()], [...m.parts.keys()]], [['paint'], ['paint', 'stone']]);
  assert.equal(near.parts.get('paint')!.idx.length, m.parts.get('stone')!.idx.length);
  assert.ok(Math.min(...solid.pos.filter((_, i) => i % 3 === 0)) < 5);
  for (const f of ['src/game/smash.ts', 'src/render/broken.ts']) assert.match(readFileSync(f, 'utf8'), /new Set\(\['plaster', 'stone', 'paint', 'goods'/);
});
