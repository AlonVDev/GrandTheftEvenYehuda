import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SPECS } from './carspecs.ts';
import { type Motion, drive } from './drive.ts';
// What White City's own code gives on a flat plate, for the same hatchback.
import REF from './whitecity.json' with { type: 'json' };

const DT = 1 / 60, BASE = 2.736, near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 0.02 + Math.abs(b) * 0.002, `${what}: ${a}, White City ${b}`);
const run = (v: number) => {
  const m: Motion = { ahead: v, aside: 0, yaw: 0, steer: 0 }, s = { m, h: 0, step(n: number, gas: number, turn: number, hand = false) {
    for (let i = 0; i < n; i++) {
      drive(m, SPECS.leon, BASE, gas, turn, hand, true, true, DT);
      // The car turns under its own speed: what was forward is partly sideways now.
      const a = m.yaw * DT, f = m.ahead, l = m.aside; s.h += a;
      m.ahead = f * Math.cos(a) + l * Math.sin(a); m.aside = l * Math.cos(a) - f * Math.sin(a);
    }
    return s;
  } };
  return s;
};

test('gas, coasting and reverse are White City\'s', () => {
  const s = run(0);
  REF.speed.forEach((v, i) => near(s.step(60, 1, 0).m.ahead, v, `second ${i + 1}`));
  near(run(20).step(60, 0, 0).m.ahead, REF.coast, 'coasting');
  near(run(0).step(180, -1, 0).m.ahead, REF.reverse, 'reverse');
});

test('bends are White City\'s at every speed', () => {
  for (const t of REF.turns) { const s = run(t.v); for (const h of t.h) { s.step(10, 0.5, 1); near((-s.h * 180) / Math.PI, -h, `at ${t.v}`); } near(Math.hypot(s.m.ahead, s.m.aside), t.end, 'speed after the bend'); }
});

test('the handbrake slide is White City\'s', () => {
  const s = run(16);
  for (const [h, v, slip] of REF.slide) { s.step(10, 0, 1, true); near((-s.h * 180) / Math.PI, -h, 'heading'); near(s.m.ahead, v, 'speed'); near(Math.abs(s.m.aside), slip, 'slip'); }
});
