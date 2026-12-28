import assert from 'node:assert/strict';
import test from 'node:test';
import { type V3, Meshes, rgb } from './mesh.ts';
import { roof } from './roof.ts';

test('the eaves of an irregular house are closed from below', () => {
  const m = new Meshes(), under: (readonly V3[])[] = [], face = m.face.bind(m);
  m.face = (s, p, color, n) => { if (n && n[2] < 0) under.push(p); face(s, p, color, n); };
  const ring: [number, number][] = [[0, 0], [12, 0], [12, 8], [5, 8], [5, 11], [0, 11]];
  roof(m, { roof: 4, roofColor: '#b5533c' }, ring, 6, rgb('#ffffff'), 'plaster');
  assert.equal(under.length, ring.length);
  assert.ok(Math.min(...under.flat().map((p) => p[0])) < -0.4);
});
