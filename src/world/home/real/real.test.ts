import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { buildTile } from '../../build/tile.ts';
import type { Tile, WorldIndex } from '../../schema.gen.ts';
import { buildHome } from '../home.ts';
import { type Home, within } from '../plan.ts';
import { type Block, overlap } from '../room.ts';
import { REAL } from './index.ts';
import { realPlan } from './spec.ts';

const dir = new URL('../../../../public/world/', import.meta.url), ids = Object.keys(REAL).map(Number);
const index: WorldIndex = JSON.parse(readFileSync(new URL('index.json', dir), 'utf8'));
const homes: Home[] = readdirSync(dir).filter((f) => f.startsWith('t_')).map((f) => ({ f, t: JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as Tile })).filter(({ t }) => t.buildings.some((b) => ids.includes(b.id)))
  .flatMap(({ f, t }) => buildTile(f, { ...t, fences: [], gates: [], kerbs: [], trees: [], props: {} }, index.treeKinds).homes).filter((h) => REAL[h.id]);

test('the houses with known rooms are on the map, with all their windows', () => {
  assert.deepEqual(homes.map((h) => h.id).sort(), ids.sort());
  for (const h of homes) assert.ok(h.windows.length > 9, `${h.id}: ${h.windows.length} windows`);
});

test('one can walk from the front door into every known room', () => {
  for (const h of homes) {
    const p = realPlan(h, REAL[h.id]!), way = p.faces.flatMap((f) => f.holes.map((q) => ({ f, q }))), front = way.filter(({ q }) => q.kind === 'front'); assert.equal(front.length, 1, `${h.id}: front door`);
    const reached = new Set([p.rooms[front[0].f.room].zone]);
    // The two sides of a wall share its doorways; stairs lead to the next storey.
    for (let more = true; more; ) { more = false; for (const w of p.partitions) for (const d of w.doors) if (d.z0 < 0.3) { const l = [-0.2, 0.2].map((o) => p.rooms.find((r) => { const u = w.along === 'v' ? w.at + o : d.t, v = w.along === 'v' ? d.t : w.at + o; return r.k === w.k && u >= r.u0 && u <= r.u1 && v >= r.v0 && v <= r.v1; })!.zone); if (reached.has(l[0]) !== reached.has(l[1])) { l.forEach((z) => reached.add(z)); more = true; } } }
    for (const r of p.rooms) if (r.use !== 'void') assert.ok(reached.has(r.zone), `${h.id}: ${r.use} on storey ${r.k} is shut`);
  }
});

test('furniture stands in a room, not in another piece and not in a doorway', () => {
  for (const h of homes) {
    const s = REAL[h.id]!, p = realPlan(h, s), blocks: { k: number; i: number; b: Block }[] = [];
    s.things.forEach(([k, uw, vw, turn, piece, up = 0], i) => {
      if (up > 0.9 || piece.h < 0.1) return;
      const u = s.along * (uw - s.door[0]), v = s.inward * (vw - s.door[1]), nu = s.along * Math.sin((turn * Math.PI) / 2), nv = s.inward * Math.cos((turn * Math.PI) / 2), b: Block = { u: u + (nu * piece.d) / 2, v: v + (nv * piece.d) / 2, hu: piece.w / 2 - 0.04, hv: piece.d / 2 - 0.04, du: -nv, dv: nu };
      const r = p.rooms.find((q) => q.k === k && b.u > q.u0 && b.u < q.u1 && b.v > q.v0 && b.v < q.v1); assert.ok(r && r.use !== 'void' && within(p.ring, b.u, b.v), `${h.id}: piece ${i} is in no room`);
      for (const o of blocks) if (o.k === k) assert.ok(!overlap(o.b, b), `${h.id}: pieces ${o.i} and ${i} on storey ${k}`);
      for (const f of p.faces) if (f.k === k) for (const q of f.holes) if (q.kind !== 'window' && q.z0 < 0.3) assert.ok(!overlap(b, { u: f.u + f.du * q.t + f.nu * 0.3, v: f.v + f.dv * q.t + f.nv * 0.3, hu: q.w / 2 - 0.05, hv: 0.28, du: f.du, dv: f.dv }), `${h.id}: piece ${i} stands in a doorway of storey ${k}`);
      blocks.push({ k, i, b });
    });
    assert.ok(buildHome(h, true).inside.idx.length / 3 < 130000);
  }
});
