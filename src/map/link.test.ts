import assert from 'node:assert/strict';
import test from 'node:test';
import { gameLink, mapLink, readTile, tileAt, tileMiddle, tileRing } from './link.ts';

test('a tile is found again from its middle, and both links carry it', () => {
  const t = tileAt(810, 274), hash = `#tile=${t[0]}/${t[1]}`;
  assert.deepEqual(tileAt(...tileMiddle(t)), t);
  assert.equal(gameLink('/g/', t), `/g/${hash}`);
  assert.equal(mapLink('/g/', t), `/g/map/${hash}`);
  assert.deepEqual(readTile(hash), t);
});

test('the corners lie round the place, about 32 m apart', () => {
  const [a, b, c, d] = tileRing(tileAt(810, 274));
  assert.ok(a[0] <= 810 && b[0] >= 810 && a[1] >= 274 && d[1] <= 274);
  for (const [p, q] of [[a, b], [b, c], [c, d], [d, a]]) assert.ok(Math.abs(Math.hypot(p[0] - q[0], p[1] - q[1]) - 32.3) < 0.5);
});

test('other addresses are not tiles', () => {
  for (const s of ['', '#tile=', '#tile=1', '#tile=1/2/3', '#tile=-1/2', '#tile=9999999/1', '#tile=1.5/2', '#x=1/2']) assert.equal(readTile(s), null, s);
});
