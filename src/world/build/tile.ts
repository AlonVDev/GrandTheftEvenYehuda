// Turns one map file into meshes, placed objects and solid triangles. Runs in the worker.
import { blocks, boxes, shells } from './built.ts';
import type { Home } from '../home/plan.ts';
import type { Plate, Shop, StreetName, Tile } from '../schema.gen.ts';
import { fence, gate } from './fence.ts';
import { REAL } from '../home/real/index.ts';
import { house, onto } from './house.ts';
import { Items, Meshes, type Packed, type RGB, Solid, type Surface, bytes, rgb } from './mesh.ts';
import { plants } from './plants.ts';
import { things } from './things.ts';
import { PAVING_STYLES, bumps, cracks, kerbs, layer, props, wires } from './street.ts';
import { FINE, softOf } from '../soft.ts';

export interface BuiltTile {
  key: string;
  x0: number; y0: number; size: number;
  meshes: [Surface, Packed][];
  /** Windows that shine on the garden, PANE numbers each. */
  panes: Float32Array;
  /** Small things, such as packs, fruit and handles, drawn only from near. */
  goods: Packed | null;
  items: [string, Float32Array][];
  wires: Float32Array;
  /** In pieces: the physics takes one per frame. */
  solid: { pos: Float32Array; idx: Uint32Array }[];
  /** House and garden walls as plain sheets, the shape that throws shadows on phones. */
  shade: { pos: Float32Array; idx: Uint32Array };
  /** Round solid things: x, y, z of the foot (Three.js frame), radius, height. */
  posts: Float32Array;
  /** Every stretch of garden wall, fence and hedge, BAY numbers each: its two ends on the ground (Three.js frame), heights of the masonry, of all of it and of the hedge. */
  bays: Float32Array;
  /** What stands about and can be smashed, THING numbers each. */
  things: Float32Array;
  /** Lawn, dry grass, soil and sand per 2 m cell, 0..255; what is missing to 255 is paving. */
  cover: { n: number; step: number; rgba: Uint8Array };
  /** What is soft (src/world/soft.ts). */
  soft: Uint8Array;
  shops: Shop[];
  names: StreetName[];
  plates: Plate[];
  flags: number[][];
  /** Houses one can walk into. */
  homes: Home[];
}

const WHITE = rgb('#ffffff'), PAINTS: Record<string, RGB> = { white: rgb('#e4e4de'), yellow: rgb('#d9a520'), tar: rgb('#525355'), blue: rgb('#4c6284') };
/** Triangles. */
const SOLID_PIECE = 6000;
const RAIL = { half: 2, thick: 0.1, height: 0.86 };
// Share of lawn, dry grass, soil and sand per ground class of the map (see Cover in the schema).
const COVER: [number, number, number, number][] = [[0, 0.7, 0.3, 0], [1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 0, 1], [0, 0, 1, 0], [0, 0, 0, 0], [0.55, 0, 0.45, 0], [0, 0, 1, 0]];
const POSTS: Record<string, [number, number]> = { pole: [0.16, 9], lamp_green: [0.14, 6], lamp_modern: [0.12, 6], lamp_slim: [0.1, 7.4], lamp_teal: [0.1, 4.8], palm_trunk: [0.24, 7], ey_cypress: [0.35, 6], traffic_light: [0.1, 3.4], sign: [0.05, 2.3], crossing: [0.05, 2.9], lamp_median: [0.14, 9],
  sail: [0.08, 3], bin: [0.3, 1.05], park_bin: [0.24, 1.05], trash_bag: [0.26, 0.5], hydrant: [0.16, 0.85],
};
const TRUNK = { radius: 0.24, height: 3 };

export function buildTile(key: string, t: Tile, treeKinds: string[]): BuiltTile {
  const m = new Meshes(), near = new Meshes(), items = new Items(), solid = new Solid(), shade = new Solid(), meshes = new Map<Surface, Packed[]>(), kinds = bytes(t.cover.classes), soft = new Uint8Array((t.size * FINE) ** 2);
  const add = (s: Surface, p: Packed) => { const l = meshes.get(s); if (l) l.push(p); else meshes.set(s, [p]); };
  for (const [name, l] of Object.entries(t.layers)) {
    const [base, style] = name.split(':');
    const surface = (base === 'paint' || base === 'floor' ? 'mark' : base) as Surface, k = PAVING_STYLES.indexOf(style ?? '');
    // The paving shader reads the style from the red channel and the direction from the fourth value.
    const built = layer(t, l, base === 'paving' ? [(k + 0.5) / PAVING_STYLES.length, 1, 1] : base === 'paint' ? PAINTS[style] : base === 'floor' ? rgb(style) : WHITE, base === 'paving' ? 0.3 : base === 'path' || base === 'floor' ? 0.1 : 0, base === 'floor' ? 1 : 0);
    add(surface, built.mesh);
    if (base === 'ground') softOf(t.x0, t.y0, t.size, built.pos, built.idx, kinds, t.cover.n, t.cover.step, soft);
    if (base !== 'paint') solid.add(built.pos, built.idx);
  }
  const homes = t.buildings.map((b) => house(b, m, items, solid, shade)).filter((h) => h !== null);
  // A house of more than one building: one outline, and the windows of all of them.
  for (const h of homes) { const ring = REAL[h.id]?.ring, b = t.buildings.find((q) => q.id === h.id)!, part = t.buildings.find((q) => q.id === b.with); if (ring) { h.ring = ring; h.windows = [b, ...(part ? [part] : [])].flatMap((q) => onto(ring, q)); } }
  const bays: number[] = [];
  for (const f of t.fences) fence(f, m, items, solid, shade, bays);
  for (const g of t.gates) gate(g, m, items);
  kerbs(t, m, solid);
  props(t, items);
  const posts: number[] = [];
  plants(t, items, posts);
  cracks(t, m);
  bumps(t, m, solid);
  boxes(t, m, solid, near);
  shells(t, m, solid, near);
  blocks(t, solid);
  for (const [x, y, z, yaw, share, slope] of t.props.guard_rail ?? []) {
    const dx = Math.cos(yaw) * RAIL.half * share, dy = Math.sin(yaw) * RAIL.half * share, rise = slope * RAIL.half * share;
    solid.wall(x - dx, y - dy, x + dx, y + dy, RAIL.thick, z - 1, z - rise + RAIL.height, z + rise + RAIL.height);
  }
  for (const [name, list] of Object.entries(t.props)) { if (name === 'pole_trafo') continue; const p = POSTS[name.split('_')[0]] ?? POSTS[name]; if (p) for (const [x, y, z] of list) posts.push(x, z, -y, p[0], p[1]); }
  for (const n of t.names) posts.push(n.x, n.z, -n.y, 0.05, 2.3);
  for (const [x, y, z, , , , pole] of t.flags) if (pole > 3) posts.push(x, z, -y, 0.07, pole);
  for (const [x, y, z, k, w, h, yaw] of t.trees) {
    items.put('tree_' + treeKinds[k], x, y, z, yaw, w, h, w);
    posts.push(x, z, -y, TRUNK.radius * Math.min(1.3, w), TRUNK.height);
  }
  for (const [s, p] of m.parts) add(s, p.pack());
  const classes = bytes(t.cover.classes), rgba = new Uint8Array(classes.length * 4);
  classes.forEach((c, i) => COVER[c].forEach((v, j) => (rgba[i * 4 + j] = v * 255)));
  return { key, soft, panes: new Float32Array(m.panes), goods: near.parts.get('paint')?.pack() ?? null, homes, x0: t.x0, y0: t.y0, size: t.size, meshes: [...meshes].map(([s, l]) => [s, join(l)]), items: [...items.lists].map(([k, v]) => [k, new Float32Array(v)]), wires: wires(t), solid: solid.pieces(SOLID_PIECE), shade: shade.pack(), posts: new Float32Array(posts), bays: new Float32Array(bays), things: things(t), cover: { n: t.cover.n, step: t.cover.step, rgba }, shops: t.shops, names: t.names, plates: t.plates, flags: t.flags };
}

function join(list: Packed[]): Packed {
  if (list.length === 1) return list[0];
  const sum = (f: (p: Packed) => number) => list.reduce((s, p) => s + f(p), 0);
  const out: Packed = { pos: new Float32Array(sum((p) => p.pos.length)), nrm: new Int8Array(sum((p) => p.nrm.length)), col: new Uint16Array(sum((p) => p.col.length)), idx: new Uint32Array(sum((p) => p.idx.length)) };
  let v = 0, i = 0;
  for (const p of list) {
    out.pos.set(p.pos, v * 3); out.nrm.set(p.nrm, v * 4); out.col.set(p.col, v * 4);
    for (const k of p.idx) out.idx[i++] = k + v;
    v += p.pos.length / 3;
  }
  return out;
}

/** Buffers to hand over to the main thread without copying. */
export function transfers(b: BuiltTile): ArrayBuffer[] {
  const out = [b.wires.buffer, b.panes.buffer, ...b.solid.flatMap((s) => [s.pos.buffer, s.idx.buffer]), b.shade.pos.buffer, b.shade.idx.buffer, b.posts.buffer, b.bays.buffer, b.things.buffer, b.cover.rgba.buffer, b.soft.buffer, ...b.items.map((i) => i[1].buffer)];
  for (const p of [...b.meshes.map((q) => q[1]), ...(b.goods ? [b.goods] : [])]) { out.push(p.pos.buffer, p.nrm.buffer, p.col.buffer, p.idx.buffer); if (p.uv) out.push(p.uv.buffer); }
  return [...new Set(out)] as ArrayBuffer[];
}
