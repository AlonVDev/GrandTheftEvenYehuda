import assert from 'node:assert/strict';
import { test } from 'node:test';
import { points, readPlan } from './plan.ts';

test('steps become points, with y turned south', () => {
  assert.deepEqual([...points([10, 20, 5, -10], 0.5)], [5, -10, 7.5, -5]);
});

test('every shape of an area is read with its holes, and marks turn south too', () => {
  const p = readPlan({ unit: 1, border: [0, 0, 1, 0, 0, 1], houses: [], areas: [{ kind: 'park', shapes: [[[0, 0, 9, 0, 0, 9], [1, 1, 1, 0, 0, 1]], [[20, 0, 1, 0, 0, 1]]] }], roads: [{ kind: 'main', w: 10, line: [0, 0, 5, 0] }], marks: [{ name: 'a', kind: 'super', x: 3, y: 4 }] });
  assert.deepEqual(p.areas.map((a) => a.rings.length), [2, 1]);
  assert.equal(p.roads[0]!.name, null);
  assert.equal(p.marks[0]!.y, -4);
});
