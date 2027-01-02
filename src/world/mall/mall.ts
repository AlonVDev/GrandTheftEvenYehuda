// Builds the inside of the HaHadarim mall: the hall and its corridors as one piece, and each shop as one of its own, so that far ones can be left out. Runs in the worker, or in a test.
import { type Blocks, blocks } from '../home/blocks.ts';
import type { Shadow } from '../home/furnish.ts';
import type { BuiltHome } from '../home/home.ts';
import type { Soaked, V } from '../home/paint.ts';
import type { Home } from '../home/plan.ts';
import { Body } from '../home/shell.ts';
import { room, walls } from './fronts.ts';
import { ceilings, columns, floor, galleries, roof } from './hall.ts';
import { M, MALL, MallLight, Site, planOf } from './site.ts';
import { stairs } from './stairs.ts';
import { things } from './things.ts';

export const MALL_ID = 9_500_000;
export interface MallPart { inside: Soaked; shadows: Float32Array; blocks: Blocks | null }
export interface MallParts { shops: MallPart[]; /** Clear panes, corners of triangles in the frame of Three.js. */ glass: Float32Array }

/** What the worker is asked for. */
export const mallHome = (): Home => ({ id: MALL_ID, seed: 0, x: MALL.door.x, y: MALL.door.y, nx: MALL.door.nx, ny: MALL.door.ny, base: MALL.floor, top: MALL.floor + M.high, floors: 1, ring: [], windows: [], leaf: '', mall: true });

export function buildMall(fine: boolean, shades: boolean): BuiltHome & { mall: MallParts } {
  const p = planOf(), light = new MallLight(p), body = new Body(p, MALL.floor), glass: V[] = [], hall = new Site(p, light, body, glass, fine);
  floor(hall); ceilings(hall, light.lamps); galleries(hall); columns(hall); roof(hall); walls(hall); stairs(hall); things(hall);
  const shops = MALL.shops.map((r, i): MallPart => {
    const s = new Site(p, light, body, glass, fine, i + 1); room(s, r, light.lamps.filter((l) => l.room === i + 1)); const q = p.rooms[i + 1], low = { ...p, ring: [[q.u0, q.v0], [q.u1, q.v0], [q.u1, q.v1], [q.u0, q.v1]] as [number, number][], storey: 3 }, base = r.base + 0.035;
    return { inside: s.paint.pack(), shadows: soft(body, s.shadows), blocks: shades ? blocks(low, base, s.paint.corners, s.paint.casts) : null };
  });
  const at = (v: V) => { const [x, y, z] = body.at(v); return [x, z, -y] as const; }, m = MALL.middle, d = MALL.door;
  return {
    id: MALL_ID, lit: true, inside: hall.paint.pack(), storeys: hall.paint.storeys, base: MALL.floor, storey: 1000, shadows: soft(body, hall.shadows), solid: body.solid.pack(), blocks: null, rooms: [],
    // The glass roof has no side it looks to: that marks it as lying flat. Then the front at the street.
    suns: new Float32Array([m[0], MALL.floor + M.foot, -m[1], 0, 0, M.sky, M.sky, 0, 0, d.x, MALL.floor + 1.4, -d.y, -d.nx, d.ny, 2.3, 1.3, 0, 0]),
    bulbs: new Float32Array(light.lamps.flatMap((l) => [...at([l.u, l.v, l.z]), p.rooms[l.room].zone, 0])), mall: { shops, glass: new Float32Array(glass.flatMap((v) => at(v))) },
  };
}
const soft = (body: Body, list: readonly Shadow[]) => { const out: number[] = []; for (const [u, v, hu, hv, du, dv, z] of list) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const [x, y, zz] = body.at([u + du * hu * a - dv * hv * b, v + dv * hu * a + du * hv * b, z + 0.014]); out.push(x, zz, -y, a, b); } return new Float32Array(out); };
export const mallTransfers = (b: MallParts): ArrayBuffer[] => [b.glass, ...b.shops.flatMap((s) => [s.shadows, ...(s.blocks ? [s.blocks.data] : []), ...Object.values(s.inside)])].map((a) => a.buffer as ArrayBuffer);
