import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Clock } from './clock.ts';

const wait = (c: Clock, seconds: number) => { for (let i = 0; i < seconds * 60; i++) c.tick(1 / 60); };

test('the day goes on by itself, and round midnight', () => {
  const c = new Clock(9.5); wait(c, 60); assert.ok(Math.abs(c.hour - 10.5) < 0.01);
  const late = new Clock(23.9); wait(late, 10); assert.ok(late.hour < 1);
});

test('later goes from part to part and comes back to the morning', () => {
  const c = new Clock(9.5, false), seen: number[] = [];
  for (let i = 0; i < 5; i++) { c.later(); wait(c, 8); seen.push(Number(c.hour.toFixed(2))); }
  assert.deepEqual(seen, [13, 17.35, 20.5, 6.25, 9.5]);
});

test('two presses go on two parts', () => { const c = new Clock(9.5, false); c.later(); c.later(); wait(c, 8); assert.ok(Math.abs(c.hour - 17.35) < 0.01); });
