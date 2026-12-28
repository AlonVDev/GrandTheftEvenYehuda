import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PlayArea } from '../world/playarea.ts';
import { Border } from './border.ts';

const ring = JSON.parse(readFileSync(new URL('../../data/in/gey/playarea.json', import.meta.url), 'utf8')).ring as [number, number][];
const area = new PlayArea(ring), border = new Border(ring, (x, y) => area.signed(x, y).d);

test('near the border the stored distance is right to two metres, on both sides', () => {
  for (let i = 0; i < ring.length; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length], l = Math.hypot(bx - ax, by - ay), nx = (by - ay) / l, ny = (ax - bx) / l;
    if (!l) continue; // the ring ends where it begins
    for (const off of [-30, -8, 8, 30]) {
      const x = (ax + bx) / 2 + nx * off, y = (ay + by) / 2 + ny * off, d = area.signed(x, y).d;
      assert.ok(Math.abs(border.outside(x, -y) - d) < 2, `${border.outside(x, -y)} for ${d}`);
    }
  }
});

test('far away it is as far as it goes', () => {
  assert.ok(border.outside(9000, 9000) > 60);
  assert.ok(border.outside(-9000, 0) > 60);
  assert.ok(border.outside(810, -277) < -60);
});
