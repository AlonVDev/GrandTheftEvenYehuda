import assert from 'node:assert/strict';
import { test } from 'node:test';
import { luminance, skyLight } from './atmosphere.ts';

const at = (up: number, round: number, height: number) => skyLight(up, round, Math.sin((height * Math.PI) / 180));

test('by day the sky is blue above and paler and brighter at the horizon', () => {
  const top = at(1, 0, 50), low = at(0.03, 0, 50);
  assert.ok(top[2] > top[1] && top[1] > top[0] && top[2] > 2.2 * top[0], String(top));
  assert.ok(luminance(low) > 1.5 * luminance(top) && low[2] / low[0] < 0.7 * (top[2] / top[0]), String(low));
});

test('a setting sun turns its side of the sky red, not the top', () => {
  const near = at(0.03, 1, 1), top = at(1, 0, 1);
  assert.ok(near[0] > 1.5 * near[2], String(near)); assert.ok(top[2] > top[0], String(top));
  assert.ok(luminance(near) > 3 * luminance(at(0.03, -1, 1)));
});

test('it gets dark after sunset because the earth stands in the way', () => {
  let before = Infinity;
  for (const h of [30, 10, 2, -2, -6, -10]) { const l = luminance(at(0.4, 0.3, h)); assert.ok(l < before, `${h}: ${l}`); before = l; }
  assert.ok(before < luminance(at(0.4, 0.3, 30)) / 1000);
});
