import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eased, ramp, TOUCH, tilt } from './feel.ts';

test('the middle of the stick does nothing and its edge everything', () => {
  assert.equal(eased(0.05, TOUCH.steer), 0); assert.equal(eased(1, TOUCH.steer), 1); assert.equal(eased(-3, TOUCH.steer), -1);
  assert.ok(eased(0.5, TOUCH.steer) < 0.5, 'small moves steer gently');
});
test('wheel and pedals arrive without going too far', () => {
  let v = 0; for (let i = 0; i < 60; i++) v = ramp(v, 1, 1 / 60, TOUCH.wheel); assert.equal(v, 1);
  assert.ok(ramp(0, 1, 1 / 60, TOUCH.wheel) < 0.2);
});
test('walking is never faster than 1 and keeps its direction', () => {
  const out: [number, number] = [0, 0]; tilt([3, 4], out); assert.ok(Math.abs(Math.hypot(...out) - 1) < 1e-9); assert.ok(Math.abs(out[0] / out[1] - 0.75) < 1e-9);
  tilt([0.02, 0.03], out); assert.deepEqual(out, [0, 0]);
});
