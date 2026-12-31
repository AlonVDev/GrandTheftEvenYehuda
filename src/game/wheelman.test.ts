import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Drives, measureRim, rimAt, WHEEL, Wheelman } from './wheelman.ts';

const D: Drives = { steer: 0, gas: 0, brake: false, hand: false, back: false, ahead: 0, aside: 0 };
const run = (w: Wheelman, s: number, d: Partial<Drives>, see: () => void = () => {}) => { for (let i = 0; i < s * 60; i++) { w.step(1 / 60, { ...D, ...d }); see(); } };

test('in a gentle bend both hands keep their hold and go round with the wheel', () => {
  const w = new Wheelman(), a = w.at(0).place, b = w.at(1).place;
  run(w, 1, { steer: 0.2 }, () => assert.ok(w.hands[0].k === 1 && w.hands[1].k === 1));
  assert.ok(Math.abs(w.angle - 0.8) < 0.01); assert.ok(Math.abs(a - w.at(0).place - w.angle) < 1e-9 && Math.abs(b - w.at(1).place - w.angle) < 1e-9);
});

test('at full lock hands take a new hold one after the other, and one always holds', () => {
  const w = new Wheelman(); let swaps = 0, jump = 0, was = [w.at(0).place, w.at(1).place], free = false;
  const see = () => { const f = w.hands.some((h) => h.k < 1); if (f && !free) swaps++; free = f; assert.ok(w.hands.some((h) => h.k === 1)); const now = [w.at(0).place, w.at(1).place]; jump = Math.max(jump, ...now.map((v, i) => Math.abs(v - was[i]))); was = now; };
  run(w, 2, { steer: 0.65 }, see); assert.ok(swaps >= 1, String(swaps)); run(w, 2, { steer: -0.65 }, see); run(w, 2, {}, see);
  assert.ok(jump < 0.35, String(jump)); assert.ok(Math.abs(w.angle) < 0.01);
  for (const i of [0, 1] as const) assert.ok(Math.abs(w.at(i).place - (i ? Math.PI - WHEEL.rest : WHEEL.rest)) <= WHEEL.off, `${i} ${w.at(i).place}`);
});

test('the wheel turns no faster than hands can', () => {
  const w = new Wheelman(); let was = 0, most = 0; run(w, 1, { steer: 0.65 }, () => { most = Math.max(most, Math.abs(w.angle - was) * 60); was = w.angle; });
  assert.ok(most <= WHEEL.fast + 1e-6 && Math.abs(w.angle - 2.6) < 0.01);
});

test('the right hand goes to the lever to reverse and for the handbrake, and comes back; feet press one pedal', () => {
  const w = new Wheelman(); let most = 0 as number;
  run(w, 1.5, { back: true, gas: -1 }, () => { most = Math.max(most, w.lever); }); assert.equal(most, 1); assert.ok(w.lever < 0.01 && w.gas > 0.9 && w.brake < 0.1);
  run(w, 1, { back: true, hand: true, brake: true }); assert.ok(w.lever > 0.99 && w.pull > 0.9 && w.brake > 0.9 && w.gas < 0.1);
});

test('the rim is measured: a flat bottom is nearer, a ring that is missing is taken as round', () => {
  const p: number[] = []; for (let i = 0; i < 720; i++) { const a = (i / 720) * 2 * Math.PI, r = Math.sin(a) < -0.85 ? 0.17 : 0.2; p.push(0.4 + Math.cos(a) * r, 1 + Math.sin(a) * r, 0.3); }
  const r = measureRim(p, [0.4, 1, 0.3], [0, 0, -1]);
  assert.ok(Math.abs(rimAt(r, 0)[0] - 0.2) < 1e-6 && Math.abs(rimAt(r, -Math.PI / 2)[0] - 0.17) < 1e-6); assert.ok(r.up.y > 0.99 && r.left.x > 0.99);
  assert.equal(rimAt(measureRim([], [0, 1, 0], [0, 0.4, -0.9]), 1)[0], 0.185);
});
