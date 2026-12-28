// The files behind the page, unpacked. Coordinates are map metres: x east, y north.
import type { MapKey } from '../ui/text.map.ts';

export type Kind = 'area' | 'line' | 'dot';
/** steps: whole decimetres, each point as the step from the one before. */
export interface PackedLayer { id: string; kind: Kind; items: number[][][] | number[][] | number[] }
/** The order of the download. views: steps between map views of size by size photos; group: a digit for each, a place in groups. */
export interface Queue { size: number; groups: MapKey[]; views: number[]; group: string }
/** Which photos matter most for making the map right. marks: three signs a photo, its place in groups and its score in base 36, dots outside the border. done: photos finished, as x/y. */
export interface Rank { groups: MapKey[]; marks: string; done: string[] }
export interface Town { border: number[]; queue: Queue; rank: Rank; layers: PackedLayer[] }
export interface Photos { zoom: number; x0: number; y0: number; newest: string | null; rows: string[] }
export interface GameSquares { size: number; tiles: number[][] }

/** Things of one layer near each other, drawn and searched together. */
export interface Block { path: Path2D; dots: number[]; box: Box; boxes: Box[] }
export type Box = [x0: number, y0: number, x1: number, y1: number];

export function unpack(steps: number[]): number[] {
  const out = new Array<number>(steps.length);
  for (let i = 0, x = 0, y = 0; i < steps.length; i += 2) {
    x += steps[i]; y += steps[i + 1];
    out[i] = x / 10; out[i + 1] = y / 10;
  }
  return out;
}

export function boxOf(p: number[]): Box {
  const b: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 2) grow(b, [p[i], p[i + 1], p[i], p[i + 1]]);
  return b;
}
const grow = (a: Box, b: Box) => { a[0] = Math.min(a[0], b[0]); a[1] = Math.min(a[1], b[1]); a[2] = Math.max(a[2], b[2]); a[3] = Math.max(a[3], b[3]); };
export const meets = (a: Box, b: Box) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

export function trace(path: Path2D, p: number[], close: boolean) {
  path.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) path.lineTo(p[i], p[i + 1]);
  if (close) path.closePath();
}

/** What each photo waits for: rows of group numbers, and the place in the download queue (0 = next; saved photos count -1). */
export interface Waiting { group: Int8Array; place: Int32Array; left: number[] }

export function waiting({ size, groups, views, group }: Queue, { x0, y0, rows }: Photos): Waiting {
  const w = rows[0].length, h = rows.length, out: Waiting = { group: new Int8Array(w * h).fill(-1), place: new Int32Array(w * h).fill(-1), left: groups.map(() => 0) };
  for (let n = 0, vx = 0, vy = 0, next = 0; n < group.length; n++) {
    vx += views[2 * n]; vy += views[2 * n + 1];
    // Inside a view: column by column, as the download asks for them.
    for (let x = vx * size; x < (vx + 1) * size; x++) for (let y = vy * size; y < (vy + 1) * size; y++) {
      const i = x - x0, j = y - y0;
      if (i < 0 || j < 0 || i >= w || j >= h || rows[j][i] === '1') continue;
      out.group[j * w + i] = +group[n]; out.place[j * w + i] = next++; out.left[+group[n]]++;
    }
  }
  return out;
}

/** The saved photos in the order the map is corrected from them. place: 0 = first, finished ones and photos not saved yet -1. */
export interface Ranking { group: Int8Array; place: Int32Array; done: Uint8Array; left: number[]; finished: number }

export function ranking({ groups, marks, done }: Rank, { x0, y0, rows }: Photos): Ranking {
  const w = rows[0].length, n = w * rows.length, score = new Int32Array(n), order: number[] = [];
  const out: Ranking = { group: new Int8Array(n).fill(-1), place: new Int32Array(n).fill(-1), done: new Uint8Array(n), left: groups.map(() => 0), finished: done.length };
  for (const name of done) { const [x, y] = name.split('/').map(Number); out.done[(y - y0) * w + x - x0] = 1; }
  for (let i = 0; i < n; i++) {
    if (marks[3 * i] === '.') continue;
    out.group[i] = +marks[3 * i]; score[i] = parseInt(marks.slice(3 * i + 1, 3 * i + 3), 36);
    if (rows[Math.floor(i / w)][i % w] === '1' && !out.done[i]) { order.push(i); out.left[out.group[i]]++; }
  }
  order.sort((a, b) => out.group[a] - out.group[b] || score[b] - score[a] || a - b);
  order.forEach((i, place) => { out.place[i] = place; });
  return out;
}

const BLOCK = 256;

export function blocks(layer: PackedLayer): Block[] {
  const out = new Map<string, Block>();
  const put = (b: Box) => {
    const key = `${Math.floor(b[0] / BLOCK)},${Math.floor(b[1] / BLOCK)}`;
    let g = out.get(key);
    if (!g) out.set(key, (g = { path: new Path2D(), dots: [], box: [...b], boxes: [] }));
    grow(g.box, b); g.boxes.push(b);
    return g;
  };
  if (layer.kind === 'dot') {
    const p = unpack(layer.items as number[]);
    for (let i = 0; i < p.length; i += 2) put([p[i], p[i + 1], p[i], p[i + 1]]).dots.push(p[i], p[i + 1]);
  } else if (layer.kind === 'line') {
    for (const item of layer.items as number[][]) { const p = unpack(item); trace(put(boxOf(p)).path, p, false); }
  } else {
    for (const item of layer.items as number[][][]) {
      const rings = item.map(unpack), { path } = put(boxOf(rings[0]));
      for (const r of rings) trace(path, r, true);
    }
  }
  return [...out.values()];
}

export async function load<T>(url: string, field: keyof T): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const data = (await r.json()) as T;
  if (data[field] === undefined) throw new Error(`${url}: no ${String(field)}`);
  return data;
}
