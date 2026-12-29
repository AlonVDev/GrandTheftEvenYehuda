import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Gap, type Soup, bow, buckle, crumble, fold, left, lump, split } from './crumple.ts';

/** An upright sheet from 0 to `long` along x, `high` metres tall, facing +z. */
function sheet(long: number, high: number): Soup {
  const s: Soup = { pos: [0, 0, 0, long, 0, 0, long, high, 0, 0, 0, 0, long, high, 0, 0, high, 0], nrm: [], col: [], uv: [], tones: 4 };
  for (let i = 0; i < 6; i++) { s.nrm.push(0, 0, 1); s.col.push(0.8, 0.8, 0.8, 0.5); }
  return s;
}
const area = (s: Soup) => { let a = 0; for (let t = 0; t < s.pos.length; t += 9) { const p = s.pos.slice(t, t + 9), u = [p[3] - p[0], p[4] - p[1], p[5] - p[2]], v = [p[6] - p[0], p[7] - p[1], p[8] - p[2]]; a += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; } return a; };
const tops = (s: Soup, from: number, to: number) => { let y = 0; for (let i = 0; i < s.pos.length; i += 3) if (s.pos[i] >= from && s.pos[i] <= to) y = Math.max(y, s.pos[i + 1]); return y; };
const GAP: Gap = { ax: 0, az: 0, bx: 4, bz: 0, ya: 0, yb: 0, at: 1, half: 0.8, high: 1.2, push: 0.2, dx: 0, dz: 1, seed: 3 };

test('cutting into small triangles keeps the surface', () => {
  const s = split(sheet(4, 1.2), 0.25);
  assert.ok(Math.abs(area(s) - 4.8) < 1e-6 && s.pos.length > 9 * 200); assert.equal(s.col.length / 4, s.pos.length / 3);
});
test('a wall breaks where it was hit and stands beside it', () => {
  const s = crumble(split(sheet(4, 1.2), 0.2), GAP, false);
  assert.ok(tops(s, 0.9, 1.1) < 0.5); assert.ok(tops(s, 3, 4) > 1.15); assert.equal(left(GAP, 3), Infinity);
});
test('a knock that breaks nothing pushes the wall out there', () => {
  const s = crumble(split(sheet(4, 1.2), 0.2), { ...GAP, half: 0 }, false), out = (x: number) => { let m = 0; for (let i = 0; i < s.pos.length; i += 3) if (Math.abs(s.pos[i] - x) < 0.15) m = Math.max(m, s.pos[i + 2]); return m; };
  assert.ok(out(1) > 0.12 && out(3.8) < 0.02 && tops(s, 0, 4) > 1.1);
});
test('a fence panel folds most where it was hit', () => {
  const s = split(sheet(4, 2.2), 0.2), b = buckle(s, { ...GAP, half: 0 }, 1.2, 0.8);
  assert.ok(tops(b, 0.9, 1.1) < 1.95 && tops(b, 3.6, 4) > 2.15);
});
test('a pole keeps its foot and its length', () => {
  const s = split(sheet(0.1, 5), 0.2), out: number[] = []; bow(s, { x: 0, y: 0.5, z: 0, dx: 0, dz: 1 }, { foot: 0, lean: 0.4, kink: 0.9, crush: 0, round: 1 }, 1, out);
  let far = 0, foot = 1; for (let i = 0; i < out.length; i += 3) { far = Math.max(far, Math.hypot(out[i + 1], out[i + 2])); if (s.pos[i + 1] === 0) foot = Math.max(Math.abs(out[i + 1]), Math.abs(out[i + 2])); }
  assert.equal(foot, 0); assert.ok(far > 4.6 && far <= 5.01);
  const [up, off] = fold(2, Math.PI / 2, 0.001); assert.ok(Math.abs(up) < 0.01 && Math.abs(off - 2) < 0.01);
});
test('lumps are closed and face outwards', () => {
  const s = lump(0.2, 5, [1, 1, 1, 1]);
  for (let t = 0; t < s.pos.length; t += 9) { const m = [0, 1, 2].map((k) => (s.pos[t + k] + s.pos[t + 3 + k] + s.pos[t + 6 + k]) / 3); assert.ok(m[0] * s.nrm[t] + m[1] * s.nrm[t + 1] + m[2] * s.nrm[t + 2] > 0); }
});
