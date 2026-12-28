import assert from 'node:assert/strict';
import { test } from 'node:test';
import { streetNames } from './plandraw.ts';

const road = (name: string, ...line: number[]) => ({ kind: 'street' as const, w: 8, name, line: Float32Array.from(line) });

test('a street gets its name in the middle, turned along it', () => {
  const [l] = streetNames([road('הדקל', 0, 0, 0, 100)]);
  assert.deepEqual([l!.text, l!.x, l!.y], ['הדקל', 0, 50]);
  assert.ok(Math.abs(Math.abs(l!.angle) - Math.PI / 2) < 1e-6);
});

test('no name reaches over the border', () => {
  const inside = (x: number) => x < 100;
  assert.deepEqual(streetNames([road('רחוב ארוך', 30, 0, 150, 0), road('הדקל', -100, 0, 20, 0)], inside).map((l) => l.text), ['הדקל']);
});
