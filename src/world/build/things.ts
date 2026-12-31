// What stands about and can be smashed: the boxes and small loose shapes of a tile, and the solid parts of its models. Everything that touches
// is one thing. Houses, floors, long walls and gravestones are left out.
import type { Tile } from '../schema.gen.ts';
import { gateParts } from './fence.ts';
import { bytes } from './mesh.ts';

/** Numbers per solid piece in a tile's list (Three.js frame): middle x, foot, middle z, half its length and width, height, direction of its long side (x, z), kilograms, the number of its thing, 1 when it belongs to a placed model, and where that stands (x, z). */
export const THING = 13;
/** Kilograms per cubic metre; boards and tubes are drawn as full boxes, so less than the real ones. */
const WEIGHT: Record<string, number> = { paint: 420, wood: 480, shutter: 200, glass: 900, stone: 1700, plaster: 1500, brick: 1600 };
/** Larger ones belong to the ground or to a house: metres and cubic metres. */
const MOST = { long: 7.5, high: 4.5, volume: 5 };
/** Metres between two pieces of one thing. */
const TOUCH = 0.03;

/** Solid parts of the placed models: middle, half sizes and height, in the model's own frame. */
const PARTS: Record<string, [number, number, number, number, number][]> = {
  play_tower: [[0, 0, 0.62, 0.62, 3], [1.95, 0, 1.35, 0.3, 0.6]],
  play_big: [[-1.7, 0, 0.65, 0.65, 3], [1.7, 0, 0.65, 0.65, 3], [3.6, 0, 1.35, 0.55, 0.6], [-3.4, 0.8, 0.7, 1, 1]],
  swing_frame: [[-1.75, 0, 0.08, 1.05, 2.3], [0, 0, 0.08, 1.05, 2.3], [1.75, 0, 0.08, 1.05, 2.3]],
  spring_rider: [[0, 0, 0.35, 0.17, 0.8]], seesaw: [[0, 0, 1.4, 0.16, 0.7]], carousel: [[0, 0, 0.6, 0.6, 0.9]], rope_net: [[0, 0, 0.12, 0.12, 3.1]],
  drink_fountain: [[0, 0, 0.18, 0.17, 1]], bball_hoop: [[0, -1.35, 0.12, 0.12, 3.5]], goal_big: [[0, -1.8, 3.7, 0.15, 2.4]], goal_mini: [[0, -0.9, 1.5, 0.12, 2]],
  tennis_net: [[0, 0, 6.4, 0.06, 1]], volley_net: [[-4.9, 0, 0.07, 0.07, 2.5], [4.9, 0, 0.07, 0.07, 2.5]], dog_agility: [[-3.2, 0, 0.45, 1.5, 0.5], [3.2, 1, 0.36, 1.2, 0.6]],
  water_tower: [[0, 0, 3.9, 1.7, 11.5], [0, 0, 1.7, 3.9, 11.5], [0, 0, 3, 3, 11.5]],
  sandbox: [[0, -1.8, 1.65, 0.09, 0.32], [0, 1.8, 1.65, 0.09, 0.32], [-1.57, 0, 0.08, 1.75, 0.32], [1.57, 0, 0.08, 1.75, 0.32]],
  bus_stop: [[-0.27, -0.88, 2.6, 0.08, 2.4]], elec_cabinet: [[0, 0, 0.5, 0.25, 1.42]], recycling_point: [[0, 0, 2.38, 0.6, 1.7]], kit_gas: [[0, 0, 0.44, 0.22, 1.3]], kit_gset: [[0, 0, 0.7, 0.88, 0.75]],
  bench_wood: [[0, 0, 0.9, 0.28, 0.5]], bench_green: [[0, 0, 0.85, 0.26, 0.5]], hoop_rail: [[0, 0, 1, 0.05, 1.05]],
  tombstone: [[0, -0.9, 0.4, 0.92, 0.3], [0, 0, 0.4, 0.07, 0.9]], pylon_hv: [[0, 0, 3, 3, 12]],
};
/** Kilograms of those that can be smashed. The others in the list above are only solid. */
export const MODELS: Record<string, number> = {
  play_tower0: 320, play_tower1: 320, play_big0: 650, play_big1: 650, swing_frame: 160, spring_rider0: 35, spring_rider1: 35, seesaw: 70, carousel: 130, rope_net: 130, drink_fountain: 60, bball_hoop: 130,
  goal_big: 110, goal_mini: 60, tennis_net: 60, volley_net: 45, dog_agility: 80, sandbox: 90, bus_stop: 420, elec_cabinet: 160, recycling_point: 260, kit_gas: 110, kit_gset: 120, swing_seat: 5, swing_baby: 6, mast_foot: 3,
  // the leaf of a garden gate
  ey_fen3_rail: 28, ey_fen3_slat: 28,
};

/** Solid pieces of the placed models in the map frame; `at` is where the model stands. */
export function* parts(t: Tile): Generator<{ name: string; first: boolean; at: [number, number]; x: number; y: number; z: number; half: number; wide: number; h: number; c: number; s: number }> {
  for (const [name, list] of Object.entries(t.props)) {
    const all = PARTS[name] ?? PARTS[name.replace(/\d$/, '')];
    if (all) for (const [x, y, z, yaw] of list) {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      // the model's z axis points to the south when it is not turned
      for (const p of all) { const [u, v, half, wide, h] = p; yield { name, first: p === all[0], at: [x, y], x: x + c * u + s * v, y: y + s * u - c * v, z, half, wide, h, c, s }; }
    }
  }
}

export function things(t: Tile): Float32Array {
  const list: number[][] = [];
  const put = (x: number, foot: number, z: number, half: number, wide: number, high: number, dx: number, dz: number, mass: number, thing = -1, model = 0, ox = 0, oz = 0) => list.push([x, foot, z, half, wide, high, dx, dz, mass, thing, model, ox, oz]);
  for (const [surface, all] of Object.entries(t.boxes)) for (const b of all) {
    const [x, y, z, l, w, h, yaw] = b as number[], volume = l * w * h;
    if (!WEIGHT[surface] || Math.max(l, w) > MOST.long || h > MOST.high || volume > MOST.volume) continue;
    put(x, z, -y, l / 2, w / 2, h, Math.cos(yaw), -Math.sin(yaw), volume * WEIGHT[surface]);
  }
  for (const [name, s] of Object.entries(t.shells)) {
    const w = WEIGHT[name.split(':')[0].replace('2', '')];
    if (w) for (const [x0, y0, z0, x1, y1, z1] of lumps(t, s)) {
      const l = x1 - x0, d = y1 - y0, h = z1 - z0;
      if (Math.max(l, d) < 4 && h > 0.25 && h < MOST.high) put((x0 + x1) / 2, z0, -(y0 + y1) / 2, l / 2 + 0.02, d / 2 + 0.02, h + 0.02, 1, 0, l * d * h * w * 0.4);
    }
  }
  let thing = join(list) - 1;
  for (const p of parts(t)) {
    if (p.first) thing++;
    const mass = MODELS[p.name];
    if (mass) put(p.x, p.z, -p.y, p.half, p.wide, p.h, p.c, -p.s, mass / (PARTS[p.name] ?? PARTS[p.name.replace(/\d$/, '')]).length, thing, 1, p.at[0], -p.at[1]);
  }
  // Each pillar of a gate, and its leaf, breaks by itself.
  for (const g of t.gates) for (const p of gateParts(g)) { thing++; put(p.x, p.z, -p.y, p.half, p.wide, p.h, p.c, -p.s, p.at ? MODELS.ey_fen3_rail : 210, thing, p.at ? 1 : 0, p.at?.[0], p.at && -p.at[1]); }
  return new Float32Array(list.flat());
}

/** Gives every piece the number of its thing; returns the first free number. */
function join(list: number[][]): number {
  const up = list.map((_, i) => i), root = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, cells = new Map<string, number[]>();
  list.forEach((a, i) => {
    const r = [Math.abs(a[6]) * a[3] + Math.abs(a[7]) * a[4] + TOUCH, Math.abs(a[7]) * a[3] + Math.abs(a[6]) * a[4] + TOUCH];
    for (let p = Math.floor((a[0] - r[0]) / 4); p <= Math.floor((a[0] + r[0]) / 4); p++) for (let q = Math.floor((a[2] - r[1]) / 4); q <= Math.floor((a[2] + r[1]) / 4); q++) {
      const k = `${p},${q}`, cell = cells.get(k) ?? [];
      for (const j of cell) if (root(i) !== root(j) && touch(a, list[j])) up[root(i)] = root(j);
      cell.push(i); cells.set(k, cell);
    }
  });
  list.forEach((a, i) => { a[9] = root(i); });
  return list.length;
}

/** Do two upright boxes touch? Looks along the four directions of their sides. */
function touch(a: number[], b: number[]): boolean {
  if (a[1] > b[1] + b[5] + TOUCH || b[1] > a[1] + a[5] + TOUCH) return false;
  const x = b[0] - a[0], z = b[2] - a[2];
  for (const [p, q] of [[a[6], a[7]], [-a[7], a[6]], [b[6], b[7]], [-b[7], b[6]]]) {
    const r = (o: number[]) => Math.abs(o[6] * p + o[7] * q) * o[3] + Math.abs(-o[7] * p + o[6] * q) * o[4];
    if (Math.abs(x * p + z * q) > r(a) + r(b) + TOUCH) return false;
  }
  return true;
}

/** The separate bodies among loose triangles, each as the box round it (map frame). */
function lumps(t: Tile, s: Tile['shells'][string]): number[][] {
  const p = new Int16Array(bytes(s.pos).buffer), raw = bytes(s.idx).buffer, idx = s.wide ? new Uint32Array(raw) : new Uint16Array(raw), first = new Map<string, number>(), up: number[] = [];
  const root = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < s.count; i++) { const k = `${p[i * 3]},${p[i * 3 + 1]},${p[i * 3 + 2]}`, f = first.get(k); up.push(f ?? i); if (f === undefined) first.set(k, i); }
  for (let i = 0; i < idx.length; i += 3) { const a = root(idx[i]); up[root(idx[i + 1])] = a; up[root(idx[i + 2])] = root(a); }
  const out = new Map<number, number[]>();
  for (let i = 0; i < s.count; i++) {
    const r = root(i), b = out.get(r) ?? [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let k = 0; k < 3; k++) { const v = p[i * 3 + k] / 100 + [t.x0, t.y0, 0][k]; b[k] = Math.min(b[k], v); b[k + 3] = Math.max(b[k + 3], v); }
    out.set(r, b);
  }
  return [...out.values()];
}
