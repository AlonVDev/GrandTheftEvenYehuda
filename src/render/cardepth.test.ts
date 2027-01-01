import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plate } from './cardepth.ts';

const box = (p: number[], k: number) => { let a = Infinity, b = -Infinity; for (let i = k; i < p.length; i += 3) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); } return b - a; };

test('a number plate is pressed metal in its holder, not a flat picture', () => {
  const s = plate(0.26, 0.055), deep = Math.min(box(s.pos, 0), box(s.pos, 1), box(s.pos, 2));
  assert.ok(deep > 0.004 && deep < 0.04, `${deep} m deep`);
  assert.ok(Math.max(box(s.pos, 0), box(s.pos, 1), box(s.pos, 2)) < 0.6);
  assert.equal(s.pos.length, s.nrm.length); assert.equal(s.pos.length % 9, 0);
  assert.ok(!s.pos.some(Number.isNaN) && !s.nrm.some(Number.isNaN));
});
