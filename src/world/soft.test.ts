import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SOFT, SoftGround, softOf } from './soft.ts';

test('only open ground is soft, and it is what the map says there', () => {
  // A tile of 8 m at (16, -8): the western half is open ground, the map has lawn in the south and red soil in the north.
  const x0 = 16, y0 = -8, n = 6, classes = Array.from({ length: n * n }, (_, i) => (Math.floor(i / n) < 3 ? 1 : 7));
  const at = (x: number, y: number) => [x, 40, -y], pos = [at(16, -8), at(20, -8), at(20, 0), at(16, 0)].flat();
  const cells = softOf(x0, y0, 8, pos, [0, 1, 2, 0, 2, 3], classes, n, 2), g = new SoftGround(8); g.add('t_2_-1', cells);
  assert.equal(g.at(17, -7), SOFT.lawn); assert.equal(g.at(19.7, -0.3), SOFT.earth); assert.equal(g.at(21, -5), SOFT.none); assert.equal(g.at(100, 100), SOFT.none);
  assert.ok(g.holds(19, -1).hold < 0.75 && g.holds(19, -1).drag > 0); assert.equal(g.holds(23, -1).hold, 1);
  g.drop('t_2_-1'); assert.equal(g.at(17, -7), SOFT.none);
});
