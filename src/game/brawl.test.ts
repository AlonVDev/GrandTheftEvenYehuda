import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { Acting, Lean } from './acting.ts';
import { BLOWS, fitting, giveIn } from './brawl.ts';
import { POSE, clip, jogOf, openMoves, sample } from './clips.ts';
import { Loose } from './loose.ts';
import { BONES } from './moves.ts';

const file = readFileSync('public/people/moves.bin'); openMoves(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
const STILL = new THREE.Quaternion();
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
  const time = (woman: boolean) => { const { acting } = body(woman); let z = 0, t = 0, lands = 0; acting.guard = 2; acting.play('cross1', 'hit', { far: 0.4 }); while (acting.now && t < 5) { acting.update(1 / 60, 0, STILL); z += acting.gone.z; t += 1 / 60; if (acting.coming) lands = t; } const p = clip('cross1').p; assert.ok(Math.abs(z - 0.4 - p[p.length - 1]) < 1e-3, `${z}`); return lands; };
  const him = time(false), her = time(true); assert.ok(her / him > 1.1 && her / him < 1.45, `${him} ${her}`);
});

test('whoever falls lies for a while, gets up and stands again', () => {
  for (const front of [false, true]) { const { acting, bones } = body(); acting.fall(front, 0.5); let t = 0, low = 9; while (acting.now && t < 9) { acting.update(1 / 60, 0, STILL); t += 1 / 60; low = Math.min(low, bones[0].position.y); if (acting.now) assert.ok(acting.floored); } assert.ok(low < 0.25 && t > 2.5 && t < 5, `${low} ${t}`); }
});

test('ducked, the hips are low; standing up brings them back', () => {
  const { acting, bones } = body(), rest = bones[0].position.clone(), go = (n: number) => { for (let i = 0; i < n; i++) { bones[0].position.copy(rest); acting.update(1 / 60, 0, STILL); } };
  acting.low = true; go(60); assert.ok(bones[0].position.y < 0.62, `${bones[0].position.y}`); acting.low = false; go(90); assert.ok(Math.abs(bones[0].position.y - 0.9) < 0.01);
});

test('everybody has a jog, and one leans into a bend and into a start', () => {
  const rest = { x: 0, y: 0.9, z: 0 }; assert.ok(jogOf('M07', false, rest).dist > 2.2); assert.equal(jogOf('', true, rest).clip, jogOf('F02', true, rest).clip);
  const l = new Lean(); for (let i = 0; i < 60; i++) l.update(1 / 60, 2 + i * 0.05, 0); assert.ok(l.x > 0.1, `${l.x}`); for (let i = 0; i < 60; i++) l.update(1 / 60, 5, i * 0.02); assert.ok(l.z > 0.05 && Math.abs(l.x) < 0.03, `${l.z} ${l.x}`);
});

/** How far the trunk is bent from upright, degrees. */
const bent = (bones: THREE.Object3D[]) => { const q = bones[0].quaternion.clone().multiply(bones[1].quaternion).multiply(bones[2].quaternion); return new THREE.Vector3(0, 1, 0).applyQuaternion(q).angleTo(new THREE.Vector3(0, 1, 0)) * 57.3; };

test('after a fall or a blow one is upright within a second and a half, without a detour over the stance of a fighter', () => {
  for (const what of ['fall', 'hBody', 'hLeg~', 'hBack', 'daze'] as const) {
    const { acting, bones } = body(), rest = bones[0].position.clone(), go = () => { for (const b of bones) b.quaternion.identity(); bones[0].position.copy(rest); acting.update(1 / 60, 0, STILL); };
    if (what === 'fall') acting.fall(false, 0.2); else acting.play(what, 'react'); let was = 999, t = 0;
    for (let i = 0; i < 900 && acting.now; i++) go(); assert.ok(!acting.now, what);
    for (; t < 90; t++) { go(); const b = bent(bones); assert.ok(b < was + 1.5, `${what}: bends again, ${was} to ${b}`); was = b; }
    assert.ok(was < 3 && Math.abs(bones[0].position.y - rest.y) < 0.02, `${what} ${was}`);
  }
});

/** How far the chest is turned to the side against the way the body faces, degrees. */
const aside = (bones: THREE.Object3D[]) => { const v = new THREE.Vector3(0, 0, 1).applyQuaternion(bones[0].quaternion.clone().multiply(bones[1].quaternion).multiply(bones[2].quaternion)); return Math.abs(Math.atan2(v.x, v.z)) * 57.3; };

test('after any blow one faces forward again, with the fists up as well as without', () => {
  for (const woman of [false, true]) for (const base of Object.keys(BLOWS)) for (const name of [base, `${base}~`]) for (const guard of [0.2, 9]) {
    const { acting, bones } = body(woman), rest = bones[0].position.clone(), go = () => { for (const b of bones) b.quaternion.identity(); bones[0].position.copy(rest); acting.update(1 / 60, 0, STILL); };
    acting.other = name.endsWith('~'); acting.guard = guard; acting.play(name, 'hit'); for (let i = 0; i < 300 && acting.now; i++) go(); for (let i = 0; i < 48; i++) go();
    assert.ok(aside(bones) < 16, `${name}, ${guard} s: the chest is ${aside(bones).toFixed(0)} degrees to the side`);
    if (guard < 1) assert.ok(aside(bones) < 6 && bent(bones) < 6, `${name}: not upright`);
  }
});

test('a move with the other hand is its mirror image', () => {
  const a = clip('cross1'), b = clip('cross1~'); assert.equal(b.limb, 'hL'); assert.ok(Math.abs(a.at![0] + b.at![0]) < 1e-9 && a.at![2] === b.at![2]); assert.equal(clip('getupB~').yaw, -clip('getupB').yaw!);
  const i = BONES.indexOf('uL') * 4, j = BONES.indexOf('uR') * 4; assert.ok(Math.abs(a.q[j] - b.q[i]) < 1e-6 && Math.abs(a.q[j + 1] + b.q[i + 1]) < 1e-6);
});

test('hands swing on when the body turns and come to rest, and the knees give without moving the feet', () => {
  const { bones } = body(), l = new Loose(), hand = bones[BONES.indexOf('hL')], turned = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.8), go = (q: THREE.Quaternion) => { for (const b of bones) b.quaternion.identity(); l.update(1 / 60, bones, q, false); return hand.quaternion.angleTo(STILL); };
  for (let i = 0; i < 5; i++) go(STILL); assert.ok(go(turned) > 0.15); for (let i = 0; i < 180; i++) go(turned); assert.ok(go(turned) < 0.01);
  for (const b of bones) b.position.set(0, -0.4, 0); bones[0].position.set(0, 0.9, 0); l.drop(1.5); let low = 9;
  for (let i = 0; i < 20; i++) { for (const b of bones) b.quaternion.identity(); bones[0].position.y = 0.9; l.give(1 / 60, bones); low = Math.min(low, bones[0].position.y); const a = Math.acos(Math.min(1, bones[11].quaternion.w)); assert.ok(Math.abs(bones[0].position.y + 0.8 * (1 - Math.cos(a)) - 0.9) < 0.003); }
  assert.ok(low < 0.87 && low > 0.7, `${low}`);
});
