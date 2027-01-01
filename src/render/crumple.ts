// Bends, breaks and crushes the shapes of things in the street: poles fold where they are hit, panels buckle, masonry crumbles.
// Everything here works on loose triangles in the frame of the world, once per hit. Pure numbers, so it runs in tests too.

/** Loose triangles: nine numbers of place and of direction per triangle, colours and picture places as the material needs them. */
export interface Soup { pos: number[]; nrm: number[]; col: number[]; uv: number[]; /** Numbers per colour. */ tones: number }
export type V = [number, number, number];

export const soup = (tones: number): Soup => ({ pos: [], nrm: [], col: [], uv: [], tones });

const mix = (a: number[], i: number, j: number, n: number, out: number[]) => { for (let k = 0; k < n; k++) out.push((a[i * n + k] + a[j * n + k]) / 2); };
const take = (a: number[], i: number, n: number, out: number[]) => { for (let k = 0; k < n; k++) out.push(a[i * n + k]); };

/** Cuts every edge longer than `most` metres in half until none is left. `where` picks the edges by their middle. Neighbours cut the same edge in the same place, so no gaps open when it bends. */
export function split(s: Soup, most: number, where: (x: number, y: number, z: number, long: number) => boolean = () => true, rounds = 12): Soup {
  // All points, old and new; a triangle that is cut puts its halves in its place.
  const from: Soup = { pos: s.pos.slice(), nrm: s.nrm.slice(), col: s.col.slice(), uv: s.uv.slice(), tones: s.tones }, p = from.pos, out = soup(s.tones), left: number[] = [];
  for (let t = 0; t < s.pos.length / 9; t++) {
    left.push(t * 3, t * 3 + 1, t * 3 + 2, 0);
    while (left.length) {
      const round = left.pop()!, v2 = left.pop()!, v1 = left.pop()!, v0 = left.pop()!; let worst = -1, long = most;
      if (round < rounds) for (let e = 0; e < 3; e++) {
        const a = (e === 0 ? v0 : e === 1 ? v1 : v2) * 3, b = (e === 0 ? v1 : e === 1 ? v2 : v0) * 3, l = Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]);
        if (l > long + 1e-6 && where((p[a] + p[b]) / 2, (p[a + 1] + p[b + 1]) / 2, (p[a + 2] + p[b + 2]) / 2, l)) { long = l; worst = e; }
      }
      if (worst < 0) { for (const i of [v0, v1, v2]) { take(p, i, 3, out.pos); take(from.nrm, i, 3, out.nrm); take(from.col, i, s.tones, out.col); if (from.uv.length) take(from.uv, i, 2, out.uv); } continue; }
      const a = worst === 0 ? v0 : worst === 1 ? v1 : v2, b = worst === 0 ? v1 : worst === 1 ? v2 : v0, c = worst === 0 ? v2 : worst === 1 ? v0 : v1, n = p.length / 3;
      mix(p, a, b, 3, p); mix(from.nrm, a, b, 3, from.nrm); mix(from.col, a, b, s.tones, from.col); if (from.uv.length) mix(from.uv, a, b, 2, from.uv);
      left.push(n, b, c, round + 1, a, n, c, round + 1);
    }
  }
  return out;
}

const A: V = [0, 0, 0], B: V = [0, 0, 0];
function face(p: ArrayLike<number>, t: number, o: V): number {
  const ux = p[t + 3] - p[t], uy = p[t + 4] - p[t + 1], uz = p[t + 5] - p[t + 2], vx = p[t + 6] - p[t], vy = p[t + 7] - p[t + 1], vz = p[t + 8] - p[t + 2];
  o[0] = uy * vz - uz * vy; o[1] = uz * vx - ux * vz; o[2] = ux * vy - uy * vx;
  const l = Math.hypot(o[0], o[1], o[2]); if (l > 1e-10) { o[0] /= l; o[1] /= l; o[2] /= l; }
  return l;
}

/** The directions of the surface after the points went from `s.pos` to `pos`: each turns with its triangle, so round things stay round. */
export function turned(s: Soup, pos: ArrayLike<number>, out: { [i: number]: number }) {
  for (let t = 0; t < s.pos.length; t += 9) {
    const la = face(s.pos, t, A), lb = face(pos, t, B);
    if (la < 1e-10 || lb < 1e-10) { for (let i = t; i < t + 9; i++) out[i] = s.nrm[i]; continue; }
    // The smallest turn from A to B: v + w x v + w x (w x v) / (1 + cos).
    const wx = A[1] * B[2] - A[2] * B[1], wy = A[2] * B[0] - A[0] * B[2], wz = A[0] * B[1] - A[1] * B[0], k = 1 / Math.max(0.05, 1 + A[0] * B[0] + A[1] * B[1] + A[2] * B[2]);
    for (let i = t; i < t + 9; i += 3) {
      const x = s.nrm[i], y = s.nrm[i + 1], z = s.nrm[i + 2], cx = wy * z - wz * y, cy = wz * x - wx * z, cz = wx * y - wy * x;
      const nx = x + cx + (wy * cz - wz * cy) * k, ny = y + cy + (wz * cx - wx * cz) * k, nz = z + cz + (wx * cy - wy * cx) * k, l = Math.hypot(nx, ny, nz) || 1;
      out[i] = nx / l; out[i + 1] = ny / l; out[i + 2] = nz / l;
    }
  }
}

const bent: [number, number] = [0, 0];
/** A straight thing that folds: `r` metres past the fold's start, by `a` radians over `zone` metres. Returns how far along and how far aside the point ends. */
export function fold(r: number, a: number, zone: number): [number, number] {
  if (r <= 0 || a < 1e-4) { bent[0] = r; bent[1] = 0; return bent; }
  const R = zone / a, k = Math.min(1, r / zone) * a, past = Math.max(0, r - zone);
  bent[0] = R * Math.sin(k) + past * Math.cos(k); bent[1] = R * (1 - Math.cos(k)) + past * Math.sin(k);
  return bent;
}

/** A blow against something that stands in the street, in the frame of the world: the way it was pushed (length one) and where. */
export interface Knock { x: number; y: number; z: number; dx: number; dz: number }
export interface Bend { /** Height of its foot. */ foot: number; /** Radians it leans at the foot and folds where it was hit. */ lean: number; kink: number; /** Metres it is pushed in where it was hit, and how far round. */ crush: number; round: number }

/** A pole, a sign, a bench or a bin that keeps standing on its foot: it leans, folds at the height of the blow and is pushed in there. `share` 0..1 is how far the bend has come. */
export function bow(s: Soup, k: Knock, b: Bend, share: number, out: { [i: number]: number }) {
  const zone = 0.34, hit = Math.max(0.12, k.y - b.foot - 0.12);
  for (let i = 0; i < s.pos.length; i += 3) {
    let x = s.pos[i], y = s.pos[i + 1], z = s.pos[i + 2];
    if (b.crush) { const d2 = ((x - k.x) ** 2 + (y - k.y) ** 2 + (z - k.z) ** 2) / b.round ** 2, c = b.crush * share * Math.exp(-d2) * (0.8 + 0.3 * Math.sin(y * 19 + x * 13 + z * 17)); x += k.dx * c; z += k.dz * c; }
    let up = y - b.foot, off = 0;
    if (up > hit && b.kink) { const [u, o] = fold(up - hit, b.kink * share, zone); up = hit + u; off = o; }
    if (up > 0 && b.lean) { const a = b.lean * share, c = Math.cos(a), n = Math.sin(a), u = up; up = u * c - off * n; off = u * n + off * c; }
    y = Math.max(b.foot + up, Math.min(s.pos[i + 1], b.foot + 0.05));
    out[i] = x + k.dx * off; out[i + 1] = y; out[i + 2] = z + k.dz * off;
  }
}

/** A stretch of garden wall that was hit: the line it stands on, the ground at both ends, and the hole. */
export interface Gap { ax: number; az: number; bx: number; bz: number; ya: number; yb: number; /** Metres along the line. */ at: number; /** Half the width of the hole, 0 when the wall holds. */ half: number; /** Height of the masonry. */ high: number; /** Metres the wall is pushed out where it holds. */ push: number; dx: number; dz: number; seed: number }

const noise = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Metres of masonry left standing `s` metres along the line: broken in steps the size of the blocks. */
export function left(g: Gap, s: number): number {
  if (!g.half) return Infinity;
  const block = Math.floor(s / 0.22), d = Math.abs((block + 0.5) * 0.22 - g.at) / g.half;
  if (d >= 1.12) return Infinity;
  const h = g.high * Math.max(0, (d - 0.5) / 0.62) ** 1.3 + noise(block, g.seed) * 0.24 * Math.min(1, 0.35 + d);
  return h > g.high * 0.92 ? Infinity : Math.max(0.03, Math.round(h / 0.1) * 0.1 - 0.02 + noise(block, g.seed + 7) * 0.05);
}

const along: [number, number] = [0, 0];
function place(g: Gap, x: number, z: number): [number, number] {
  const l = Math.hypot(g.bx - g.ax, g.bz - g.az) || 1, s = ((x - g.ax) * (g.bx - g.ax) + (z - g.az) * (g.bz - g.az)) / l;
  along[0] = s; along[1] = g.ya + ((g.yb - g.ya) * s) / l; return along;
}

/** Light grey of bare mortar, added to the darkened colour of the wall. */
const RAW = 0.17;
/** Masonry: what stands above the broken edge is gone, the rest leans the way it was pushed, bare and grey where it broke. A coping stone over the hole falls out whole. */
export function crumble(s: Soup, g: Gap, coping: boolean): Soup {
  const out = soup(s.tones);
  for (let t = 0; t < s.pos.length; t += 9) {
    const keep = left(g, place(g, (s.pos[t] + s.pos[t + 3] + s.pos[t + 6]) / 3, (s.pos[t + 2] + s.pos[t + 5] + s.pos[t + 8]) / 3)[0]);
    if (coping && keep !== Infinity) continue;
    for (let i = t; i < t + 9; i += 3) {
      const x = s.pos[i], y = s.pos[i + 1], z = s.pos[i + 2], [at, ground] = place(g, x, z), up = y - ground, cut = up > keep;
      const h = cut ? keep : up, d = (at - g.at) / Math.max(0.9, g.half * 1.5), k = (Math.exp(-d * d) * Math.max(0, h)) / Math.max(0.4, g.high), off = g.push * k * (0.85 + 0.3 * noise(Math.floor(at / 0.25), Math.floor(up / 0.25) + g.seed));
      out.pos.push(x + g.dx * off, ground + h - off * k * 0.15, z + g.dz * off);
      const worn = 1 - Math.min(0.32, g.push * 1.6) * Math.exp(-d * d * 6);
      for (let c = 0; c < s.tones; c++) { const v = s.col[(i / 3) * s.tones + c]; out.col.push(c > 2 ? v : cut ? v * 0.45 + RAW : v * worn); }
    }
    // Masonry has no round sides: every piece faces where it lies now.
    const flat = face(out.pos, out.pos.length - 9, B) > 1e-8;
    for (let i = t; i < t + 9; i += 3) out.nrm.push(...(flat ? B : [s.nrm[i], s.nrm[i + 1], s.nrm[i + 2]]));
  }
  return out;
}

/** A panel of a fence on its wall: it folds over where it was hit and less and less beside it; over a hole it drops as well. `base` is the height of the masonry. */
export function buckle(s: Soup, g: Gap, angle: number, reach: number): Soup {
  const pos: number[] = [], nrm: number[] = new Array(s.nrm.length);
  for (let i = 0; i < s.pos.length; i += 3) {
    const x = s.pos[i], y = s.pos[i + 1], z = s.pos[i + 2], [at, ground] = place(g, x, z), base = ground + g.high, d = (at - g.at) / reach, k = Math.exp(-d * d);
    const [up, off] = fold(y - base, angle * k * (0.88 + 0.16 * Math.sin(at * 9 + g.seed)), 0.5), hole = g.half ? Math.max(0, 1 - Math.abs(at - g.at) / (g.half * 1.25)) : 0, out = off + g.push * k + hole * 0.35;
    pos.push(x + g.dx * out, Math.max(ground + 0.04, base + up - hole * g.high * 0.75 - k * angle * 0.05), z + g.dz * out);
  }
  turned(s, pos, nrm);
  return { ...s, pos, nrm };
}

/** Pieces of masonry: lumps with six uneven faces, `size` metres. */
export function lump(size: number, seed: number, tone: number[]): Soup {
  const s = soup(tone.length), n = (k: number) => (noise(seed, k) - 0.5) * 0.5, c: V[] = [];
  for (let i = 0; i < 8; i++) c.push([((i & 1) - 0.5) * size * (1.2 + n(i)), (((i >> 1) & 1) - 0.5) * size * (0.75 + n(i + 9)), ((i >> 2) - 0.5) * size * (0.9 + n(i + 20))]);
  for (const [a, b, d, e] of [[0, 1, 3, 2], [5, 4, 6, 7], [4, 0, 2, 6], [1, 5, 7, 3], [2, 3, 7, 6], [4, 5, 1, 0]]) for (const i of [a, d, b, a, e, d]) s.pos.push(...c[i]);
  for (let t = 0; t < s.pos.length; t += 9) { face(s.pos, t, B); for (let i = 0; i < 3; i++) { s.nrm.push(B[0], B[1], B[2]); s.col.push(...tone); } }
  return s;
}
