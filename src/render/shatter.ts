// Breaks loose triangles apart: finds the separate pieces of a thing, and knocks a crater into the wall of a house. Pure numbers, so it runs in tests too.
import { type Soup, soup, split } from './crumple.ts';

/** The box a piece lies in: least and greatest x, y, z. */
export type Box = [number, number, number, number, number, number];
export function boxOf(s: Soup): Box {
  const b: Box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < s.pos.length; i += 3) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], s.pos[i + k]); b[k + 3] = Math.max(b[k + 3], s.pos[i + k]); }
  return b;
}

/** Triangles that share corners belong together: each plank, leg and pipe apart. */
export function pieces(s: Soup): Soup[] {
  const n = s.pos.length / 9, up: number[] = [], seen = new Map<string, number>(), root = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < n; t++) {
    up.push(t);
    for (let i = t * 9; i < t * 9 + 9; i += 3) {
      const k = `${Math.round(s.pos[i] * 200)},${Math.round(s.pos[i + 1] * 200)},${Math.round(s.pos[i + 2] * 200)}`, o = seen.get(k);
      if (o === undefined) seen.set(k, t); else up[root(t)] = root(o);
    }
  }
  const out = new Map<number, Soup>();
  for (let t = 0; t < n; t++) {
    const r = root(t); let o = out.get(r); if (!o) out.set(r, (o = soup(s.tones)));
    copy(s, t, o);
  }
  return [...out.values()];
}

export function copy(s: Soup, t: number, o: Soup) {
  for (let i = t * 9; i < t * 9 + 9; i++) { o.pos.push(s.pos[i]); o.nrm.push(s.nrm[i]); }
  for (let i = t * 3 * s.tones; i < (t + 1) * 3 * s.tones; i++) o.col.push(s.col[i]);
  if (s.uv.length) for (let i = t * 6; i < t * 6 + 6; i++) o.uv.push(s.uv[i]);
}

/** A blow against a house: where, which way, how wide and how deep in metres. */
export interface Blast { x: number; y: number; z: number; dx: number; dz: number; r: number; deep: number; seed: number;
  /** A fist or a foot: how far the cracks run, metres, and how much of the plaster is off already, 0 to 1. Small bits instead of large ones. */ cracks?: number; off?: number }
const noise = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const BRICK = [0.3, 0.125, 0.07], MORTAR = [0.36, 0.33, 0.29], DARK = [0.012, 0.012, 0.014];
/** Metres: the size of the bits plaster breaks in, a course of bricks and a brick's length. */
const GRAIN = 0.17, COURSE = 0.1, LONG = 0.24;

/** Is a place on one of the cracks that run out from a small blow? `u` and `v`: metres along and up from its middle; `wide`: half the width of a crack there. */
export function cracked(u: number, v: number, b: Blast, wide: number): boolean {
  const d = Math.hypot(u, v), far = b.cracks ?? 0; if (d > far || d < 0.015) return false;
  const a = Math.atan2(v, u);
  for (let i = 0; i < 7; i++) {
    const long = far * (0.2 + 0.8 * noise(i, b.seed) ** 1.5); if (d > long) continue;
    // Each goes its own crooked way, and gets thinner.
    const step = d / 0.045, n = Math.floor(step), bow = (k: number) => (noise(k + i * 13, b.seed + 3) - 0.5) * 0.42, to = ((i + 1.3 * noise(i + 9, b.seed)) / 7) * Math.PI * 2 + bow(n) * (1 - step + n) + bow(n + 1) * (step - n);
    const off = Math.abs(Math.atan2(Math.sin(a - to), Math.cos(a - to))) * d; if (off < wide + 0.0028 * (1 - d / long)) return true;
  }
  return false;
}

/** Pushes the wall in round the blow. In the middle the plaster is off and bare bricks show; farther out it is cracked and dusty. `pane`: glass, of which a dark hole stays. */
export function crater(s: Soup, b: Blast, pane: boolean): Soup {
  const near = (x: number, y: number, z: number, long: number) => Math.hypot(x - b.x, y - b.y, z - b.z) < b.r + long / 2, side = (x: number, z: number) => (z - b.z) * b.dx - (x - b.x) * b.dz;
  // A small blow: fine only where a crack runs or the plaster gives way.
  const fine = (x: number, y: number, z: number, long: number) => { const d = Math.hypot(x - b.x, y - b.y, z - b.z); return long > 0.09 ? d < b.cracks! + long / 2 : d < b.r + long / 2 ? long > 0.022 || cracked(side(x, z), y - b.y, b, long * 0.5) : cracked(side(x, z), y - b.y, b, long * 0.5); };
  const small = b.cracks !== undefined, from = small ? split(s, 0.01, fine, 40) : split(s, GRAIN, near, 40), out = soup(from.tones), p = from.pos;
  const strength = (x: number, y: number, z: number) => { const d = Math.hypot(x - b.x, y - b.y, z - b.z) / b.r; return d >= 1 ? 0 : (1 - d * d) ** 1.5; };
  for (let t = 0; t < p.length; t += 9) {
    const x = (p[t] + p[t + 3] + p[t + 6]) / 3, y = (p[t + 1] + p[t + 4] + p[t + 7]) / 3, z = (p[t + 2] + p[t + 5] + p[t + 8]) / 3, k = strength(x, y, z), line = small && !pane && cracked(side(x, z), y - b.y, b, 0.0024);
    if (!k && !line) { copy(from, t / 9, out); continue; }
    for (let i = t; i < t + 9; i += 3) {
      const f = strength(p[i], p[i + 1], p[i + 2]) * b.deep * (0.65 + 0.7 * noise(Math.round(p[i] * 9) + Math.round(p[i + 2] * 9) * 3, Math.round(p[i + 1] * 9) + b.seed));
      out.pos.push(p[i] + b.dx * f, p[i + 1] - f * 0.12, p[i + 2] + b.dz * f);
    }
    const a = out.pos, e = a.length - 9, ux = a[e + 3] - a[e], uy = a[e + 4] - a[e + 1], uz = a[e + 5] - a[e + 2], vx = a[e + 6] - a[e], vy = a[e + 7] - a[e + 1], vz = a[e + 8] - a[e + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz);
    if (l > 1e-9) { nx /= l; ny /= l; nz /= l; } else { nx = from.nrm[t]; ny = from.nrm[t + 1]; nz = from.nrm[t + 2]; }
    const along = -x * b.dz + z * b.dx, row = Math.floor(y / COURSE), bit = Math.floor(along / LONG + (row & 1) / 2), bits = small ? 0.045 : 0.3, rough = noise(Math.floor(along / bits), Math.floor(y / bits) + b.seed), bare = small ? k * (b.off ?? 0) > 0.2 + rough * 0.3 : k > 0.24 + rough * 0.34;
    const joint = noise(bit, row) < 0.16, tone = pane ? DARK : joint ? MORTAR : BRICK, light = 0.75 + 0.5 * noise(bit + 5, row);
    for (let i = 0; i < 3; i++) {
      out.nrm.push(nx, ny, nz);
      for (let c = 0; c < from.tones; c++) { const v = from.col[(t / 3 + i) * from.tones + c]; out.col.push(c > 2 ? v : pane && k > 0.05 ? tone[c] : bare ? tone[c] * light : line ? v * 0.42 : v * (1 - 0.35 * k * rough)); }
      if (from.uv.length) out.uv.push(from.uv[((t / 3) + i) * 2], from.uv[((t / 3) + i) * 2 + 1]);
    }
  }
  return out;
}
