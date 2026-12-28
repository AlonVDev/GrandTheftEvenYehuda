import assert from 'node:assert/strict';
import { test } from 'node:test';
import { heightOfSun, homesAt, lampsAt, newTone, sunAt, toneAt } from './daylight.ts';

const at = (hour: number) => { const v = { x: 0, y: 0, z: 0, set(x: number, y: number, z: number) { v.x = x; v.y = y; v.z = z; } }; sunAt(hour, v); return v; };

test('the sun rises in the east, stands in the south at noon and sets in the west', () => {
  assert.ok(at(6.5).x > 0.9 && at(17.5).x < -0.9 && at(12).z > 0.4 && Math.abs(at(12).x) < 1e-9 && at(0).y < -0.8);
  assert.ok(Math.abs(Math.hypot(at(9).x, at(9).y, at(9).z) - 1) < 1e-9 && Math.abs(heightOfSun(12) - (90 - 32.27)) < 1e-6);
});

test('it gets darker without jumps from noon to night', () => {
  const t = newTone();
  let before = Infinity;
  for (let h = 12; h <= 24; h += 0.05) {
    const now = toneAt(heightOfSun(h), t).fillTop[1] * t.skyPower;
    assert.ok(now <= before + 1e-6 && (before === Infinity || before - now < 0.06), `${h}: ${before} ${now}`);
    before = now;
  }
});

test('lamps and homes are lit only when it is dark', () => {
  assert.equal(lampsAt(heightOfSun(12)), 0); assert.equal(homesAt(12), 0); assert.equal(homesAt(9), 0);
  assert.equal(lampsAt(heightOfSun(20)), 1); assert.ok(homesAt(20) > 0.4 && homesAt(3) < 0.15);
});
