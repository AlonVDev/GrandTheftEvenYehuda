import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blows } from './crash.ts';

const HEAD_ON = { x: 0, z: -1 }, at = (x: number, push = 1) => ({ x, y: 0.6, z: 2, push });

test('a pole dents the car where it stands, not in the middle', () => {
  const [b] = blows([at(-0.6), at(-0.5)], HEAD_ON, true);
  assert.ok(Math.abs(b.at.x + 0.55) < 0.01 && b.width < 0.5);
});
test('a wall across the nose is one wide blow', () => {
  const list = blows([at(-0.8), at(0.8)], HEAD_ON, true);
  assert.equal(list.length, 1); assert.ok(list[0].width > 1.6);
});
test('two poles are two blows', () => assert.deepEqual(blows([at(0.7), at(-0.7)], HEAD_ON, false).map((b) => b.at.x).sort((a, b) => a - b), [-0.7, 0.7]));
test('the side that is pressed harder is hit harder', () => assert.ok(blows([at(-0.8, 1), at(0.8, 3)], HEAD_ON, true)[0].at.x > 0.2));
test('touching without pushing is no blow', () => assert.equal(blows([at(0, 0)], HEAD_ON, true).length, 0));
