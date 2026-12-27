// The files behind the page, unpacked. Coordinates are map metres: x east, y north.
export type Kind = 'area' | 'line' | 'dot';
/** steps: whole decimetres, each point as the step from the one before. */
interface PackedLayer { id: string; kind: Kind; items: number[][][] | number[][] | number[] }
export interface Town { border: number[]; layers: PackedLayer[] }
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
