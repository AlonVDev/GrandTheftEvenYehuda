import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAY, MONTHS, SEASONS, chances, crownAt, dayOf, growthAt, pickSky, seasonOf, skyOfCode, warmth } from './climate.ts';

test('the seasons follow the date', () => {
  for (const s of SEASONS) assert.equal(seasonOf(DAY[s]), s);
  assert.equal(seasonOf(dayOf(new Date(2027, 0, 1))), 'winter'); assert.equal(seasonOf(dayOf(new Date(2027, 7, 1))), 'summer');
});

test('grass is green after the rains and straw in summer, and nothing jumps from one day to the next', () => {
  assert.ok(growthAt(DAY.winter).grass > 0.85); assert.ok(growthAt(DAY.summer).grass < 0.05); assert.ok(growthAt(DAY.spring).flowers > 0.9);
  for (let d = 0; d < 365; d++) { const a = growthAt(d), b = growthAt((d + 1) % 365); for (const k of ['grass', 'flowers', 'dust'] as const) { assert.ok(a[k] >= 0 && a[k] <= 1); assert.ok(Math.abs(a[k] - b[k]) < 0.06, `${k} on day ${d}`); } }
});

test('only trees that lose their leaves in reality lose them', () => {
  for (const kind of ['ficus', 'olive', 'citrus', 'pine', 'eucalyptus']) for (let d = 0; d < 365; d += 7) assert.equal(crownAt(kind, d).leaves, 1);
  for (const kind of ['plum', 'autumn', 'bare']) { assert.ok(crownAt(kind, DAY.winter).leaves < 0.1, kind); assert.ok(crownAt(kind, DAY.summer).leaves > 0.95, kind); }
  assert.ok(crownAt('jacaranda', 145).blossom > 0.8);
});

test('it rains in winter and not in summer', () => {
  for (let d = 0; d < 365; d += 5) for (const h of [3, 7, 14]) { const c = chances(d, h); assert.ok(Math.abs(c.reduce((n, o) => n + o.share, 0) - 1) < 1e-9); assert.ok(c.every((o) => o.share >= 0)); }
  let wet = 0; for (let i = 0; i < 1000; i++) { if (['rain', 'storm'].includes(pickSky(DAY.winter, 14, i / 1000))) wet++; assert.ok(!['rain', 'storm'].includes(pickSky(DAY.summer, 14, i / 1000))); }
  assert.ok(wet > 150 && wet < 300, `${wet}`); assert.equal(MONTHS.length, 12);
});

test('temperatures stay within those of the coast', () => {
  for (let d = 0; d < 365; d += 3) for (let h = 0; h < 24; h++) { const t = warmth(d, h, 'clear'); assert.ok(t > 7 && t < 32, `${t}`); }
  assert.ok(warmth(205, 14, 'clear') > warmth(205, 5, 'clear') + 7);
});

test('codes of a weather service become our weather', () => { assert.equal(skyOfCode(95, 100).sky, 'storm'); assert.equal(skyOfCode(61, 90).sky, 'rain'); assert.equal(skyOfCode(0, 5).sky, 'clear'); assert.equal(skyOfCode(3, 95).sky, 'cloudy'); assert.equal(skyOfCode(45, 50).sky, 'haze'); });
