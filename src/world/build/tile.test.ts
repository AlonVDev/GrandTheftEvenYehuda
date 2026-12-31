import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import type { Tile, WorldIndex } from '../schema.gen.ts';
import { ITEM, Items } from './mesh.ts';
import { PLANT_ROWS, plants } from './plants.ts';
import { buildTile } from './tile.ts';
import { bytes } from './mesh.ts';

const dir = new URL('../../../public/world/', import.meta.url);
const index: WorldIndex = JSON.parse(readFileSync(new URL('index.json', dir), 'utf8'));
const tiles = readdirSync(dir).filter((f) => f.startsWith('t_')).map((f) => ({ f, t: JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as Tile }));

test('every tile builds: finite numbers, valid triangles, no surprise size', () => {
  let triangles = 0, most = 0;
  for (const { f, t } of tiles) {
    const b = buildTile(f, t, index.treeKinds), before = triangles;
    for (const [s, p] of b.meshes) {
      const n = p.pos.length / 3;
      assert.ok(p.pos.every(Number.isFinite), `${f} ${s}`);
      assert.ok(p.idx.every((i) => i < n), `${f} ${s}`);
      assert.equal(p.nrm.length, n * 4);
      triangles += p.idx.length / 3;
    }
    for (const [name, l] of b.items) { assert.equal(l.length % ITEM, 0, name); assert.ok(l.every(Number.isFinite), `${f} ${name}`); }
    most = Math.max(most, triangles - before);
    assert.ok(b.solid.every((s) => s.pos.every(Number.isFinite) && s.idx.every((k) => k * 3 < s.pos.length)), f);
  }
  assert.ok(most < 70_000, `${most} triangles in one tile`);
  assert.ok(triangles > 3_000_000 && triangles < 12_000_000, `${triangles} triangles`);
});

test('walls face outward: the front of a house wall points away from its middle', () => {
  const { t } = tiles.find((q) => q.t.buildings.some((b) => b.roof === 0 && b.ring.length === 4 && b.material === 'plaster'))!;
  const b = t.buildings.find((q) => q.roof === 0 && q.ring.length === 4 && q.material === 'plaster')!;
  const p = buildTile('one', { ...t, buildings: [{ ...b, openings: [] }], fences: [], gates: [], kerbs: [], trees: [], props: {} }, []).meshes.find((q) => q[0] === 'plaster')![1];
  const cx = b.ring.reduce((s, q) => s + q[0], 0) / 4, cz = -b.ring.reduce((s, q) => s + q[1], 0) / 4;
  // The first four faces are the outer walls.
  let out = 0;
  for (let i = 0; i < 16; i += 4) if ((p.pos[i * 3] - cx) * p.nrm[i * 4] + (p.pos[i * 3 + 2] - cz) * p.nrm[i * 4 + 2] > 0) out++;
  assert.equal(out, 4);
});

test('plants stand inside their tile, near the ground, and have a kind', () => {
  let count = 0;
  for (const { f, t } of tiles.filter((_, i) => i % 7 === 0)) {
    const items = new Items();
    plants(t, items, []);
    for (const [name, l] of items.lists) for (let i = 0; i < l.length; i += ITEM) {
      const x = l[i], y = -l[i + 2];
      assert.ok(x >= t.x0 - 0.02 && x <= t.x0 + t.size + 0.02 && y >= t.y0 - 0.02 && y <= t.y0 + t.size + 0.02, `${f} ${name}`);
      assert.ok(l[i + 5] > 0.02 && l[i + 5] < 6, `${f} ${name} height ${l[i + 5]}`);
      assert.ok(PLANT_ROWS[l[i + 8]], `${f} ${name} row ${l[i + 8]}`);
      count++;
    }
  }
  assert.ok(count > 5000, `${count} plants`);
});

test('wires hang between the heights of their two poles', () => {
  for (const { f, t } of tiles) for (const [ax, ay, az, bx, by, bz, sag] of t.wires) {
    assert.ok(Math.hypot(bx - ax, by - ay) < 95, `${f} span`);
    assert.ok(Math.abs(az - bz) < 15 && sag >= 0 && sag < 4, `${f} heights ${az} ${bz}, sag ${sag}`);
  }
});

test('no pipe or box on a wall runs across a window', () => {
  for (const { t } of tiles) for (const b of t.buildings) for (const [e, at, up, kind] of (b.parts ?? []) as [number, number, number, string][]) {
    const tall = /^(drain|duct)/.test(kind);
    const over = (b.openings as [number, number, number, number, number, string][]).find((o) => o[0] === e && Math.abs(o[1] - at) < o[3] / 2 + 0.05 && (tall || Math.abs(o[2] - up) < o[4] / 2));
    assert.ok(!over, `house ${b.id}: ${kind} at ${at} on edge ${e}`);
  }
});

test('nearly every raised door has steps', () => {
  const raised = tiles.flatMap(({ t }) => t.buildings).filter((b) => b.doorAt && b.base - b.doorAt[4] > 0.5), without = raised.filter((b) => b.doorAt![5] === 2);
  assert.ok(raised.length > 200 && without.length < raised.length * 0.1, `${without.length} of ${raised.length} doors have no steps`);
});

test('no front door stands over a window', () => {
  const bad = tiles.flatMap(({ t }) => t.buildings).filter((b) => b.door && b.openings.some(([e, at, y, w, h]) => e === b.door![0] && +y - +h / 2 < 2.1 && Math.abs(+at - b.door![1]) < +w / 2 + 0.45));
  assert.deepEqual(bad.map((b) => b.id), []);
});

test('the leaves of a bush stay on their side of a garden wall', () => {
  const bad: string[] = [];
  for (const { t } of tiles) {
    const items = new Items(), walls = t.fences.flatMap((f) => f.pts.slice(1).map((b, i) => [f.pts[i], b]));
    plants(t, items, []);
    const l = items.lists.get('bush') ?? [];
    for (let i = 0; i < l.length; i += ITEM) {
      // Three.js frame, and the shortest leaves reach 1.17 times the width from the stem
      const x = l[i], y = -l[i + 2], reach = l[i + 4] * 1.17;
      const d = Math.min(...walls.map(([a, b]) => { const ux = b[0] - a[0], uy = b[1] - a[1], k = Math.max(0, Math.min(1, ((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy || 1))); return Math.hypot(a[0] + ux * k - x, a[1] + uy * k - y); }));
      if (d < reach) bad.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('speed bumps lie across the road and guard rails follow the land', () => {
  let bumps = 0, rails = 0;
  for (const { f, t } of tiles) {
    for (const [, , dx, dy, ax, ay, bx, by] of t.bumps) { const w = Math.hypot(bx - ax, by - ay); bumps++; assert.ok(w > 2.5 && w < 13 && Math.abs(((bx - ax) * dx + (by - ay) * dy) / w) < 0.5, `${f} bump ${w} m wide`); }
    for (const [, , , , , slope] of t.props.guard_rail ?? []) { rails++; assert.ok(Math.abs(slope) < 0.35, `${f} rail slope ${slope}`); }
  }
  assert.ok(bumps > 200 && rails > 200, `${bumps} bumps, ${rails} rails`);
});

test('playground things stand on their floor and no plant grows through it', () => {
  let floors = 0, things = 0;
  for (const { f, t } of tiles) {
    const heights = new Map<string, number>();
    for (const [name, l] of Object.entries(t.layers)) if (name.startsWith('floor:')) { floors++; const p = new Int16Array(bytes(l.pos).buffer); for (let i = 0; i < p.length; i += 3) heights.set(`${Math.round(p[i] / 400)},${Math.round(p[i + 1] / 400)}`, p[i + 2] / 100); }
    for (const name of ['seesaw', 'carousel', 'swing_frame', 'bball_hoop']) for (const [x, y, z] of t.props[name] ?? []) {
      const floor = heights.get(`${Math.round((x - t.x0) / 4)},${Math.round((y - t.y0) / 4)}`);
      if (floor !== undefined) { things++; assert.ok(Math.abs(z - floor) < 0.5, `${f} ${name} is ${(z - floor).toFixed(2)} m off its floor`); }
    }
  }
  assert.ok(floors > 60 && things > 40, `${floors} floors, ${things} things`);
});
