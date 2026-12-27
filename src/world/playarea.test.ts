import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { EDGE, PlayArea } from './playarea.ts';
import type { XY } from './geom.ts';

const border: { ring: XY[] } = JSON.parse(readFileSync(new URL('../../data/in/gey/playarea.json', import.meta.url), 'utf8'));
const real = new PlayArea(border.ring);
// 100 m square with a notch cut into its east side (concave corner at 100,40 / 60,40 / 60,60 / 100,60).
const notched = new PlayArea([[0, 0], [100, 0], [100, 40], [60, 40], [60, 60], [100, 60], [100, 100], [0, 100]] as XY[]);

test('point in polygon: inside, outside, the notch', () => {
  assert.ok(notched.contains(50, 50));
  assert.ok(notched.contains(10, 90));
  assert.ok(!notched.contains(80, 50), 'inside the notch is outside');
  assert.ok(!notched.contains(-5, 50));
  assert.ok(!notched.contains(150, 150));
});

test('signed distance and outward normal', () => {
  const a = notched.signed(-10, 50);
  assert.equal(a.d, 10); assert.ok(Math.abs(a.nx + 1) < 1e-9 && Math.abs(a.ny) < 1e-9);
  const b = notched.signed(10, 50);
  assert.equal(b.d, -10); assert.ok(Math.abs(b.nx + 1) < 1e-9, 'normal still points out of the area');
  const c = notched.signed(0, 50); // on the outline
  assert.equal(Math.abs(c.d), 0); assert.ok(Math.abs(c.nx + 1) < 1e-9);
});

test('border: moves inside stay as they are', () => {
  assert.deepEqual(notched.stop(50, 20, 1, 0.5), [1, 0.5]);
});

test('border: nobody gets past it, in any direction, into corners and the notch', () => {
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2, v: XY = [Math.cos(a) * 0.6, Math.sin(a) * 0.6];
    let x = 30, y = 50;
    for (let i = 0; i < 600; i++) { const [dx, dy] = notched.stop(x, y, v[0], v[1]); x += dx; y += dy; assert.ok(notched.contains(x, y), `direction ${k}: ${x}, ${y}`); }
  }
});

test('border: walking at it at an angle slides along', () => {
  const [dx, dy] = notched.stop(EDGE, 50, -1, 0.5);
  assert.ok(Math.abs(dx) < 1e-5 && Math.abs(dy - 0.5) < 1e-5, `got ${dx}, ${dy}`);
});

test('snapInside: inside unchanged, outside and the notch land inside', () => {
  assert.deepEqual(notched.snapInside(30, 30), [30, 30]);
  for (const [x, y] of [[-50, 50], [80, 50], [300, -40], [100, 50]]) {
    const [sx, sy] = notched.snapInside(x, y);
    assert.ok(notched.contains(sx, sy), `${x},${y} -> ${sx},${sy}`);
  }
});

test('real play area: the start point by the Karaso centre is inside', () => {
  assert.ok(real.contains(819, 270));
});

test('real play area: points in dropped areas snap inside', () => {
  for (const [x, y] of [[-1500, -1000], [-1296, -278], [3000, 3000], [850, -3000]]) {
    const [sx, sy] = real.snapInside(x, y);
    assert.ok(real.contains(sx, sy), `${x},${y}`);
  }
});
