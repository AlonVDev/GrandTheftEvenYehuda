import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BREAK, type Break, Wreck } from './wreck.ts';

const CAR = { bb: [-0.9, 0, -2.2, 0.9, 1.45, 2.2], wheels: { fl: [0.78, 0.33, 1.35], fr: [-0.78, 0.33, 1.35], rl: [0.78, 0.33, -1.35], rr: [-0.78, 0.33, -1.35] }, tireR: 0.33, eye: [0.36, 1.2, 0.2] };
const say = (l: Break[]) => l.map((b) => ('bit' in b ? `${b.bit} ${b.how}` : 'wheel' in b ? `wheel${b.wheel} ${b.how}` : `lamp${b.lamp}`));

test('a bump breaks nothing, a knock on the side costs the mirror there and nothing on the other side', () => {
  const w = new Wreck(CAR); assert.deepEqual(w.hit({ x: 0.9, y: 0.7, z: 0.3 }, 3, 1), []);
  const got = say(w.hit({ x: 0.9, y: 0.7, z: 0.3 }, 5, 1)); assert.deepEqual(got, ['mirFL off']);
});

test('a pane crazes before it bursts, and breaks once', () => {
  const w = new Wreck(CAR), at = { x: 0.9, y: 0.7, z: 0.3 };
  assert.ok(say(w.hit(at, 7, 1)).includes('gFL craze')); assert.ok(!say(w.hit(at, 7, 1)).includes('gFL craze'));
  assert.ok(say(w.hit(at, 9, 1)).includes('gFL burst')); assert.ok(!say(w.hit(at, 9, 1)).includes('gFL burst'));
});

test('a corner loses its own lamp and wheel only; a wide blow both lamps', () => {
  const a = say(new Wreck(CAR).hit({ x: 0.8, y: 0.6, z: 2.2 }, 18, 0.5)); assert.ok(a.includes('lamp0') && !a.includes('lamp1') && a.includes('wheel0 off') && !a.some((s) => s.startsWith('wheel1')), a.join());
  const b = say(new Wreck(CAR).hit({ x: 0, y: 0.6, z: 2.2 }, 9, 1.8)); assert.ok(b.includes('lamp0') && b.includes('lamp1'), b.join());
});

test('a bumper hangs, drags, and falls; at the second knock at once', () => {
  const w = new Wreck(CAR), at = { x: 0, y: 0.5, z: -2.2 }; assert.ok(say(w.hit(at, 8, 1.8)).includes('bumperR hang'));
  assert.deepEqual(w.dragged(BREAK.drag / 2), []); assert.deepEqual(w.dragged(BREAK.drag / 2), ['bumperR']);
  const v = new Wreck(CAR); v.hit(at, 8, 1.8); assert.ok(say(v.hit(at, 8, 1.8)).includes('bumperR off'));
});

test('whatever happens a wheel stays on every axle', () => {
  const w = new Wreck(CAR); for (let i = 0; i < 400; i++) w.hit({ x: (i % 5) * 0.45 - 0.9, y: 0.6, z: ((i * 7) % 11) * 0.44 - 2.2 }, 25, 2);
  assert.ok(w.wheels[0] !== 'off' || w.wheels[1] !== 'off'); assert.ok(w.wheels[2] !== 'off' || w.wheels[3] !== 'off');
  assert.ok(w.boom().length >= 0 && w.fire); assert.deepEqual(w.boom(), []);
});
