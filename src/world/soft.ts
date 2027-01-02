// Where the ground is soft, half a metre fine: lawn, wild grass, sand or bare earth, and how it holds a tyre. Pure numbers.
export type Soft = 0 | 1 | 2 | 3 | 4;
export const SOFT = { none: 0, lawn: 1, wild: 2, sand: 3, earth: 4 } as const;
/** Cells of one metre. */
export const FINE = 2;
/** Share of the grip of dry asphalt, and m/s² it takes from a rolling car. Estimates. */
const HOLD: Record<Soft, { hold: number; drag: number }> = { 0: { hold: 1, drag: 0 }, 1: { hold: 0.74, drag: 0.5 }, 2: { hold: 0.72, drag: 0.7 }, 3: { hold: 0.6, drag: 1.5 }, 4: { hold: 0.68, drag: 0.9 } };
/** The classes of the map build: 0 none, 1 lawn, 2 dry grass, 3 sand, 4 dark soil, 5 paving, 6 garden trees, 7 red soil. */
const OF: Soft[] = [2, 1, 2, 3, 4, 0, 1, 4];

/** For one tile: the cells whose middle lies on a triangle of the open ground. `pos` in the frame of Three.js; `classes` has a rim of one cell. */
export function softOf(x0: number, y0: number, size: number, pos: ArrayLike<number>, idx: ArrayLike<number>, classes: ArrayLike<number>, n: number, step: number, into = new Uint8Array((size * FINE) ** 2)): Uint8Array {
  const w = size * FINE;
  for (let t = 0; t < idx.length; t += 3) {
    const [ax, ay, bx, by, cx, cy] = [0, 1, 2].flatMap((k) => [(pos[idx[t + k] * 3] - x0) * FINE - 0.5, (-pos[idx[t + k] * 3 + 2] - y0) * FINE - 0.5]), area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (!area) continue;
    for (let j = Math.max(0, Math.ceil(Math.min(ay, by, cy))); j <= Math.min(w - 1, Math.max(ay, by, cy)); j++) for (let i = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); i <= Math.min(w - 1, Math.max(ax, bx, cx)); i++) {
      const u = ((bx - i) * (cy - j) - (by - j) * (cx - i)) / area, v = ((cx - i) * (ay - j) - (cy - j) * (ax - i)) / area;
      if (u >= 0 && v >= 0 && u + v <= 1) into[j * w + i] = OF[classes[(Math.floor((j + 0.5) / FINE / step) + 1) * n + Math.floor((i + 0.5) / FINE / step) + 1]];
    }
  }
  return into;
}

/** All loaded tiles together. */
export class SoftGround {
  private readonly tiles = new Map<string, Uint8Array>();
  private readonly size: number;
  constructor(size: number) { this.size = size; }
  /** The tile asked for last: questions come in heaps from one place. */
  private cells: Uint8Array | undefined;
  private i = NaN;
  private j = NaN;
  /** `key`: as tiles are named, by their x and y. */
  add(key: string, cells: Uint8Array) { this.tiles.set(key, cells); this.i = NaN; }
  drop(key: string) { this.tiles.delete(key); this.i = NaN; }
  /** Data frame: x east, y north. */
  at(x: number, y: number): Soft {
    const s = this.size, w = s * FINE, i = Math.floor(x / s), j = Math.floor(y / s);
    if (i !== this.i || j !== this.j) { this.i = i; this.j = j; this.cells = this.tiles.get(`t_${i}_${j}`); }
    return this.cells ? (this.cells[Math.floor((y - j * s) * FINE) * w + Math.floor((x - i * s) * FINE)] as Soft) : 0;
  }
  /** Whether any of `kinds` is within a metre of a place; the kinds run into each other on the ground. */
  near(x: number, y: number, kinds: readonly Soft[]) {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (kinds.includes(this.at(x + i * 1.1, y + j * 1.1))) return true;
    return false;
  }
  holds(x: number, y: number) { return HOLD[this.at(x, y)]; }
}
