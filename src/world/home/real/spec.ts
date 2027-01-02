// A house whose rooms are known, from a walk through it: its real layout in place of an invented one.
// Lengths are written in the frame of the source (White City's: u along the house, v across), and turned to the front door here.
import { Maker, type Spot } from '../maker.ts';
import type { RGB } from '../../build/mesh.ts';
import type { XY } from '../../geom.ts';
import type { Stuff } from '../paint.ts';
import { type Kit, type Piece, curtains } from '../pieces.ts';
import { type Flight, HOME, type Hole, type Home, type Partition, type Plan, type Room, type Use, faces, inset, runs, within } from '../plan.ts';
import type { Body, Style } from '../shell.ts';
import type { Shadow } from '../furnish.ts';

/** storey, use, zone, from u, v to u, v, and what is special: colours, a ceiling over the start of stairs, a roof one sees from below. */
export type RoomSpec = [number, Use, string, number, number, number, number, { wall?: RGB; floor?: Stuff; /** How high the walls of a bathroom are tiled. */ tiled?: number; tile?: Stuff; lid?: true; vault?: { pitch: number; at: number } }?];
export interface Real {
  /** Place of the front door in the frame of the source, and which way its u and v run against ours (1 or -1). */
  door: XY; along: 1 | -1; inward: 1 | -1;
  /** Direction of u of the plan, data frame. */
  turn: XY;
  /** Whole outline where the house is more than one building of the map; data frame, counter-clockwise. */
  ring?: XY[];
  /** Colours of the house, where a room has none of its own. */
  style: Partial<Style>;
  rooms: RoomSpec[];
  /** Doors (width with a frame round it) and plain openings: storey, a point on the wall, width; for openings from and to above the floor. */
  doors: [number, number, number, number][];
  gaps: [number, number, number, number, number?, number?][];
  /** Walls between places of one room: storey, from, to, height if they don't reach the ceiling. */
  walls: [number, number, number, number, number, number?][];
  /** Walls between rooms that are only so high: storey, a point on them, height. */
  low: [number, number, number, number][];
  /** Stairs: rectangle, quarter turns of the way up (0 is +v, 1 is +u), rises below it, treads (0: a landing). `rises` for a storey. */
  flights: [number, number, number, number, number, number, number][]; rises: number;
  /** Furniture: storey, middle of its back, quarter turns it faces, piece, height it hangs at. */
  things: [number, number, number, number, Piece, number?][];
  /** Its own lamps, where they are known: storey, place, and the lamp one sees (0 a flat round one, 1 a shade on a cord), or -1 where a piece of `things` is the lamp. */
  lamps?: [number, number, number, 0 | 1 | -1][];
  /** Rooms with curtains: storey, a point in it, colour. */
  curtains: [number, number, number, RGB][];
}

export function realPlan(h: Home, r: Real): Plan {
  const [c, s] = r.turn, outer = (r.ring ?? h.ring).map(([x, y]): XY => { const dx = x - h.x, dy = y - h.y; return [dx * c + dy * s, dy * c - dx * s]; }), { ring, from } = inset(outer, HOME.wall);
  const at = (u: number, v: number): XY => [r.along * (u - r.door[0]), r.inward * (v - r.door[1])], storey = (h.top - h.base) / h.floors, names = [...new Set(r.rooms.map((q) => q[2]))];
  const rect = (u0: number, v0: number, u1: number, v1: number) => { const a = at(u0, v0), b = at(u1, v1); return { u0: Math.min(a[0], b[0]), v0: Math.min(a[1], b[1]), u1: Math.max(a[0], b[0]), v1: Math.max(a[1], b[1]) }; };
  const inside = (u: number, v: number) => within(ring, u, v), area = (q: ReturnType<typeof rect>) => { let n = 0; const du = (q.u1 - q.u0) / 20, dv = (q.v1 - q.v0) / 20; for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) if (inside(q.u0 + (i + 0.5) * du, q.v0 + (j + 0.5) * dv)) n++; return n * du * dv; };
  const rooms: Room[] = r.rooms.map(([k, use, zone, u0, v0, u1, v1, more]) => { const q = rect(u0, v0, u1, v1); return { k, ...q, use, area: area(q), zone: names.indexOf(zone), open: false, ...(r.style.walls && { wall: r.style.walls[0] }), ...(r.style.smooth && { smooth: true as const }), ...more, ...(more?.vault && { vault: { pitch: more.vault.pitch, at: at(0, more.vault.at)[1] } }) }; });
  const find = (k: number, u: number, v: number) => rooms.findIndex((q) => q.k === k && u >= q.u0 - 1e-6 && u <= q.u1 + 1e-6 && v >= q.v0 - 1e-6 && v <= q.v1 + 1e-6);

  // A wall wherever two different places meet.
  const partitions: Partition[] = [];
  rooms.forEach((p, i) => rooms.forEach((q, j) => {
    if (i === j || p.k !== q.k || p.zone === q.zone || (p.use === 'void' && q.use === 'void')) return;
    for (const along of ['v', 'u'] as const) {
      const [line, other, lo, hi] = along === 'v' ? [p.u1, q.u0, Math.max(p.v0, q.v0), Math.min(p.v1, q.v1)] : [p.v1, q.v0, Math.max(p.u0, q.u0), Math.min(p.u1, q.u1)];
      if (Math.abs(line - other) < 1e-3 && hi - lo > 0.05) for (const [a, b] of runs(inside, along, line, lo, hi)) partitions.push({ k: p.k, along, at: line, from: a, to: b, doors: [] });
    }
  }));
  for (const [k, u0, v0, u1, v1, high] of r.walls) { const q = rect(u0, v0, u1, v1), along = q.u1 - q.u0 < q.v1 - q.v0 ? 'v' : 'u'; partitions.push({ k, along, at: along === 'v' ? q.u0 : q.v0, from: along === 'v' ? q.v0 : q.u0, to: along === 'v' ? q.v1 : q.u1, doors: [], high }); }
  /** The wall that a point of the drawing lies on. */
  const on = (k: number, u: number, v: number, w: number): { p: Partition; t: number } => {
    const [a, b] = at(u, v); let best: Partition | null = null, near = 0.12;
    for (const p of partitions) { const [d, t] = p.along === 'v' ? [Math.abs(a - p.at), b] : [Math.abs(b - p.at), a]; if (p.k === k && d < near && t - w / 2 > p.from - 0.01 && t + w / 2 < p.to + 0.01) { near = d; best = p; } }
    if (!best) throw new Error(`house ${h.id}: no wall on storey ${k} at ${u}, ${v} for ${w} m`);
    return { p: best, t: best.along === 'v' ? b : a };
  };
  const cut = (k: number, u: number, v: number, w: number, z0: number, z1: number, kind: Hole['kind']) => { const { p, t } = on(k, u, v, w); p.doors.push({ t, w, z0, z1, kind, shut: 0 }); };
  for (const [k, u, v, w] of r.doors) cut(k, u, v, w, 0, HOME.doorHigh, 'door');
  for (const [k, u, v, w, z0 = 0, z1 = storey] of r.gaps) cut(k, u, v, w, z0, z1, 'gap');
  for (const [k, u, v, high] of r.low) on(k, u, v, 0).p.high = high;

  const flights: Flight[] = r.flights.map(([u0, v0, u1, v1, turn, below, treads]) => ({ ...rect(u0, v0, u1, v1), du: r.along * Math.round(Math.sin((turn * Math.PI) / 2)), dv: r.inward * Math.round(Math.cos((turn * Math.PI) / 2)), below, treads, rise: storey / r.rises }));
  const own = { ...h, ring: outer }, way: XY = [h.nx * c + h.ny * s, h.ny * c - h.nx * s];
  return { ox: h.x, oy: h.y, c, s, ring, storey, floors: h.floors, rooms, partitions, stairs: null, flights, door: { u: 0, v: 0 }, faces: faces(own, ring, from, outer, rooms, partitions, storey, find, way) };
}

/** Puts the furniture of the drawing in its place. */
export function dress(p: Plan, r: Real, q: Maker, kit: Kit, body: Body, shadows: Shadow[]) {
  const at = (u: number, v: number): XY => [r.along * (u - r.door[0]), r.inward * (v - r.door[1])];
  const room = (k: number, u: number, v: number) => p.rooms.findIndex((o) => o.k === k && u >= o.u0 && u <= o.u1 && v >= o.v0 && v <= o.v1);
  for (const [k, uw, vw, turn, piece, up = 0] of r.things) {
    const [u, v] = at(uw, vw), a = (turn * Math.PI) / 2, s: Spot = { u, v, nu: r.along * Math.sin(a), nv: r.inward * Math.cos(a) }, z = k * p.storey, m = { u: u + (s.nu * piece.d) / 2, v: v + (s.nv * piece.d) / 2 };
    q.paint.room = Math.max(0, room(k, m.u, m.v)); q.stand(s, z + up); piece.make(q, kit);
    if (up > 0.9 || piece.h < 0.1) continue;
    body.box(m.u, m.v, piece.w / 2 - 0.03, piece.d / 2 - 0.03, -s.nv, s.nu, z + up, z + up + piece.h);
    if (up < 0.1) shadows.push([m.u, m.v, piece.w / 2 + 0.12, piece.d / 2 + 0.12, -s.nv, s.nu, z]);
  }
  for (const [k, uw, vw, color] of r.curtains) {
    const i = room(k, ...at(uw, vw)); q.paint.room = i;
    for (const f of p.faces) if (f.room === i) for (const o of f.holes) if (o.kind === 'window' && o.t - o.w / 2 > 0.3 && o.t + o.w / 2 < f.l - 0.3) { q.stand({ u: f.u + f.du * o.t, v: f.v + f.dv * o.t, nu: f.nu, nv: f.nv }, k * p.storey); curtains(q, { ...kit, cloth: color }, o.w, Math.min(p.storey - HOME.slab - 0.06, o.z1 + 0.14)); }
  }
}

/** The lamps of the drawing. */
export const lampsOf = (p: Plan, r: Real, high: number) => r.lamps!.map(([k, uw, vw, kind]) => {
  const u = r.along * (uw - r.door[0]), v = r.inward * (vw - r.door[1]), room = p.rooms.findIndex((o) => o.k === k && u >= o.u0 && u <= o.u1 && v >= o.v0 && v <= o.v1); if (room < 0) throw new Error(`no room for the lamp at ${uw}, ${vw} on storey ${k}`);
  return { room, u, v, z: k * p.storey + high - 0.25, kind };
});
