// Builds the inside of one house: plan, bare rooms, light and furniture. Runs in the worker, or in a test.
import { type Blocks, blocks } from './blocks.ts';
import { furnish, type Shadow } from './furnish.ts';
import { RoomLight } from './light.ts';
import { Maker } from './maker.ts';
import { Paint, type Soaked } from './paint.ts';
import { ceilingLamp } from './pieces.ts';
import { S } from './stuff.ts';
import { REAL } from './real/index.ts';
import { dress, lampsOf, realPlan } from './real/spec.ts';
import type { MallParts } from '../mall/mall.ts';
import { shopReal } from '../shop/room.ts';
import { HOME, type Home, type Plan, plan, within } from './plan.ts';
import { Body, clad, shell, styleOf } from './shell.ts';

export interface BuiltHome {
  id: number;
  inside: Soaked;
  /** See Paint.storeys. */
  storeys: number[];
  base: number;
  storey: number;
  /** Soft shadows under furniture: corners and the place in the shadow's picture. Three.js frame. */
  shadows: Float32Array;
  solid: { pos: Float32Array; idx: Uint32Array };
  /** Windows the sun can shine through, 9 numbers each: middle x, y, z, direction into the room x, z, half width, half height, zone, storey. */
  suns: Float32Array;
  /** Lamps under the ceilings, 5 numbers each: x, y, z, zone, storey. */
  bulbs: Float32Array;
  /** Furniture as cubes, for its shadows; not on simple phones. */
  blocks: Blocks | null;
  /** Only the mall: its shops and its glass. */
  mall?: MallParts;
  /** A shop has its lamps on all day. */
  lit: boolean;
  /** The way in, for tests: a point in each room that can be reached. */
  rooms: { use: string; x: number; y: number; z: number; area: number }[];
}

export function buildHome(h: Home, fine: boolean, shades = fine): BuiltHome {
  const real = h.shop ? shopReal(h.shop) : REAL[h.id], p = real ? realPlan(h, real) : plan(h), st = real ? { ...styleOf(h.seed), ...real.style } : styleOf(h.seed), high = p.storey - HOME.slab, lamps: { room: number; u: number; v: number; z: number; kind: number }[] = [];
  if (real?.lamps) lamps.push(...lampsOf(p, real, high)); else p.rooms.forEach((r, i) => {
    if (r.k >= p.floors || r.use === 'void' || (r.use === 'stairs' && r.k < p.floors - 1)) return;
    // Long rooms and halls have more than one lamp.
    const w = r.u1 - r.u0, d = r.v1 - r.v0, nu = Math.max(1, Math.round(w / 4.8)), nv = Math.max(1, Math.round(d / 4.8));
    for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) { const u = r.u0 + (w * (a + 0.5)) / nu, v = r.v0 + (d * (b + 0.5)) / nv; if (inRoom(p, u, v)) lamps.push({ room: i, u, v, z: r.k * p.storey + high - 0.25, kind: r.use === 'kitchen' && r.area > 9 && nu * nv === 1 ? 1 : 0 }); }
  });
  const light = new RoomLight(p, lamps), paint = new Paint(p, h.base, light), body = new Body(p, h.base), q = new Maker(paint, fine), shadows: Shadow[] = [];
  shell(p, st, paint, body, fine, real ? undefined : clad(p, st, h.seed));
  paint.loose = true;
  const kit = { st, cloth: st.accent, second: st.accent, leg: S('#2a2b2d', undefined, 0.2), rnd: () => 0.5 };
  paint.throwing = shades;
  if (real) dress(p, real, q, kit, body, shadows); else furnish(p, h.seed, st, q, body, shadows);
  paint.throwing = false;
  const bulbs = lamps.flatMap((l) => { const r = p.rooms[l.room], [x, y, z] = body.at([l.u, l.v, l.z]); return [x, z, -y, r.zone % 255, r.k]; });
  for (const l of lamps) if (l.kind >= 0) { paint.room = l.room; q.stand({ u: l.u, v: l.v, nu: 0, nv: 1 }, p.rooms[l.room].k * p.storey); if (h.shop) panel(q, high); else ceilingLamp(q, kit, high, l.kind); }
  const suns: number[] = [], soft: number[] = [];
  for (const f of p.faces) if (f.outer && f.k < p.floors) for (const o of f.holes) if (o.kind === 'window' && o.shut < 0.9) {
    const top = o.z1 - (o.z1 - o.z0) * o.shut, [x, y, z] = body.at([f.u + f.du * o.t, f.v + f.dv * o.t, f.k * p.storey + (o.z0 + top) / 2]);
    suns.push(x, z, -y, f.nu * p.c - f.nv * p.s, -(f.nu * p.s + f.nv * p.c), o.w / 2 - 0.05, (top - o.z0) / 2 - 0.05, p.rooms[f.room].zone % 255, f.k);
  }
  for (const [u, v, hu, hv, du, dv, z] of shadows) { const c = ([[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const); for (const [a, b] of c) { const [x, y, zz] = body.at([u + du * hu * a - dv * hv * b, v + dv * hu * a + du * hv * b, z + 0.016]); soft.push(x, zz, -y, a, b); } }
  return {
    id: h.id, lit: !!h.shop, inside: paint.pack(), storeys: paint.storeys, base: h.base, storey: p.storey, shadows: new Float32Array(soft), solid: body.solid.pack(), suns: new Float32Array(suns), bulbs: new Float32Array(bulbs), blocks: shades ? blocks(p, h.base, paint.corners, paint.casts) : null,
    rooms: p.rooms.filter((r) => r.k < p.floors && r.use !== 'void').map((r) => { const [x, y, z] = body.at([(r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2, r.k * p.storey]); return { use: r.use, x, y, z, area: r.area }; }),
  };
}
/** A flat light panel, as in shops. */
const panel = (q: Maker, y: number) => { q.box(0, y - 0.03, 0, 1.2, 0.03, 0.32, S('#e9ebec', undefined, 0.2), 'lrfkx'); q.box(0, y - 0.032, 0, 1.14, 0.004, 0.27, S('#fffaf0', undefined, 0, 1.5), 'bx'); };
const inRoom = (p: Plan, u: number, v: number) => within(p.ring, u, v);
export const homeTransfers = (b: BuiltHome): ArrayBuffer[] => [b.shadows, b.solid.pos, b.solid.idx, b.suns, b.bulbs, ...(b.blocks ? [b.blocks.data] : []), ...Object.values(b.inside)].map((a) => a.buffer as ArrayBuffer);
