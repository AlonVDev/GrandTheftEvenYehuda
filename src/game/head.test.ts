import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { bodyUnder, eyeFov, HEAD, Head } from './head.ts';

const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

test('the head goes with the steps, by a little, and the eyes look back at the same point', () => {
  const h = new Head(); let high = 0;
  for (let i = 0; i < 240; i++) { h.walk(1 / 60, at(0, 1.6 + 0.03 * Math.sin(i * 0.4), 0), 0); if (i > 120) { high = Math.max(high, h.off.y); assert.ok(h.off.y * h.pitch <= 0); } }
  assert.ok(high > 0.015 && high < 0.035, String(high));
});

test('knees give after a fall and come back', () => {
  const h = new Head(); let low = 0; h.walk(1 / 60, at(0, 1.6, 0), 4);
  for (let i = 0; i < 120; i++) { h.walk(1 / 60, at(0, 1.6, 0), 0); low = Math.min(low, h.off.y); }
  assert.ok(low < -0.05 && low >= -HEAD.knees.most, String(low)); assert.ok(Math.abs(h.off.y) < 0.005, String(h.off.y));
});

test('at the wheel the head goes forward when braking and to the outside of a bend, and settles', () => {
  const h = new Head(); let v = 20;
  for (let i = 0; i < 40; i++) h.drive(1 / 60, at(0, 0, (v -= 8 / 60)), 0);
  assert.ok(h.off.z > 0.03 && h.off.z <= HEAD.neck.most[2], String(h.off.z));
  // To the left: the head goes right, the look goes left.
  for (let i = 0; i < 90; i++) h.drive(1 / 60, at(0, 0, v), 0.5);
  assert.ok(h.off.x > 0.02 && h.bend > 0.1, `${h.off.x} ${h.bend}`);
  for (let i = 0; i < 240; i++) h.drive(1 / 60, at(0, 0, v), 0);
  assert.ok(h.off.length() < 0.004 && Math.abs(h.bend) < 0.01);
});

test('standing, the neck turns before the body does; walking aside, the hips go with the way', () => {
  assert.equal(bodyUnder(0.5, 0, 0, 0, false).to, 0);
  assert.equal(bodyUnder(1.2, 0, 0, 0, false).to, 1.2);
  assert.equal(bodyUnder(0.5, 0, 0, 0, true).to, 0.5);
  assert.ok(Math.abs(bodyUnder(0, 0, 2, 0, false).to - Math.PI * 0.3) < 1e-6);
  assert.ok(Math.abs(bodyUnder(0, 0, 0, -2, false).to) < 1e-6);
});

test('a narrow phone sees as wide as eyes do, a wide screen as before', () => {
  assert.equal(eyeFov(62, 16 / 9), 62); assert.ok(eyeFov(62, 0.46) > 74 && eyeFov(62, 0.46) <= 78);
});
