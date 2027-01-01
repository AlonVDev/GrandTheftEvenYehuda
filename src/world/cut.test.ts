import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Box, carve } from './cut.ts';

const B: Box = { x: 1, z: 2, ux: 0.6, uz: 0.8, vx: -0.8, vz: 0.6, u0: -1, u1: 1, v0: -0.2, v1: 3, y0: 0, y1: 2 };
const area = (p: ArrayLike<number>, i: ArrayLike<number>) => { let s = 0; for (let t = 0; t < i.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((j) => p[i[t + k] * 3 + j])), e = b.map((v, j) => v - a[j]), f = c.map((v, j) => v - a[j]); s += Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2; } return s; };
/** A wall through the front of the box: u from -5 to 5, v = 0, y from -1 to 4. */
const at = (u: number, v: number, y: number) => [B.x + B.ux * u + B.vx * v, y, B.z + B.uz * u + B.vz * v];
const wall = new Float32Array([...at(-5, 0, -1), ...at(5, 0, -1), ...at(5, 0, 4), ...at(-5, 0, 4)]), two = new Uint32Array([0, 1, 2, 0, 2, 3]);

test('a hole as big as the box is cut out of a wall', () => { const r = carve(wall, two, [B])!; assert.ok(Math.abs(area(r.pos, r.idx) - (50 - 4)) < 1e-3, `${area(r.pos, r.idx)}`); });
test('two boxes that overlap are cut once', () => { const r = carve(wall, two, [B, { ...B, u1: 2 }])!; assert.ok(Math.abs(area(r.pos, r.idx) - (50 - 6)) < 1e-3); });
test('what lies beside the box stays as it was', () => { assert.equal(carve(wall, two, [{ ...B, v0: 0.1 }]), null); assert.equal(carve(wall, two, [{ ...B, y0: 5, y1: 6 }]), null); });
