// The ground and paving that the map build already cut to shape, the kerb stones and the overhead wires.
import type { Layer, Tile } from '../schema.gen.ts';
import { type Items, type Meshes, type Packed, Part, type RGB, type Solid, type V3, bytes, rgb } from './mesh.ts';

const KERB = [rgb('#b9b4a8'), rgb('#9c4a3f'), rgb('#ddd8cc'), rgb('#cda23c'), rgb('#2f5f9e'), rgb('#33342f')];
const KERB_TOP = 0.165, KERB_WIDTH = 0.16;

/** How the bricks of a pavement are laid and coloured: see PAVING in render/surfaces.ts. The number goes into the colour channel. */
export const PAVING_STYLES = ['herringbone', 'mixed', 'dusty', 'salmon', 'cream', 'yellow', 'deepred', 'grey', 'tan', 'cycle', 'crazy', 'umber', 'slabgrey', 'slabred'];

/** A flat layer from the map file, in the Three.js frame. `extra` goes in the fourth colour value. */
export function layer(t: Tile, l: Layer, color: RGB, skirt = 0, extra = 0): { mesh: Packed; pos: Float32Array; idx: Uint32Array } {
  const p = new Int16Array(bytes(l.pos).buffer), n = new Int8Array(bytes(l.nrm).buffer), raw = bytes(l.idx).buffer;
  const idx = l.wide ? new Uint32Array(raw) : Uint32Array.from(new Uint16Array(raw)), turn = l.turn ? new Int16Array(bytes(l.turn).buffer) : null;
  const part = new Part(), at = (i: number): V3 => [t.x0 + p[i * 3] / 100, t.y0 + p[i * 3 + 1] / 100, p[i * 3 + 2] / 100];
  const count = p.length / 3;
  for (let i = 0; i < count; i++) {
    const a = turn ? (((turn[i] / 100) % Math.PI) + Math.PI) % Math.PI / Math.PI : extra;
    part.vertex(at(i), [n[i * 3] / 127, n[i * 3 + 1] / 127, n[i * 3 + 2] / 127], color, a);
  }
  for (const i of idx) part.idx.push(i);
  if (skirt) skirts(part, count, idx, skirt, color);
  const mesh = part.pack();
  return { mesh, pos: mesh.pos, idx: mesh.idx };
}

/** Close the side of a raised layer: every edge that belongs to one triangle only gets a strip going down. */
function skirts(part: Part, count: number, idx: Uint32Array, depth: number, color: RGB) {
  const key = (i: number) => Math.round(part.pos[i * 3] * 100) + ',' + Math.round(part.pos[i * 3 + 2] * 100);
  const names = Array.from({ length: count }, (_, i) => key(i)), open = new Map<string, [number, number]>();
  for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = idx[i + k], b = idx[i + ((k + 1) % 3)], back = names[b] + '|' + names[a];
    if (open.has(back)) open.delete(back); else open.set(names[a] + '|' + names[b], [a, b]);
  }
  for (const [a, b] of open.values()) {
    const A = part.pos.slice(a * 3, a * 3 + 3), B = part.pos.slice(b * 3, b * 3 + 3), l = Math.hypot(B[0] - A[0], B[2] - A[2]);
    if (l < 0.02) continue;
    const pa: V3 = [A[0], -A[2], A[1]], pb: V3 = [B[0], -B[2], B[1]], n: V3 = [(pb[1] - pa[1]) / l, -(pb[0] - pa[0]) / l, 0], extra = part.col[a * 4 + 3];
    const q = [[pa[0], pa[1], pa[2] - depth], [pb[0], pb[1], pb[2] - depth], pb, pa].map((v) => part.vertex(v as unknown as V3, n, color, extra));
    part.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
}

export function kerbs(t: Tile, m: Meshes, solid: Solid) {
  for (const [ax, ay, az, bx, by, bz, nx, ny, paint] of t.kerbs) {
    const c = KERB[paint], w = KERB_WIDTH, h = KERB_TOP, e = 0.025;
    const p = (s: 0 | 1, d: number, z: number): V3 => (s ? [bx + nx * d, by + ny * d, bz + z] : [ax + nx * d, ay + ny * d, az + z]);
    m.foot = az - 1;
    // The road side may be on the left or on the right of a -> b.
    const left = (bx - ax) * ny - (by - ay) * nx > 0, quad = (a: V3, b: V3, d: V3, f: V3, n: V3) => m.face('paint', left ? [a, b, d, f] : [b, a, f, d], c, n);
    quad(p(0, 0, -0.08), p(1, 0, -0.08), p(1, 0, h - e), p(0, 0, h - e), [-nx, -ny, 0]);
    quad(p(0, 0, h - e), p(1, 0, h - e), p(1, e, h), p(0, e, h), [-nx * 0.7, -ny * 0.7, 0.7]);
    quad(p(0, e, h), p(1, e, h), p(1, w, h), p(0, w, h), [0, 0, 1]);
    solid.quad(p(0, 0, -0.08), p(1, 0, -0.08), p(1, 0.05, h), p(0, 0.05, h));
    solid.quad(p(0, 0.05, h), p(1, 0.05, h), p(1, w, h), p(0, w, h));
  }
}

/** Sagging lines as pairs of points, Three.js frame. A twisted cable is drawn twice, a finger apart, which reads as thicker. */
export function wires(t: Tile): Float32Array {
  const out: number[] = [];
  for (const [ax, ay, az, bx, by, bz, sag, thick] of t.wires) {
    const n = sag ? Math.min(12, Math.max(4, Math.round(Math.hypot(bx - ax, by - ay) / 3))) : 1;
    for (const drop of thick ? [0, 0.03] : [0]) for (let i = 0; i < n; i++) for (const k of [i / n, (i + 1) / n]) {
      out.push(ax + (bx - ax) * k, az + (bz - az) * k - 4 * k * (1 - k) * sag - drop, -(ay + (by - ay) * k));
    }
  }
  return new Float32Array(out);
}

/** Cells of the crack picture side by side, and metres a crack lies over the asphalt. */
const CRACK_CELLS = 4, CRACK_LIFT = 0.008;
/** Cracks and tar lines, laid over the ground in steps so they follow a slope. */
export function cracks(t: Tile, m: Meshes) {
  if (!t.cracks.length) return;
  const part = m.part('crack'), z = heights(t);
  for (const [x, y, , dir, w, l, cell, flip] of t.cracks) {
    const c = Math.cos(dir), s = Math.sin(dir), n = Math.max(1, Math.round(l / 2)), col = cell % CRACK_CELLS, row = Math.floor(cell / CRACK_CELLS), first = part.pos.length / 3;
    for (let i = 0; i <= n; i++) for (const e of [-1, 1]) {
      const a = (i / n - 0.5) * l, b = (-e * w) / 2, px = x + c * a - s * b, py = y + s * a + c * b;
      part.vertex([px, py, z(px, py) + CRACK_LIFT], [0, 0, 1], [1, 1, 1], 1);
      const u = flip & 1 ? (1 - e) / 2 : (1 + e) / 2, v = flip & 2 ? i / n : 1 - i / n;
      part.uv.push((col + 0.01 + u * 0.98) / CRACK_CELLS, 1 - (row + 0.01 + v * 0.98) / CRACK_CELLS);
    }
    // e = -1 lies left of the direction.
    for (let i = 0; i < n; i++) { const p = first + i * 2; part.idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
  }
}

/** Metres along the street, height, and how many strips the hump is made of. */
const BUMP = { length: 3, height: 0.08, steps: 8, tooth: 0.55, gap: 0.8 }, HUMP = rgb('#5b5c5d'), TOOTH = rgb('#dedcd3');
/** Speed bumps: a dark hump over the asphalt with rows of white triangles on both ramps. */
export function bumps(t: Tile, m: Meshes, solid: Solid) {
  if (!t.bumps.length) return;
  const ground = heights(t), { length, height, steps, tooth, gap } = BUMP;
  for (const [x, y, dx, dy, ax, ay, bx, by] of t.bumps) {
    m.foot = ground(x, y);
    const w = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / w, uy = (by - ay) / w, u0 = (ax - x) * ux + (ay - y) * uy;
    const at = (u: number, v: number, lift = 0): V3 => {
      const px = x + ux * (u0 + u) + dx * (v - length / 2), py = y + uy * (u0 + u) + dy * (v - length / 2);
      return [px, py, ground(px, py) + 0.004 + lift + height * Math.sin((Math.PI * v) / length) ** 1.4];
    };
    // Seen from above the corners must turn left.
    const left = ux * dy - uy * dx > 0, face = (q: V3[], c: RGB) => m.face('mark', left ? q : q.reverse(), c);
    const across = Math.max(2, Math.round(w / 2));
    for (let i = 0; i < across; i++) for (let k = 0; k < steps; k++) {
      const a = (w * i) / across, b = (w * (i + 1)) / across, v = (length * k) / steps, e = (length * (k + 1)) / steps, q = [at(a, v), at(b, v), at(b, e), at(a, e)];
      face(q, HUMP); solid.quad(q[0], q[1], q[2], q[3]);
    }
    for (let u = 0.35; u + tooth < w - 0.2; u += gap) for (const back of [false, true]) for (let k = 0; k < 3; k++) {
      const v = (s: number) => (back ? length - 0.12 - s * 1.15 : 0.12 + s * 1.15), half = (s: number) => (tooth / 2) * (1 - s), c = u + tooth / 2, s0 = k / 3, s1 = (k + 1) / 3;
      const q = [at(c - half(s0), v(s0), 0.009), at(c + half(s0), v(s0), 0.009), at(c + half(s1), v(s1), 0.009), at(c - half(s1), v(s1), 0.009)];
      face(back ? q.reverse() : q, TOOTH);
    }
  }
}

/** Height of the ground at a point, on the same triangles the map build used. */
function heights(t: Tile): (x: number, y: number) => number {
  const { step, n } = t.heights, cm = new Int16Array(bytes(t.heights.cm).buffer);
  return (x, y) => {
    const gx = Math.min(Math.max((x - t.x0) / step, 0), n - 1.0001), gy = Math.min(Math.max((y - t.y0) / step, 0), n - 1.0001), i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j;
    const a = cm[j * n + i], b = cm[j * n + i + 1], c = cm[(j + 1) * n + i], d = cm[(j + 1) * n + i + 1];
    return (a + (fx >= fy ? (b - a) * fx + (d - b) * fy : (d - c) * fx + (c - a) * fy)) / 100;
  };
}

/** Plates that hang on a post of their own; the map keeps the foot of the post. */
const TALL = 'sail_mast';
const SIGNS = new Set(['sign_yield', 'sign_stop']);
export function props(t: Tile, items: Items) {
  for (const n of t.names) items.put('sign_pole', n.x, n.y, n.z, 0);
  for (const [name, list] of Object.entries(t.props)) for (const [x, y, z, yaw, scale, slope] of list) {
    if (name === 'guard_rail') { items.put(name, x, y, z, yaw, scale, 1, 1, slope); continue; }
    if (name === TALL) { items.put(name, x, y, z, yaw, 1, scale, 1); continue; }
    if (name === 'sign_round') { items.put('sign_yield', x, y, z + 2.1, yaw); items.put('sign_pole', x, y, z, yaw); }
    if (name === 'crossing_pole') items.put('crossing_sign', x, y, z, yaw);
    items.put(name, x, y, SIGNS.has(name) ? z + 2.1 : z, yaw, scale);
    if (name === 'palm_trunk') items.put('palm_crown', x, y, z, yaw, scale);
    if (SIGNS.has(name)) items.put('sign_pole', x, y, z, yaw, scale);
  }
}
