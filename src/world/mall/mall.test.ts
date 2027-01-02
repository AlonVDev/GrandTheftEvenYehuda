import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layout } from '../shop/layout.ts';
import { buildMall } from './mall.ts';
import { M, MALL, ceilingOf, floorOf, inPlan } from './site.ts';
import { SIGNS } from './signs.ts';
import { STAIRS } from './stairs.ts';

const rect = (w: number, d: number, turn: number, u: number, v: number) => { const c = Math.round(Math.cos((turn * Math.PI) / 2)), n = Math.round(Math.sin((turn * Math.PI) / 2)); return { u: u + (n * d) / 2, v: v + (c * d) / 2, hu: (c ? w : d) / 2, hv: (c ? d : w) / 2 }; };

test('the mall can be built, and is light enough', () => {
  for (const [fine, hall, shops] of [[true, 60000, 230000], [false, 25000, 50000]] as const) {
    const b = buildMall(fine, fine), sum = b.mall.shops.reduce((a, s) => a + s.inside.idx.length / 3, 0);
    assert.ok(b.inside.idx.length / 3 < hall, `hall ${b.inside.idx.length / 3}`); assert.ok(sum < shops, `shops ${sum}`); assert.equal(b.mall.shops.length, MALL.shops.length);
    for (const a of [b.inside.pos, b.solid.pos, b.mall.glass, ...b.mall.shops.map((s) => s.inside.pos)]) assert.ok(a.every((x) => Number.isFinite(x)));
    // Each room has its own height, and stays under its ceiling.
    MALL.shops.forEach((s, i) => { const p = b.mall.shops[i].inside.pos; let top = 0; for (let k = 1; k < p.length; k += 3) top = Math.max(top, p[k]); assert.ok(top < MALL.floor + floorOf(s) + ceilingOf(s) + 0.1, `${s.name} ${top}`); });
  }
});

test('the rooms of the mall do not reach into each other', () => {
  const shapes = MALL.shops.map((s) => ({ s, z: floorOf(s), p: [[s.from, 0], [s.to, 0], [s.to, s.deep], [s.from, s.deep]].map(([u, v]) => inPlan(s, u, v)) }));
  const apart = (a: number[][], b: number[][]) => [a, b].some((q) => q.some((p, i) => { const r = q[(i + 1) % 4], n = [r[1] - p[1], p[0] - r[0]], of = (w: number[][]) => w.map((c) => c[0] * n[0] + c[1] * n[1]), x = of(a), y = of(b), e = 0.05 * Math.hypot(n[0], n[1]); return Math.min(...x) > Math.max(...y) - e || Math.min(...y) > Math.max(...x) - e; }));
  shapes.forEach((a, i) => shapes.slice(i + 1).forEach((b) => assert.ok(a.z !== b.z || apart(a.p, b.p), `${a.s.name} and ${b.s.name}`)));
  for (const a of shapes) for (const [u, v] of a.p) assert.ok(a.z || Math.max(Math.abs(u), Math.abs(v)) > 9.5, `${a.s.name} stands in the corridor`);
});

test('in every shop of the mall one gets from the door to the till', () => {
  const bad: string[] = [];
  for (const s of MALL.shops) {
    const l = layout(s), G = 0.1, low = l.things.filter(([, , , p, up = 0]) => up < 1.8 && p.h > 0.1).map(([u, v, t, p]) => rect(p.w, p.d, t, u, v));
    for (const [u, v, t, p] of l.things) { const r = rect(p.w, p.d, t, u, v); if (r.u - r.hu < s.from - 0.01 || r.u + r.hu > s.to + 0.01 || r.v - r.hv < 0 || r.v + r.hv > s.deep + 0.01) bad.push(`${s.name}: ${p.w} x ${p.d} at ${u.toFixed(1)}, ${v.toFixed(1)} in the wall`); }
    const free = (u: number, v: number) => u > s.from + 0.3 && u < s.to - 0.3 && v < s.deep - 0.3 && !low.some((r) => Math.abs(u - r.u) < r.hu + 0.28 && Math.abs(v - r.v) < r.hv + 0.28), seen = new Set<string>(), queue: [number, number][] = [[0, 1]]; let near = Infinity;
    while (queue.length) { const [i, j] = queue.pop()!, k = `${i} ${j}`; if (j < 1 || seen.has(k) || !free(i * G, j * G)) continue; seen.add(k); near = Math.min(near, Math.hypot(i * G - l.pay[0], j * G - l.pay[1])); queue.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]); }
    if (near > 1) bad.push(`${s.name}: ${near.toFixed(1)} m from the till`); if (!l.staff.length) bad.push(`${s.name}: nobody serves`);
  }
  assert.deepEqual(bad, []);
});

test('the stairs are as steep as real ones and end at the cinema', () => {
  const rise = M.one / (STAIRS.first + STAIRS.second); assert.ok(rise > 0.14 && rise < 0.18, `${rise}`); assert.ok(2 * rise + STAIRS.tread > 0.58 && 2 * rise + STAIRS.tread < 0.66);
  const c = MALL.shops.find((s) => s.kind === 'cinema')!, [u, v] = inPlan(c, 0, 0); assert.ok(u < STAIRS.end && Math.abs(v - STAIRS.v) < 0.5); assert.ok(Math.abs(floorOf(c) - M.one) < 0.02);
});

test('signs hang inside the mall', () => { for (const s of SIGNS) { assert.ok(s.u > -23 && s.u < 18 && s.v > -20 && s.v < 20 && s.z > 0 && s.z < M.high, `${s.art} ${s.text ?? ''}`); assert.ok(Math.hypot(s.nu, s.nv) > 0.9); } });
