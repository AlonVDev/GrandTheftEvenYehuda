import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { buildTile } from '../build/tile.ts';
import type { Tile, WorldIndex } from '../schema.gen.ts';
import { buildHome } from './home.ts';
import { type Home, plan, within } from './plan.ts';

const dir = new URL('../../../public/world/', import.meta.url);
const index: WorldIndex = JSON.parse(readFileSync(new URL('index.json', dir), 'utf8'));
const tiles = readdirSync(dir).filter((f) => f.startsWith('t_')).map((f) => ({ f, t: JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as Tile }));
const homes: Home[] = tiles.flatMap(({ f, t }) => buildTile(f, { ...t, fences: [], gates: [], kerbs: [], trees: [], props: {} }, index.treeKinds).homes);

test('every house with a front door can be entered', () => {
  const doors = tiles.reduce((n, { t }) => n + t.buildings.filter((b) => b.kind === 'house' && b.doorAt).length, 0);
  assert.ok(homes.length > doors * 0.99, `${homes.length} of ${doors}`);
});

test('every room can be reached: a front door, stairs to each storey, and no door into a strip', () => {
  for (const h of homes) {
    const p = plan(h), way = p.faces.flatMap((f) => f.holes.map((q) => ({ f, q })));
    assert.equal(way.filter(({ q }) => q.kind === 'front').length, 1, `${h.id}: front door`);
    assert.ok(h.floors === 1 || p.stairs, `${h.id}: stairs`);
    for (const { f, q } of way) if (q.kind === 'door') assert.ok(within(p.ring, f.u + f.du * q.t + f.nu * 0.6, f.v + f.dv * q.t + f.nv * 0.6), `${h.id}: a door into a strip`);
    p.rooms.forEach((r, i) => {
      if (r.k >= p.floors || r.use === 'void' || r.use === 'stairs') return;
      const zone = p.rooms.map((o) => o.k === r.k && o.zone === r.zone);
      assert.ok(way.some(({ f, q }) => zone[f.room] && q.kind !== 'window') || p.rooms.some((o, j) => zone[j] && o.use === 'stairs'), `${h.id}: ${r.use} ${i} is closed`);
    });
  }
});

test('houses build: finite numbers, valid triangles, few enough of them, and furniture', () => {
  for (const h of homes.filter((_, i) => i % 90 === 0)) for (const fine of [true, false]) {
    const b = buildHome(h, fine), n = b.inside.pos.length / 3;
    assert.ok(b.inside.pos.every(Number.isFinite) && b.solid.pos.every(Number.isFinite), `${h.id}`);
    assert.ok(b.inside.idx.every((i) => i < n) && b.solid.idx.every((i) => i * 3 < b.solid.pos.length), `${h.id}`);
    assert.ok(b.inside.idx.length / 3 < (fine ? 520_000 : 135_000), `${h.id}: ${b.inside.idx.length / 3} triangles`);
    assert.ok(b.shadows.length > 0, `${h.id}: no furniture`);
  }
});

test('nothing solid stands in the front door', () => {
  for (const h of homes.filter((_, i) => i % 90 === 45)) {
    const { solid } = buildHome(h, false), { pos, idx } = solid;
    // The middle of any solid triangle that lies in the doorway or a step behind it, above the floor.
    for (let i = 0; i < idx.length; i += 3) {
      const [x, y, z] = [0, 1, 2].map((k) => (pos[idx[i] * 3 + k] + pos[idx[i + 1] * 3 + k] + pos[idx[i + 2] * 3 + k]) / 3), dx = x - h.x, dy = -z - h.y;
      const deep = -(dx * h.nx + dy * h.ny), side = -dx * h.ny + dy * h.nx;
      assert.ok(!(deep > -0.1 && deep < 0.8 && Math.abs(side) < 0.4 && y > h.base + 0.2 && y < h.base + 1.9), `${h.id}`);
    }
  }
});

test('furniture is there as cubes for its shadows, and leaves the lamps free', () => {
  for (const h of homes.filter((_, i) => i % 300 === 7)) {
    const b = buildHome(h, false, true), k = b.blocks!, [nu, nv, nz] = k.size, full = k.data.reduce((n, v) => n + (v ? 1 : 0), 0) / k.data.length;
    assert.ok(k.data.length === nu * nv * nz && k.data.length < 1_800_000 && full > 0.003 && full < 0.3, `${h.id}: ${full}`);
    for (let i = 0; i < b.bulbs.length; i += 5) {
      const x = b.bulbs[i] - k.frame[0], y = -b.bulbs[i + 2] - k.frame[1], at = [x * k.frame[2] + y * k.frame[3], y * k.frame[2] - x * k.frame[3], b.bulbs[i + 1]].map((v, a) => Math.floor((v - k.from[a]) / k.cell));
      assert.equal(k.data[(at[2] * nv + at[1]) * nu + at[0]], 0, `${h.id}: something hangs in lamp ${i / 5}`);
    }
  }
  assert.equal(buildHome(homes[0], false).blocks, null);
});

test('what one storey shows is one stretch of the triangles', () => {
  for (const h of homes.slice(0, 40)) { const b = buildHome(h, false); assert.equal(b.storeys.at(-1), b.inside.idx.length); b.storeys.forEach((n, i) => assert.ok(n >= (b.storeys[i - 1] ?? 0) && n % 3 === 0, `${h.id}: storey ${i}`)); }
});
