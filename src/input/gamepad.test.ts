import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deadZone, padActions, type PadLike } from './gamepad.ts';

const pad = (axes: number[], pressed: number[] = [], rt = 0): PadLike => ({
  axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) || (i === 7 && rt > 0.5), value: i === 7 ? rt : pressed.includes(i) ? 1 : 0 })),
});

test('dead zone ignores drift and reaches full deflection', () => {
  assert.deepEqual(deadZone(0.1, -0.1), [0, 0]);
  const [x] = deadZone(1, 0);
  assert.equal(x, 1);
});

test('left stick up walks forward, right stick turns, trigger runs', () => {
  const a = padActions(pad([0, -1, 1, 0], [], 0.8), [], 0.5);
  assert.equal(a.moveY, 1);
  assert.equal(a.moveX, 0);
  assert.ok(Math.abs(a.lookX - 1.3) < 1e-9); // 2.6 rad/s for 0.5 s
  assert.ok(a.run);
});

test('buttons fire once per press', () => {
  const prev: boolean[] = [];
  assert.ok(padActions(pad([0, 0, 0, 0], [0, 9]), prev, 0.016).jump);
  const held = padActions(pad([0, 0, 0, 0], [0, 9]), prev, 0.016);
  assert.ok(!held.jump && !held.menu);
  padActions(pad([0, 0, 0, 0]), prev, 0.016);
  assert.ok(padActions(pad([0, 0, 0, 0], [9]), prev, 0.016).menu);
});

test('RB hits, LB kicks and B ducks, once per press', () => {
  const prev: boolean[] = [], a = padActions(pad([0, 0, 0, 0], [5, 4, 1]), prev, 0.016); assert.ok(a.hit && a.kick && a.duck && !a.run);
  const held = padActions(pad([0, 0, 0, 0], [5, 4, 1]), prev, 0.016); assert.ok(!held.hit && !held.kick && !held.duck);
});

test('menu navigation from d-pad and stick', () => {
  const prev: boolean[] = [];
  assert.ok(padActions(pad([0, 0, 0, 0], [13]), prev, 0.016).down);
  padActions(pad([0, 0, 0, 0]), prev, 0.016);
  assert.ok(padActions(pad([0, -0.9, 0, 0]), prev, 0.016).up);
  assert.ok(!padActions(pad([0, -0.9, 0, 0]), prev, 0.016).up);
});

test('flying: the d-pad starts it once, B goes down as long as it is held', () => {
  const prev: boolean[] = [], first = padActions(pad([0, 0, 0, 0], [12, 1]), prev, 0.016), held = padActions(pad([0, 0, 0, 0], [12, 1]), prev, 0.016);
  assert.ok(first.fly && first.sink);
  assert.ok(!held.fly && held.sink);
});
