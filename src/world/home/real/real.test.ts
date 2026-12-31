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

test('there is room to walk to every door of a known house', () => {
  const STEP = 0.1, BODY = 0.27;
  for (const h of homes) {
    const s = REAL[h.id]!, p = realPlan(h, s);
    for (let k = 0; k < p.floors; k++) {
      // The floor as squares: free where a person fits between walls and furniture.
      const solid: { u0: number; u1: number; v0: number; v1: number }[] = [];
      s.things.forEach(([on, uw, vw, turn, piece, up = 0]) => {
        if (on !== k || up > 0.9 || piece.h < 0.1) return;
        const u = s.along * (uw - s.door[0]), v = s.inward * (vw - s.door[1]), nu = s.along * Math.sin((turn * Math.PI) / 2), nv = s.inward * Math.cos((turn * Math.PI) / 2), side = Math.abs(nu) > 0.5, cu = u + (nu * piece.d) / 2, cv = v + (nv * piece.d) / 2, a = (side ? piece.d : piece.w) / 2, b = (side ? piece.w : piece.d) / 2;
        solid.push({ u0: cu - a, u1: cu + a, v0: cv - b, v1: cv + b });
      });
      for (const w of p.partitions) if (w.k === k) { const cut = [w.from, ...w.doors.filter((d) => d.z0 < 0.3).flatMap((d) => [d.t - d.w / 2, d.t + d.w / 2]).sort((a, b) => a - b), w.to]; for (let i = 0; i < cut.length; i += 2) if (cut[i + 1] - cut[i] > 0.02) solid.push(w.along === 'v' ? { u0: w.at - 0.05, u1: w.at + 0.05, v0: cut[i], v1: cut[i + 1] } : { u0: cut[i], u1: cut[i + 1], v0: w.at - 0.05, v1: w.at + 0.05 }); }
      const free = (u: number, v: number) => within(p.ring, u, v) && !solid.some((q) => Math.hypot(Math.max(q.u0 - u, 0, u - q.u1), Math.max(q.v0 - v, 0, v - q.v1)) < BODY);
      const doors = p.partitions.filter((w) => w.k === k).flatMap((w) => w.doors.filter((d) => d.z0 < 0.3).map((d): [number, number] => (w.along === 'v' ? [w.at, d.t] : [d.t, w.at])));
      if (doors.length < 2) continue;
      const seen = new Set<string>(), key = (i: number, j: number) => `${i},${j}`, at0 = doors[0], todo: [number, number][] = [[0, 0]]; seen.add(key(0, 0));
      while (todo.length) { const [i, j] = todo.pop()!; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = key(i + a, j + b); if (!seen.has(n) && free(at0[0] + (i + a) * STEP, at0[1] + (j + b) * STEP)) { seen.add(n); todo.push([i + a, j + b]); } } }
      for (const [u, v] of doors) assert.ok([-1, 0, 1].some((a) => [-1, 0, 1].some((b) => seen.has(key(Math.round((u - at0[0]) / STEP) + a, Math.round((v - at0[1]) / STEP) + b)))), `${h.id}: no way to the door at ${(s.along * u + s.door[0]).toFixed(1)}, ${(s.inward * v + s.door[1]).toFixed(1)} on storey ${k}`);
    }
  }
});
