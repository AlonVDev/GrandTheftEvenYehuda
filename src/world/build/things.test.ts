import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import type { Tile } from '../schema.gen.ts';
import { THING, parts, things } from './things.ts';

const empty = { x0: 0, y0: 0, boxes: {}, shells: {}, props: {}, gates: [] } as unknown as Tile;
const ids = (l: Float32Array) => { const out: number[] = []; for (let i = 0; i < l.length; i += THING) out.push(l[i + 9]); return out; };

test('boxes that touch are one thing, a gap or a floor makes another', () => {
  const l = things({ ...empty, boxes: { wood: [[5, 5, 10, 2, 0.4, 0.05, 0, '#888888'], [4.2, 5, 9.6, 0.1, 0.4, 0.4, 0, '#888888'], [5, 8, 9.6, 1, 0.4, 0.4, 0.3, '#888888']], path: [[5, 5, 9, 3, 3, 1, 0, '#888888']] } } as unknown as Tile), k = ids(l);
  assert.equal(k.length, 3); assert.equal(k[0], k[1]); assert.notEqual(k[0], k[2]);
});

test('the pieces of one swing belong together, two swings do not, and a gravestone is solid but never listed', () => {
  const t = { ...empty, props: { swing_frame: [[5, 5, 10, 0, 1, 0], [15, 5, 10, 1, 1, 0]], tombstone: [[9, 9, 10, 0, 1, 0]] } } as unknown as Tile, k = ids(things(t));
  assert.deepEqual([k.length, new Set(k).size, k[0] === k[2], k[0] === k[3]], [6, 2, true, false]);
  assert.equal([...parts(t)].filter((p) => p.name === 'tombstone').length, 2);
});

/** What may be walked through: it lies flat, hangs high on a wall or pole, is part of something solid at the same place, or is reeds in the pond. */
const OPEN = /^(drain_grate|manhole|manhole_sq|mast_foot|pole_trafo|swing_seat|swing_baby|reeds)$/;
test('every kind of object in the streets is solid', () => {
  const tile = readFileSync('src/world/build/tile.ts', 'utf8'), posts = tile.slice(tile.indexOf('const POSTS'), tile.indexOf('const TRUNK')), bad = new Set<string>();
  for (const f of readdirSync('public/world').filter((n) => n.startsWith('t_'))) {
    const props = (JSON.parse(readFileSync(`public/world/${f}`, 'utf8')) as Tile).props;
    for (const name of Object.keys(props)) {
      const round = [name, name.split('_')[0]].some((n) => posts.includes(` ${n}: [`)), block = !parts({ ...empty, props: { [name]: props[name].slice(0, 1) } } as unknown as Tile).next().done;
      if (!OPEN.test(name) && name !== 'guard_rail' && !round && !block) bad.add(name);
    }
  }
  assert.deepEqual([...bad], []);
});
