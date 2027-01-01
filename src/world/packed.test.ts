import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { sorted, unsorted } from './packed.ts';

test('a packed model comes back bit by bit, and is much smaller', () => {
  for (const f of ['cars/leon.glb', 'cars/leon_in.glb', 'people/player_s.glb', 'props/street.glb']) {
    const b = new Uint8Array(readFileSync(`public/${f}`)), s = sorted(b);
    assert.ok(Buffer.compare(Buffer.from(unsorted(s)), Buffer.from(b)) === 0, f); assert.ok(deflateRawSync(s).length < b.length * 0.8, f);
  }
});
