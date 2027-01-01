import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PARTS } from './carparts.ts';
import { findSeams as work, type Panel } from './seams.ts';

const findSeams = (...a: Parameters<typeof work>) => { const g = work(...a); for (;;) { const r = g.next(); if (r.done) return r.value; } };

/** The left side of a car, 4 m long and 1 m high, in two halves of which the front one is a door; the door begins at z = `z`. */
const side = (z: number): Panel[] => {
  const sheet = (a: number, b: number) => ({ points: [0.8, 0, a, 0.8, 0, b, 0.8, 1, b, 0.8, 1, a], index: [0, 1, 2, 0, 2, 3] });
  return [{ ...sheet(-2, z), part: new Uint8Array(2) }, { ...sheet(z, 2), part: new Uint8Array(2).fill(PARTS.indexOf('FL') + 1) }];
};

test('the line between two panels is found within half a cell of the look, wherever it lies', () => {
  for (const z of [0.1, 0.1037, 0.1081]) {
    const s = findSeams(side(z), [-0.8, 0, -2, 0.8, 1, 2], 0.012), [ox, oy, z0] = s.at[0], row = (oy + 40) * s.width;
    /** Metres from the line, by the picture, in the cell `i`. */
    const from = (i: number) => ((s.data[(row + ox + i) * 4] / 255) * 2 - 1) * s.spread, i = Array.from({ length: 300 }, (_, k) => k + 10).find((k) => from(k) < 0 && from(k + 1) >= 0)!, a = from(i), b = from(i + 1), found = z0 + (i + 0.5 + -a / (b - a)) * s.cell;
    assert.ok(Math.abs(found - z) < 0.0031, `${found} instead of ${z}`);
    assert.ok(Math.abs(b - a - s.cell) < s.cell * 0.2, `one cell is ${b - a} m wide`);
  }
});

test('no line runs along the outline of the car', () => {
  const s = findSeams(side(0.1), [-0.8, 0, -2, 0.8, 1, 2], 0.012), [ox, oy] = s.at[0];
  for (let y = 4; y < 86; y++) { const v = s.data[((oy + y) * s.width + ox + 300) * 4]; assert.ok(v > 200, `row ${y}: ${v}`); }
});

test('a handle on a door is no panel of its own', () => {
  const plain = findSeams(side(-1), [-0.8, 0, -2, 0.8, 1, 2], 0.012), handle: Panel = { points: [0.82, 0.6, 0, 0.82, 0.6, 0.2, 0.82, 0.64, 0.2, 0.82, 0.64, 0], index: [0, 1, 2, 0, 2, 3], part: new Uint8Array(2) };
  assert.deepEqual(findSeams([...side(-1), handle], [-0.8, 0, -2, 0.8, 1, 2], 0.012).data, plain.data);
});
