// Grows a tree the way trees do: points of light hang in the room of its crown, every twig reaches for those nearest to it, and a
// bough is as thick as all it carries. The same skeleton gives the near, middle and far model. Numbers only: no Three.js here.
import type { Kind } from './treekinds.ts';

type V = [number, number, number];
/** Metres between two points of a branch; how far a twig sees light, and how close it must come to use it up. */
const STEP = 0.27, SEES = 2.3, USED = 0.5, LIGHTS = 330, ROUNDS = 70;
/** Radius of a trunk, as the collision in the physics world has it, and of a tip. */
export const TRUNK = 0.24;
const TIP = 0.011, CARRY = 2.25;
/** Of v along a branch for a metre, so that the picture of the bark is as long as it is wide (its repeat is in assets.ts). */
const GRAIN = 9;
/** How far trunk and roots go below the ground, for slopes. */
const BELOW = 0.3;

export interface Soup { pos: number[]; nor: number[]; uv: number[]; col: number[]; idx: number[] }
/** One level of detail. */
export interface Detail { /** Branches thinner than this are left out; every n-th point of a branch is used; sides of the trunk. */ thin: number; skip: number; sides: number; /** Sprigs, their size in metres, whether they are folded and bent; single leaves. */ sprigs: number; size: number; bent: boolean; leaves: number; /** Sides and steps of a root. */ root: [number, number] }
export const NEAR: Detail = { thin: 0.0125, skip: 1, sides: 16, sprigs: 2300, size: 0.62, bent: true, leaves: 1500, root: [7, 9] };
export const MID: Detail = { thin: 0.024, skip: 2, sides: 9, sprigs: 1750, size: 0.74, bent: false, leaves: 0, root: [5, 6] };
export const FAR: Detail = { thin: 0.042, skip: 3, sides: 6, sprigs: 720, size: 1.1, bent: false, leaves: 0, root: [3, 4] };

const empty = (): Soup => ({ pos: [], nor: [], uv: [], col: [], idx: [] });
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: V) => Math.hypot(a[0], a[1], a[2]), unit = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function dice(seed: number) { let s = (seed * 7919 + 17) % 2147483647; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

export interface Skeleton { at: V[]; from: number[]; r: number[]; kids: number[][]; /** Points that carry leaves. */ twigs: number[]; kind: Kind; seed: number }

/** 0 in the middle of the crown, 1 on its skin. */
function depth(k: Kind, p: V): number {
  const y = p[1] - k.mid, a = Math.atan2(p[2], p[0]), lump = 1 - k.lumps * 0.34 * (0.5 + 0.5 * Math.sin(a * 3 + p[1] * 1.9) * Math.cos(a * 2 - p[1] * 1.3));
  return Math.hypot(p[0] / (k.wide * lump), p[2] / (k.wide * lump), y / (y > 0 ? k.up * (0.6 + 0.4 * lump) : k.down * (1 - 0.45 * k.flat)));
}

export function grow(kind: Kind, seed: number): Skeleton {
  const rnd = dice(seed), at: V[] = [], from: number[] = [], kids: number[][] = [], lights: V[] = [];
  const point = (p: V, parent: number) => { at.push(p); from.push(parent); kids.push([]); if (parent >= 0) kids[parent].push(at.length - 1); return at.length - 1; };
  point([0, 0, 0], -1);
  // The trunk, or several from one foot, each leaning its own way.
  for (let s = 0; s < kind.stems; s++) {
    const a = ((s + rnd() * 0.5) / kind.stems) * Math.PI * 2, out = kind.stems > 1 ? kind.spread : 0, top = kind.fork * (0.85 + rnd() * 0.3), turn = rnd() * 6.28; let last = 0;
    for (let y = STEP; y <= top; y += STEP) { const t = y / top, w = kind.crooked * 0.13 * Math.sin(t * 4.2 + turn) * t; last = point([Math.cos(a) * out * t ** 0.8 + w * Math.cos(turn), y, Math.sin(a) * out * t ** 0.8 + w * Math.sin(turn)], last); }
  }
  for (let tries = 0; lights.length < LIGHTS && tries < LIGHTS * 40; tries++) {
    const p: V = [(rnd() * 2 - 1) * kind.wide, kind.mid - kind.down + rnd() * (kind.up + kind.down), (rnd() * 2 - 1) * kind.wide], d = depth(kind, p);
    // Most leaves hang near the skin of the crown, where the light is.
    if (d < 1 && rnd() < 0.12 + 0.88 * d * d) lights.push(p);
  }
  const best = lights.map(() => ({ d: Infinity, i: 0 }));
  let fresh = 0;
  for (let round = 0; round < ROUNDS && lights.length; round++) {
    for (let j = 0; j < lights.length; j++) for (let i = fresh; i < at.length; i++) { const d = len(sub(lights[j], at[i])); if (d < best[j].d) best[j] = { d, i }; }
    for (let j = lights.length - 1; j >= 0; j--) if (best[j].d < USED) { lights.splice(j, 1); best.splice(j, 1); }
    const pull = new Map<number, V>(); let near = Infinity; for (const b of best) near = Math.min(near, b.d);
    // Before the crown is reached the nearest light pulls, from any distance.
    lights.forEach((l, j) => { const b = best[j]; if (b.d < Math.max(SEES, near + 0.3)) pull.set(b.i, add(pull.get(b.i) ?? [0, 0, 0], unit(sub(l, at[b.i])))); });
    fresh = at.length;
    for (const [i, way] of pull) {
      if (kids[i].length > 3) continue;
      const w = kind.crooked * 0.42, dir = unit(add(add(unit(way), [0, kind.rise, 0]), [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], w)); point(add(at[i], dir, STEP), i);
    }
    if (at.length === fresh) break;
  }
  const r = at.map(() => 0), twigs: number[] = [], tips = at.map(() => 0);
  for (let i = at.length - 1; i >= 0; i--) { r[i] = kids[i].length ? kids[i].reduce((s, c) => s + r[c] ** CARRY, 0) ** (1 / CARRY) : TIP; tips[i] = kids[i].length ? Math.max(...kids[i].map((c) => tips[c])) + 1 : 0; if (tips[i] < 4 && at[i][1] > kind.fork) twigs.push(i); }
  // As thick as the trunk of this kind is, thinner ones in proportion, the finest left as they are.
  const one = Math.max(...kids[0].map((c) => r[c])), want = (TRUNK * kind.thick * 0.82) / (kind.stems > 1 ? kind.stems ** 0.42 : 1), p = Math.log(want / TIP) / Math.log(one / TIP);
  for (let i = 0; i < r.length; i++) r[i] = TIP * (r[i] / TIP) ** p;
  return { at, from, r, kids, twigs, kind, seed };
}

/** A tube along points; `wide` gives the radius at a place round it. Returns nothing: writes into `s`. */
function tube(s: Soup, line: V[], sides: number, wide: (i: number, a: number) => number, u: number, squash = 1) {
  const n = line.length, base = s.pos.length / 3; if (n < 2) return;
  let side: V = unit(cross(Math.abs(unit(sub(line[1], line[0]))[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], sub(line[1], line[0]))), run = 0;
  for (let i = 0; i < n; i++) {
    const way = unit(sub(line[Math.min(n - 1, i + 1)], line[Math.max(0, i - 1)])); side = unit(add(side, way, -dot(side, way))); const up = cross(way, side);
    if (i) run += len(sub(line[i], line[i - 1]));
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a) * squash, out: V = add([side[0] * c, side[1] * c, side[2] * c], up, d), R = wide(i, a), p = add(line[i], out, R);
      // The slope of the folds tilts the light as well.
      const e = 0.12, k = (wide(i, a + e) - wide(i, a - e)) / (2 * e * Math.max(R, 0.004)), round: V = add([-side[0] * Math.sin(a), -side[1] * Math.sin(a), -side[2] * Math.sin(a)], up, c * squash), nn = unit(add(unit(out), round, -k));
      s.pos.push(...p); s.nor.push(...nn); s.uv.push(u + (j / sides) * Math.max(1, Math.round(wide(0, 0) * 9)), run * GRAIN);
      if (i && j < sides) { const q = base + i * (sides + 1) + j, o = q - sides - 1; s.idx.push(o, o + 1, q + 1, o, q + 1, q); }
    }
  }
}

/** Trunk, boughs and roots. Bark of one kind has whole tens added to u, by which the shader knows it. */
export function wood(t: Skeleton, d: Detail): Soup {
  const s = empty(), k = t.kind, rnd = dice(t.seed + 5), u = k.rind * 10, turn = rnd() * 6.28;
  // Where roots leave the trunk it bulges.
  const roots = Array.from({ length: k.roots }, (_, i) => ({ a: ((i + 0.25 + rnd() * 0.5) / k.roots) * Math.PI * 2, run: k.run * (0.75 + rnd() * 0.75), r: 0.055 + rnd() * 0.035, bend: (rnd() - 0.5) * 2.2, turn: rnd() * 6.28 }));
  const bulge = (a: number) => roots.reduce((m, q) => { const e = Math.abs(Math.atan2(Math.sin(a - q.a), Math.cos(a - q.a))); return Math.max(m, Math.exp(-e * e * 9)); }, 0);
  const seen = new Set<number>(), starts: [number, number][] = t.kids[0].map((c) => [0, c]);
  for (let q = 0; q < starts.length; q++) {
    const [parent, first] = starts[q], ids = [parent]; let i: number | undefined = first;
    while (i !== undefined && !seen.has(i)) {
      seen.add(i); ids.push(i); const kids: number[] = [...t.kids[i]].sort((a, b) => t.r[b] - t.r[a]); for (const c of kids.slice(1)) starts.push([i, c]); i = kids[0];
    }
    if (t.r[first] < d.thin) continue;
    // Where it gets too thin it ends; the last point always stays, or boughs would stop short of their leaves.
    const cut = ids.findIndex((v, j) => j > 1 && t.r[v] < d.thin), all = cut > 0 ? ids.slice(0, cut + 1) : ids, used = all.filter((_, j) => j % d.skip === 0 || j === all.length - 1 || (parent === 0 && j < 2)), low = parent === 0;
    const line = used.map((v) => t.at[v]), soft = line.map((p, j): V => (j && j < line.length - 1 ? [0, 1, 2].map((c) => p[c] * 0.5 + (line[j - 1][c] + line[j + 1][c]) * 0.25) as V : p));
    // The foot: more rings where it widens.
    if (low) { const a = soft[0], b = soft[1]; soft.splice(0, 1, [a[0], a[1] - BELOW, a[2]], a, ...(d.sides > 6 ? [add(a, sub(b, a), 0.3), add(a, sub(b, a), 0.62)] : [])); used.splice(0, 1, first, first, ...(d.sides > 6 ? [first, first] : [])); }
    const thick = t.r[first], sides = low ? d.sides : Math.max(3, Math.min(d.sides, Math.round(d.sides * (0.2 + thick * 4.5)))), fold = low || thick > 0.08 ? k.folds : 0;
    tube(s, soft, sides, (j, a) => {
      const base = j === 0 && !low ? thick * 1.12 : t.r[used[j]], y = soft[j][1], A = Math.PI / 2 - a, one = low ? 1 + (0.18 + 0.75 * bulge(A) * (0.5 + k.high)) * Math.exp(-Math.max(y, -0.05) / 0.2) : 1;
      return base * one * (1 + fold * (0.6 * Math.sin(a * 5 + y * 1.3 + turn) + 0.4 * Math.sin(a * 8 - y * 2.1)) + 0.05 * k.crooked * Math.sin(y * 5.1 + a * 2));
    }, u);
  }
  // Roots: out of the foot, over the ground in a bend of their own, and steeply down into it: beside a kerb they go over its edge into the street.
  for (const q of roots) for (const fork of d.sides > 6 && q.run > k.run ? [0, 1] : [0]) {
    const line: V[] = [], n = d.root[1];
    for (let i = 0; i <= n; i++) {
      const e = i / n, a = q.a + q.bend * e * e * 0.7 + (fork ? 0.75 * Math.max(0, e - 0.35) : 0) + 0.1 * Math.sin(e * 7 + q.turn), out = 0.1 + e * (q.run + 0.12), y = k.high * 0.8 * Math.max(0, 1 - e * 1.9) ** 2 + 0.018 * Math.sin(e * 11 + q.turn) * (1 - e) - 0.03 * e - 1.05 * Math.max(0, e - 0.42) ** 1.25 - (fork ? 0.02 * e : 0);
      line.push([Math.cos(a) * out, y, Math.sin(a) * out]);
    }
    tube(s, line, d.root[0], (i, a) => q.r * k.thick * (1 - 0.72 * (i / n)) * (1 + 0.12 * Math.sin(a * 3 + i)) * (fork ? 0.8 : 1), u, 1.25);
  }
  return s;
}

/** Where a single leaf lies in each cell of the sprig picture, as shares of the cell: across and up. */
const LEAF_AT: [number, number][][] = [[[0.697, 0.926], [0.426, 0.962], [0.5, 0.5]], [[0.544, 0.943], [0.445, 0.904], [0.5, 0.5]]];
/** Of a cell of the picture: where the stalk stands in each, half the width of a sprig, foot and top. */
const CELL = { half: 0.34, low: 0.01, high: 0.985 }, STALK = [[0.46, 0.45, 0.5], [0.46, 0.5, 0.55]];

/** Sprigs on the twigs, and single leaves round them. Every six numbers of the index belong to one sprig, its two halves begin with the same corner: the year takes sprigs away whole. */
export function leaves(t: Skeleton, d: Detail): Soup {
  const s = empty(), k = t.kind, rnd = dice(t.seed + 11), [cx, cy] = k.cell, U = (x: number) => (cx + STALK[cy][cx] + x * (cx === 2 && !cy ? 0.49 : CELL.half)) / 3, W = (y: number) => 1 - (cy + 1 - (CELL.low + y * (CELL.high - CELL.low))) / 2;
  const mid: V = [0, k.mid - k.down * 0.5, 0], jitter = (m: number): V => [(rnd() - 0.5) * m, (rnd() - 0.5) * m, (rnd() - 0.5) * m];
  const put = (p: V, n: V, u: number, v: number, tone: number) => { s.pos.push(...p); s.nor.push(...n); s.uv.push(u, v); s.col.push(tone, tone, tone); };
  const count = Math.round(d.sprigs * k.many), size = d.size * k.sprig;
  for (let i = 0; i < count; i++) {
    const node = t.twigs[Math.floor(((i + rnd()) / count) * t.twigs.length)], back = t.from[node], at = add(add(t.at[node], sub(t.at[back], t.at[node]), rnd()), jitter(0.3)), away = unit(sub(at, mid)), d0 = Math.min(1, depth(k, at));
    const up = unit(add(add(add(unit(sub(t.at[node], t.at[back])), away, 0.7), jitter(1.5)), [0, 0.35 - k.hang * 1.7, 0])), face = unit(add(away, jitter(1.3))), side = unit(cross(up, face)), flat = cross(side, up);
    const h = size * (0.75 + rnd() * 0.5), half = h * 0.47, n = s.pos.length / 3, normal = unit(add(add(away, flat, 0.25), [0, 0.35, 0]));
    // Dark inside and under the crown, light on its skin.
    const tone = (0.08 + 0.97 * d0 ** 3.2) * (0.42 + 0.6 * Math.min(1, Math.max(0, (at[1] - k.mid + k.down) / (k.up + k.down)) * 1.5)) * (0.86 + rnd() * 0.28), foot = add(at, up, -0.1 * h), top = add(foot, up, h);
    if (d.bent) {
      // Folded along its stalk, with the tip hanging.
      const droop = add([0, -0.16 * h, 0], flat, -0.05 * h), lift = 0.2 * h;
      put(foot, normal, U(0), W(0), tone * 0.62); put(add(top, droop), normal, U(0), W(1), tone);
      for (const x of [-1, 1]) { const nn = unit(add(normal, side, x * 0.3)); put(add(add(foot, side, x * half), flat, lift), nn, U(x), W(0), tone * 0.7); put(add(add(add(top, droop), side, x * half), flat, lift), nn, U(x), W(1), tone); }
      s.idx.push(n, n + 1, n + 3, n, n + 3, n + 2, n, n + 5, n + 1, n, n + 4, n + 5);
    } else {
      for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) put(add(add(foot, side, x * half), up, y * h), normal, U(x), W(y), tone * (y ? 1 : 0.66));
      s.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  }
  if (!k.leaf[0]) return s;
  const [lu, lv] = LEAF_AT[cy][cx], skin = t.twigs.filter((i) => depth(k, t.at[i]) > 0.62);
  for (let i = 0; i < d.leaves && skin.length; i++) {
    const node = skin[Math.floor(rnd() * skin.length)], out = unit(sub(t.at[node], mid)), at = add(add(t.at[node], out, 0.1 + rnd() * 0.34), jitter(0.5)), way = unit(add(add(out, jitter(1.6)), [0, -0.2 - k.hang, 0])), side = unit(cross(way, unit(add(out, jitter(0.8))))), flat = cross(side, way);
    const l = k.leaf[0] * (1.1 + rnd() * 0.7), w = (l * k.leaf[1]) / k.leaf[0] / 2, n = s.pos.length / 3, tone = 0.85 + rnd() * 0.4, nn = unit(add(out, flat, 0.5)), m = add(at, way, l * 0.45);
    put(at, nn, (cx + lu) / 3, 1 - (cy + 1 - lv) / 2, tone * 0.8); put(add(add(m, side, w), flat, w * 0.5), unit(add(nn, side, 0.35)), (cx + lu + 0.008) / 3, 1 - (cy + 1 - lv) / 2, tone); put(add(at, way, l), nn, (cx + lu) / 3, 1 - (cy + 1 - lv - 0.012) / 2, tone); put(add(add(m, side, -w), flat, w * 0.5), unit(add(nn, side, -0.35)), (cx + lu - 0.008) / 3, 1 - (cy + 1 - lv) / 2, tone);
    s.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  return s;
}
