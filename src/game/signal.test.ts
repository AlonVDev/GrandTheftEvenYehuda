import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Signal } from './signal.ts';

const run = (s: Signal, t: number, turn: number, v: number) => { const seen = new Set<number>(); for (let i = 0; i < t * 60; i++) seen.add(s.step(1 / 60, turn, v)); return [...seen].sort().join(' '); };
test('a turn to the right blinks right, and it stops after the bend', () => { const s = new Signal(); assert.equal(run(s, 2, 0.8, 7), '-1 0'); run(s, 1, 0, 7); assert.equal(run(s, 1, 0, 7), '0'); assert.equal(run(s, 2, -0.8, 7), '0 1'); });
test('a tap, a fast road and a standing car show nothing', () => { const s = new Signal(); assert.equal(run(s, 0.1, 1, 7), '0'); assert.equal(run(s, 2, 1, 30), '0'); assert.equal(run(s, 2, 1, 0), '0'); });
