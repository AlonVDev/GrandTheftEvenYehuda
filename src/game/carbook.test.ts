import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import BASES from '../../data/config/carbase.json' with { type: 'json' };
import type { CarShape } from '../render/carmodel.ts';
import { type Base, Remake } from '../render/remake.ts';
import { BOOK } from './carbook.ts';
import { SPECS, deal } from './carspecs.ts';
import type { Spot } from './garage.ts';

const bases = BASES as unknown as Record<string, Base>, rims = fs.readFileSync(new URL('../render/rims.ts', import.meta.url), 'utf8');

test('the book has 144 cars that can be real, each made from a file we have, with rims that are drawn', () => {
  assert.equal(BOOK.size, 144);
  for (const [k, { base, sizes: z, rim, hp, mass, often }] of BOOK) {
    assert.ok(bases[base], `${k}: ${base}`); assert.ok(SPECS[k].mass === mass && hp > 50 && often > 0, k);
    assert.ok(z.long > 3 && z.long < 7.5 && z.wide > 1.5 && z.wide < 2.15 && z.high > 1.1 && z.high < 2.8 && mass > 650 && mass < 3000, k);
    // The wheels lie within the car.
    assert.ok(z.nose > z.tyre && z.long - z.nose - z.axles > z.tyre, k);
    assert.ok(rim === 'steel' || rims.includes(`'${rim}'`), `${k}: ${rim}`);
  }
});

test('a car made out of another gets the real one\'s length, height, wheelbase and tyres, and nothing in it folds', () => {
  for (const [k, { base, sizes: z }] of BOOK) {
    const b = bases[base], make = new Remake(base, z), at = (x: number, y: number, zz: number) => make.point(new THREE.Vector3(x, y, zz));
    const file = { wheels: { fl: [b.track, b.axle, b.front], fr: [-b.track, b.axle, b.front], rl: [b.track, b.axle, b.rear], rr: [-b.track, b.axle, b.rear] }, tireR: b.tyre, eye: [0.35, 1.1, 0], bb: [-b.wide / 2, 0, b.z[0], b.wide / 2, b.high, b.z[1]] } as unknown as CarShape, s = make.frame(file);
    assert.ok(Math.abs(s.wheels.fl[2] - s.wheels.rl[2] - z.axles) < 0.02, `${k} wheelbase`); assert.ok(Math.abs(s.tireR - z.tyre) < 1e-6, k);
    assert.ok(Math.abs(at(0, b.axle, b.z[1]).z - at(0, b.axle, b.z[0]).z - z.long) < 0.03, `${k} length`);
    for (const y of [b.axle, b.belt, b.high * 0.95]) { let last = -99; for (let q = b.z[0]; q <= b.z[1]; q += 0.05) { const v = at(0, y, q).z; assert.ok(v > last, `${k} folds at ${q.toFixed(2)}, ${y.toFixed(2)}`); last = v; } }
    let top = 0; for (let i = 0; i < b.top.length; i++) top = Math.max(top, at(0, b.top[i], b.z[0] + i * 0.05).y); assert.ok(Math.abs(top - z.high) < 0.09, `${k} height ${top.toFixed(2)} for ${z.high}`);
  }
});

test('every car of the book stands at least once in town', () => {
  const spots = JSON.parse(fs.readFileSync(new URL('../../public/cars/spots.json', import.meta.url), 'utf8')), kinds = new Set(deal(spots, 0.85).map((s) => s[3])); for (const k of BOOK.keys()) assert.ok(kinds.has(k), k);
});

test('every car that always stands at one place is a kind of car there is', () => {
  const spots = JSON.parse(fs.readFileSync(new URL('../../public/cars/spots.json', import.meta.url), 'utf8')) as Spot[];
  assert.deepEqual(spots.filter((s) => s[3] && !(s[3] in SPECS)).map((s) => s[3]), []);
  assert.ok(spots.every((s) => !s[4] || Number.isFinite(Number(s[4]))));
});
