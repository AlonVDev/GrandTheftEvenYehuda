import assert from 'node:assert/strict';
import test from 'node:test';
import { type Tier, Governor, forComputer } from './quality.ts';

const run = (tier: Tier, time: (ratio: number) => number, seconds: number, screen = 2) => {
  const out = { ratio: screen, lower: null as Tier | null }, g = new Governor({ tier, maxPixelRatio: 2, minPixelRatio: 0.75 }, (r) => { out.ratio = r; }, screen, (t) => { out.lower = t; });
  for (let t = 0; t < seconds * 1000;) { const ms = time(out.ratio); g.frame(ms); t += ms; }
  return out;
};

test('a weak laptop does not get what a big graphics card gets', () => {
  assert.equal(forComputer(1, 2.1e6), 'desktop'); assert.equal(forComputer(3, 2.1e6), 'strong'); assert.equal(forComputer(12, 1.3e6), 'strong'); assert.equal(forComputer(30, 1.3e6), 'phone');
  // The same card with four times the pixels.
  assert.equal(forComputer(2, 8.3e6), 'strong');
});

test('a slow picture loses sharpness until it is fast, and a fast one keeps it', () => {
  assert.equal(run('desktop', () => 16, 60).ratio, 2);
  const r = run('desktop', (k) => 4 + 9 * k * k, 60); assert.ok(r.ratio < 2 && 4 + 9 * r.ratio ** 2 < 21, String(r.ratio)); assert.equal(r.lower, null);
});

test('three pictures a second are seen as slow too, and the next start is lighter', () => {
  assert.equal(run('desktop', (k) => 200 + 60 * k * k, 60).lower, 'strong');
  assert.equal(run('desktop', () => 300, 60, 1).lower, 'strong');
});

test('a device that holds itself at 30 pictures a second keeps its version', () => { assert.equal(run('desktop', () => 33.4, 60).lower, null); });
