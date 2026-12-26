// Garden walls, fences, hedges and gates along the edge of every plot.
import type { XY } from '../geom.ts';
import type { Fence, Gate } from '../schema.gen.ts';
import { type Items, type Meshes, type RGB, type Solid, type V3, rgb, shade } from './mesh.ts';

type Panel = 'rail' | 'slat' | 'mesh';
interface Kind { wall?: 'plaster' | 'stone'; h: number; panel?: Panel; ph?: number; hedge?: number; wood?: boolean; weight: number }

// Heights in metres of the wall, of what stands on it and of the hedge behind it.
const FRONT: Kind[] = [
  { wall: 'plaster', h: 1.1, weight: 1 }, { wall: 'stone', h: 0.95, hedge: 1.35, weight: 1 }, { h: 0, hedge: 1.6, weight: 1 },
  { wall: 'plaster', h: 0.55, panel: 'rail', ph: 0.95, weight: 1 }, { wall: 'stone', h: 0.42, panel: 'slat', ph: 1.25, wood: true, weight: 1 },
  { wall: 'plaster', h: 0.8, hedge: 1.3, weight: 1 }, { wall: 'stone', h: 0.5, panel: 'slat', ph: 1.1, weight: 1 },
  { wall: 'stone', h: 0.7, panel: 'rail', ph: 0.75, weight: 1 }, { wall: 'stone', h: 0.22, panel: 'rail', ph: 1.25, weight: 1 },
  { wall: 'plaster', h: 0.45, panel: 'slat', ph: 1.3, wood: true, weight: 1.4 },
];
const SIDE: Kind[] = [
  { wall: 'plaster', h: 1.6, weight: 0.3 }, { wall: 'plaster', h: 1.35, weight: 0.2 }, { wall: 'stone', h: 1.45, weight: 0.14 }, { h: 0, hedge: 1.8, weight: 0.12 },
  { wall: 'stone', h: 0.55, panel: 'rail', ph: 1, weight: 0.1 }, { wall: 'plaster', h: 0.45, panel: 'slat', ph: 1.25, wood: true, weight: 0.08 }, { wall: 'plaster', h: 1.8, weight: 0.06 },
];
const REAR: Kind[] = [
  { wall: 'plaster', h: 0.25, panel: 'mesh', ph: 1.5, weight: 3 }, { wall: 'plaster', h: 0.3, panel: 'rail', ph: 1.25, weight: 2 }, { wall: 'plaster', h: 1.1, weight: 1 },
];
const PLASTER = ['#f2eee6', '#e9e3d5', '#f4f1ea', '#e3d9c6', '#dcd7cd', '#efe6d2', '#e8e4dc'].map(rgb), STONE = ['#ffffff', '#f3ede2', '#e9e1d2'].map((c) => shade(rgb(c), 0.86));
const RAIL = ['#26292b', '#383c40', '#e7e7e2', '#2f4436', '#4a4f53'].map(rgb), WOOD = ['#8a5a36', '#6e4528', '#a5764c', '#5a3a26', '#b48a5c', '#8d8071'].map((c) => shade(rgb(c), 0.72));
const ALUMINIUM = ['#34383b', '#4a4e51', '#d9d9d4'].map(rgb), GALVANISED = [rgb('#9aa09f'), rgb('#3f5a48')];
const COPING = rgb('#ddd5c4'), LEAF = ['#4c5f2a', '#56662f', '#42562a'].map(rgb);
const MODEL: Record<Panel, { name: string; w: number; h: number }> = {
  rail: { name: 'ey_fen3_rail', w: 1.2, h: 1 }, slat: { name: 'ey_fen3_slat', w: 1.2, h: 1.02 }, mesh: { name: 'ey_fen3_mesh', w: 2, h: 1.04 },
};
const HALF = 0.12, PILLAR = 0.2;
const of = <T>(list: T[], k: number) => list[Math.min(list.length - 1, Math.floor(k * list.length))];

function kind(list: Kind[], pick: number): Kind {
  let k = pick * list.reduce((s, q) => s + q.weight, 0);
  for (const q of list) if ((k -= q.weight) <= 0) return q;
  return list[list.length - 1];
}
const color = (q: Kind, tint: number): RGB => (q.wall === 'stone' ? of(STONE, tint) : of(PLASTER, tint));

export function fence(f: Fence, m: Meshes, items: Items, solid: Solid) {
  const q = kind(f.kind === 'front' ? FRONT : f.kind === 'side' ? SIDE : REAR, f.pick), P = f.pts, n = P.length, c = color(q, f.tint);
  if (n < 2) return;
  // Half-width offset at every point, mitred so bends close.
  const off = P.map((p, i): XY => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], d1 = dir(a, i ? p : b), d2 = dir(i < n - 1 ? p : a, b);
    const nx = d1[1] + d2[1], ny = -d1[0] - d2[0], k = 1 / Math.max(0.5, (nx * nx + ny * ny) / 2);
    return [nx * k, ny * k];
  });
  const side = (i: number, k: number, z: number): V3 => [P[i][0] + off[i][0] * k, P[i][1] + off[i][1] * k, z];
  m.foot = Math.min(P[0][2], P[n - 1][2]);
  for (let i = 0; i < n - 1; i++) {
    const a = P[i], b = P[i + 1], za = a[2], zb = b[2], low = Math.min(za, zb) - 0.35, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const full = q.h + (q.ph ?? 0) || q.hedge || 1;
    solid.wall(a[0], a[1], b[0], b[1], HALF, low, za + full, zb + full);
    if (q.wall && q.h > 0) {
      slab(m, q.wall, side, i, HALF, low, low, za + q.h, zb + q.h, c);
      slab(m, 'paint', side, i, HALF + 0.045, za + q.h, zb + q.h, za + q.h + 0.065, zb + q.h + 0.065, COPING);
    }
    if (q.panel && q.ph) {
      const p = MODEL[q.panel], k = Math.max(1, Math.round(l / p.w)), yaw = Math.atan2(b[1] - a[1], b[0] - a[0]), w = l / k / p.w;
      const tint = q.panel === 'mesh' ? of(GALVANISED, f.tint2) : q.panel === 'rail' ? of(RAIL, f.tint2) : of(q.wood ? WOOD : ALUMINIUM, f.tint2);
      for (let j = 0; j < k; j++) {
        const t = j / k;
        items.put(p.name, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, za + (zb - za) * t + q.h + 0.065, yaw, w, (q.ph - 0.065) / p.h, 1, ((zb - za) / l) * w, tint);
      }
    }
    if (q.hedge) hedge(m, a, b, q.hedge, of(LEAF, f.tint2), q.wall ? (f.kind === 'front' ? 0.45 : 0) : 0);
  }
  if (!q.wall) return;
  for (let i = 0; i < n; i++) {
    const end = i === 0 || i === n - 1, turn = !end && Math.abs(cross(dir(P[i - 1], P[i]), dir(P[i], P[i + 1]))) > 0.3;
    if (end || turn || (q.panel && q.panel !== 'mesh') || i % 3 === 0) pillar(m, q, P[i], dir(P[Math.max(0, i - 1)], P[Math.min(n - 1, i + 1)]), c);
  }
}

function pillar(m: Meshes, q: Kind, p: number[], d: XY, c: RGB) {
  const h = q.panel === 'mesh' ? q.h + 0.06 : q.h + (q.ph ?? 0) + 0.12;
  m.box(q.wall!, p[0], p[1], p[2] - 0.35, p[2] + h, PILLAR, PILLAR, d[0], d[1], c);
  m.box('paint', p[0], p[1], p[2] + h, p[2] + h + 0.07, PILLAR + 0.04, PILLAR + 0.04, d[0], d[1], COPING, true);
}

export function gate(g: Gate, m: Meshes, items: Items) {
  const q = kind(FRONT, g.pick), d: XY = [Math.cos(g.angle), Math.sin(g.angle)], post: Kind = q.wall ? q : { wall: 'plaster', h: 1.2, weight: 1 };
  const c = color(post, g.tint), h = Math.max(0.95, Math.min(1.35, q.h + (q.ph ?? 0)));
  m.foot = g.at[2];
  for (const s of [-0.75, 0.75]) pillar(m, { ...post, h: Math.max(1.1, post.h), panel: undefined, ph: post.h < 1.1 ? 0 : post.ph }, [g.at[0] + d[0] * s, g.at[1] + d[1] * s, g.at[2]], d, c);
  // The leaf stands open into the garden.
  const open = g.angle + 1.35, model = q.panel === 'slat' ? MODEL.slat : MODEL.rail;
  items.put(model.name, g.at[0] - d[0] * 0.52, g.at[1] - d[1] * 0.52, g.at[2] + 0.06, open, 1.02 / model.w, h / model.h, 1, 0, q.panel === 'slat' ? of(q.wood ? WOOD : ALUMINIUM, g.tint2) : of(RAIL, g.tint2));
}

const dir = (a: number[], b: number[]): XY => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
const cross = (a: XY, b: XY) => a[0] * b[1] - a[1] * b[0];

/** One bay of wall or coping: two faces and a top; the ends are hidden by the next bay or a pillar. */
function slab(m: Meshes, s: 'plaster' | 'stone' | 'paint', at: (i: number, k: number, z: number) => V3, i: number, half: number, a0: number, b0: number, a1: number, b1: number, c: RGB) {
  m.face(s, [at(i, half, a0), at(i + 1, half, b0), at(i + 1, half, b1), at(i, half, a1)], c);
  m.face(s, [at(i + 1, -half, b0), at(i, -half, a0), at(i, -half, a1), at(i + 1, -half, b1)], c);
  m.face(s, [at(i, half, a1), at(i + 1, half, b1), at(i + 1, -half, b1), at(i, -half, a1)], c);
  if (s === 'paint') {
    m.face(s, [at(i + 1, half, b0), at(i, half, a0), at(i, -half, a0), at(i + 1, -half, b0)], c);
    m.face(s, [at(i, -half, a0), at(i, half, a0), at(i, half, a1), at(i, -half, a1)], c);
    m.face(s, [at(i + 1, half, b0), at(i + 1, -half, b0), at(i + 1, -half, b1), at(i + 1, half, b1)], c);
  }
}

const PROFILE: XY[] = [[0.3, 0], [0.42, 0.3], [0.44, 0.62], [0.36, 0.88], [0.16, 1], [-0.16, 1], [-0.36, 0.88], [-0.44, 0.62], [-0.42, 0.3], [-0.3, 0]];
/** A clipped hedge: a rounded body, uneven the way leaves are. */
function hedge(m: Meshes, a: number[], b: number[], h: number, c: RGB, behind: number) {
  const part = m.part('hedge'), d = dir(a, b), l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 0.45)), rows = PROFILE.length, first = part.pos.length / 3;
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = a[0] + (b[0] - a[0]) * t - d[1] * behind, y = a[1] + (b[1] - a[1]) * t + d[0] * behind, z = a[2] + (b[2] - a[2]) * t;
    PROFILE.forEach(([u, v], k) => {
      const w = Math.sin(x * 5.1 + k * 2.3) * Math.cos(y * 4.7 - k) * 0.07 + 1, nz = v * 2 - 0.9, l2 = Math.hypot(u * 2, nz) || 1;
      part.vertex([x + d[1] * u * w, y - d[0] * u * w, z - 0.05 + v * h * (0.96 + (w - 1) * 0.7)], [(d[1] * u * 2) / l2, (-d[0] * u * 2) / l2, nz / l2], shade(c, 0.55 + v * 0.55), v);
      if (i < n && k < rows - 1) { const p = first + i * rows + k; part.idx.push(p, p + rows, p + 1, p + 1, p + rows, p + rows + 1); }
    });
  }
}
