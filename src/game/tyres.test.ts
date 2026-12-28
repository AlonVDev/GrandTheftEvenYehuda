import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gripCurve, steerLimit, tyreForce } from './tyres.ts';

const RUBBER = { grip: 1, bestSlip: 0.11, slide: 0.75 }, DT = 1 / 60;
const at = (c: object) => tyreForce({ load: 3000, along: 15, aside: 0, drive: 0, brake: 0, locked: false, ...c }, RUBBER, 300, DT, [0, 0]);

test('grip is best at the best slip and fades beyond it', () => {
  assert.ok(Math.abs(gripCurve(1) - 1) < 1e-9);
  assert.ok(gripCurve(0.4) < 0.9 && gripCurve(4) < 0.95 && gripCurve(4) > 0.8);
  assert.equal(gripCurve(-1), -gripCurve(1));
});

test('a tyre never gives more than its grip, whatever is asked of it', () => {
  for (const aside of [-8, -1, 0, 2, 12]) for (const drive of [-9000, 0, 9000]) for (const locked of [true, false]) {
    const [a, l] = at({ aside, drive, locked });
    assert.ok(Math.hypot(a, l) <= 3000 + 1e-6, `${aside} ${drive} ${locked}: ${a} ${l}`);
  }
});

test('side force works against the slide, and braking leaves some for steering', () => {
  assert.ok(at({ aside: 2 })[1] < 0 && at({ aside: -2 })[1] > 0);
  const [a, l] = at({ aside: 2, brake: 9000 });
  assert.ok(a < -2500 && l < -900);
});

test('a standing car is not pushed about by its own brakes', () => {
  assert.deepEqual(at({ along: 0, brake: 9000 }).map((v) => v + 0), [0, 0]);
  const [a] = at({ along: 0.01, locked: true });
  assert.ok(Math.abs((a / 300) * DT) <= 0.01 + 1e-9);
});

test('the wheels turn fully when parking and little at speed', () => {
  assert.equal(steerLimit(2, 2.7, 0.6, 1, 0.11), 0.6);
  const fast = steerLimit(28, 2.7, 0.6, 1, 0.11);
  assert.ok(fast > 0.1 && fast < 0.2);
});
