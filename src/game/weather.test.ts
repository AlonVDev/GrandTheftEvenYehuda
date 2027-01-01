import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Weather } from './weather.ts';

const winter = () => new Date(2027, 0, 15), summer = () => new Date(2027, 6, 15);

test('rain makes the street wet and slippery, and it dries again', () => {
  const w = new Weather(() => 0.5, winter); w.pick('rain', 'date', 12);
  for (let i = 0; i < 1200; i++) w.update(0.05, 12); assert.ok(w.wet > 0.95 && w.puddles > 0.3, `${w.wet} ${w.puddles}`); assert.ok(w.road < 0.66);
  w.pick('clear', 'date', 12); for (let i = 0; i < 8000; i++) w.update(0.05, 12); assert.equal(w.wet, 0); assert.equal(w.road, 1);
});

test('a summer of the climate stays dry', () => {
  let n = 0; const w = new Weather(() => ((n = (n * 16807 + 11) % 2147483647) / 2147483647), summer); w.pick('climate', 'date', 0);
  for (let i = 0; i < 4000; i++) { w.update(0.1, (i * 0.1) % 24); assert.equal(w.now.rain, 0); }
});

test('the real weather is used when it is known, and only then', async () => {
  const w = new Weather(() => 0.5, winter); w.pick('real', 'date', 12); assert.equal(w.live, false);
  await w.look(async () => { throw new Error('offline'); }, 0); assert.equal(w.live, false);
  await w.look(async () => ({ current: { weather_code: 63, temperature_2m: 13.5, cloud_cover: 90 } }), 1e9); w.update(0.1, 12);
  assert.equal(w.live, true); assert.equal(w.sky, 'rain'); assert.equal(w.warm(12), 13.5);
  w.pick('real', 'summer', 12); assert.equal(w.live, false);
  await new Weather().look(async () => assert.fail('nobody asked for the real weather'), 2e9);
});

test('storms have lightning', () => { const w = new Weather(() => 0.5, winter); let claps = 0, lit = 0; w.onThunder = () => claps++; w.pick('storm', 'date', 12); for (let i = 0; i < 4000; i++) { w.update(1 / 60, 12); lit = Math.max(lit, w.flash); } assert.ok(claps >= 2 && lit > 0.5); });
