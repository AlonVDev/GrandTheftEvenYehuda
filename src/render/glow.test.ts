import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Flares, TONE, lampOn, paneOn } from './glow.ts';

const lamps = Array.from({ length: 400 }, (_, i) => [i * 31.7, i * 17.3] as const);

test('street lamps start one after the other in the dusk, and nearly all burn quietly at night', () => {
  const lit = (dark: number) => lamps.filter(([x, z]) => lampOn(x, z, dark, 3) > 0).length;
  assert.equal(lit(0), 0); assert.ok(lit(0.15) < lit(0.4) && lit(0.4) < 400); assert.equal(lit(1), 400);
  const restless = lamps.filter(([x, z]) => Array.from({ length: 300 }, (_, t) => lampOn(x, z, 1, t / 20)).some((v) => v < 1)).length;
  assert.ok(restless > 0 && restless < 20, `${restless}`);
});

test('a window shines on the garden only while the home is lit', () => { assert.equal(paneOn(0.3, 0.5), 0); assert.ok(paneOn(0.8, 0.5) > 0.3); assert.equal(paneOn(0.99, 0), 0); });

test('a fire is one light that moves, and goes out', () => {
  const f = new Flares(); for (let i = 0; i < 20; i++) f.add({ x: i * 0.02, y: 1, z: 0 }, TONE.fire, 0.3 + (i % 3) * 0.1, 0.2);
  assert.equal(f.list.length, 1); f.update(0.1); assert.equal(f.list.length, 1); f.update(0.15); assert.equal(f.list.length, 0);
});
