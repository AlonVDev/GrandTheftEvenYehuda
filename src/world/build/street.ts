// The ground and paving that the map build already cut to shape, the kerb stones and the overhead wires.
import type { Layer, Tile } from '../schema.gen.ts';
import { type Items, type Meshes, type Packed, Part, type RGB, type Solid, type V3, rgb } from './mesh.ts';

export const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const KERB = [rgb('#b3aea2'), rgb('#a63f30'), rgb('#e6e2d8'), rgb('#d9a520')];
const KERB_TOP = 0.165, KERB_WIDTH = 0.16;

/** How the bricks of a pavement are laid and coloured: see PAVING in render/surfaces.ts. The number goes into the colour channel. */
export const PAVING_STYLES = ['herringbone', 'mixed', 'dusty', 'salmon', 'cream', 'yellow', 'deepred'];

/** A flat layer from the map file, in the Three.js frame. `extra` goes in the fourth colour value. */
export function layer(t: Tile, l: Layer, color: RGB, skirt = 0): { mesh: Packed; pos: Float32Array; idx: Uint32Array } {
  const p = new Int16Array(bytes(l.pos).buffer), n = new Int8Array(bytes(l.nrm).buffer), raw = bytes(l.idx).buffer;
  const idx = l.wide ? new Uint32Array(raw) : Uint32Array.from(new Uint16Array(raw)), turn = l.turn ? new Int16Array(bytes(l.turn).buffer) : null;
  const part = new Part(), at = (i: number): V3 => [t.x0 + p[i * 3] / 100, t.y0 + p[i * 3 + 1] / 100, p[i * 3 + 2] / 100];
  const count = p.length / 3;
  for (let i = 0; i < count; i++) {
    const a = turn ? (((turn[i] / 100) % Math.PI) + Math.PI) % Math.PI / Math.PI : 0;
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

/** Sagging lines between poles as pairs of points, Three.js frame. */
export function wires(t: Tile): Float32Array {
  const out: number[] = [];
  for (const [ax, ay, az, bx, by, bz] of t.wires) {
    const l = Math.hypot(bx - ax, by - ay) || 1, sx = -(by - ay) / l, sy = (bx - ax) / l, n = 10;
    for (const side of [-0.8, 0, 0.8]) for (let i = 0; i < n; i++) for (const k of [i / n, (i + 1) / n]) {
      const sag = 4 * k * (1 - k) * (l * 0.022);
      out.push(ax + (bx - ax) * k + sx * side, az + (bz - az) * k + 8.75 - sag, -(ay + (by - ay) * k + sy * side));
    }
  }
  return new Float32Array(out);
}

export function props(t: Tile, items: Items) {
  for (const [name, list] of Object.entries(t.props)) for (const [x, y, z, yaw, scale] of list) {
    // The map keeps the foot of a sign; its plate hangs on the pole.
    items.put(name, x, y, name === 'sign_yield' ? z + 2.1 : z, yaw, scale);
    if (name === 'palm_trunk') items.put('palm_crown', x, y, z, yaw, scale);
    if (name === 'sign_yield') items.put('sign_pole', x, y, z, yaw, scale);
  }
}
