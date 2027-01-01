import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { ARCH, clearWheels, smooth, wells } from './carfit.ts';

test('no point of the body is left where a wheel turns or springs, and points away from it stay', () => {
  const W = [[0.78, 0.33, 1.3], [-0.78, 0.33, 1.3], [0.78, 0.33, -1.3], [-0.78, 0.33, -1.3]], r = 0.33, half = 0.12, g = new THREE.BoxGeometry(1.8, 1, 4, 60, 40, 130); g.translate(0, 0.6, 0);
  const p = g.getAttribute('position'), was = p.array.slice(); assert.ok(clearWheels([g], W, r, half) > 50);
  for (let i = 0; i < p.count; i++) for (let k = 0; k < 4; k++) for (const t of k < 2 ? [-ARCH.steer, 0, ARCH.steer] : [0]) for (const up of [0, ARCH.up]) {
    const w = W[k], x = (p.getX(i) - w[0]) * Math.sign(w[0]), z = p.getZ(i) - w[2], c = Math.cos(t), s = Math.sin(t);
    assert.ok(Math.abs(c * x - s * z) > half * 0.98 || Math.hypot(p.getY(i) - w[1] - up, s * x + c * z) > r * 0.98, `point ${i} in wheel ${k}`);
  }
  for (let i = 0; i < p.count; i++) if (was[i * 3 + 1] > 0.95) assert.ok(Math.abs(p.array[i * 3 + 1] - was[i * 3 + 1]) < 1e-6);
});

test('a body of few faces gets round, its real edges stay sharp', () => {
  const g = new THREE.CylinderGeometry(1, 1, 1, 16).toNonIndexed(); g.setIndex([...Array(g.getAttribute('position').count).keys()]); g.computeVertexNormals(); smooth(g);
  const p = g.getAttribute('position'), n = g.getAttribute('normal');
  for (let i = 0; i < p.count; i++) { const side = Math.abs(n.getY(i)) < 0.5; if (side) assert.ok(n.getX(i) * p.getX(i) + n.getZ(i) * p.getZ(i) > 0.995); else assert.ok(Math.abs(n.getY(i)) > 0.999); }
});

test('a wheel well is free of the tyre, also pressed up, and stays inside the skin of the car', () => {
  const r = 0.33, half = 0.1, skin = new THREE.BoxGeometry(1.8, 1.4, 4.2), g = wells([skin], [[0.75, r, 1.3], [-0.75, r, 1.3], [0.75, r, -1.3], [-0.75, r, -1.3]], r, half, 14), p = g.getAttribute('position');
  let wall = 0;
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(p.getX(i)), d = Math.hypot(p.getY(i) - r, Math.abs(p.getZ(i)) - 1.3); assert.ok(x < 0.9, `sticks out to ${x}`);
    if (x < 0.75 - half) wall++; else assert.ok(d > r + ARCH.up, `touches the tyre: ${d}`);
  }
  assert.ok(wall > 0);
});
