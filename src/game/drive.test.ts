import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type CarKind, SPECS } from './carspecs.ts';
import { type Motion, ROAD, drive, topSpeed } from './drive.ts';

const DT = 1 / 60, BASE = 2.65;
/** A car on a flat plate; `way` is how far it went. */
const run = (kind: CarKind, v: number, road = ROAD.dry) => {
  const m: Motion = { ahead: v, aside: 0, yaw: 0, steer: 0 }, s = { m, h: 0, way: 0, slip: 0, side: 0, step(n: number, gas: number, turn: number, hand = false) {
    for (let i = 0; i < n; i++) {
      drive(m, SPECS[kind], BASE, gas, turn, hand, true, true, DT, road);
      // The car turns under its own speed: what was forward is partly sideways now.
      const a = m.yaw * DT, f = m.ahead, l = m.aside; s.h += a; s.way += f * DT;
      m.ahead = f * Math.cos(a) + l * Math.sin(a); m.aside = l * Math.cos(a) - f * Math.sin(a); s.slip = Math.max(s.slip, Math.abs(m.aside)); s.side = Math.max(s.side, Math.abs(m.yaw * m.ahead));
    }
    return s;
  } };
  return s;
};
const within = (v: number, from: number, to: number, what: string) => assert.ok(v >= from && v <= to, `${what}: ${v.toFixed(2)}, should be ${from} to ${to}`);
const stop = (kind: CarKind, kmh: number, road = ROAD.dry) => { const s = run(kind, kmh / 3.6, road); for (let i = 0; i < 900 && s.m.ahead > 0.05; i++) s.step(1, -1, 0); return s.way; };
const upTo = (kind: CarKind, kmh: number) => { const s = run(kind, 0); let t = 0; while (s.m.ahead < kmh / 3.6 && t < 60) { s.step(1, 1, 0); t += DT; } return t; };

test('cars pull away like real ones', () => {
  within(upTo('leon', 100), 7, 10.5, 'hatchback to 100'); within(upTo('micra', 100), 10, 15, 'small car to 100');
  within(upTo('tesla', 100), 4.5, 7.5, 'electric car to 100'); within(upTo('truck_bin', 50), 7, 16, 'refuse truck to 50');
  within(topSpeed(SPECS.micra) * 3.6, 155, 200, 'top speed of a small car');
});

test('brakes stop a car in the distance of a real one, and later in the rain', () => {
  within(stop('leon', 50), 9, 12.5, 'from 50'); within(stop('leon', 90), 30, 40, 'from 90'); within(stop('truck_bin', 50), 13, 20, 'truck from 50');
  within(stop('leon', 50, ROAD.wet) / stop('leon', 50), 1.45, 1.8, 'times longer on a wet road');
});

test('no car slides in a bend on a dry road, and none turns harder than its tyres hold', () => {
  for (const kind of Object.keys(SPECS) as CarKind[]) for (const v of [6, 14, 25]) { const s = run(kind, v).step(150, 0.4, 1); assert.ok(s.side < SPECS[kind].grip * 9.81 * 1.08, `${kind} ${v}: ${s.side}`); assert.ok(s.slip < v * 0.17, `${kind} ${v} slides ${s.slip}`); assert.ok(Math.abs(s.h) > 0.5, `${kind} ${v} turns`); }
});

test('a wet road lets the car slide, and the handbrake always does', () => {
  const dry = run('leon', 16).step(90, 0.5, 1), wet = run('leon', 16, ROAD.wet).step(90, 0.5, 1); assert.ok(Math.abs(wet.h) < Math.abs(dry.h) * 0.8 && wet.side < dry.side);
  assert.ok(run('leon', 14).step(50, 0, 1, true).slip > 3);
});

test('left alone it rolls out and stands', () => { const s = run('leon', 14).step(600, 0, 0); within(s.m.ahead, 2, 8, 'after ten seconds'); assert.ok(run('leon', 3).step(900, 0, 0).m.ahead === 0); });

test('a standing car that rounding pushes the wrong way by a hair still starts, both ways', () => {
  for (const way of [1, -1]) {
    const m: Motion = { ahead: 0, aside: 0, yaw: 0, steer: 0 };
    for (let i = 0; i < 60; i++) { if (Math.abs(m.ahead) < 1e-3) m.ahead = -way * 1e-10; drive(m, SPECS.leon, 2.6, way, 0, false, true, true, 1 / 60); }
    assert.ok(m.ahead * way > 1.5, String(m.ahead));
  }
});
