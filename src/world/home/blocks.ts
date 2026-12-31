// What stands in the way of the light inside a house: its furniture as small cubes, through which the picture (render/rooms.ts) looks
// for the lamps, the windows and the sun.
import type { Plan } from './plan.ts';

export interface Blocks { /** One byte a cube, 255 where something stands; along u, then v, then up. */ data: Uint8Array; size: [number, number, number]; cell: number; /** The corner it starts from: u, v, and the floor of the house. */ from: [number, number, number]; /** The frame of the plan in the world: origin and direction. */ frame: [number, number, number, number] }

/** Side of a cube in metres, and the most cubes: a very large house gets coarser ones. */
const CELL = 0.1, MOST = 1_500_000;
/** What lies flatter than this on a floor throws no shadow: rugs. */
const FLAT = 0.07;

/** `pos`: corners in the frame of Three.js, `tris`: three of them for each side of a piece. */
export function blocks(p: Plan, base: number, pos: ArrayLike<number>, tris: readonly number[]): Blocks {
  const us = p.ring.map((q) => q[0]), vs = p.ring.map((q) => q[1]), u0 = Math.min(...us) - 0.2, v0 = Math.min(...vs) - 0.2, wide = Math.max(...us) - u0 + 0.2, deep = Math.max(...vs) - v0 + 0.2, high = p.floors * p.storey;
  const cell = Math.max(CELL, Math.cbrt((wide * deep * high) / MOST)), nu = Math.ceil(wide / cell), nv = Math.ceil(deep / cell), nz = Math.ceil(high / cell), data = new Uint8Array(nu * nv * nz);
  const at = (i: number): [number, number, number] => { const x = pos[i * 3] - p.ox, y = -pos[i * 3 + 2] - p.oy; return [x * p.c + y * p.s - u0, y * p.c - x * p.s - v0, pos[i * 3 + 1] - base]; };
  const put = (u: number, v: number, z: number) => {
    if (z < 0 || z % p.storey < FLAT) return;
    const i = Math.floor(u / cell), j = Math.floor(v / cell), k = Math.floor(z / cell); if (i >= 0 && j >= 0 && i < nu && j < nv && k < nz) data[(k * nv + j) * nu + i] = 255;
  };
  for (let t = 0; t < tris.length; t += 3) {
    const a = at(tris[t]), b = at(tris[t + 1]), c = at(tris[t + 2]), far = (q: number[], r: number[]) => Math.hypot(q[0] - r[0], q[1] - r[1], q[2] - r[2]), n = Math.min(80, Math.ceil(Math.max(far(a, b), far(b, c), far(c, a)) / (cell * 0.8)));
    if (n < 2) { put((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3); continue; }
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const x = i / n, y = j / n, w = 1 - x - y; put(a[0] * w + b[0] * x + c[0] * y, a[1] * w + b[1] * x + c[1] * y, a[2] * w + b[2] * x + c[2] * y); }
  }
  return { data, size: [nu, nv, nz], cell, from: [u0, v0, base], frame: [p.ox, p.oy, p.c, p.s] };
}
