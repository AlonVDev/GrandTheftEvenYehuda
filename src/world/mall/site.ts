// The inside of the HaHadarim mall: its measures, its light, and what its parts are built with.
// Frame of the plan: metres east and north of the middle of the glass pyramid, and up from the floor.
import facts from '../../../data/facts/mall_inside.json' with { type: 'json' };
import { Maker, type Spot } from '../home/maker.ts';
import { RoomLight } from '../home/light.ts';
import { Paint, type Stuff, type V } from '../home/paint.ts';
import type { Plan, Room } from '../home/plan.ts';
import { Body, pieces } from '../home/shell.ts';
import { S } from '../home/stuff.ts';
import type { XY } from '../geom.ts';
import type { Shadow } from '../home/furnish.ts';
import type { ShopRoom } from '../shop/layout.ts';

export const MALL = facts as unknown as { middle: [number, number]; floor: number; foyer: number; door: { x: number; y: number; nx: number; ny: number }; shops: ShopRoom[] };
/** Half the open middle, half the square the corridor fills, height of the corridor, of the two floors above it and of the hall; half the glass roof, its foot and its top. */
export const M = { open: 6.35, wall: 10.66, low: 3, one: 3.7, two: 7.05, high: 10, sky: 4.4, foot: 10.62, top: 14.1 };
export const C = {
  cream: S('#e4dccb', 'plaster'), white: S('#e8e5de', 'plaster'), yellow: S('#d9c08c', 'plaster', 0.12), wall: S('#dcc79a', 'plaster'), mint: S('#b8d2c8', undefined, 0.3), grid: S('#918f8a'), slab: S('#77767a'), dark: S('#5b5853'), stripe: S('#1b1a19', undefined, 0.35), pale: S('#ece7da', undefined, 0.35), red: S('#8a4a3a', 'plaster', 0.15), brick: S('#765342', 'tiles', 0.35), tile: S('#dbd4c8', 'tiles', 0.5), sage: S('#747f6c', 'tiles', 0.35), sand: S('#cbc0a2', 'tiles', 0.35),
  steel: S('#4a4744', 'metal', 0.3), frame: S('#4b5054', 'metal', 0.4), black: S('#17181a', undefined, 0.45), film: S('#e9ecea', undefined, 0.35), frost: S('#b9cfcc', undefined, 0.45), green: S('#a3ad84', 'plaster'), tooth: S('#c9a98c'), glow: S('#fff3dc', undefined, 0, 1.6), smoke: S('#20262a', undefined, 0.7),
};
/** Every lamp: room, place, height. Rooms are numbered like the shops, from 1; 0 is the hall with all its corridors. */
export interface Lamp { room: number; u: number; v: number; z: number }

/** From a shop's own metres (along its front, into it) to the plan. */
export const inPlan = (s: ShopRoom, u: number, v: number): XY => [s.x - s.ny * u - s.nx * v - MALL.middle[0], s.y + s.nx * u - s.ny * v - MALL.middle[1]];
export const floorOf = (s: ShopRoom) => (s.kind === 'cinema' ? MALL.foyer - MALL.floor : 0);
export const ceilingOf = (s: ShopRoom) => (s.kind === 'cinema' ? 3.05 : 2.85);

function lamps(): Lamp[] {
  const out: Lamp[] = [], hall = (u: number, v: number, z: number) => out.push({ room: 0, u, v, z }), r = 8.5;
  for (let i = 0; i < 10; i++) { const t = -r + (i * 2 * r) / 10; hall(t, -r, M.low); hall(-t, r, M.low); hall(r, t, M.low); hall(-r, -t, M.low); }
  for (const u of [-12.4, -14.4, -16.4]) hall(u, -8.8, M.low);
  for (const [u, v] of [[-12.2, 8.4], [-14.2, 8.3], [-16.4, 9], [-12.2, 11], [-12.2, 13.4], [-12.2, 15.8], [-14.2, 16.6], [-16.4, 11.6], [-18.6, 11.4], [-16.4, 14.2], [-18.8, 14], [-20.6, 14.2], [-17.2, 17], [-19.4, 16.2]]) hall(u, v, M.low);
  hall(11.4, -7.6, M.low);
  // The galleries: a row along each of the three open sides; on the third floor all round.
  for (let i = 0; i < 8; i++) { const t = -7 + i * 2; for (const z of [M.two - 0.65, M.high]) { hall(t, r, z); hall(r, t, z); hall(-r, t, z); } hall(t, -7.6, M.high); }
  MALL.shops.forEach((s, i) => { const w = s.to - s.from, nu = Math.max(1, Math.round(w / 2.6)), nv = Math.max(1, Math.round(s.deep / 2.6)); for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) { const [u, v] = inPlan(s, s.from + (w * (a + 0.5)) / nu, (s.deep * (b + 0.5)) / nv); out.push({ room: i + 1, u, v, z: floorOf(s) + ceilingOf(s) - 0.05 }); } });
  return out;
}

export function planOf(): Plan {
  const room = (zone: number, u0: number, v0: number, u1: number, v1: number): Room => ({ k: 0, u0, v0, u1, v1, use: 'living', area: 1, zone, open: false });
  return { ox: MALL.middle[0], oy: MALL.middle[1], c: 1, s: 0, ring: [[-23, -20], [18, -20], [18, 20], [-23, 20]], storey: 1000, floors: 1, faces: [], partitions: [], stairs: null, door: { u: 0, v: 0 }, rooms: [room(0, -23, -20, 18, 20), ...MALL.shops.map((s, i) => { const q = [inPlan(s, s.from, 0), inPlan(s, s.to, 0), inPlan(s, s.to, s.deep), inPlan(s, s.from, s.deep)], us = q.map((p) => p[0]), vs = q.map((p) => p[1]); return room(i + 1, Math.min(...us), Math.min(...vs), Math.max(...us), Math.max(...vs)); })] };
}

const SKY = 4, soft = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Daylight falls through the glass roof and is stopped by the galleries; lamps light the corridors and the shops. */
export class MallLight extends RoomLight {
  readonly lamps = lamps();
  private readonly of: Lamp[][] = [];
  constructor(p: Plan) { super(p, []); for (const l of this.lamps) (this.of[l.room] ??= []).push(l); }

  override at(room: number, u: number, v: number, z: number, nu: number, nv: number, nz: number, out: [number, number]) {
    const s = room ? MALL.shops[room - 1] : null, up = s ? z - floorOf(s) : z, top = s ? ceilingOf(s) : M.low, out2 = Math.max(Math.abs(u), Math.abs(v)) - M.open;
    const edge = Math.abs(nz) > 0.5 || up > top + 0.1 ? 1 : 1 - 0.3 * (Math.exp(-Math.max(0, up) * 5) + Math.exp(-Math.max(0, top - up) * 5)), tilt = 0.88 + 0.12 * nz;
    // Ceilings are lit by what the floor throws back: about half as bright, as in the video.
    const low = nz < -0.5 ? 0.5 : 1; let day = (s ? 0.1 : 0.08 + 0.12 * (1 - soft(-0.5, 3.5, out2))) * edge * tilt * low, lamp = (s ? 0.5 * (nz < -0.5 ? 0.8 : 1) : 0.13 * low) * edge;
    if (!room) {
      const size = (2 * M.sky) / SKY, a1 = size * size;
      for (let i = 0; i < SKY; i++) for (let j = 0; j < SKY; j++) {
        const du = -M.sky + size * (i + 0.5) - u, dv = -M.sky + size * (j + 0.5) - v, dz = M.foot - z; if (dz < 0.05) continue;
        // On its way down the light has to miss the edge of both galleries.
        let free = true; for (const k of [M.low, M.two - 0.6]) if (z < k - 0.02) { const t = (k - z) / dz, r = Math.max(Math.abs(u + du * t), Math.abs(v + dv * t)); if (r > M.open - 0.25) { free = false; break; } }
        if (!free) continue;
        const d2 = du * du + dv * dv + dz * dz, d = Math.sqrt(d2), a = (du * nu + dv * nv + dz * nz) / d;
        day += (1.25 * a1 * (dz / d) * Math.max(0, a * 0.8 + 0.2)) / (Math.PI * (d2 + a1));
      }
      // The glass front at the street.
      const du = MALL.door.x - MALL.middle[0] - u, dv = MALL.door.y - MALL.middle[1] - v, dz = 1.4 - z, d2 = du * du + dv * dv + dz * dz + 1, d = Math.sqrt(d2), b = (du * MALL.door.nx + dv * MALL.door.ny) / d;
      if (b > 0 && z < M.low + 0.05 && u < -8 && v > 5) day += (1.7 * 9 * b * Math.max(0, ((du * nu + dv * nv + dz * nz) / d) * 0.85 + 0.15)) / (Math.PI * (d2 + 5));
    }
    for (const l of this.of[room] ?? []) {
      const du = l.u - u, dv = l.v - v, dz = l.z - z; if (dz < -0.3 || dz > 3.9 || Math.abs(du) > 6 || Math.abs(dv) > 6) continue;
      const d2 = du * du + dv * dv + dz * dz + 0.15; lamp += ((s ? 1.5 : 0.45) * Math.max(0, ((du * nu + dv * nv + dz * nz) / Math.sqrt(d2)) * 0.9 + 0.1)) / (d2 + 0.9);
    }
    out[0] = Math.min(1.9, day); out[1] = Math.min(1.6, lamp);
  }
}

/** The tiles of the corridors lie across, a third of a metre wide. */
const K = 0.6 / 0.33, H = Math.SQRT1_2 * K;
export const across = (q: V) => [(q[0] + q[1]) * H, (q[1] - q[0]) * H] as const;
export const straight = (q: V) => [q[0] * K, q[1] * K] as const;

export class Site {
  readonly paint: Paint; readonly q: Maker; readonly shadows: Shadow[] = [];
  readonly step: number; readonly body: Body; readonly fine: boolean;
  /** Panes one sees through, three corners of a triangle after the other, plan frame. */
  readonly glass: V[];
  constructor(p: Plan, light: MallLight, body: Body, glass: V[], fine: boolean, room = 0) { this.body = body; this.glass = glass; this.fine = fine; this.paint = new Paint(p, MALL.floor, light); this.paint.room = room; this.q = new Maker(this.paint, fine); this.step = fine ? 0.8 : 1.7; }

  /** A level convex shape. */
  flat(ring: readonly XY[], z: number, m: Stuff, up = true, map?: (q: V) => readonly [number, number], step = this.step) {
    let area = 0; ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; area += a[0] * b[1] - b[0] * a[1]; }); const own = area < 0 ? [...ring].reverse() : [...ring], us = own.map((p) => p[0]), vs = own.map((p) => p[1]);
    pieces(own, { u0: Math.min(...us), v0: Math.min(...vs), u1: Math.max(...us), v1: Math.max(...vs) }, step, (c) => this.paint.face(c.map(([u, v]) => [u, v, z] as V), m, map, [0, 0, up ? 1 : -1]));
  }
  rect(u0: number, v0: number, u1: number, v1: number, z: number, m: Stuff, up = true, map?: (q: V) => readonly [number, number]) { this.flat([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], z, m, up, map); }
  /** A square frame round the middle, from half width `a` out to `b`. */
  ring(a: number, b: number, z: number, m: Stuff, up = true, map?: (q: V) => readonly [number, number]) { for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) this.flat(([[a, -a], [b, -b], [b, b], [a, a]] as const).map(([r, t]) => [x * r - y * t, y * r + x * t] as XY), z, m, up, map); }

  /** An upright wall from a to b, seen from its left. */
  wall(a: XY, b: XY, z0: number, z1: number, m: Stuff, solid = true) {
    const du = b[0] - a[0], dv = b[1] - a[1], l = Math.hypot(du, dv), n: V = [-dv / l, du / l, 0], nt = Math.max(1, Math.ceil(l / this.step)), nz = Math.max(1, Math.ceil((z1 - z0) / (this.step * 1.3))), at = (i: number, j: number): V => [a[0] + (du * i) / nt, a[1] + (dv * i) / nt, z0 + ((z1 - z0) * j) / nz];
    for (let i = 0; i < nt; i++) for (let j = 0; j < nz; j++) this.paint.face([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], m, undefined, n);
    if (solid) this.body.quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]);
  }
  /** A block along the axes of the plan, between two corners. Sides: l west, r east, k north, f south, t top, b below. */
  block(u0: number, v0: number, z0: number, u1: number, v1: number, z1: number, m: Stuff, sides?: string, solid = false) {
    this.q.stand({ u: 0, v: 0, nu: 0, nv: -1 }, 0); this.q.box((u0 + u1) / 2, z0, -(v0 + v1) / 2, u1 - u0, z1 - z0, v1 - v0, m, sides);
    if (solid) this.body.box((u0 + u1) / 2, (v0 + v1) / 2, (u1 - u0) / 2, (v1 - v0) / 2, 1, 0, z0, z1);
  }
  /** A long wall in the frame of one of the four sides of the hall: `r` from the middle, `t` along it. */
  side(k: number, r: number, t: number): XY { const [x, y] = [[1, 0], [0, 1], [-1, 0], [0, -1]][k]; return [x * r - y * t, y * r + x * t]; }
  /** Something that stands on the floor: where, and the way it looks. */
  stand(u: number, v: number, nu: number, nv: number, w: number, d: number, h: number, z = 0) { const s: Spot = { u, v, nu, nv }; this.q.stand(s, z); if (h > 0) { this.body.box(u, v, w / 2, d / 2, -nv, nu, z, z + h); this.shadows.push([u, v, w / 2 + 0.1, d / 2 + 0.1, -nv, nu, z]); } return this.q; }
  pane(a: V, b: V, c: V, d: V) { this.glass.push(a, b, c, a, c, d); }
}
