// The distant copy of the town: every house as a plain block with its real roof, colours and windows, the shape of the
// land and all trees. Built once, in the worker. The game leaves out the tiles whose detailed version is loaded.
import { type XY, signedArea } from '../geom.ts';
import type { FarHouse, FarTown, WorldIndex } from '../schema.gen.ts';
import { walls } from './house.ts';
import { Meshes, type Part, type RGB, type V3, rgb } from './mesh.ts';
import { PARAPET, roof } from './roof.ts';
import { bytes } from './mesh.ts';

/** What a range of triangles shows; the game leaves the later ones out in the distance. */
export const BODY = 0, WINDOWS = 1, WALLS = 2;
/** One block of tiles. Windows have more than a half in the fourth colour value, and there a number of their own. `ranges` lists, five numbers each: the tile's column and row, what it is, and where its indices begin and end. */
export interface FarMesh { pos: Float32Array; nrm: Int8Array; col: Uint8Array; idx: Uint32Array; ranges: Int32Array }
/** `trees` holds one list per block: x, y, z (Three.js frame), kind, width and height scale. */
export interface BuiltFar { houses: FarMesh[]; trees: Float32Array[]; land: FarMesh[] }
export const FAR_TREE = 6;

const GLASS = rgb('#434c52'), TREE_BASE = 100, WALL_BASE = 500;
/** How deep the side of a tile's ground hangs down, so that no gap shows where it meets the detailed tile. */
const SKIRT = 1.5;
/** Tiles per side of a block of land. */
const LAND_BLOCK = 7;
/** Tiles of plain land beyond the map on every side: the map's own land mirrored, up to where the haze closes. */
const BEYOND = 9;

/** The colours the detailed surfaces have on average (see BODY in render/surfaces.ts). */
const TONE: Record<string, (c: RGB) => RGB> = {
  plaster: (c) => { const g = c[0] * 0.3 + c[1] * 0.5 + c[2] * 0.2; return [(c[0] * 0.38 + g * 0.62) * 1.1, (c[1] * 0.38 + g * 0.62) * 1.1, (c[2] * 0.38 + g * 0.62) * 1.1]; },
  roof: (c) => { const l = (c[0] + c[1] + c[2]) * 0.75 + 0.3; return [(0.27 * l + c[0]) * 0.5, (0.09 * l + c[1]) * 0.46, (0.039 * l + c[2]) * 0.47]; },
};
const same = (c: RGB) => c;

function house(m: Meshes, b: FarHouse) {
  const raw = b.ring as XY[], ccw = signedArea(raw) > 0, ring = ccw ? raw : [...raw].reverse(), n = ring.length, W = walls(ring);
  const surface = b.stone ? 'stone' : 'plaster', color = rgb(b.wall), top = b.top + (b.roof === 0 ? PARAPET : 0);
  W.forEach((w, i) => {
    const c = ring[(i + 1) % n];
    m.face(surface, [[w.a[0], w.a[1], b.low], [c[0], c[1], b.low], [c[0], c[1], top], [w.a[0], w.a[1], top]], color, [w.nx, w.ny, 0]);
  });
  for (let k = 0; k < b.holes.length; k += 5) {
    const [e, t, y, w, h] = b.holes.slice(k, k + 5), q = W[ccw ? e : (n - 2 - e + n) % n], mid = ccw ? t / 10 : q.l - t / 10, z = b.low + y / 10;
    const at = (d: number, up: number): V3 => [q.a[0] + q.ux * (mid + (d * w) / 20) + q.nx * 0.03, q.a[1] + q.uy * (mid + (d * w) / 20) + q.ny * 0.03, z + (up * h) / 20];
    m.face('glass', [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], GLASS, [q.nx, q.ny, 0]);
  }
  roof(m, b, ring, b.top, color, surface, true);
}

/** Garden walls and hedges: one upright band per straight piece, seen from both sides. */
function gardens(m: Meshes, f: FarTown, key: string, x0: number, y0: number) {
  const w = f.walls[key] ? new Uint16Array(bytes(f.walls[key]).buffer) : [];
  for (let i = 0; i < w.length; i += 8) {
    const a: XY = [x0 + w[i] / 10, y0 + w[i + 1] / 10], b: XY = [x0 + w[i + 2] / 10, y0 + w[i + 3] / 10], za = w[i + 4] / 20 - WALL_BASE, zb = w[i + 5] / 20 - WALL_BASE, h = w[i + 6] / 20, c = rgb(f.wallColors[w[i + 7]]);
    m.face('hedge', [[a[0], a[1], za - 0.3], [b[0], b[1], zb - 0.3], [b[0], b[1], zb + h], [a[0], a[1], za + h]], c);
    m.face('hedge', [[b[0], b[1], zb - 0.3], [a[0], a[1], za - 0.3], [a[0], a[1], za + h], [b[0], b[1], zb + h]], c);
  }
}

export function buildFar(f: FarTown, index: Pick<WorldIndex, 'x0' | 'y0' | 'x1' | 'y1' | 'size'>, block: number, landStep: number): BuiltFar {
  const { size, x0, y0 } = index, i0 = x0 / size, j0 = y0 / size, wide = block * size;
  const blocks = new Map<string, [number, number, string][]>();
  for (const key of new Set([...Object.keys(f.tiles), ...Object.keys(f.walls)])) {
    const [i, j] = key.split(',').map(Number), k = Math.floor((i - i0) / block) + ',' + Math.floor((j - j0) / block);
    blocks.set(k, [...(blocks.get(k) ?? []), [i - i0, j - j0, key]]);
  }
  const houses = [...blocks.values()].map((tiles) => join(tiles.map(([i, j, key]) => { const m = new Meshes(); for (const b of f.tiles[key] ?? []) house(m, b); gardens(m, f, key, x0, y0); return { i: i + i0, j: j + j0, m }; })));
  // A block of trees is lighter, so it may be larger.
  return { houses, trees: trees(f, x0, y0, wide * 2), land: land(f, index, landStep) };
}

function join(tiles: { i: number; j: number; m: Meshes }[]): FarMesh {
  let v = 0, t = 0;
  for (const { m } of tiles) for (const p of m.parts.values()) { v += p.pos.length / 3; t += p.idx.length; }
  const out: FarMesh = { pos: new Float32Array(v * 3), nrm: new Int8Array(v * 4), col: new Uint8Array(v * 4), idx: new Uint32Array(t), ranges: new Int32Array(0) }, ranges: number[] = [];
  v = t = 0;
  const add = (name: string, p: Part) => {
    const n = p.pos.length / 3, tone = TONE[name] ?? same, flag = name === 'glass' ? 255 : 0;
    out.pos.set(p.pos, v * 3);
    for (const k of p.idx) out.idx[t++] = k + v;
    for (let k = 0; k < n; k++, v++) {
      const c = tone([p.col[k * 4], p.col[k * 4 + 1], p.col[k * 4 + 2]]);
      for (let q = 0; q < 3; q++) { out.nrm[v * 4 + q] = p.nrm[k * 3 + q] * 127; out.col[v * 4 + q] = Math.sqrt(Math.min(1, c[q])) * 255; }
      out.col[v * 4 + 3] = flag && 128 + p.col[k * 4 + 3] * 127;
    }
  };
  // Garden walls travel as 'hedge': houses have no such surface.
  const kind = (name: string) => (name === 'glass' ? WINDOWS : name === 'hedge' ? WALLS : BODY);
  for (const { i, j, m } of tiles) for (const k of [BODY, WINDOWS, WALLS]) {
    const from = t;
    for (const [name, p] of m.parts) if (kind(name) === k) add(name, p);
    if (t > from) ranges.push(i, j, k, from, t);
  }
  out.ranges = Int32Array.from(ranges);
  return out;
}

function trees(f: FarTown, x0: number, y0: number, wide: number): Float32Array[] {
  const t = new Uint16Array(bytes(f.trees).buffer), lists = new Map<string, number[]>();
  for (let i = 0; i < t.length; i += 6) {
    const x = t[i] / 10, y = t[i + 1] / 10, k = Math.floor(x / wide) + ',' + Math.floor(y / wide);
    let l = lists.get(k);
    if (!l) lists.set(k, (l = []));
    l.push(x0 + x, t[i + 2] / 100 - TREE_BASE, -(y0 + y), t[i + 3], t[i + 4] / 1000, t[i + 5] / 1000);
  }
  return [...lists.values()].map((l) => new Float32Array(l));
}

/** The ground of the whole area and beyond, in blocks: a separate sheet for every tile, with sides that hang down. */
function land(f: FarTown, index: Pick<WorldIndex, 'x0' | 'y0' | 'x1' | 'y1' | 'size'>, step: number): FarMesh[] {
  const { x0, y0, x1, y1, size } = index, across = (x1 - x0) / size, up = (y1 - y0) / size, out: FarMesh[] = [];
  const add = (i0: number, j0: number, i1: number, j1: number, s: number) => {
    for (let j = j0; j < j1; j += LAND_BLOCK) for (let i = i0; i < i1; i += LAND_BLOCK) out.push(sheet(f, x0, y0, size, s, i, j, Math.min(i1, i + LAND_BLOCK), Math.min(j1, j + LAND_BLOCK)));
  };
  add(0, 0, across, up, step);
  add(-BEYOND, -BEYOND, across + BEYOND, 0, step * 2); add(-BEYOND, up, across + BEYOND, up + BEYOND, step * 2);
  add(-BEYOND, 0, 0, up, step * 2); add(across, 0, across + BEYOND, up, step * 2);
  return out;
}

function sheet(f: FarTown, x0: number, y0: number, size: number, step: number, i0: number, j0: number, i1: number, j1: number): FarMesh {
  const cm = new Int16Array(bytes(f.cm).buffer), N = size / step, skip = step / f.step;
  const v = (i1 - i0) * (j1 - j0) * ((N + 1) ** 2 + 4 * (N + 1)), pos = new Float32Array(v * 3), nrm = new Int8Array(v * 4), idx: number[] = [], ranges: number[] = [];
  const back = (i: number, n: number) => { const k = Math.abs(i) % (2 * n - 2); return k < n ? k : 2 * n - 2 - k; }, z = (i: number, j: number) => cm[back(j, f.ny) * f.nx + back(i, f.nx)] / 100;
  let n = 0;
  const put = (ti: number, tj: number, i: number, j: number, down: number) => {
    const a = (ti * N + i) * skip, b = (tj * N + j) * skip, dx = (z(a + 1, b) - z(a - 1, b)) / (2 * f.step), dy = (z(a, b + 1) - z(a, b - 1)) / (2 * f.step), l = 1 / Math.hypot(dx, dy, 1);
    pos.set([x0 + ti * size + i * step, z(a, b) - down, -(y0 + tj * size + j * step)], n * 3); nrm.set([-dx * l * 127, l * 127, dy * l * 127], n * 4);
    return n++;
  };
  for (let tj = j0; tj < j1; tj++) for (let ti = i0; ti < i1; ti++) {
    const first = n, from = idx.length;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) put(ti, tj, i, j, 0.06);
    const at = (i: number, j: number) => first + j * (N + 1) + i;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) idx.push(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i, j + 1));
    for (const side of [(k: number) => [k, 0], (k: number) => [N, k], (k: number) => [N - k, N], (k: number) => [0, N - k]]) {
      let last = -1;
      for (let k = 0; k <= N; k++) {
        const [i, j] = side(k), low = put(ti, tj, i, j, SKIRT);
        if (k) { const [pi, pj] = side(k - 1); idx.push(last, low, at(i, j), last, at(i, j), at(pi, pj)); }
        last = low;
      }
    }
    ranges.push(x0 / size + ti, y0 / size + tj, BODY, from, idx.length);
  }
  return { pos, nrm, col: new Uint8Array(0), idx: new Uint32Array(idx), ranges: Int32Array.from(ranges) };
}

export const farTransfers = (b: BuiltFar): ArrayBuffer[] => [...[...b.houses, ...b.land].flatMap((m) => [m.pos.buffer, m.nrm.buffer, m.col.buffer, m.idx.buffer, m.ranges.buffer]), ...b.trees.map((t) => t.buffer)] as ArrayBuffer[];
