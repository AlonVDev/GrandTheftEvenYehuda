// Lays out the inside of one house: rooms, stairs, partitions and doorways, from its real outline, windows and front door.
// What is behind the walls of a private house is not known, so the rooms are invented; the outline, the storeys and the openings are the map's.
// Frame of a plan: metres from the front door, v goes in, u along the front; x and y turned together.
import type { XY } from '../geom.ts';
import type { RGB } from '../build/mesh.ts';
import type { ShopRoom } from '../shop/layout.ts';
import type { Stuff } from './paint.ts';

/** What the map knows about a house one can walk into. Data frame, ring counter-clockwise. */
export interface Home {
  id: number; seed: number;
  /** Place of the front door on the wall, and the direction out of the house. */
  x: number; y: number; nx: number; ny: number;
  base: number; top: number; floors: number;
  ring: XY[];
  /** edge, metres along it, centre above the sea, width, height, share of the shutter that is down */
  windows: [number, number, number, number, number, number][];
  /** Model of the front door's leaf. */
  leaf: string;
  /** Not a house but a shop. */
  shop?: ShopRoom;
  /** The mall: built by world/mall. */
  mall?: true;
}

export type Use = 'living' | 'kitchen' | 'hall' | 'stairs' | 'bath' | 'master' | 'bedroom' | 'kids' | 'study' | 'laundry' | 'studio' | 'void';
export interface Room { k: number; u0: number; v0: number; u1: number; v1: number; use: Use; area: number; /** Rooms without a wall between them share a zone. */ zone: number; open: boolean;
  /** Only for houses whose rooms are known: colours, a ceiling over the start of the stairs, and a roof seen from below (its ridge runs along u at v = at). */
  wall?: RGB; floor?: Stuff; tiled?: number; tile?: Stuff; /** Painted walls without plaster one can see. */ smooth?: true; lid?: true; vault?: { pitch: number; at: number } }
export interface Hole { t: number; w: number; z0: number; z1: number; kind: 'window' | 'door' | 'front' | 'gap'; shut: number }
/** One side of a wall, as one room sees it: starts at (u, v), runs along (du, dv), and looks into the room along (nu, nv). */
export interface Face { k: number; room: number; u: number; v: number; du: number; dv: number; nu: number; nv: number; l: number; outer: boolean; holes: Hole[]; /** Height of a wall that doesn't reach the ceiling. */ high?: number }
/** Two flights beside each other: from the mouth at (u, v) in along (du, dv), the second flight on the side of (su, sv). */
export interface Stairs { u: number; v: number; du: number; dv: number; su: number; sv: number; run: number; long: number; steps: number }
/** Straight stairs, or a landing: up along (du, dv), with `below` rises under it and `treads` steps of `rise` metres. */
export interface Flight { u0: number; v0: number; u1: number; v1: number; du: number; dv: number; below: number; treads: number; rise: number }
export interface Partition { k: number; along: 'u' | 'v'; at: number; from: number; to: number; doors: Hole[]; high?: number }
export interface Plan {
  ox: number; oy: number; c: number; s: number;
  ring: XY[]; storey: number; floors: number; rooms: Room[]; faces: Face[]; partitions: Partition[]; stairs: Stairs | null; flights?: Flight[];
  /** The front door in this frame, and which side of the ring it is on. */
  door: { u: number; v: number };
}

export const HOME = { wall: 0.21, slab: 0.26, part: 0.1, door: 0.86, doorHigh: 2.06, front: 1.0, frontHigh: 2.1, band: 1.2, lane: 0.95, spine: 0.1, tread: 0.27, riser: 0.178, landing: 0.95 };
const CORE = 2 * HOME.lane + HOME.spine;
/** Square metres under which a room is only a hollow between walls. */
const LEAST = 2.2;

export function within(ring: readonly XY[], u: number, v: number): boolean {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if (b > v !== d > v && u < ((c - a) * (v - b)) / (d - b) + a) odd = !odd; }
  return odd;
}

/** The stretches of a line across a house that are within it: u = line for a wall along v, else v = line. */
export function runs(inside: (u: number, v: number) => boolean, along: 'u' | 'v', line: number, lo: number, hi: number): XY[] {
  const out: XY[] = []; let start = NaN;
  for (let t = lo; ; t += 0.05) { const end = t >= hi, x = Math.min(t, hi), yes = along === 'v' ? inside(line, x) : inside(x, line); if (yes && Number.isNaN(start)) start = x; if ((!yes || end) && !Number.isNaN(start)) { if (x - start > 0.08) out.push([start, x]); start = NaN; } if (end) return out; }
}

/** The outline moved inwards; edges that vanish are left out. `from[i]` is the edge of the old ring that edge i came from. */
export function inset(ring: XY[], by: number): { ring: XY[]; from: number[] } {
  let edges = ring.map((a, i) => { const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9, d: XY = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return { p: [a[0] - d[1] * by, a[1] + d[0] * by] as XY, d, i, l }; }).filter((e) => e.l > 0.02);
  for (;;) {
    const at = edges.map((e, i) => {
      const q = edges[(i + edges.length - 1) % edges.length], x = q.d[0] * e.d[1] - q.d[1] * e.d[0];
      if (Math.abs(x) < 0.02) return e.p;
      const k = ((e.p[0] - q.p[0]) * e.d[1] - (e.p[1] - q.p[1]) * e.d[0]) / x;
      return [q.p[0] + q.d[0] * k, q.p[1] + q.d[1] * k] as XY;
    });
    const bad = edges.findIndex((e, i) => { const a = at[i], b = at[(i + 1) % at.length]; return (b[0] - a[0]) * e.d[0] + (b[1] - a[1]) * e.d[1] < 0.02; });
    if (bad < 0 || edges.length <= 3) return { ring: at, from: edges.map((e) => e.i) };
    edges = edges.filter((_, i) => i !== bad);
  }
}

interface Rect { u0: number; v0: number; u1: number; v1: number }
/** The three ways the rooms can lie to the front door: behind it, or to either side. a runs across, b goes in. */
const WAYS = [
  { rect: (a0: number, b0: number, a1: number, b1: number): Rect => ({ u0: a0, v0: b0, u1: a1, v1: b1 }), ab: (u: number, v: number): XY => [u, v], in: [0, 1], side: [1, 0] },
  { rect: (a0: number, b0: number, a1: number, b1: number): Rect => ({ u0: b0, v0: a0, u1: b1, v1: a1 }), ab: (u: number, v: number): XY => [v, u], in: [1, 0], side: [0, 1] },
  { rect: (a0: number, b0: number, a1: number, b1: number): Rect => ({ u0: -b1, v0: a0, u1: -b0, v1: a1 }), ab: (u: number, v: number): XY => [v, -u], in: [-1, 0], side: [0, 1] },
] as const;

export function plan(h: Home): Plan {
  // The rooms follow the walls: the direction that most metres of wall share, turned so that v leads into the house.
  let best = 0, turn = 0;
  h.ring.forEach((a, i) => { const b = h.ring[(i + 1) % h.ring.length], w = Math.atan2(b[1] - a[1], b[0] - a[0]); let sum = 0; h.ring.forEach((p, j) => { const q = h.ring[(j + 1) % h.ring.length], x = q[0] - p[0], y = q[1] - p[1]; sum += Math.max(Math.abs(x * Math.cos(w) + y * Math.sin(w)), Math.abs(y * Math.cos(w) - x * Math.sin(w))) ** 2; }); if (sum > best + 1e-6) { best = sum; turn = w; } });
  const quarter = Math.round((Math.atan2(-h.ny, -h.nx) - Math.PI / 2 - turn) / (Math.PI / 2)), angle = turn + (quarter * Math.PI) / 2, c = Math.cos(angle), s = Math.sin(angle);
  const local = (x: number, y: number): XY => [(x - h.x) * c + (y - h.y) * s, (y - h.y) * c - (x - h.x) * s];
  const outer = h.ring.map(([x, y]) => local(x, y)), { ring, from } = inset(outer, HOME.wall), storey = (h.top - h.base) / h.floors;
  const inside = (u: number, v: number) => within(ring, u, v), front = local(h.x - h.nx * 0.75, h.y - h.ny * 0.75);
  // Middles of the windows, to keep partitions off them: place, direction of the wall, half width, storey.
  const panes = h.windows.map(([e, t, , w]) => { const a = outer[e], b = outer[(e + 1) % outer.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, du = (b[0] - a[0]) / l, dv = (b[1] - a[1]) / l; return { u: a[0] + du * t, v: a[1] + dv * t, du, dv, half: w / 2, dear: 1 }; });
  // A wall must not end in the front door.
  panes.push({ u: 0, v: 0, du: -h.ny * c + h.nx * s, dv: h.nx * c + h.ny * s, half: HOME.front / 2 + 0.12, dear: 6 });

  const drafts = WAYS.flatMap((way) => {
    const pts = ring.map(([u, v]) => way.ab(u, v)), a0 = Math.min(...pts.map((p) => p[0])), a1 = Math.max(...pts.map((p) => p[0])), b0 = Math.min(...pts.map((p) => p[1])), b1 = Math.max(...pts.map((p) => p[1]));
    const [da, db] = way.ab(front[0], front[1]);
    return [{ way, a0, a1, b0, b1, da, db }];
  });
  type Draft = (typeof drafts)[number];
  /** How much glass a line across the rooms (a constant) or along them (b constant) would cut. */
  const cuts = (d: Draft, axis: 0 | 1, at: number, lo: number, hi: number) => { let n = 0; for (const p of panes) { const q = d.way.ab(p.u, p.v), run = Math.abs(d.way.ab(p.du, p.dv)[axis]); if (run > 0.7 && q[1 - axis] > lo - 0.6 && q[1 - axis] < hi + 0.6 && Math.abs(q[axis] - at) < p.half + 0.12) n += p.dear; } return n; };
  const full = (r: Rect, gap = 0.04) => { for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) if (!inside(r.u0 + gap + ((r.u1 - r.u0 - 2 * gap) * i) / 6, r.v0 + gap + ((r.v1 - r.v0 - 2 * gap) * j) / 6)) return false; return true; };
  const areaOf = (r: Rect) => { let n = 0; const du = (r.u1 - r.u0) / 14, dv = (r.v1 - r.v0) / 14; for (let i = 0; i < 14; i++) for (let j = 0; j < 14; j++) if (inside(r.u0 + (i + 0.5) * du, r.v0 + (j + 0.5) * dv)) n++; return n * du * dv; };

  const half = Math.max(5, Math.round(storey / HOME.riser / 2)), run = half * HOME.tread, long = run + HOME.landing;
  let core: { d: Draft; m: number; a: number } | null = null, cost = Infinity;
  if (h.floors > 1) for (const d of drafts) {
    const deep = d.b1 - d.b0, wish = d.b0 + Math.min(6, Math.max(3.6, deep * 0.5)) + 0, most = d.b1 - long;
    const ms = [most]; for (let m = d.b0 + HOME.band + 0.1; m < most; m += 0.35) ms.push(m);
    const as: number[] = [d.a1 - CORE]; for (let a = d.a0; a < d.a1 - CORE; a += 0.4) as.push(a);
    for (const m of ms) {
      if (d.db > m - 0.35) continue;
      const rest = d.b1 - m - long, row = Math.abs(m - wish) * 0.7 + (rest > 0.4 && rest < 1.9 ? 1.2 : 0) + (cuts(d, 1, m, d.a0, d.a1) + cuts(d, 1, m - HOME.band, d.a0, d.a1)) * 0.8 + (m - HOME.band - d.b0 > 0.3 && m - HOME.band - d.b0 < 2.2 ? 2.5 : 0) + (d.way === WAYS[0] ? 0 : 0.8);
      if (row >= cost) continue;
      for (const a of as) {
        const left = a - d.a0, right = d.a1 - a - CORE, sides = [left, right].reduce((n, w) => n + (w > 0.3 && w < 1.9 ? 1.6 : 0), 0);
        const price = row + sides + (Math.min(left, right) > 0.3 ? 0.5 : 0) + cuts(d, 0, a + CORE / 2, m, m + long) * 0.3 + (Math.abs(d.da - a - CORE / 2) < 1.2 && d.db > m - 2.2 ? 0.6 : 0);
        if (price < cost && full(d.way.rect(a, m - HOME.band, a + CORE, m + long))) { cost = price; core = { d, m, a }; }
      }
    }
  }

  // Large houses have larger rooms, not dozens of them.
  const whole = Math.max(1, areaOf({ u0: drafts[0].a0, v0: drafts[0].b0, u1: drafts[0].a1, v1: drafts[0].b1 })), wide = Math.min(6.5, Math.max(3.5, Math.sqrt(whole / 9)));
  const rooms: Room[] = [], put = (k: number, r: Rect, use: Use, open = false) => { if (r.u1 - r.u0 < 0.05 || r.v1 - r.v0 < 0.05) return; const area = areaOf(r); rooms.push({ k, ...r, use: area < LEAST && !open && use !== 'stairs' ? 'void' : use, area, zone: rooms.length, open }); };
  /** Cut a row of rooms at places where no window is in the way. */
  const columns = (d: Draft, a0: number, a1: number, b0: number, b1: number, wide: number) => {
    const n = Math.max(1, Math.round((a1 - a0) / wide)), at = [a0];
    for (let i = 1; i < n; i++) { const ideal = a0 + ((a1 - a0) * i) / n; let pick = ideal, price = Infinity; for (let x = -1.2; x <= 1.2; x += 0.15) { const p = cuts(d, 0, ideal + x, b0, b1) * 3 + Math.abs(x); if (p < price) { price = p; pick = ideal + x; } } at.push(pick); }
    return [...at, a1];
  };
  const row = (k: number, d: Draft, a0: number, a1: number, b0: number, b1: number, use: Use, open = false) => {
    if (a1 - a0 < 0.05 || b1 - b0 < 0.05) return;
    // Very deep rows become a room with another one behind it.
    const mid = !open && b1 - b0 > 7.4 ? b0 + (b1 - b0) * 0.6 : b1, at = columns(d, a0, a1, b0, mid, open ? Math.max(6, wide * 1.5) : wide);
    for (let i = 0; i < at.length - 1; i++) { put(k, d.way.rect(at[i], b0, at[i + 1], mid), use, open); if (mid < b1) put(k, d.way.rect(at[i], mid, at[i + 1], b1), use, open); }
  };
  let stairs: Stairs | null = null;
  if (core) {
    const { d, m, a } = core, way = d.way, flip = (d.a0 + d.a1) / 2 < a + CORE / 2 ? -1 : 1;
    const [mu, mv] = [way.rect(a, m, a, m)].map((r) => [r.u0, r.v0])[0], first = flip > 0 ? 0 : CORE;
    stairs = { u: mu + way.side[0] * first, v: mv + way.side[1] * first, du: way.in[0], dv: way.in[1], su: way.side[0] * flip, sv: way.side[1] * flip, run, long, steps: half };
    for (let k = 0; k < h.floors; k++) {
      if (k === 0) { row(k, d, d.a0, d.a1, d.b0, m - HOME.band, 'living', true); put(k, way.rect(d.a0, m - HOME.band, d.a1, m), 'hall', true); }
      else if (m - HOME.band - d.b0 > 2) { row(k, d, d.a0, d.a1, d.b0, m - HOME.band, 'bedroom'); put(k, way.rect(d.a0, m - HOME.band, d.a1, m), 'hall', true); }
      else put(k, way.rect(d.a0, d.b0, d.a1, m), 'hall', true);
      put(k, way.rect(a, m, a + CORE, m + long), 'stairs');
      put(k, way.rect(a, m + long, a + CORE, d.b1), 'bedroom');
      row(k, d, d.a0, a, m, d.b1, 'bedroom'); row(k, d, a + CORE, d.a1, m, d.b1, 'bedroom');
    }
  } else {
    const d = drafts[0], deep = d.b1 - d.b0;
    if (whole < 26) put(0, d.way.rect(d.a0, d.b0, d.a1, d.b1), 'studio', true);
    else if (deep < 7) { const at = columns(d, d.a0, d.a1, d.b0, d.b1, 4.4); at.slice(0, -1).forEach((a, i) => put(0, d.way.rect(a, d.b0, at[i + 1], d.b1), d.da >= a && d.da < at[i + 1] ? 'living' : 'bedroom', d.da >= a && d.da < at[i + 1])); }
    else {
      let m = d.b0 + deep * 0.5, price = Infinity;
      for (let x = d.b0 + 4; x < d.b1 - 2.4; x += 0.2) { const p = Math.abs(x - d.b0 - Math.min(6.5, deep * 0.52)) + 1.5 * (cuts(d, 1, x, d.a0, d.a1) + cuts(d, 1, x - HOME.band, d.a0, d.a1)) + (d.db > x - 0.4 ? 9 : 0); if (p < price) { price = p; m = x; } }
      row(0, d, d.a0, d.a1, d.b0, m - HOME.band, 'living', true); put(0, d.way.rect(d.a0, m - HOME.band, d.a1, m), 'hall', true); row(0, d, d.a0, d.a1, m, d.b1, 'bedroom');
    }
  }

  baths(rooms, core?.d.way.side[0] ?? 1, areaOf, h);

  // Open rooms of a storey flow into each other, and the stairs open to the hall.
  const at = (k: number, u: number, v: number) => rooms.findIndex((r) => r.k === k && u >= r.u0 - 1e-6 && u <= r.u1 + 1e-6 && v >= r.v0 - 1e-6 && v <= r.v1 + 1e-6);
  const partitions: Partition[] = [], links: { p: Partition; i: number; j: number; spans: [number, number][] }[] = [];
  rooms.forEach((p, i) => rooms.forEach((q, j) => {
    if (p.k !== q.k || i === j) return;
    for (const along of ['v', 'u'] as const) {
      const line = along === 'v' ? p.u1 : p.v1, other = along === 'v' ? q.u0 : q.v0, lo = along === 'v' ? Math.max(p.v0, q.v0) : Math.max(p.u0, q.u0), hi = along === 'v' ? Math.min(p.v1, q.v1) : Math.min(p.u1, q.u1);
      if (Math.abs(line - other) > 0.001 || hi - lo < 0.05) continue;
      if (p.open && q.open) { const z = Math.min(p.zone, q.zone), was = [p.zone, q.zone]; for (const r of rooms) if (was.includes(r.zone)) r.zone = z; continue; }
      if (stairs && (p.use === 'stairs' || q.use === 'stairs')) {
        // The mouth: one flight goes up from here, the other comes up to here.
        const e = p.use === 'stairs' ? p : q, mouth = Math.abs((along === 'v' ? stairs.u : stairs.v) - line) < 0.001 && (along === 'v' ? stairs.du : stairs.dv) !== 0;
        if (mouth) { const z = p.use === 'stairs' ? q.zone : p.zone; e.zone = z; continue; }
      }
      for (const [from, to] of runs(inside, along, line, lo, hi)) { const w: Partition = { k: p.k, along, at: line, from, to, doors: [] }; partitions.push(w); links.push({ p: w, i, j, spans: [[from, to]] }); }
    }
  }));

  // Doorways: every room gets one, from the hall where it touches it, else from a room that already has one.
  const start = rooms[at(0, front[0], front[1])]?.zone, reached = new Set<number>(start === undefined ? [] : [start]);
  if (stairs) for (const r of rooms) if (r.use === 'stairs') reached.add(r.zone);
  for (const wide of [HOME.door, 0.72]) for (let more = true; more; ) {
    more = false; let pick: { p: Partition; t: number; to: number } | null = null, price = Infinity;
    for (const { p, i, j } of links) {
      const a = rooms[i], b = rooms[j]; if (a.use === 'void' || b.use === 'void' || a.use === 'stairs' || b.use === 'stairs' || reached.has(a.zone) === reached.has(b.zone)) continue;
      const known = reached.has(a.zone) ? a : b, fresh = known === a ? b : a, l = p.to - p.from; if (l < wide + 0.2) continue;
      const edge = Math.min(0.22, (l - wide) / 2) + wide / 2;
      for (const t of [p.from + edge, p.to - edge, (p.from + p.to) / 2, p.from + l * 0.25, p.from + l * 0.75]) {
        // Never into a strip too narrow to stand in.
        if (![-0.75, 0.75].every((d) => (p.along === 'v' ? inside(p.at + d, t) : inside(t, p.at + d)))) continue;
        const free = [-0.75, -0.4, 0.4, 0.75].every((d) => [-wide / 2, 0, wide / 2].every((x) => (p.along === 'v' ? inside(p.at + d, t + x) : inside(t + x, p.at + d))));
        const q = (known.open ? 0 : 5) + (free ? 0 : 8) + (t === (p.from + p.to) / 2 ? 0.5 : 0) - l * 0.05;
        if (q < price) { price = q; pick = { p, t, to: fresh.zone }; }
      }
    }
    if (pick) { pick.p.doors.push({ t: pick.t, w: wide, z0: 0, z1: HOME.doorHigh, kind: 'door', shut: 0 }); reached.add(pick.to); more = true; }
  }
  for (const r of rooms) if (!reached.has(r.zone) && r.use !== 'stairs') r.use = 'void';
  name(rooms, h, front);

  return { ox: h.x, oy: h.y, c, s, ring, storey, floors: stairs ? h.floors : 1, rooms, partitions, stairs, door: { u: 0, v: 0 }, faces: faces(h, ring, from, outer, rooms, partitions, storey, at, [h.nx * c + h.ny * s, h.ny * c - h.nx * s]) };
}

/** A bathroom is small: where a storey has no small room, one is parted off from another, so that both still reach the hall if they can. */
function baths(rooms: Room[], across: number, areaOf: (r: Rect) => number, h: Home) {
  for (let k = 0; k < h.floors; k++) {
    const mine = rooms.filter((r) => r.k === k), closed = mine.filter((r) => r.use === 'bedroom').sort((a, b) => a.area - b.area);
    if (closed.some((r) => r.area < 9.5)) continue;
    const from = closed.find((r) => Math.max(r.u1 - r.u0, r.v1 - r.v0) > 3.8) ?? mine.find((r) => r.use === 'studio' && r.area > 15); if (!from) continue;
    const alongU = from.use === 'studio' ? false : (Math.abs(across) > 0.5 ? from.u1 - from.u0 > 3.8 : from.v1 - from.v0 <= 3.8), deep = alongU ? from.v1 - from.v0 : from.u1 - from.u0, w = Math.max(1.7, Math.min(2.4, 7.5 / deep));
    // The side that has more room within the walls.
    const cut = (end: boolean): Rect => alongU ? { ...from, ...(end ? { u0: from.u1 - w } : { u1: from.u0 + w }) } : { ...from, ...(end || from.use === 'studio' ? { v0: from.v1 - w } : { v1: from.v0 + w }) };
    const a = cut(true), b = cut(false), part = areaOf(a) >= areaOf(b) ? a : b, area = areaOf(part); if (area < LEAST) continue;
    if (alongU) { if (part === a) from.u1 = a.u0; else from.u0 = b.u1; } else if (part.v1 === from.v1) from.v1 = part.v0; else from.v0 = part.v1;
    from.area = areaOf(from); rooms.push({ k, u0: part.u0, v0: part.v0, u1: part.u1, v1: part.v1, use: 'bedroom', area, zone: rooms.length, open: false });
  }
}

/** What each room is for. */
function name(rooms: Room[], h: Home, front: XY) {
  for (let k = 0; k < h.floors; k++) {
    const mine = rooms.filter((r) => r.k === k), closed = mine.filter((r) => !r.open && r.use === 'bedroom').sort((a, b) => a.area - b.area), open = mine.filter((r) => r.use === 'living').sort((a, b) => a.area - b.area);
    closed.slice(0, closed.length > 5 ? 2 : 1).forEach((r) => { if (r.area < 13) r.use = 'bath'; });
    const rest = closed.filter((r) => r.use !== 'bath');
    if (k === 0) {
      const far = open.filter((r) => !(front[0] >= r.u0 && front[0] <= r.u1 && front[1] >= r.v0 && front[1] <= r.v1));
      if (open.length > 1 && far.length) far[0].use = 'kitchen'; else if (rest.length) rest.pop()!.use = 'kitchen';
      const uses: Use[] = h.floors > 1 ? ['living', 'study', 'bedroom'] : ['master', 'kids', 'study', 'living', 'bedroom'];
      rest.reverse().forEach((r, i) => { r.use = r.area < 9 && i > 0 ? 'laundry' : uses[i % uses.length]; });
    } else rest.reverse().forEach((r, i) => { r.use = i === 0 ? 'master' : (['kids', 'kids', 'study', 'bedroom'] as const)[(i - 1) % 4]; });
  }
}

/** Every wall as its rooms see it. */
export function faces(h: Home, ring: XY[], from: number[], outer: XY[], rooms: Room[], partitions: Partition[], storey: number, at: (k: number, u: number, v: number) => number, way: XY): Face[] {
  const out: Face[] = [], levels = [...new Set(rooms.map((r) => r.k))];
  // The front door is in the wall whose line runs through it, and that looks its way.
  let entry = -1, off = 0.7;
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, du = (b[0] - a[0]) / l, dv = (b[1] - a[1]) / l, t = -(a[0] * du + a[1] * dv), d = Math.abs(a[0] * dv - a[1] * du); if (d < off && Math.min(l, t + HOME.front / 2) - Math.max(0, t - HOME.front / 2) > 0.76 && Math.abs(du * way[0] + dv * way[1]) < 0.3) { off = d; entry = i; } });
  for (const k of levels) ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.02) return;
    const du = (b[0] - a[0]) / l, dv = (b[1] - a[1]) / l, nu = -dv, nv = du, o = outer[from[i]], shift = (a[0] - o[0]) * du + (a[1] - o[1]) * dv;
    const holes: Hole[] = h.windows.filter((w) => w[0] === from[i] && Math.floor((w[2] - h.base) / storey) === k).map((w) => ({ t: w[1] - shift, w: w[3], z0: Math.max(0, w[2] - w[4] / 2 - h.base - k * storey), z1: Math.min(storey - HOME.slab - 0.02, w[2] + w[4] / 2 - h.base - k * storey), kind: 'window', shut: w[5] }));
    if (k === 0 && i === entry) { const t = -(a[0] * du + a[1] * dv), t0 = Math.max(0.01, t - HOME.front / 2), t1 = Math.min(l - 0.01, t + HOME.front / 2); holes.push({ t: (t0 + t1) / 2, w: t1 - t0, z0: 0, z1: HOME.frontHigh, kind: 'front', shut: 0 }); }
    // Cut where the wall passes from one room to the next.
    const cut = [0, l];
    for (const r of rooms) if (r.k === k) for (const [line, p, d] of [[r.u0, a[0], du], [r.u1, a[0], du], [r.v0, a[1], dv], [r.v1, a[1], dv]] as const) if (Math.abs(d) > 1e-4) { const t = (line - p) / d; if (t > 0.03 && t < l - 0.03) cut.push(t); }
    // Where two open rooms meet in the doorway, their seam goes beside it.
    if (k === 0 && i === entry) { const m = -(a[0] * du + a[1] * dv), w = HOME.front / 2 + 0.03; cut.forEach((t, j) => { if (Math.abs(t - m) < w && t > 0 && t < l) cut[j] = Math.min(l, Math.max(0, t < m ? m - w : m + w)); }); }
    cut.sort((p, q) => p - q);
    const roomAt = (m: number) => at(k, a[0] + du * m + nu * 0.06, a[1] + dv * m + nv * 0.06);
    for (let j = 0; j < cut.length - 1; j++) {
      if (cut[j + 1] - cut[j] < 0.01) continue;
      const t0 = cut[j], room = roomAt((t0 + cut[j + 1]) / 2);
      // Lines of rooms elsewhere in the house don't part this wall.
      while (j + 2 < cut.length && (cut[j + 2] - cut[j + 1] < 0.01 || roomAt((cut[j + 1] + cut[j + 2]) / 2) === room)) j++;
      const t1 = cut[j + 1]; if (room < 0) continue;
      out.push({ k, room, u: a[0] + du * t0, v: a[1] + dv * t0, du, dv, nu, nv, l: t1 - t0, outer: true, holes: holes.filter((q) => q.t + q.w / 2 > t0 && q.t - q.w / 2 < t1).map((q) => ({ ...q, t: q.t - t0 })) });
    }
  });
  for (const p of partitions) for (const side of [-1, 1]) {
    const m = (p.from + p.to) / 2, d = side * HOME.part / 2, u = p.along === 'v' ? p.at + d : m, v = p.along === 'v' ? m : p.at + d, room = at(p.k, u + (p.along === 'v' ? d : 0), v + (p.along === 'v' ? 0 : d));
    if (room < 0) continue;
    // Seen from the room, a face runs with its front to the left of the way it goes.
    const nu = p.along === 'v' ? side : 0, nv = p.along === 'v' ? 0 : side, du = nv, dv = -nu, back = (p.along === 'v' ? dv : du) < 0, s = back ? p.to : p.from;
    out.push({ k: p.k, room, u: p.along === 'v' ? p.at + d : s, v: p.along === 'v' ? s : p.at + d, du, dv, nu, nv, l: p.to - p.from, outer: false, high: p.high, holes: p.doors.map((q) => ({ ...q, t: back ? p.to - q.t : q.t - p.from })) });
  }
  return out;
}
