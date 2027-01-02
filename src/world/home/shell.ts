// The bare house: floors, ceilings, walls with their openings, doorways and stairs, as pictures and as solid parts.
import { ShapeUtils, Vector2 } from 'three';
import { type RGB, Solid, rgb } from '../build/mesh.ts';
import type { XY } from '../geom.ts';
import type { Paint, Stuff, V } from './paint.ts';
import { type Face, HOME, type Hole, type Partition, type Plan, type Room, type Use, within } from './plan.ts';

export interface Style { walls: RGB[]; accent: RGB; wood: RGB; floor: Stuff; wet: Stuff; kids: RGB; /** Frames round the doors inside, where they are not white. */ trim?: RGB; /** What the steps are made of. */ steps?: Stuff; /** Walls painted without a grain. */ smooth?: true }
const WHITE = rgb('#f4f2ec'), PALE = rgb('#f1eee6'), TRIM = PALE, STONE = rgb('#d9d2c4'), CEILING = rgb('#f7f6f2'), SHUT = rgb('#d8d4ca'), TILED: Stuff = { c: rgb('#e8ecea'), look: 'small', gloss: 0.35 };
const WET = new Set<Use>(['bath', 'laundry']);
/** Metres between the corners that carry the light. */
const GRID = { fine: 0.75, coarse: 1.7 };

const pick = <T>(l: readonly T[], x: number) => l[Math.floor((((x % 1) + 1) % 1) * l.length)];
export function styleOf(seed: number): Style {
  const wood = rgb(pick(['#b2946f', '#84664c', '#cbb596', '#67503e', '#9c8468'], seed * 7.3)), warm = pick([['#f3efe6', '#efe9dc'], ['#f4f3ef', '#eceae4'], ['#f1ece2', '#e9e2d2'], ['#eff1ee', '#e6eae6']], seed * 3.1).map(rgb);
  const planks = seed * 5.7 % 1 > 0.62;
  return { wood, walls: warm, accent: rgb(pick(['#8fa39a', '#a9b7c2', '#c8a58c', '#7d8a93', '#b9b08f', '#c9b7a4', '#6f8791'], seed * 11.9)), kids: rgb(pick(['#bcd3e4', '#f0d6dd', '#d7e6c6', '#f3e4b8'], seed * 17.3)),
    floor: planks ? { c: wood, look: 'planks', gloss: 0.22 } : { c: rgb(pick(['#e4ddd0', '#d9d5cc', '#ece6da', '#cfc6b8'], seed * 13.7)), look: 'tiles', gloss: 0.4 }, wet: { c: rgb(pick(['#dfe6e6', '#e9e4da', '#c9d3d3', '#d8cfc0'], seed * 19.1)), look: 'small', gloss: 0.45 } };
}
export const wallOf = (st: Style, r: Room, i: number): RGB => r.wall ?? (r.use === 'kids' ? st.kids : r.use === 'master' && i % 2 ? st.accent : r.open ? st.walls[0] : pick(st.walls, i * 0.37));

/** One wall of many living rooms and main bedrooms is clad in stone or battens: the longest without an opening. Houses whose rooms are known have what they really have. */
export function clad(p: Plan, st: Style, seed: number): Map<Face, Stuff> {
  const out = new Map<Face, Stuff>();
  p.rooms.forEach((r, i) => {
    const x = (seed * 23.7 + i * 0.41) % 1; if (r.wall || (r.use !== 'living' && r.use !== 'master') || x > 0.72) return;
    const f = p.faces.filter((q) => q.room === i && !q.high && !q.holes.length && q.l > 2.4 && q.l < 7).sort((a, b) => b.l - a.l)[0]; if (!f) return;
    out.set(f, r.use === 'living' && x < 0.45 ? { c: rgb(pick(['#efe6d6', '#d9d3c8', '#c9bca8', '#b9b6b0'], seed * 29.3)), look: 'cladding' } : { c: st.wood, look: 'slats' });
  });
  return out;
}

type Poly = XY[];
/** The part of a convex shape on one side of a line u = at or v = at. */
function half(p: Poly, axis: 0 | 1, at: number, above: boolean): Poly {
  const out: Poly = [], ok = (q: XY) => (above ? q[axis] >= at - 1e-9 : q[axis] <= at + 1e-9);
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if (ok(a)) out.push(a); if (ok(a) !== ok(b)) { const k = (at - a[axis]) / (b[axis] - a[axis]); const q: XY = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; q[axis] = at; out.push(q); } });
  return out;
}
export function pieces(p: Poly, r: { u0: number; v0: number; u1: number; v1: number }, step: number, found: (p: Poly) => void) {
  const c = half(half(half(half(p, 0, r.u0, true), 0, r.u1, false), 1, r.v0, true), 1, r.v1, false); if (c.length < 3) return;
  const nu = Math.max(1, Math.ceil((r.u1 - r.u0) / step)), nv = Math.max(1, Math.ceil((r.v1 - r.v0) / step));
  for (let i = 0; i < nu; i++) {
    const a = half(half(c, 0, r.u0 + ((r.u1 - r.u0) * i) / nu, true), 0, r.u0 + ((r.u1 - r.u0) * (i + 1)) / nu, false); if (a.length < 3) continue;
    for (let j = 0; j < nv; j++) { const b = half(half(a, 1, r.v0 + ((r.v1 - r.v0) * j) / nv, true), 1, r.v0 + ((r.v1 - r.v0) * (j + 1)) / nv, false); if (b.length > 2) found(b); }
  }
}

/** Data frame, for what one bumps into. */
export class Body {
  readonly solid = new Solid();
  private readonly p: Plan;
  private readonly base: number;
  constructor(p: Plan, base: number) { this.p = p; this.base = base;}
  at(q: V): V { const { p } = this; return [p.ox + q[0] * p.c - q[1] * p.s, p.oy + q[0] * p.s + q[1] * p.c, this.base + q[2]]; }
  quad(a: V, b: V, c: V, d: V) { this.solid.quad(this.at(a), this.at(b), this.at(c), this.at(d)); }
  /** An upright block: middle, half sizes, direction of its length, bottom and top. */
  box(u: number, v: number, hu: number, hv: number, du: number, dv: number, z0: number, z1: number) {
    const c = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => [u + du * hu * x - dv * hv * y, v + dv * hu * x + du * hv * y] as const);
    c.forEach((a, i) => { const b = c[(i + 1) % 4]; this.quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]); });
    this.quad([...c[0], z1], [...c[1], z1], [...c[2], z1], [...c[3], z1]);
  }
}

export function shell(p: Plan, st: Style, paint: Paint, body: Body, fine: boolean, own: Map<Face, Stuff> = new Map()) {
  const step = fine ? GRID.fine : GRID.coarse, pts = p.ring.map(([u, v]) => new Vector2(u, v)), tris = ShapeUtils.triangulateShape(pts, []).map((t) => t.map((i) => p.ring[i]) as Poly).map((t) => (ShapeUtils.area(t.map(([x, y]) => new Vector2(x, y))) < 0 ? [...t].reverse() : t));
  const high = p.storey - HOME.slab;
  p.rooms.forEach((r, i) => {
    if (r.k >= p.floors || r.use === 'void') return;
    paint.room = i; const z = r.k * p.storey, core = r.use === 'stairs', stuff = r.floor ?? (WET.has(r.use) ? st.wet : st.floor), rect = r;
    for (const t of tris) pieces(t, rect, step, (q) => {
      if (!core || r.k === 0) { paint.face(q.map(([u, v]) => [u, v, z] as V), stuff, undefined, [0, 0, 1]); }
      if (r.vault ? false : !core || r.lid || r.k === p.floors - 1) paint.face([...q].reverse().map(([u, v]) => [u, v, z + high] as V), { c: CEILING, look: 'plaster' }, undefined, [0, 0, -1]);
    });
    for (const t of tris) pieces(t, rect, 99, (q) => { if (!core || r.k === 0) for (let j = 1; j < q.length - 1; j++) body.quad([...q[0], z], [...q[j], z], [...q[j + 1], z], [...q[j + 1], z]); });
  });
  for (const r of p.rooms) if (r.vault) vault(r, p, st, paint, high);
  for (const f of p.faces) { const r = p.rooms[f.room]; if (f.k < p.floors && r.use !== 'void') wall(f, p, r, wallOf(st, r, f.room), paint, body, step, Math.min(high, f.high ?? high), own.get(f)); }
  // Walls between two rooms are as thick as they look, and doorways have a frame.
  for (const w of p.partitions) if (w.k < p.floors) {
    const z = w.k * p.storey, top = z + (w.high ?? high), cut = [w.from, ...w.doors.filter((d) => d.z0 < 0.3).flatMap((d) => [d.t - d.w / 2, d.t + d.w / 2]).sort((a, b) => a - b), w.to];
    for (let i = 0; i < cut.length; i += 2) if (cut[i + 1] - cut[i] > 0.02) { const m = (cut[i] + cut[i + 1]) / 2, l = (cut[i + 1] - cut[i]) / 2; if (w.along === 'v') body.box(w.at, m, HOME.part / 2, l, 1, 0, z, top); else body.box(m, w.at, l, HOME.part / 2, 1, 0, z, top); }
    if (w.high) rim(w, z + w.high, st, paint);
    for (const d of w.doors) if (d.kind === 'gap') reveal(w, d, z, Math.min(d.z1, w.high ?? high), high, paint); else casing(w.along === 'v' ? [w.at, d.t] : [d.t, w.at], w.along, d.w, z, paint, p, st.trim);
  }
  corners(p, st, paint, high);
  if (p.stairs) stairs(p, st, paint, body);
  if (p.flights) flights(p, st, paint, body, high);
}

const along = (w: Partition, t: number, out: number, z: number): V => (w.along === 'v' ? [w.at + out, t, z] : [t, w.at + out, z]);
/** Where walls end or turn, their thickness shows: a post fills the corner, each side in the colour of its room. */
function corners(p: Plan, st: Style, paint: Paint, high: number) {
  const ends = new Map<string, { u: number; v: number; k: number; top: number }>(), o = HOME.part / 2 - 0.001;
  for (const w of p.partitions) if (w.k < p.floors) for (const t of [w.from, w.to]) { const [u, v] = w.along === 'v' ? [w.at, t] : [t, w.at], key = `${w.k} ${u.toFixed(2)} ${v.toFixed(2)}`, top = Math.max(w.high ?? high, ends.get(key)?.top ?? 0); ends.set(key, { u, v, k: w.k, top }); }
  for (const { u, v, k, top } of ends.values()) {
    // In an outer wall there is nothing to fill.
    if (p.ring.some((a, i) => { const b = p.ring[(i + 1) % p.ring.length], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((u - a[0]) * dx + (v - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(a[0] + dx * t - u, a[1] + dy * t - v) < HOME.part; })) continue;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const i = p.rooms.findIndex((r) => r.k === k && u + a * 0.09 + b * 0.02 > r.u0 && u + a * 0.09 + b * 0.02 < r.u1 && v + b * 0.09 + a * 0.02 > r.v0 && v + b * 0.09 + a * 0.02 < r.v1); if (i < 0 || p.rooms[i].use === 'void') continue;
      const z = k * p.storey, at = (s: number, h: number): V => [u + a * o + b * o * s, v + b * o + a * o * s, z + h]; paint.room = i; paint.face([at(-1, 0), at(1, 0), at(1, top), at(-1, top)], { c: wallOf(st, p.rooms[i], i), look: p.rooms[i].smooth ? undefined : 'plaster' }, undefined, [a, b, 0]);
    }
  }
}
/** The wooden top of a low wall, and its ends. */
function rim(w: Partition, z: number, st: Style, paint: Paint) {
  const o = HOME.part / 2 + 0.025, m: Stuff = { c: st.wood, look: 'wood', gloss: 0.2 }, n = (a: number, b: number): V => (w.along === 'v' ? [b, a, 0] : [a, b, 0]);
  paint.face([along(w, w.from - 0.02, -o, z + 0.04), along(w, w.to + 0.02, -o, z + 0.04), along(w, w.to + 0.02, o, z + 0.04), along(w, w.from - 0.02, o, z + 0.04)], m, undefined, [0, 0, 1]);
  for (const s of [-1, 1]) { paint.face([along(w, w.from - 0.02, s * o, z - 0.01), along(w, w.to + 0.02, s * o, z - 0.01), along(w, w.to + 0.02, s * o, z + 0.04), along(w, w.from - 0.02, s * o, z + 0.04)], m, undefined, n(0, s)); const t = s < 0 ? w.from : w.to, b = z - w.high!; paint.face([along(w, t, -HOME.part / 2, b), along(w, t, HOME.part / 2, b), along(w, t, HOME.part / 2, z), along(w, t, -HOME.part / 2, z)], { c: WHITE, look: 'plaster' }, undefined, n(s, 0)); }
}
/** The thickness of a wall round an opening without a door. */
function reveal(w: Partition, d: Hole, z: number, z1: number, high: number, paint: Paint) {
  const o = HOME.part / 2, m: Stuff = { c: WHITE, look: 'plaster' }, n = (a: number): V => (w.along === 'v' ? [0, a, 0] : [a, 0, 0]);
  for (const s of [-1, 1]) { const t = d.t + (s * d.w) / 2; paint.face([along(w, t, -o, z + d.z0), along(w, t, o, z + d.z0), along(w, t, o, z + z1), along(w, t, -o, z + z1)], m, undefined, n(-s)); }
  const flat = (up: number, dir: number) => paint.face([along(w, d.t - d.w / 2, -o, up), along(w, d.t + d.w / 2, -o, up), along(w, d.t + d.w / 2, o, up), along(w, d.t - d.w / 2, o, up)], m, undefined, [0, 0, dir]);
  if (d.z0 > 0) flat(z + d.z0, 1); if (z1 < high - 0.01) flat(z + z1, -1);
}

/** The boards and rafters under a roof one sees from the room, and the wall that fills its ends. */
function vault(r: Room, p: Plan, st: Style, paint: Paint, high: number) {
  const { pitch, at } = r.vault!, us = p.ring.map((q) => q[0]), vs = p.ring.filter((q) => q[0] > r.u0 - 0.1 && q[0] < r.u1 + 0.1).map((q) => q[1]), u0 = Math.max(r.u0, Math.min(...us)), u1 = Math.min(r.u1, Math.max(...us)), z = r.k * p.storey + high, l = Math.hypot(1, pitch);
  const board: Stuff = { c: rgb('#c08a58'), look: 'planks', gloss: 0.1 }, beam: Stuff = { c: rgb('#3a3026'), look: 'wood' }, half = Math.max(at - Math.min(...vs), Math.max(...vs) - at), up = (d: number) => z + (half - d) * pitch;
  paint.room = p.rooms.indexOf(r);
  for (const s of [-1, 1]) {
    const v = (d: number) => at + s * d, n: V = [0, -s * pitch / l, -1 / l], N = 6;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const a = (half * i) / N, b = (half * (i + 1)) / N, c = u0 + ((u1 - u0) * j) / N, d = u0 + ((u1 - u0) * (j + 1)) / N; paint.face([[c, v(a), up(a)], [d, v(a), up(a)], [d, v(b), up(b)], [c, v(b), up(b)]], board, (q) => [q[1], q[0]], n); }
    for (let u = u0 + 0.6; u < u1 - 0.3; u += 1.2) {
      const low = 0.13; paint.face([[u - 0.05, v(0), up(0) - low], [u + 0.05, v(0), up(0) - low], [u + 0.05, v(half), up(half) - low], [u - 0.05, v(half), up(half) - low]], beam, undefined, n);
      for (const e of [-1, 1]) paint.face([[u + e * 0.05, v(0), up(0) - low], [u + e * 0.05, v(half), up(half) - low], [u + e * 0.05, v(half), up(half)], [u + e * 0.05, v(0), up(0)]], beam, undefined, [e, 0, 0]);
    }
  }
  for (const e of [-1, 1]) paint.face([[u0, at + e * 0.08, up(0) - 0.3], [u1, at + e * 0.08, up(0) - 0.3], [u1, at + e * 0.08, up(0)], [u0, at + e * 0.08, up(0)]], beam, undefined, [0, e, 0]);
  paint.face([[u0, at - 0.08, up(0) - 0.3], [u1, at - 0.08, up(0) - 0.3], [u1, at + 0.08, up(0) - 0.3], [u0, at + 0.08, up(0) - 0.3]], beam, undefined, [0, 0, -1]);
  for (const [u, n] of [[u0 + 0.004, 1], [u1 - 0.004, -1]]) paint.face([[u, at - half, z], [u, at + half, z], [u, at, up(0)]], { c: r.wall ?? st.walls[0], look: 'plaster' }, undefined, [n, 0, 0]);
}

/** How far the edge of a floor stands out from the line between two rooms to lie flush with the walls above and below it; an outer wall has no such line. */
const flush = (p: Plan, u: number, v: number, nu: number, nv: number) => (within(p.ring, u - nu * 0.12, v - nv * 0.12) ? HOME.part / 2 : 0);

/** Stairs as they are drawn: treads, risers, a slope to walk on, and the edge of the floor round the opening above. */
function flights(p: Plan, st: Style, paint: Paint, body: Body, high: number) {
  const tread: Stuff = st.steps ?? { c: STONE, look: 'marble', gloss: 0.35 }, white: Stuff = { c: WHITE, look: 'plaster' }, riser = st.steps ?? white, room = (k: number, u: number, v: number) => p.rooms.findIndex((r) => r.k === k && u > r.u0 && u < r.u1 && v > r.v0 && v < r.v1);
  for (const f of p.flights!) {
    paint.room = Math.max(0, room(0, (f.u0 + f.u1) / 2, (f.v0 + f.v1) / 2));
    // a goes up the stairs, b across.
    const u = f.du !== 0, l = u ? f.u1 - f.u0 : f.v1 - f.v0, w = u ? f.v1 - f.v0 : f.u1 - f.u0, at = (a: number, b: number, z: number): V => (u ? [f.du > 0 ? f.u0 + a : f.u1 - a, f.v0 + b, z] : [f.u0 + b, f.dv > 0 ? f.v0 + a : f.v1 - a, z]), z0 = f.below * f.rise, n = Math.max(1, f.treads), up = f.treads ? f.rise : 0;
    for (let i = 0; i < n; i++) {
      const a0 = (l * i) / n, a1 = (l * (i + 1)) / n, z = z0 + up * (i + 1), nose = f.treads ? 0.02 : 0;
      paint.face([at(a0 - nose, 0, z), at(a0 - nose, w, z), at(a1, w, z), at(a1, 0, z)], tread, undefined, [0, 0, 1]);
      paint.face([at(a0, 0, z - f.rise), at(a0, w, z - f.rise), at(a0, w, z - 0.03), at(a0, 0, z - 0.03)], riser, undefined, [-f.du, -f.dv, 0]);
      paint.face([at(a0 - nose, 0, z - 0.03), at(a0 - nose, w, z - 0.03), at(a0 - nose, w, z), at(a0 - nose, 0, z)], tread, undefined, [-f.du, -f.dv, 0]);
    }
    const e = z0 + (f.treads ? up * (n + 1) : 0); body.quad(at(0, 0, z0), at(l, 0, e), at(l, w, e), at(0, w, z0));
    if (f.treads) for (const b of [0.06, w - 0.06]) paint.face([at(0.1, b - 0.025, z0 + 1), at(0.1, b + 0.025, z0 + 1), at(l, b + 0.025, e + 0.88), at(l, b - 0.025, e + 0.88)], { c: st.wood, look: 'wood', gloss: 0.2 }, undefined, [0, 0, 1]);
  }
  for (const r of p.rooms) if (r.use === 'stairs' && r.k > 0) for (const [along, line, lo, hi, n] of [['v', r.u0, r.v0, r.v1, 1], ['v', r.u1, r.v0, r.v1, -1], ['u', r.v0, r.u0, r.u1, 1], ['u', r.v1, r.u0, r.u1, -1]] as const) {
    const q = (t: number, z: number): V => (along === 'v' ? [line, t, z] : [t, line, z]), N = Math.max(1, Math.round((hi - lo) / 0.25)), z = r.k * p.storey; paint.room = p.rooms.indexOf(r);
    for (let i = 0; i < N; i++) { const a = lo + ((hi - lo) * i) / N, b = lo + ((hi - lo) * (i + 1)) / N, m = q((a + b) / 2, 0), o = room(r.k, m[0] - (along === 'v' ? n * 0.05 : 0), m[1] - (along === 'u' ? n * 0.05 : 0)); if (o >= 0 && p.rooms[o].use === 'stairs') continue; const l = flush(p, m[0], m[1], along === 'v' ? n : 0, along === 'u' ? n : 0), e = (t: number, h: number): V => (along === 'v' ? [line + n * l, t, h] : [t, line + n * l, h]); paint.face([e(a, z - p.storey + high), e(b, z - p.storey + high), e(b, z), e(a, z)], white, undefined, along === 'v' ? [n, 0, 0] : [0, n, 0]); }
  }
}

function wall(f: Face, p: Plan, r: Room, tone: RGB, paint: Paint, body: Body, step: number, high: number, own?: Stuff) {
  const z = f.k * p.storey, at = (t: number, up: number, out = 0): V => [f.u + f.du * t + f.nu * out, f.v + f.dv * t + f.nv * out, z + up], n: V = [f.nu, f.nv, 0], wet = r.use === 'bath';
  paint.room = f.room;
  const holes = f.holes.map((q) => ({ ...q, a: Math.max(0, q.t - q.w / 2), b: Math.min(f.l, q.t + q.w / 2) })).filter((q) => q.b - q.a > 0.01 && q.z0 < high);
  const ts = [0, f.l, ...holes.flatMap((q) => [q.a, q.b])].sort((a, b) => a - b), levels = [0, high, ...(wet ? [r.tiled ?? 2.1] : []), ...holes.flatMap((q) => [q.z0, Math.min(high, q.z1)])].sort((a, b) => a - b);
  const quad = (a: number, b: number, z0: number, z1: number, m: Stuff, out = 0) => paint.face([at(a, z0, out), at(b, z0, out), at(b, z1, out), at(a, z1, out)], m, undefined, n);
  for (let i = 0; i < ts.length - 1; i++) {
    if (ts[i + 1] - ts[i] < 0.004) continue;
    const nt = Math.max(1, Math.ceil((ts[i + 1] - ts[i]) / step)), m = (ts[i] + ts[i + 1]) / 2;
    for (let j = 0; j < levels.length - 1; j++) {
      const z0 = levels[j], z1 = levels[j + 1]; if (z1 - z0 < 0.004 || holes.some((q) => m > q.a && m < q.b && (z0 + z1) / 2 > q.z0 && (z0 + z1) / 2 < q.z1)) continue;
      const nz = Math.max(1, Math.ceil((z1 - z0) / step)), stuff: Stuff = wet && z1 <= (r.tiled ?? 2.1) + 0.01 ? r.tile ?? TILED : own ?? { c: tone, look: r.smooth ? undefined : 'plaster' };
      for (let a = 0; a < nt; a++) for (let b = 0; b < nz; b++) quad(ts[i] + ((ts[i + 1] - ts[i]) * a) / nt, ts[i] + ((ts[i + 1] - ts[i]) * (a + 1)) / nt, z0 + ((z1 - z0) * b) / nz, z0 + ((z1 - z0) * (b + 1)) / nz, stuff);
    }
    // Skirting, but not across a doorway.
    if (!wet && !holes.some((q) => m > q.a && m < q.b && q.z0 < 0.1)) { quad(ts[i], ts[i + 1], 0, 0.08, { c: TRIM }, 0.012); paint.face([at(ts[i], 0.08, 0), at(ts[i], 0.08, 0.012), at(ts[i + 1], 0.08, 0.012), at(ts[i + 1], 0.08, 0)], { c: TRIM }, undefined, [0, 0, 1]); }
  }
  if (!f.outer) return;
  // The wall itself is solid all along, but for the front door; a window stops people too.
  const door = holes.find((q) => q.kind === 'front');
  for (const [a, b, z0] of door ? [[0, door.a, 0], [door.b, f.l, 0], [door.a, door.b, door.z1]] : [[0, f.l, 0]]) if (b - a > 0.01) body.quad(at(a, z0), at(b, z0), at(b, high), at(a, high));
  for (const q of holes) {
    if (q.kind === 'door') continue;
    const deep = q.kind === 'front' ? HOME.wall : 0.06, z1 = Math.min(high, q.z1), side = (t: number, dir: number) => { const s: V[] = [at(t, q.z0, -deep), at(t, q.z0, 0), at(t, z1, 0), at(t, z1, -deep)], m: V = [f.du * dir, f.dv * dir, 0]; paint.face(s, { c: WHITE, look: 'plaster' }, undefined, m); };
    side(q.a, 1); side(q.b, -1);
    const lid: V[] = [at(q.a, z1, -deep), at(q.b, z1, -deep), at(q.b, z1, 0), at(q.a, z1, 0)]; paint.face(lid, { c: WHITE, look: 'plaster' }, undefined, [0, 0, -1]);
    if (q.kind === 'front') { body.quad(at(q.a, 0, -deep), at(q.a, 0), at(q.a, high), at(q.a, high, -deep)); body.quad(at(q.b, 0, -deep), at(q.b, 0), at(q.b, high), at(q.b, high, -deep)); const sill: V[] = [at(q.a, 0.004, -deep - 0.08), at(q.b, 0.004, -deep - 0.08), at(q.b, 0.004, 0), at(q.a, 0.004, 0)]; paint.face(sill, { c: STONE, look: 'marble', gloss: 0.3 }, undefined, [0, 0, 1]); body.quad(sill[0], sill[1], sill[2], sill[3]); continue; }
    // A stone sill that stands out a little.
    if (q.z0 > 0.2) { const o = 0.05, e = 0.04, top: V[] = [at(q.a - e, q.z0 + 0.01, -deep), at(q.b + e, q.z0 + 0.01, -deep), at(q.b + e, q.z0 + 0.01, o), at(q.a - e, q.z0 + 0.01, o)]; paint.face(top, { c: STONE, look: 'marble', gloss: 0.4 }, undefined, [0, 0, 1]); quad(q.a - e, q.b + e, q.z0 - 0.025, q.z0 + 0.01, { c: STONE, look: 'marble', gloss: 0.4 }, o); }
    if (q.shut > 0.03) quad(q.a, q.b, z1 - (q.z1 - q.z0) * q.shut, z1, { c: SHUT, look: 'plain' }, -deep + 0.005);
  }
}

/** The frame round a doorway inside. */
function casing([u, v]: XY, along: 'u' | 'v', w: number, z: number, paint: Paint, p: Plan, TRIM = PALE, look: 'wood' | undefined = TRIM === PALE ? undefined : 'wood') {
  const d = HOME.part / 2 + 0.018, e = 0.07, at = (t: number, out: number, up: number): V => (along === 'v' ? [u + out, v + t, z + up] : [u + t, v + out, z + up]);
  for (const side of [-1, 1]) {
    const eps = side * (HOME.part + 0.1), room = p.rooms.findIndex((r) => { const a = at(0, eps, 0); return r.k === Math.round(z / p.storey) && a[0] >= r.u0 && a[0] <= r.u1 && a[1] >= r.v0 && a[1] <= r.v1; }); if (room >= 0) paint.room = room;
    const n: V = along === 'v' ? [side, 0, 0] : [0, side, 0], front = (a: number, b: number, z0: number, z1: number) => { const q: V[] = [at(a, d * side, z0), at(b, d * side, z0), at(b, d * side, z1), at(a, d * side, z1)]; paint.face(q, { c: TRIM, look, gloss: 0.12 }, undefined, n); };
    front(-w / 2 - e, -w / 2, 0, HOME.doorHigh + e); front(w / 2, w / 2 + e, 0, HOME.doorHigh + e); front(-w / 2, w / 2, HOME.doorHigh, HOME.doorHigh + e);
    // Outer edges of the frame, so that it doesn't float.
    for (const s of [-1, 1]) { const x = s * (w / 2 + e), q: V[] = [at(x, 0, 0), at(x, d * side, 0), at(x, d * side, HOME.doorHigh + e), at(x, 0, HOME.doorHigh + e)]; const m: V = along === 'v' ? [0, s, 0] : [s, 0, 0]; paint.face(q, { c: TRIM, look }, undefined, m); }
  }
  for (const s of [-1, 1]) { const x = (s * w) / 2, q: V[] = [at(x, -d, 0), at(x, d, 0), at(x, d, HOME.doorHigh), at(x, -d, HOME.doorHigh)], m: V = along === 'v' ? [0, -s, 0] : [-s, 0, 0]; paint.face(q, { c: TRIM, look, gloss: 0.12 }, undefined, m); }
  paint.face([at(-w / 2, -d, HOME.doorHigh), at(w / 2, -d, HOME.doorHigh), at(w / 2, d, HOME.doorHigh), at(-w / 2, d, HOME.doorHigh)], { c: TRIM, look }, undefined, [0, 0, -1]);
}

/** Two flights with a landing half way, a wall between them, and a wall where nothing goes up or down. */
function stairs(p: Plan, st: Style, paint: Paint, body: Body) {
  const s = p.stairs!, L = HOME.lane, S = HOME.spine, wide = 2 * L + S, at = (a: number, b: number, z: number): V => [s.u + s.su * a + s.du * b, s.v + s.sv * a + s.dv * b, z], dir = (a: number, b: number): V => [s.su * a + s.du * b, s.sv * a + s.dv * b, 0];
  const tread: Stuff = { c: STONE, look: 'marble', gloss: 0.35 }, white: Stuff = { c: WHITE, look: 'plaster' }, face = (q: V[], n: V, m: Stuff) => paint.face(q, m, undefined, n);
  const wallAt = (a0: number, a1: number, b0: number, b1: number, z0: number, z1: number) => {
    const nz = Math.max(1, Math.round((z1 - z0) / 1.2)), nb = Math.max(1, Math.round((b1 - b0) / 1.2));
    for (let i = 0; i < nz; i++) { const y0 = z0 + ((z1 - z0) * i) / nz, y1 = z0 + ((z1 - z0) * (i + 1)) / nz;
      for (let j = 0; j < nb; j++) { const c0 = b0 + ((b1 - b0) * j) / nb, c1 = b0 + ((b1 - b0) * (j + 1)) / nb; face([at(a0, c0, y0), at(a0, c1, y0), at(a0, c1, y1), at(a0, c0, y1)], dir(-1, 0), white); face([at(a1, c0, y0), at(a1, c1, y0), at(a1, c1, y1), at(a1, c0, y1)], dir(1, 0), white); }
      face([at(a0, b0, y0), at(a1, b0, y0), at(a1, b0, y1), at(a0, b0, y1)], dir(0, -1), white); face([at(a0, b1, y0), at(a1, b1, y0), at(a1, b1, y1), at(a0, b1, y1)], dir(0, 1), white); }
    const m = at((a0 + a1) / 2, (b0 + b1) / 2, 0); body.box(m[0], m[1], (a1 - a0) / 2, (b1 - b0) / 2, s.su, s.sv, z0, z1);
  };
  const last = p.floors - 1;
  for (let k = 0; k < p.floors; k++) {
    paint.room = p.rooms.findIndex((r) => r.k === k && r.use === 'stairs'); const z = k * p.storey, high = p.storey - HOME.slab;
    wallAt(L, L + S, 0, s.run, z, z + (k === last ? high : p.storey));
    // Nothing goes up from the top storey, and nothing comes up to the lowest.
    if (k === last) wallAt(0, L, 0, 0.08, z, z + high); if (k === 0) wallAt(L + S, wide, 0, 0.08, z, z + high);
    // The edge of the slab round the opening.
    const edge = (a: number, b: number, a1: number, b1: number, n: V) => { const m = at((a + a1) / 2, (b + b1) / 2, 0), o = flush(p, m[0], m[1], n[0], n[1]), q = (c: number, d: number, h: number): V => { const v = at(c, d, h); return [v[0] + n[0] * o, v[1] + n[1] * o, h]; }; face([q(a, b, z + high), q(a1, b1, z + high), q(a1, b1, z + p.storey), q(a, b, z + p.storey)], n, white); };
    if (k < last) { edge(0, 0, 0, s.long, dir(1, 0)); edge(wide, 0, wide, s.long, dir(-1, 0)); edge(0, s.long, wide, s.long, dir(0, -1)); face([at(0, 0, z + high), at(wide, 0, z + high), at(wide, 0, z + p.storey), at(0, 0, z + p.storey)], dir(0, 1), white); }
    if (k === last) continue;
    const rise = p.storey / 2 / s.steps, mid = z + p.storey / 2;
    for (let i = 0; i < s.steps; i++) for (const second of [false, true]) {
      const a0 = second ? L + S : 0, a1 = second ? wide : L, z0 = (second ? mid : z) + i * rise, z1 = z0 + rise, b0 = second ? s.run - i * HOME.tread : i * HOME.tread, b1 = second ? b0 - HOME.tread : b0 + HOME.tread, out = second ? 0.02 : -0.02;
      face([at(a0, b0 + out, z1), at(a1, b0 + out, z1), at(a1, b1, z1), at(a0, b1, z1)], [0, 0, 1], tread); face([at(a0, b0, z0), at(a1, b0, z0), at(a1, b0, z1 - 0.03), at(a0, b0, z1 - 0.03)], dir(0, second ? 1 : -1), white);
      face([at(a0, b0 + out, z1 - 0.03), at(a1, b0 + out, z1 - 0.03), at(a1, b0 + out, z1), at(a0, b0 + out, z1)], dir(0, second ? 1 : -1), tread);
    }
    face([at(0, s.run, mid), at(wide, s.run, mid), at(wide, s.long, mid), at(0, s.long, mid)], [0, 0, 1], tread);
    // From below, where another flight passes underneath.
    if (k > 0) { const under = (a0: number, a1: number, z0: number, z1: number) => face([at(a0, 0, z0 - 0.2), at(a1, 0, z0 - 0.2), at(a1, s.run, z1 - 0.2), at(a0, s.run, z1 - 0.2)], [0, 0, -1], white); under(0, L, z, mid); face([at(0, s.run, mid - 0.2), at(wide, s.run, mid - 0.2), at(wide, s.long, mid - 0.2), at(0, s.long, mid - 0.2)], [0, 0, -1], white); }
    const second = (a: number, b: number, zz: number) => at(a, b, zz);
    body.quad(at(0, 0, z), at(L, 0, z), at(L, s.run, mid), at(0, s.run, mid)); body.quad(at(0, s.run, mid), at(wide, s.run, mid), at(wide, s.long, mid), at(0, s.long, mid)); body.quad(second(L + S, s.run, mid), second(wide, s.run, mid), second(wide, 0, z + p.storey), second(L + S, 0, z + p.storey));
    // A handrail along both flights.
    for (const [a, z0, z1, side] of [[L, z, mid, -1], [L + S, z + p.storey, mid, 1]] as const) { const o = a + side * 0.05, q: V[] = [at(a, 0, z0 + 0.92), at(o, 0, z0 + 0.92), at(o, s.run, z1 + 0.92), at(a, s.run, z1 + 0.92)]; face(q, [0, 0, 1], { c: st.wood, look: 'wood', gloss: 0.2 }); face([at(o, 0, z0 + 0.86), at(o, s.run, z1 + 0.86), at(o, s.run, z1 + 0.92), at(o, 0, z0 + 0.92)], dir(side, 0), { c: st.wood, look: 'wood', gloss: 0.2 }); }
  }
}
