import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { Alive } from './alive.ts';

const body = () => {
  const chest = new THREE.Object3D(), head = new THREE.Object3D(), eyes = [new THREE.Object3D(), new THREE.Object3D()]; chest.position.y = 1.2; head.position.y = 0.35; chest.add(head); head.add(...eyes); chest.updateMatrixWorld(true);
  const living = { face: new THREE.Vector4(), body: new THREE.Vector4(), swing: new THREE.Vector3() }; return { chest, head, eyes, living, life: new Alive(living, chest, head, eyes, 1) };
};

test('somebody who stands blinks 10 to 40 times a minute, and the eyes are open most of the time', () => {
  const { life, living } = body(); let blinks = 0, shut = 0, was = 0;
  for (let i = 0; i < 60 * 60; i++) { life.move(1 / 60, 0); if (living.face.x > 0.7 && was <= 0.7) blinks++; if (living.face.x > 0.5) shut++; was = living.face.x; }
  assert.ok(blinks >= 10 && blinks <= 40, `${blinks} blinks`); assert.ok(shut < 360, `${shut} frames shut`);
});

test('what is added to the recorded movement is taken back again and never piles up', () => {
  const { life, chest, head } = body(), q = new THREE.Quaternion();
  for (let i = 0; i < 2000; i++) { life.rest(); assert.ok(chest.quaternion.angleTo(q) < 1e-6 && head.quaternion.angleTo(q) < 1e-6); life.move(1 / 60, 0); assert.ok(chest.quaternion.angleTo(q) < 0.06); }
});

test('head and eyes together look at somebody on the left, and nobody turns the head right round', () => {
  const { life, chest, head, eyes } = body(); life.target = new THREE.Vector3(3, 1.65, 3);
  for (let i = 0; i < 120; i++) { life.move(1 / 60, 0); chest.updateMatrixWorld(true); }
  const way = new THREE.Vector3(0, 0, 1).transformDirection(eyes[0].matrixWorld); assert.ok(Math.abs(Math.atan2(way.x, way.z) - Math.PI / 4) < 0.1, String(Math.atan2(way.x, way.z)));
  life.target.set(0.3, 1.6, -4); for (let i = 0; i < 120; i++) { life.move(1 / 60, 0); chest.updateMatrixWorld(true); }
  assert.ok(head.quaternion.angleTo(new THREE.Quaternion()) < 1.3);
});

test('a scared face has an open mouth and raised brows, a calm one a shut mouth', () => {
  const { life, living } = body(); life.mood = 'scared'; for (let i = 0; i < 60; i++) life.move(1 / 60, 4.6); assert.ok(living.face.y > 0.4 && living.face.w > 0.7);
  life.mood = 'calm'; for (let i = 0; i < 900; i++) life.move(1 / 60, 0); assert.ok(living.face.y < 0.12 && living.face.w < 0.2);
});

test('hair and clothes swing without a jump while somebody starts to run after an hour in town', () => {
  const { life, living } = body(); for (let i = 0; i < 3600; i++) life.sit(1); let was = living.swing.x, most = 0;
  for (let i = 0; i < 120; i++) { life.move(1 / 60, Math.min(4.6, i * 0.05)); most = Math.max(most, Math.abs(living.swing.x - was)); was = living.swing.x; } assert.ok(most < 0.003, String(most));
});
