import assert from 'node:assert/strict';
import test from 'node:test';
import { ranking, unpack } from './data.ts';
import { lonLatToTile, tileCorner, toLonLat, toMetres } from './geo.ts';

// Corners of the play area as Grand Even Yehuda's map build placed them (full transverse Mercator).
const KNOWN = [[34.883755, 32.292696, 353.7, 2738.6], [34.873151, 32.253075, -645.4, -1655.0], [34.899638, 32.281706, 1850, 1520], [34.894698, 32.253075, 1385, -1655], [34.884681, 32.293541, 440.9, 2832.3]];

test('map metres agree with the old map build within 10 cm', () => {
  for (const [lon, lat, x, y] of KNOWN) {
    const m = toMetres(lon, lat);
    assert.ok(Math.hypot(m[0] - x, m[1] - y) < 0.1, `${lon}, ${lat}: ${m} instead of ${x}, ${y}`);
  }
});

test('there and back again', () => {
  const [lon, lat] = toLonLat(...toMetres(34.8991, 32.2912));
  assert.ok(Math.abs(lon - 34.8991) < 1e-6 && Math.abs(lat - 32.2912) < 1e-6);
  const [tx, ty] = lonLatToTile(...toLonLat(...tileCorner(625905, 424887, 20)), 20);
  assert.ok(Math.abs(tx - 625905) < 0.01 && Math.abs(ty - 424887) < 0.01);
});

test('steps in decimetres become metres', () => {
  assert.deepEqual(unpack([10, -20, 5, 5]), [1, -2, 1.5, -1.5]);
});

test('photos are corrected by group, then by score; finished and missing ones have no place', () => {
  const photos = { zoom: 20, x0: 10, y0: 5, newest: null, rows: ['1101', '1111'] };
  const r = ranking({ groups: ['rank_landmarks', 'rank_known'], marks: ['105', '010', '0zz', '...', '0a0', '1a0', '001', '002'].join(''), done: ['10/6'] }, photos);
  assert.deepEqual([...r.place], [4, 0, -1, -1, -1, 3, 2, 1]);
  assert.deepEqual([r.left, r.finished], [[3, 2], 1]);
});
