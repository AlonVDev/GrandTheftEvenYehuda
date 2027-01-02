import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { Acting, Lean } from './acting.ts';
import { BLOWS, fitting, giveIn } from './brawl.ts';
import { POSE, clip, jogOf, openMoves, sample } from './clips.ts';
import { BONES } from './moves.ts';

const file = readFileSync('public/people/moves.bin'); openMoves(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
const body = (woman = false) => { const bones = BONES.map(() => new THREE.Object3D()), rest = new THREE.Vector3(0, 0.9, 0); bones[0].position.copy(rest); return { bones, acting: new Acting(bones, rest, woman) }; };

test('every blow is in the file, with a limb, a place and a moment at which it lands', () => {
  for (const n of Object.keys(BLOWS)) { const c = clip(n); assert.ok(c.limb && c.at && c.c! > 0.1 && c.c! < c.T, n); assert.ok(c.at![2] > 0.4 && c.at![2] < 1.7, n); }
  const p = new Float32Array(POSE); for (const n of ['guard', 'crouch', 'fallB', 'getupF']) { sample(clip(n), 0.3, true, p); for (let j = 0; j < 16; j++) assert.ok(Math.abs(Math.hypot(...p.subarray(j * 4, j * 4 + 4)) - 1) < 1e-4); }
});

test('the blow fits the distance, and the body gives in the way it was hit', () => {
  const near = fitting(['kneeR', 'side'], 0.7, '', () => 0), far = fitting(['kneeR', 'side'], 1.7, '', () => 0); assert.equal(near, 'kneeR'); assert.equal(far, 'side');
  assert.equal(giveIn(BLOWS.hookR, true, 1), 'hHeadR'); assert.equal(giveIn(BLOWS.hookL, true, -1), 'hHeadL'); assert.equal(giveIn(BLOWS.jab1, false, 0), 'hFwd'); assert.equal(giveIn(BLOWS.lowR, true, 0), 'hLeg'); assert.equal(giveIn(BLOWS.upR, true, 0), 'hUp');
});

test('a blow ends by itself, carries the body as far as it should, and is slower for a woman', () => {
  const time = (woman: boolean) => { const { acting } = body(woman); let z = 0, t = 0, lands = 0; acting.guard = 2; acting.play('cross1', 'hit', { far: 0.4 }); while (acting.now && t < 5) { acting.update(1 / 60, 0); z += acting.gone.z; t += 1 / 60; if (acting.coming) lands = t; } const p = clip('cross1').p; assert.ok(Math.abs(z - 0.4 - p[p.length - 1]) < 1e-3, `${z}`); return lands; };
  const him = time(false), her = time(true); assert.ok(her / him > 1.1 && her / him < 1.45, `${him} ${her}`);
});

test('whoever falls lies for a while, gets up and stands again', () => {
  for (const front of [false, true]) { const { acting, bones } = body(); acting.fall(front, 0.5); let t = 0, low = 9; while (acting.now && t < 9) { acting.update(1 / 60, 0); t += 1 / 60; low = Math.min(low, bones[0].position.y); if (acting.now) assert.ok(acting.floored); } assert.ok(low < 0.25 && t > 2.5 && t < 5, `${low} ${t}`); }
});

test('ducked, the hips are low; standing up brings them back', () => {
  const { acting, bones } = body(), rest = bones[0].position.clone(), go = (n: number) => { for (let i = 0; i < n; i++) { bones[0].position.copy(rest); acting.update(1 / 60, 0); } };
  acting.low = true; go(60); assert.ok(bones[0].position.y < 0.62, `${bones[0].position.y}`); acting.low = false; go(90); assert.ok(Math.abs(bones[0].position.y - 0.9) < 0.01);
});

test('everybody has a jog, and one leans into a bend and into a start', () => {
  const rest = { x: 0, y: 0.9, z: 0 }; assert.ok(jogOf('M07', false, rest).dist > 2.2); assert.equal(jogOf('', true, rest).clip, jogOf('F02', true, rest).clip);
  const l = new Lean(); for (let i = 0; i < 60; i++) l.update(1 / 60, 2 + i * 0.05, 0); assert.ok(l.x > 0.1, `${l.x}`); for (let i = 0; i < 60; i++) l.update(1 / 60, 5, i * 0.02); assert.ok(l.z > 0.05 && Math.abs(l.x) < 0.03, `${l.z} ${l.x}`);
});
