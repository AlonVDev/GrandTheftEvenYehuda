// A shop as the builder of houses takes it: one room behind a front of glass, with the things of its layout.
import type { XY } from '../geom.ts';
import { HOME, type Home } from '../home/plan.ts';
import type { Real } from '../home/real/spec.ts';
import { rgb } from '../build/mesh.ts';
import { type ShopRoom, layout } from './layout.ts';

/** Shops are numbered after the houses. */
export const SHOP_ID = 9_000_000;
/** Metres the floor lies over that of the town, so that the two never show through each other. */
export const LIFT = 0.035;

/** Height of the ceiling over the floor. */
export const ceiling = (s: ShopRoom) => Math.max(2.75, s.h + 0.15);

/** From metres along the front and into the shop to the data frame. */
export const placed = (s: ShopRoom, u: number, v: number): XY => [s.x - s.ny * u - s.nx * v, s.y + s.nx * u - s.ny * v];

/** What the worker needs to build it. */
export function shopHome(s: ShopRoom, i: number): Home {
  const base = s.base + LIFT, top = s.h - 0.02, half = HOME.front / 2 + 0.03, t = (u: number) => u - s.from, windows: Home['windows'] = [];
  const pane = (a: number, b: number, lo: number, hi: number) => { if (b - a > 0.12) windows.push([0, t((a + b) / 2), base + (lo + hi) / 2, b - a, hi - lo, 0]); };
  pane(s.f0, -half, 0.1, top); pane(half, s.f1, 0.1, top); pane(-HOME.front / 2, HOME.front / 2, HOME.frontHigh + 0.05, top);
  return { id: SHOP_ID + i, seed: (i * 0.618) % 1, x: s.x, y: s.y, nx: s.nx, ny: s.ny, base, top: base + ceiling(s) + HOME.slab, floors: 1, ring: ([[s.from, 0], [s.to, 0], [s.to, s.deep], [s.from, s.deep]] as const).map(([u, v]) => placed(s, u, v)), windows, leaf: '', shop: s };
}

export function shopReal(s: ShopRoom): Real {
  const l = layout(s);
  return { door: [0, 0], along: 1, inward: 1, turn: [-s.ny, s.nx], style: { walls: [l.walls, l.walls], accent: l.accent, wood: rgb('#8a6848'), floor: l.floor }, rooms: [[0, 'living', 'shop', s.from, 0, s.to, s.deep]], doors: [], gaps: [], walls: [], low: [], flights: [], rises: 1, things: l.things.map(([u, v, turn, p, up]) => (up === undefined ? [0, u, v, turn, p] : [0, u, v, turn, p, up])), curtains: [] };
}

/** Steps before a door that stands higher than the pavement: metres to each side, one tread, the highest riser. */
export const STOOP = { half: 0.8, tread: 0.3, riser: 0.17, least: 0.06, most: 1.3 };
/** How many steps a door needs that lies `rise` metres over the ground before it. */
export const stoopSteps = (rise: number) => (rise > STOOP.least && rise < STOOP.most ? Math.ceil(rise / STOOP.riser) : 0);

/** What one walks on over those steps: a slope from the floor of the shop to the ground, in the Three.js frame. */
export function stoop(s: ShopRoom, rise: number): { pos: Float32Array; idx: Uint32Array } | null {
  const n = stoopSteps(rise); if (!n) return null;
  const pos = ([[-1, 0.12, 0], [1, 0.12, 0], [1, 0, 0], [-1, 0, 0], [1, -n * STOOP.tread - 0.1, rise + 0.03], [-1, -n * STOOP.tread - 0.1, rise + 0.03]] as const).flatMap(([side, v, down]) => { const [x, y] = placed(s, side * STOOP.half, v); return [x, s.base + LIFT - down, -y]; });
  return { pos: new Float32Array(pos), idx: new Uint32Array([0, 1, 2, 0, 2, 3, 3, 2, 4, 3, 4, 5]) };
}
