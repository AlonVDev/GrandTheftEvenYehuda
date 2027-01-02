// One building: walls with real window and shop openings, glass, shutters, door, steps, balconies and what stands on the roof.
import { type XY, hash, signedArea } from '../geom.ts';
import { HOME, type Home } from '../home/plan.ts';
import type { Building } from '../schema.gen.ts';
import { greenhouse } from './greenhouse.ts';
import { type Items, type Meshes, type RGB, type Solid, type V3, rgb, shade, pane as ownOf } from './mesh.ts';
import { PARAPET, roof } from './roof.ts';

const LOOK = {
  glassDepth: 0.17, shutterDepth: 0.11, kitDepth: 0,
  balconyDepth: 1.35, stepRise: 0.17, stepRun: 0.3,
  shopRooms: 5 * 7, roomColumns: 5, roomRows: 7, passageDepth: 4,
};
const TRIM = rgb('#efece5'), PLINTH = rgb('#b8b0a0'), STEP = rgb('#cfc8ba'), FRAME = rgb('#33373a'), METAL = rgb('#4a4f53'), PASSAGE_FLOOR = rgb('#a98a76');
const CURTAINS = ['#39434a', '#2f383e', '#4b5256', '#8c8372', '#a39c8d', '#30383a'].map(rgb);
const SHUTTERS = ['#f1efe8', '#e6e1d6', '#d3cec2', '#f1efe8', '#c9b391'].map(rgb);
const DOORS = ['#6b4a31', '#8a5a36', '#3f4a52', '#e9e6df', '#40594a', '#7b3b2f'].map(rgb);
const ROOM = { high: 2.45, door: rgb('#c2c5c7') };
const DOOR_MODELS = ['door_leaf', 'door_leaf_2', 'door_leaf_3', 'door_leaf_4'];

interface Opening { edge: number; t: number; y: number; w: number; h: number; kit: string; shut: number }

export interface Wall { a: XY; ux: number; uy: number; nx: number; ny: number; l: number }

export function walls(ring: XY[]): Wall[] {
  return ring.map((a, i) => {
    const c = ring[(i + 1) % ring.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1e-6;
    const ux = (c[0] - a[0]) / l, uy = (c[1] - a[1]) / l;
    return { a, ux, uy, nx: uy, ny: -ux, l };
  });
}

/** Rotation about the vertical that turns a model's front (+z in Three.js) to look along a map direction. */
export const facingYaw = (nx: number, ny: number) => Math.atan2(nx, -ny);

export function house(b: Building, m: Meshes, items: Items, solid: Solid, shade: Solid): Home | null {
  const raw = b.ring.map((p) => [p[0], p[1]] as XY), ccw = signedArea(raw) > 0;
  const ring = ccw ? raw : [...raw].reverse(), n = ring.length;
  const edge = (e: number) => (ccw ? e : (n - 2 - e + n) % n);
  const W = walls(ring), surface = b.material === 'stone' ? 'stone' : 'plaster', color = rgb(b.wall);
  const openings: Opening[] = b.openings.map((o) => {
    const [e, t, y, w, h, kit, shut] = o as [number, number, number, number, number, string, number], k = edge(e);
    return { edge: k, t: ccw ? t : W[k].l - t, y: b.base + y, w, h, kit, shut };
  });
  m.foot = b.base - 0.15;
  const front = b.kind === 'house' && b.door && b.doorAt ? { edge: edge(b.door[0]), t: ccw ? b.door[1] : W[edge(b.door[0])].l - b.door[1], y: b.base + HOME.frontHigh / 2, w: HOME.front, h: HOME.frontHigh, kit: 'door', shut: 0 } : null;
  // A door that can be opened has a hole in the wall behind it, filled until somebody comes.
  const opens = front && front.t - front.w / 2 > 0.05 && front.t + front.w / 2 < W[front.edge].l - 0.05 && b.top - b.base > HOME.frontHigh + 0.2 ? front : null;
  const seed = hash(ring[0][0], ring[0][1]);
  const shutter = SHUTTERS[Math.floor(seed * SHUTTERS.length)];
  const film = b.kind === 'greenhouse', high = b.top + (b.roof === 0 && !film ? PARAPET : 0);
  // Where a part of the same house stands against a wall, the wall begins above its roof.
  const joined = (b.joined ?? []).map(([e, from, to, up]) => { const k = edge(e), t0 = ccw ? from : W[k].l - to, t1 = ccw ? to : W[k].l - from, z1 = Math.min(b.top + PARAPET, b.base + up); return { edge: k, t: (t0 + t1) / 2, y: (b.low + z1) / 2, w: t1 - t0, h: z1 - b.low, kit: 'joined', shut: 0 }; });
  W.forEach((w, i) => {
    if (w.l < 0.03) return;
    const next = joined.filter((o) => o.edge === i); if (next.some((o) => o.w > w.l - 0.05 && o.y + o.h / 2 > b.top)) return;
    const gate = opens?.edge === i ? opens : null, mine = openings.filter((o) => o.edge === i && o.t - o.w / 2 > 0.02 && o.t + o.w / 2 < w.l - 0.02 && o.y + o.h / 2 < b.top - 0.05);
    if (!film) wallWithHoles(m, b.material === 'wood' ? 'wood' : surface, w, b.low, b.top, [...mine, ...next, ...(gate ? [gate] : [])], color);
    if (gate) strip(m, b.material === 'wood' ? 'wood' : surface, w, gate.t - gate.w / 2, gate.t + gate.w / 2, b.base, b.base + gate.h, 0, color, false);
    const passages = [...mine.filter((o) => o.kit === 'open'), ...next, ...(gate ? [gate] : [])];
    for (const o of mine) if (o.kit === 'open') passage(m, solid, w, o, b.low, color, surface); else opening(b, m, items, w, o, color, surface, shutter);
    const face = (t0: number, t1: number, z0: number, z1: number) => solid.quad([w.a[0] + w.ux * t0, w.a[1] + w.uy * t0, z0], [w.a[0] + w.ux * t1, w.a[1] + w.uy * t1, z0], [w.a[0] + w.ux * t1, w.a[1] + w.uy * t1, z1], [w.a[0] + w.ux * t0, w.a[1] + w.uy * t0, z1]);
    let from = 0;
    for (const o of passages.sort((p, q) => p.t - q.t)) { face(from, o.t - o.w / 2, b.low, b.top + PARAPET); from = o.t + o.w / 2; face(o.t - o.w / 2, from, o.y + o.h / 2, b.top + PARAPET); }
    face(from, w.l, b.low, b.top + PARAPET);
    shade.quad([w.a[0], w.a[1], b.low], [w.a[0] + w.ux * w.l, w.a[1] + w.uy * w.l, b.low], [w.a[0] + w.ux * w.l, w.a[1] + w.uy * w.l, high], [w.a[0], w.a[1], high]);
    // The base course that takes the splashes, a little proud of the wall.
    let foot = 0;
    for (const o of [...passages, { t: w.l, w: 0 }]) { if (!b.annex && !film && o.t - o.w / 2 - foot > 0.5) strip(m, 'paint', w, foot, o.t - o.w / 2, b.low, b.base + 0.12, 0.025, PLINTH); foot = o.t + o.w / 2; }
    if (b.floors > 1 && b.material === 'stone' && w.l > 1) for (let f = 1; f < b.floors; f++) {
      const z = b.base + ((b.top - b.base) * f) / b.floors;
      if (!mine.some((o) => Math.abs(o.y - z) < o.h / 2 + 0.12)) strip(m, 'paint', w, 0, w.l, z - 0.09, z + 0.09, 0.05, TRIM);
    }
  });
  if (film) { greenhouse(m, W, ring, b.low, b.base, b.top); return null; }
  const spots = roof(m, b, ring, b.top, color, surface);
  if (b.doorAt && b.door) door(b, m, items, solid, seed);
  for (const [e, t, up, kind] of (b.parts ?? []) as [number, number, number, string][]) {
    const w = W[edge(e)], d = ccw ? t : w.l - t;
    items.put('part_' + kind, w.a[0] + w.ux * d, w.a[1] + w.uy * d, b.base + up, facingYaw(w.nx, w.ny));
  }
  for (const [e, from, to, kind, tone] of (b.panels ?? []) as [number, number, number, 'wood' | 'stone', string][]) {
    const w = W[edge(e)], t0 = ccw ? from : w.l - to, t1 = ccw ? to : w.l - from, gap = opens?.edge === edge(e) && opens.t + 0.5 > t0 && opens.t - 0.5 < t1 ? opens : null;
    if (!gap) { strip(m, kind, w, t0, t1, b.base, b.top - 0.02, 0.05, rgb(tone)); continue; }
    const a = Math.max(t0, gap.t - gap.w / 2), c = Math.min(t1, gap.t + gap.w / 2);
    if (a - t0 > 0.02) strip(m, kind, w, t0, a, b.base, b.top - 0.02, 0.05, rgb(tone));
    if (t1 - c > 0.02) strip(m, kind, w, c, t1, b.base, b.top - 0.02, 0.05, rgb(tone));
    strip(m, kind, w, a, c, b.base + gap.h, b.top - 0.02, 0.05, rgb(tone));
  }
  for (const r of b.rooms ?? []) stairRoom(b, m, solid, shade, r, color);
  for (const [x, y, yaw] of b.solar ?? []) items.put('solar_panel', x, y, b.top + 0.03, yaw);
  if (!b.annex) onRoof(b, items, spots.filter((p) => clear(b, p)), seed);
  if (b.kind === 'house' || b.kind === 'apartments') balconies(b, m, items, W, openings, color, seed);
  if (!opens) return null;
  const w = W[opens.edge];
  return {
    id: b.id, seed: hash(ring[0][1], b.id * 0.37), x: w.a[0] + w.ux * opens.t, y: w.a[1] + w.uy * opens.t, nx: w.nx, ny: w.ny, base: b.base, top: b.top, floors: b.floors, ring, leaf: leafOf(seed),
    windows: openings.filter((o) => o.kit !== 'open' && o.kit !== 'shop').map((o) => [o.edge, o.t, o.y, o.w, o.h, o.shut]),
  };
}

/** The same windows on another outline: that of the whole house, where it is more than one building. */
export function onto(ring: XY[], of: Building): Home['windows'] {
  const own = of.ring.map((p) => [p[0], p[1]] as XY), W = walls(own), to = walls(ring), out: Home['windows'] = [];
  for (const [e, t, y, w, h, , shut] of of.openings as [number, number, number, number, number, string, number][]) {
    const x = W[e].a[0] + W[e].ux * t, z = W[e].a[1] + W[e].uy * t; let best = -1, near = 0.3, at = 0;
    to.forEach((q, i) => { const dx = x - q.a[0], dy = z - q.a[1], s = dx * q.ux + dy * q.uy, d = Math.abs(dx * q.nx + dy * q.ny); if (s > 0 && s < q.l && d < near && Math.abs(q.nx * W[e].nx + q.ny * W[e].ny) > 0.95) { near = d; best = i; at = s; } });
    if (best >= 0) out.push([best, at, of.base + y, w, h, shut]);
  }
  return out;
}

/** A thin band standing `out` metres off a wall. */
function strip(m: Meshes, s: 'paint' | 'plaster' | 'stone' | 'wood', w: Wall, t0: number, t1: number, z0: number, z1: number, out: number, c: RGB, lid = true) {
  const at = (t: number, d: number, z: number): V3 => [w.a[0] + w.ux * t + w.nx * d, w.a[1] + w.uy * t + w.ny * d, z];
  m.face(s, [at(t0, out, z0), at(t1, out, z0), at(t1, out, z1), at(t0, out, z1)], c, [w.nx, w.ny, 0]);
  if (lid) m.face(s, [at(t0, 0, z1), at(t0, out, z1), at(t1, out, z1), at(t1, 0, z1)], c, [0, 0, 1]);
}

/** The wall in upright strips, leaving a hole for every opening. */
function wallWithHoles(m: Meshes, s: 'plaster' | 'stone' | 'wood', w: Wall, z0: number, z1: number, holes: Opening[], c: RGB) {
  const cuts = [0, w.l];
  for (const o of holes) cuts.push(o.t - o.w / 2, o.t + o.w / 2);
  cuts.sort((p, q) => p - q);
  const n: V3 = [w.nx, w.ny, 0], at = (t: number, z: number): V3 => [w.a[0] + w.ux * t, w.a[1] + w.uy * t, z];
  let start = 0, prev = '';
  const flush = (t0: number, t1: number, gaps: [number, number][]) => {
    let z = z0;
    for (const [lo, hi] of [...gaps, [z1, z1] as [number, number]]) {
      if (lo - z > 0.01) m.face(s, [at(t0, z), at(t1, z), at(t1, lo), at(t0, lo)], c, n);
      z = Math.max(z, hi);
    }
  };
  let gaps: [number, number][] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const mid = (cuts[i] + cuts[i + 1]) / 2;
    if (cuts[i + 1] - cuts[i] < 0.002) continue;
    const here = holes.filter((o) => Math.abs(o.t - mid) < o.w / 2).map((o) => [Math.max(z0, o.y - o.h / 2), o.y + o.h / 2] as [number, number]).sort((p, q) => p[0] - q[0]);
    const key = here.join('|');
    if (key !== prev || i === 0) {
      if (i > 0 && cuts[i] > start) flush(start, cuts[i], gaps);
      start = cuts[i]; gaps = here; prev = key;
    }
  }
  flush(start, w.l, gaps);
}

/** A passage without a door: a room you can walk into, with a floor, a ceiling, three walls and a light. */
function passage(m: Meshes, solid: Solid, w: Wall, o: Opening, low: number, wall: RGB, s: 'plaster' | 'stone') {
  const t0 = o.t - o.w / 2, t1 = o.t + o.w / 2, z0 = o.y - o.h / 2, z1 = o.y + o.h / 2, d = LOOK.passageDepth, tone = shade(wall, 0.62);
  const at = (t: number, v: number, z: number): V3 => [w.a[0] + w.ux * t - w.nx * v, w.a[1] + w.uy * t - w.ny * v, z];
  const faces: ['plaster' | 'stone' | 'paint', V3[], V3, RGB][] = [
    [s, [at(t0, 0, low), at(t0, d, low), at(t0, d, z1), at(t0, 0, z1)], [w.ux, w.uy, 0], tone],
    [s, [at(t1, d, low), at(t1, 0, low), at(t1, 0, z1), at(t1, d, z1)], [-w.ux, -w.uy, 0], tone],
    [s, [at(t0, d, low), at(t1, d, low), at(t1, d, z1), at(t0, d, z1)], [w.nx, w.ny, 0], tone],
    [s, [at(t0, d, z1), at(t1, d, z1), at(t1, 0, z1), at(t0, 0, z1)], [0, 0, -1], tone],
    ['paint', [at(t0, 0, z0), at(t1, 0, z0), at(t1, d, z0), at(t0, d, z0)], [0, 0, 1], PASSAGE_FLOOR],
  ];
  for (const [surface, q, n, c] of faces) { m.face(surface, q, c, n); solid.quad(q[0], q[1], q[2], q[3]); }
}

function opening(b: Building, m: Meshes, items: Items, w: Wall, o: Opening, wall: RGB, s: 'plaster' | 'stone', shutter: RGB) {
  const t0 = o.t - o.w / 2, t1 = o.t + o.w / 2, z0 = o.y - o.h / 2, z1 = o.y + o.h / 2, n: V3 = [w.nx, w.ny, 0];
  const at = (t: number, d: number, z: number): V3 => [w.a[0] + w.ux * t - w.nx * d, w.a[1] + w.uy * t - w.ny * d, z];
  const depth = LOOK.glassDepth, r = hash(w.a[0] + o.t * 3.1, o.y + w.a[1]), lining = shade(wall, 0.93);
  m.face(s, [at(t0, 0, z0), at(t0, depth, z0), at(t0, depth, z1), at(t0, 0, z1)], lining, [w.ux, w.uy, 0]);
  m.face(s, [at(t1, depth, z0), at(t1, 0, z0), at(t1, 0, z1), at(t1, depth, z1)], lining, [-w.ux, -w.uy, 0]);
  m.face(s, [at(t0, depth, z1), at(t1, depth, z1), at(t1, 0, z1), at(t0, 0, z1)], lining, [0, 0, -1]);
  m.face('paint', [at(t0, 0, z0), at(t1, 0, z0), at(t1, depth, z0), at(t0, depth, z0)], TRIM, [0, 0, 1]);
  const pane: V3[] = [at(t0, depth, z0), at(t1, depth, z0), at(t1, depth, z1), at(t0, depth, z1)];
  if (o.y - b.low < 3.6 && o.shut < 0.8) { const p = at(o.t, -1.1, o.y); m.panes.push(p[0], p[2], -p[1], w.nx, -w.ny, o.kit === 'shop' ? 2 : ownOf(pane[0]), Math.min(o.kit === 'shop' ? 1.1 : 2, (o.w * o.h) / 1.7) * (1 - o.shut)); }
  if (o.kit === 'shop') { shopFront(m, w, o, pane, r); return; }
  m.face('glass', pane, CURTAINS[Math.floor(r * CURTAINS.length)], n);
  if (o.shut > 0.03) {
    const z = z1 - o.h * o.shut, d = LOOK.shutterDepth;
    m.face('shutter', [at(t0, d, z), at(t1, d, z), at(t1, d, z1), at(t0, d, z1)], shutter, n);
  }
  if (o.kit && !b.frame) {
    const p = at(o.t, LOOK.kitDepth, o.y);
    items.put('kit_' + o.kit, p[0], p[1], p[2], facingYaw(w.nx, w.ny));
  } else frame(m, at, t0, t1, z0, z1, n, b.frame ? rgb(b.frame) : FRAME);
  if (b.kind === 'apartments' && r > 0.72 && z0 > b.base + 2) {
    const p = at(o.t + o.w / 2 + 0.75, -0.2, o.y - 0.5);
    if (o.t + o.w / 2 + 1.3 < w.l) items.put('ac_unit', p[0], p[1], p[2], facingYaw(w.nx, w.ny));
  }
}

/** A plain frame for openings of an unusual size. */
function frame(m: Meshes, at: (t: number, d: number, z: number) => V3, t0: number, t1: number, z0: number, z1: number, n: V3, color: RGB) {
  const f = 0.06, d = 0.13, bars = [[t0, t0 + f, z0, z1], [t1 - f, t1, z0, z1], [t0, t1, z0, z0 + f], [t0, t1, z1 - f, z1]], mid = (t0 + t1) / 2;
  if (t1 - t0 > 1.1) bars.push([mid - f / 2, mid + f / 2, z0, z1]);
  for (const [a, b, c, e] of bars) m.face('paint', [at(a, d, c), at(b, d, c), at(b, d, e), at(a, d, e)], color, n);
}

/** A shop window: a picture of a shop inside, behind glass, with posts and a kick plate. */
function shopFront(m: Meshes, w: Wall, o: Opening, pane: V3[], r: number) {
  const part = m.part('shop'), room = Math.floor(r * 31), col = room % LOOK.roomColumns, row = Math.floor(room / LOOK.roomColumns);
  // The top third of each picture holds that shop's own name board, so only the shelves below it are shown.
  const u0 = (col + 0.02) / LOOK.roomColumns, u1 = (col + 0.98) / LOOK.roomColumns, v1 = 1 - (row + 0.36) / LOOK.roomRows, v0 = 1 - (row + 0.98) / LOOK.roomRows;
  const first = part.pos.length / 3;
  pane.forEach((p, i) => { part.vertex(p, [w.nx, w.ny, 0], [1, 1, 1], 1); part.uv.push(i === 0 || i === 3 ? u0 : u1, i < 2 ? v0 : v1); });
  part.idx.push(first, first + 1, first + 2, first, first + 2, first + 3);
  const z0 = o.y - o.h / 2, z1 = o.y + o.h / 2, count = Math.max(1, Math.round(o.w / 1.7));
  const box = (t: number, half: number, lo: number, hi: number) => m.box('paint', w.a[0] + w.ux * t - w.nx * 0.12, w.a[1] + w.uy * t - w.ny * 0.12, lo, hi, half, 0.035, w.ux, w.uy, FRAME, true);
  for (let k = 0; k <= count; k++) box(o.t - o.w / 2 + 0.03 + ((o.w - 0.06) * k) / count, 0.03, z0, z1);
  box(o.t, o.w / 2, z0, z0 + 0.28);
  box(o.t, o.w / 2, z1 - 0.07, z1);
  if (o.h > 2.4) box(o.t, o.w / 2, z0 + 2.1, z0 + 2.16);
}

const leafOf = (seed: number) => DOOR_MODELS[Math.floor(seed * 37) % 4];

function door(b: Building, m: Meshes, items: Items, solid: Solid, seed: number) {
  const [x, y, nx, ny, ground, turn = 0] = b.doorAt!, yaw = facingYaw(nx, ny), ux = -ny, uy = nx;
  if (b.kind === 'apartments') items.put('door_apt', x, y, b.base, yaw);
  else {
    items.put('door_frame', x, y, b.base, yaw);
    items.put(leafOf(seed), x, y, b.base, yaw, 1, 1, 1, 0, b.doorColor ? rgb(b.doorColor) : DOORS[Math.floor(seed * 91) % DOORS.length]);
  }
  const rise = b.base - ground, count = Math.min(14, Math.ceil(rise / LOOK.stepRise - 0.3));
  // u runs along the wall, d away from it
  const step = (u0: number, u1: number, d0: number, d1: number, z: number) => {
    const d = (d0 + d1) / 2, u = (u0 + u1) / 2, half = (u1 - u0) / 2, cx = x + nx * d + ux * u, cy = y + ny * d + uy * u;
    m.box('paint', cx, cy, b.low, z, half, (d1 - d0) / 2, ux, uy, STEP);
    solid.wall(cx - ux * half, cy - uy * half, cx + ux * half, cy + uy * half, (d1 - d0) / 2, b.low, z, z);
  };
  // A door that looks straight at a garden wall has only a small landing.
  if (count > 0 && turn !== 2) {
    step(-1.05, 1.05, 0, 1.15, b.base - 0.02);
    for (let k = 1; k <= count; k++) {
      const from = (k - 1) * LOOK.stepRun, to = k * LOOK.stepRun, z = b.base - k * (rise / (count + 1));
      if (turn) step(Math.min(turn * (1.05 + from), turn * (1.05 + to)), Math.max(turn * (1.05 + from), turn * (1.05 + to)), 0, 1.15, z);
      else step(-0.95, 0.95, 1.15 + from, 1.15 + to, z);
    }
  } else if (count > 0) step(-0.7, 0.7, 0, 0.45, b.base - 0.02);
  if (b.kind === 'house' && !b.pergola && b.top - b.base > 2.95 && seed > 0.25) {
    m.box('paint', x + nx * 0.6, y + ny * 0.6, b.base + 2.62, b.base + 2.78, 1.05, 0.6, ux, uy, TRIM, true);
    if (seed > 0.7) for (const e of [-0.98, 0.98]) m.box('paint', x + nx * 1.1 + ux * e, y + ny * 1.1 + uy * e, b.low, b.base + 2.62, 0.045, 0.045, ux, uy, METAL);
  }
}

/** The little room over the stairs, with its door to the roof. */
function stairRoom(b: Building, m: Meshes, solid: Solid, sheet: Solid, r: number[], wall: RGB) {
  const [x, y, w, d, yaw] = r, c = Math.cos(yaw), s = Math.sin(yaw), z = b.top + 0.02, top = z + ROOM.high, n = b.ring.length;
  m.foot = z;
  m.box('plaster', x, y, z, top, w / 2, d / 2, c, s, wall);
  m.box('paint', x, y, top, top + 0.09, w / 2 + 0.08, d / 2 + 0.08, c, s, TRIM, true);
  // the door looks at the middle of the roof
  const dx = b.ring.reduce((q, p) => q + p[0], 0) / n - x, dy = b.ring.reduce((q, p) => q + p[1], 0) / n - y, u = dx * c + dy * s, v = dy * c - dx * s;
  const side = Math.abs(u) / w > Math.abs(v) / d, ox = side ? (Math.sign(u) || 1) * (w / 2) : 0, oy = side ? 0 : (Math.sign(v) || 1) * (d / 2);
  m.box('paint', x + ox * c - oy * s, y + ox * s + oy * c, z + 0.05, z + 2.05, side ? 0.03 : 0.42, side ? 0.42 : 0.03, c, s, ROOM.door);
  for (const q of [solid, sheet]) q.wall(x - (c * w) / 2, y - (s * w) / 2, x + (c * w) / 2, y + (s * w) / 2, d / 2, z, top, top);
}

/** Room for a water heater: not in a stair room, not between solar panels. */
const clear = (b: Building, p: V3) => !(b.rooms ?? []).some(([x, y, w, d]) => Math.hypot(p[0] - x, p[1] - y) < Math.hypot(w, d) / 2 + 0.9) && !(b.solar ?? []).some(([x, y]) => Math.hypot(p[0] - x, p[1] - y) < 2);

function onRoof(b: Building, items: Items, spots: V3[], seed: number) {
  if (b.kind !== 'house' && b.kind !== 'apartments') return;
  // Collectors look south.
  spots.slice(0, b.kind === 'house' ? 1 + (seed > 0.6 ? 1 : 0) : 4).forEach((p) => items.put('solar_heater', p[0], p[1], p[2], (seed - 0.5) * 0.5));
}

/** Slabs with a railing in front of the tall windows above the ground floor. */
function balconies(b: Building, m: Meshes, items: Items, W: Wall[], openings: Opening[], wall: RGB, seed: number) {
  const d = LOOK.balconyDepth, solidFront = seed > 0.55, rail = seed > 0.3 ? rgb('#e7e7e2') : rgb('#3a3e41');
  for (const o of openings) {
    if (o.h < 2 || o.kit === 'shop' || o.y - o.h / 2 < b.base + 1.8) continue;
    const w = W[o.edge], half = Math.min(o.w / 2 + 0.55, o.t - 0.05, w.l - o.t - 0.05), z = o.y - o.h / 2 - 0.02;
    if (half < 0.8) continue;
    const cx = w.a[0] + w.ux * o.t, cy = w.a[1] + w.uy * o.t;
    m.box('paint', cx + w.nx * d / 2, cy + w.ny * d / 2, z - 0.18, z, half, d / 2, w.ux, w.uy, TRIM, true);
    const sides: [number, number, number, number, number, number][] = [[-half, d, half, d, w.ux, w.uy], [half, d, half, 0, -w.nx, -w.ny], [-half, 0, -half, d, w.nx, w.ny]];
    for (const [t0, d0, t1, d1, dx, dy] of sides) {
      const x = cx + w.ux * t0 + w.nx * d0, y = cy + w.uy * t0 + w.ny * d0, l = Math.hypot(t1 - t0, d1 - d0);
      if (solidFront) m.box('plaster', x + (dx * l) / 2, y + (dy * l) / 2, z, z + 0.95, l / 2, 0.06, dx, dy, wall);
      else { const k = Math.max(1, Math.round(l / 1.2)); for (let i = 0; i < k; i++) items.put('ey_fen3_rail', x + (dx * l * i) / k, y + (dy * l * i) / k, z, Math.atan2(dy, dx), l / k / 1.2, 1, 1, 0, rail); }
    }
  }
}
