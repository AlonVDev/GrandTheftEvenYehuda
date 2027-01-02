// Collects triangles per material while a tile is built, then packs them for the graphics card.
// Input is in the map frame (x east, y north, z up); output is in the Three.js frame (x, z, -y).
export type V3 = readonly [number, number, number];
export type RGB = readonly [number, number, number];

/** One merged mesh per material and tile. Everything in a tile that is not a repeated object ends up in one of these. */
export type Surface = 'plaster' | 'stone' | 'roof' | 'paint' | 'wood' | 'glass' | 'shutter' | 'hedge' | 'ground' | 'asphalt' | 'paving' | 'path' | 'mark' | 'crack' | 'shop' | 'brick';

export interface Packed {
  pos: Float32Array;
  nrm: Int8Array;
  /** Linear RGB, and in the fourth value the height above the ground in 1/4 m (dirt at the foot of a wall) or the paving direction. */
  col: Uint16Array;
  uv?: Float32Array;
  idx: Uint32Array;
}

/** The numbers of a base64 field of a map file. */
export const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
/** Rows of 16 bit numbers, packed by `pack` in data/build/far.py: steps from row to row, column by column, low bytes first. */
export function unpack(b64: string, cols: number): Uint16Array {
  const b = bytes(b64), n = b.length / 2, rows = n / cols, out = new Uint16Array(n);
  for (let c = 0; c < cols; c++) for (let r = 0, v = 0; r < rows; r++) {
    const i = c * rows + r, z = b[i] | (b[i + n] << 8);
    v += z & 1 ? -(z + 1) / 2 : z / 2;
    out[r * cols + c] = v;
  }
  return out;
}

const cache = new Map<string, RGB>();
/** CSS hex colour to linear RGB. */
export function rgb(css: string): RGB {
  let c = cache.get(css);
  if (!c) {
    const n = parseInt(css.slice(1), 16);
    const f = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    c = [f(((n >> 16) & 255) / 255), f(((n >> 8) & 255) / 255), f((n & 255) / 255)];
    cache.set(css, c);
  }
  return c;
}
export const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

export function normalOf(a: V3, b: V3, c: V3): V3 {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

/** A number for each window pane, 0 to 1: it decides behind which there is light in the evening. */
export const pane = (p: V3) => { const v = Math.sin(p[0] * 12.9898 + p[1] * 78.233 + p[2] * 37.719) * 43758.5453; return 0.002 + 0.996 * (v - Math.floor(v)); };

export class Part {
  pos: number[] = [];
  nrm: number[] = [];
  col: number[] = [];
  uv: number[] = [];
  idx: number[] = [];

  vertex(p: V3, n: V3, c: RGB, extra: number): number {
    const i = this.pos.length / 3;
    this.pos.push(p[0], p[2], -p[1]);
    this.nrm.push(n[0], n[2], -n[1]);
    this.col.push(c[0], c[1], c[2], extra);
    return i;
  }

  pack(): Packed {
    const nrm = new Int8Array((this.nrm.length / 3) * 4), col = new Uint16Array(this.col.length);
    for (let i = 0, k = 0; i < this.nrm.length; i += 3, k += 4) for (let j = 0; j < 3; j++) nrm[k + j] = Math.round(this.nrm[i + j] * 127);
    for (let i = 0; i < col.length; i++) col[i] = Math.round(Math.min(1, Math.max(0, this.col[i])) * 65535);
    return { pos: new Float32Array(this.pos), nrm, col, idx: new Uint32Array(this.idx), ...(this.uv.length ? { uv: new Float32Array(this.uv) } : {}) };
  }
}

export class Meshes {
  readonly parts = new Map<Surface, Part>();
  /** Windows near the ground, whose light falls on the garden: PANE numbers each (src/render/glow.ts). */
  readonly panes: number[] = [];
  /** Ground height used for the dirt at the foot of walls. */
  foot = 0;

  part(s: Surface): Part {
    let p = this.parts.get(s);
    if (!p) this.parts.set(s, (p = new Part()));
    return p;
  }

  /** A flat convex polygon, counter-clockwise when seen from its front. */
  face(s: Surface, pts: readonly V3[], color: RGB, normal?: V3) {
    const part = this.part(s), n = normal ?? normalOf(pts[0], pts[1], pts[2]), own = s === 'glass' ? pane(pts[0]) : 0;
    const first = part.pos.length / 3;
    for (const p of pts) part.vertex(p, n, color, own || (p[2] - this.foot) / 4);
    for (let i = 1; i < pts.length - 1; i++) part.idx.push(first, first + i, first + i + 1);
  }

  /** An upright box: centre (x, y), bottom and top, half sizes, direction of its long side. */
  box(s: Surface, x: number, y: number, z0: number, z1: number, hx: number, hy: number, ux: number, uy: number, color: RGB, bottom = false, top = color) {
    const at = (u: number, v: number, z: number): V3 => [x + ux * u - uy * v, y + uy * u + ux * v, z];
    const c: [number, number][] = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]];
    for (let i = 0; i < 4; i++) {
      const p = c[i], q = c[(i + 1) % 4];
      this.face(s, [at(p[0], p[1], z0), at(q[0], q[1], z0), at(q[0], q[1], z1), at(p[0], p[1], z1)], color);
    }
    this.face(s, c.map(([u, v]) => at(u, v, z1)), top, [0, 0, 1]);
    if (bottom) this.face(s, [...c].reverse().map(([u, v]) => at(u, v, z0)), color, [0, 0, -1]);
  }
}

/** Triangles the player and cars bump into. Three.js frame. */
export class Solid {
  pos: number[] = [];
  idx: number[] = [];
  quad(a: V3, b: V3, c: V3, d: V3) {
    const i = this.pos.length / 3;
    for (const p of [a, b, c, d]) this.pos.push(p[0], p[2], -p[1]);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  /** An upright wall with thickness between two points. */
  wall(ax: number, ay: number, bx: number, by: number, half: number, z0: number, za: number, zb: number) {
    const l = Math.hypot(bx - ax, by - ay) || 1, nx = ((by - ay) / l) * half, ny = (-(bx - ax) / l) * half;
    const p: [number, number, number][] = [[ax + nx, ay + ny, za], [bx + nx, by + ny, zb], [bx - nx, by - ny, zb], [ax - nx, ay - ny, za]];
    for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4]; this.quad([a[0], a[1], z0], [b[0], b[1], z0], b, a); }
    this.quad(p[0], p[1], p[2], p[3]);
  }
  add(pos: ArrayLike<number>, idx: ArrayLike<number>) {
    const first = this.pos.length / 3;
    for (let i = 0; i < pos.length; i++) this.pos.push(pos[i]);
    for (let i = 0; i < idx.length; i++) this.idx.push(first + idx[i]);
  }
  pack() { return { pos: new Float32Array(this.pos), idx: new Uint32Array(this.idx) }; }
  /** The same triangles in pieces of at most `most`, each with only its own corners, so that no single one takes the physics long. */
  pieces(most: number) {
    const out: { pos: Float32Array; idx: Uint32Array }[] = [];
    for (let from = 0; from < this.idx.length; from += most * 3) {
      const pos: number[] = [], seen = new Map<number, number>();
      const idx = this.idx.slice(from, from + most * 3).map((k) => {
        let n = seen.get(k);
        if (n === undefined) { seen.set(k, (n = seen.size)); pos.push(this.pos[k * 3], this.pos[k * 3 + 1], this.pos[k * 3 + 2]); }
        return n;
      });
      out.push({ pos: new Float32Array(pos), idx: new Uint32Array(idx) });
    }
    return out;
  }
}

/** Numbers per placed object: x, y, z (Three.js frame), turn, size x y z, rise per metre along x, linear r g b. */
export const ITEM = 11;
export class Items {
  readonly lists = new Map<string, number[]>();
  /** Map frame position; `yaw` as in Three.js (rotation.y). */
  put(model: string, x: number, y: number, z: number, yaw: number, sx = 1, sy = sx, sz = sx, slope = 0, c: RGB = [1, 1, 1]) {
    let l = this.lists.get(model);
    if (!l) this.lists.set(model, (l = []));
    l.push(x, z, -y, yaw, sx, sy, sz, slope, c[0], c[1], c[2]);
  }
}
