import assert from 'node:assert/strict';
import test from 'node:test';
import { around } from './travel.ts';

test('a free spot is looked for from the inside out, on all sides', () => {
  const all = [...around(10, -5, 1.2, 90)], far = all.map(([x, z]) => Math.hypot(x - 10, z + 5));
  assert.deepEqual(all[0], [10, -5]);
  assert.ok(far.every((d, i) => i === 0 || d >= far[i - 1] - 1e-9));
  assert.ok(far.at(-1)! > 89 && far.at(-1)! < 90.001);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) assert.ok(all.slice(0, 20).some(([x, z]) => (x - 10) * sx > 0 && (z + 5) * sz > 0));
});
