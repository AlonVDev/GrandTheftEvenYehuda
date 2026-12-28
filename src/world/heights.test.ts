import assert from 'node:assert/strict';
import test from 'node:test';
import type { FarMesh } from './build/far.ts';
import { Heights } from './heights.ts';

/** A slope that rises one metre in ten toward the east, with a side that hangs down. */
const slope = (): FarMesh => {
  const pos: number[] = [];
  for (let x = 0; x <= 64; x += 16) for (let y = 0; y <= 64; y += 16) pos.push(x, 10 + x / 10, -y, x, 8 + x / 10, -y);
  return { pos: new Float32Array(pos), nrm: new Int8Array(0), col: new Uint8Array(0), idx: new Uint32Array(0), ranges: new Int32Array(0) };
};
const land = new Heights([slope()], { x0: 0, y0: 0, x1: 64, y1: 64 }, 16);

test('the land between its points is straight, and its hanging sides do not count', () => {
  assert.ok(Math.abs(land.at(24, -40) - 12.4) < 1e-3);
  assert.ok(Math.abs(land.at(8, -8) - 10.8) < 1e-3);
});

test('a ray from above ends on the land', () => {
  const l = Math.hypot(1, 2), t = land.hit(10, 60, -30, 1 / l, -2 / l, 0)!;
  const x = 10 + t / l, y = 60 - (2 * t) / l;
  assert.ok(Math.abs(y - land.at(x, -30)) < 0.1);
  assert.equal(land.hit(10, 60, -30, 0, 1, 0), null);
});
