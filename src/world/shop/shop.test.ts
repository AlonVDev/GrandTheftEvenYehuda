import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildHome } from '../home/home.ts';
import { realPlan } from '../home/real/spec.ts';
import { type ShopRoom, layout } from './layout.ts';
import { LIFT, STOOP, placed, shopHome, shopReal, stoop, stoopSteps } from './room.ts';

const shops = (JSON.parse(readFileSync('data/facts/shoprooms.json', 'utf8')) as { shops: ShopRoom[] }).shops;

test('every shop can be built, and is light enough', () => {
  let most = 0, phone = 0;
  shops.forEach((s, i) => { const h = shopHome(s, i), b = buildHome(h, true); most = Math.max(most, b.inside.idx.length / 3); assert.ok(b.lit && b.suns.length >= 9, s.name); const l = buildHome(h, false).inside.idx.length / 3; phone = Math.max(phone, l); });
  assert.ok(most < 190000, `${most}`); assert.ok(phone < 60000, `${phone}`);
});

test('nothing stands in the wall, in the way in, or where one pays', () => {
  const bad: string[] = [];
  shops.forEach((s, i) => {
    const l = layout(s), p = realPlan(shopHome(s, i), shopReal(s));
    assert.ok(p.faces.some((f) => f.holes.some((q) => q.kind === 'front')), `${s.name} has no door`);
    for (const [u, v, turn, piece, up = 0] of l.things) {
      const c = Math.round(Math.cos((turn * Math.PI) / 2)), n = Math.round(Math.sin((turn * Math.PI) / 2)), mu = u + (n * piece.d) / 2, mv = v + (c * piece.d) / 2, hu = (c ? piece.w : piece.d) / 2, hv = (c ? piece.d : piece.w) / 2, at = `${s.name} (${s.kind}): ${piece.w.toFixed(2)} x ${piece.d} at ${u.toFixed(2)}, ${v.toFixed(2)}`;
      if (mu - hu < s.from + 0.1 || mu + hu > s.to - 0.1 || mv - hv < 0.1 || mv + hv > s.deep - 0.1) bad.push(`${at} in the wall`);
      const hits = (a: number, b: number, r: number) => up < 1.8 && Math.abs(a - mu) < hu + r && Math.abs(b - mv) < hv + r;
      if (hits(0, 0.5, 0.3)) bad.push(`${at} in the door`);
      if (hits(l.pay[0], l.pay[1], 0.12)) bad.push(`${at} where one pays`);
      for (const [a, b] of l.staff) if (hits(a, b, 0.05) && piece.h > 1.2) bad.push(`${at} where somebody serves`);
    }
  });
  assert.deepEqual(bad.slice(0, 20), []);
});

/** Whether a person gets from the door to where he pays: a walk over a grid of 15 cm. */
test('one can walk from the door to the till', () => {
  const shut: string[] = [];
  shops.forEach((s) => {
    const l = layout(s), G = 0.15, blocks = l.things.filter(([, , , p, up = 0]) => up < 1.8 && p.h > 0.1).map(([u, v, turn, p]) => { const c = Math.abs(Math.round(Math.cos((turn * Math.PI) / 2))), n = Math.round(Math.sin((turn * Math.PI) / 2)), m = Math.round(Math.cos((turn * Math.PI) / 2)); return [u + (n * p.d) / 2, v + (m * p.d) / 2, (c ? p.w : p.d) / 2 + 0.27, (c ? p.d : p.w) / 2 + 0.27]; });
    const free = (u: number, v: number) => u > s.from + 0.5 && u < s.to - 0.5 && v > 0.4 && v < s.deep - 0.5 && !blocks.some(([a, b, x, y]) => Math.abs(u - a) < x && Math.abs(v - b) < y), seen = new Set<string>(), queue: [number, number][] = [[0, 4]]; let near = 99;
    while (queue.length) { const [i, j] = queue.pop()!, k = `${i} ${j}`; if (seen.has(k) || !free(i * G, j * G)) continue; seen.add(k); near = Math.min(near, Math.hypot(i * G - l.pay[0], j * G - l.pay[1])); queue.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]); }
    if (near > 1) shut.push(`${s.name} (${s.kind}) ${near.toFixed(1)}`);
  });
  assert.deepEqual(shut, []);
});

test('the frame of a shop is that of the plan', () => { const s = shops[0], p = realPlan(shopHome(s, 0), shopReal(s)), [x, y] = placed(s, 1, 2); assert.ok(Math.hypot(p.ox + 1 * p.c - 2 * p.s - x, p.oy + 1 * p.s + 2 * p.c - y) < 0.01); });

test('a door over the pavement gets steps that one can walk up, and a level one none', () => {
  const s = shops[0]; assert.equal(stoop(s, 0.02), null); assert.equal(stoopSteps(0.5), 3);
  for (const rise of [0.1, 0.35, 0.7, 1.2]) {
    const q = stoop(s, rise)!, y = [...q.pos].filter((_, i) => i % 3 === 1); assert.ok(Math.abs(Math.max(...y) - s.base - LIFT) < 1e-4 && Math.min(...y) < s.base + LIFT - rise);
    assert.ok(Math.atan2(rise, stoopSteps(rise) * STOOP.tread) < Math.PI / 5);
  }
});
