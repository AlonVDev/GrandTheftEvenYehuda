// Garden walls, fences, hedges and gates along the edge of every plot.
import type { XY } from '../geom.ts';
import type { Fence, Gate } from '../schema.gen.ts';
import { type Items, type Meshes, type RGB, type Solid, type V3, rgb, shade } from './mesh.ts';

type Panel = NonNullable<Fence['panel']>;
/** What a wall is made of: a low wall, what stands on it and the hedge behind it, with their heights in metres. */
type Kind = Pick<Fence, 'wall' | 'h' | 'panel' | 'ph' | 'hedge' | 'color' | 'tint'>;

const COPING = rgb('#ddd5c4'), LEAF = rgb('#4c5f2a');
const MODEL: Record<Panel, { name: string; w: number; h: number }> = {
  rail: { name: 'ey_fen3_rail', w: 1.2, h: 1 }, slat: { name: 'ey_fen3_slat', w: 1.2, h: 1.02 }, mesh: { name: 'ey_fen3_mesh', w: 2, h: 1.04 },
  reed: { name: 'ey_fen3_reed', w: 1.2, h: 1 }, picket: { name: 'ey_fen3_picket', w: 1.2, h: 1.02 },
};
/** How far a hedge stands behind its wall: half the wall and the furthest leaf (LEAF_OUT in src/render/hedge.ts). */
export const BEHIND = 0.66;
export const HALF = 0.12;
const PILLAR = 0.2;
/** Real wood and stone are darker than White City's tints, which it multiplied with a picture. */
const color = (q: Kind): RGB => (q.wall === 'stone' ? shade(rgb(q.color), 0.86) : q.wall === 'rubble' ? fieldStone(rgb(q.color)) : rgb(q.color));
/** Field stones share the material of hewn ones: a colour without any blue tells the shader to lay stones of any shape (surfaces.ts). */
const fieldStone = (c: RGB): RGB => [c[0], c[1], 0];
const surface = (q: Kind) => (q.wall === 'rubble' ? 'stone' : q.wall!);
/** Colour of what climbs over a wall, beside the green of hedges (src/render/hedge.ts). */
const CLIMBER: Record<NonNullable<Fence['climber']>, RGB[]> = { leaf: [[0.9, 0.95, 0.9]], pink: [[3.4, 0.5, 3.6], [0.85, 0.9, 0.8]], purple: [[2, 0.5, 5], [0.8, 0.9, 0.8]] };
const panelColor = (q: Kind): RGB => shade(rgb(q.tint), q.panel === 'slat' ? 0.8 : 1);

export function fence(f: Fence, m: Meshes, items: Items, solid: Solid, shade: Solid, bays: number[] = []) {
  const q: Kind = f, P = f.pts, n = P.length, c = color(q);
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
    bays.push(a[0], za, -a[1], b[0], zb, -b[1], q.wall ? q.h : 0, full, q.hedge ?? 0);
    if (q.wall && q.h > 0) {
      shade.quad([a[0], a[1], low], [b[0], b[1], low], [b[0], b[1], zb + q.h], [a[0], a[1], za + q.h]);
      slab(m, surface(q), side, i, HALF, low, low, za + q.h, zb + q.h, c);
      slab(m, 'paint', side, i, HALF + 0.045, za + q.h, zb + q.h, za + q.h + 0.065, zb + q.h + 0.065, COPING);
    }
    if (q.panel && q.ph) {
      const p = MODEL[q.panel], k = Math.max(1, Math.round(l / p.w)), yaw = Math.atan2(b[1] - a[1], b[0] - a[0]), w = l / k / p.w;
      const tint = panelColor(q);
      for (let j = 0; j < k; j++) {
        const t = j / k;
        items.put(p.name, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, za + (zb - za) * t + q.h + 0.065, yaw, w, (q.ph - 0.065) / p.h, 1, ((zb - za) / l) * w, tint);
      }
    }
    if (f.climber) climbers(items, a, b, full, f.climber);
    if (q.hedge) hedge(m, items, a, b, q.hedge, LEAF, q.wall ? BEHIND : 0, i === 0, i === n - 2);
  }
  if (!q.wall) return;
  for (let i = 0; i < n; i++) {
    const end = i === 0 || i === n - 1, turn = !end && Math.abs(cross(dir(P[i - 1], P[i]), dir(P[i], P[i + 1]))) > 0.3;
    // Walls run long without pillars; railings and pickets have one every third bay.
    if (end || turn || ((q.panel === 'rail' || q.panel === 'picket') && i % 3 === 0)) {
      const p = P[i], d = dir(P[Math.max(0, i - 1)], P[Math.min(n - 1, i + 1)]);
      const h = pillar(m, q, p, d, c);
      for (const [x, y] of [d, [-d[1], d[0]]]) shade.quad([p[0] - x * PILLAR, p[1] - y * PILLAR, p[2]], [p[0] + x * PILLAR, p[1] + y * PILLAR, p[2]], [p[0] + x * PILLAR, p[1] + y * PILLAR, h], [p[0] - x * PILLAR, p[1] - y * PILLAR, h]);
    }
  }
}

/** Returns the height of its top. */
function pillar(m: Meshes, q: Kind, p: number[], d: XY, c: RGB): number {
  const h = q.panel === 'mesh' ? q.h + 0.06 : q.h + (q.ph ?? 0) + 0.12;
  m.box(surface(q), p[0], p[1], p[2] - 0.35, p[2] + h, PILLAR, PILLAR, d[0], d[1], c);
  m.box('paint', p[0], p[1], p[2] + h, p[2] + h + 0.07, PILLAR + 0.04, PILLAR + 0.04, d[0], d[1], COPING);
  return p[2] + h + 0.07;
}

/** How a gate stands: the pillars' kind of wall, how high the leaf is and which way it stands open. */
function gateShape(g: Gate) {
  const q: Kind = g, post: Kind = q.wall ? q : { ...q, wall: 'stone', h: 1.2 };
  return { q, post: { ...post, h: Math.max(1.1, post.h), panel: undefined, ph: post.h < 1.1 ? 0 : post.ph } as Kind, c: color(post), h: Math.max(0.95, Math.min(1.35, q.h + (q.ph ?? 0))), d: [Math.cos(g.angle), Math.sin(g.angle)] as XY, open: g.angle + 1.35 };
}
const GATE = { side: 0.75, hinge: 0.52, leaf: 1.02, thick: 0.04 };

/** Solid parts of a gate (map frame): middle, foot, half length, half width, height, direction, and for the leaf where its model stands. */
export function gateParts(g: Gate): { x: number; y: number; z: number; half: number; wide: number; h: number; c: number; s: number; at?: XY }[] {
  const { post, h, d, open } = gateShape(g), high = post.h + (post.ph ?? 0) + 0.19, c = Math.cos(open), s = Math.sin(open), at: XY = [g.at[0] - d[0] * GATE.hinge, g.at[1] - d[1] * GATE.hinge], k = GATE.leaf / 2;
  return [...[-GATE.side, GATE.side].map((u) => ({ x: g.at[0] + d[0] * u, y: g.at[1] + d[1] * u, z: g.at[2] - 0.35, half: PILLAR + 0.04, wide: PILLAR + 0.04, h: high + 0.35, c: d[0], s: d[1] })),
    { x: at[0] + c * k, y: at[1] + s * k, z: g.at[2] + 0.06, half: k, wide: GATE.thick, h, c, s, at }];
}

export function gate(g: Gate, m: Meshes, items: Items) {
  const { q, post, c, h, d, open } = gateShape(g);
  m.foot = g.at[2];
  for (const s of [-GATE.side, GATE.side]) pillar(m, post, [g.at[0] + d[0] * s, g.at[1] + d[1] * s, g.at[2]], d, c);
  // The leaf stands open into the garden.
  const model = q.panel === 'slat' ? MODEL.slat : MODEL.rail;
  items.put(model.name, g.at[0] - d[0] * GATE.hinge, g.at[1] - d[1] * GATE.hinge, g.at[2] + 0.06, open, GATE.leaf / model.w, h / model.h, 1, 0, panelColor(q));
}

const dir = (a: number[], b: number[]): XY => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
const cross = (a: XY, b: XY) => a[0] * b[1] - a[1] * b[0];

/** One bay of wall or coping: two faces and a top; the ends are hidden by the next bay or a pillar. */
function slab(m: Meshes, s: 'plaster' | 'stone' | 'paint', at: (i: number, k: number, z: number) => V3, i: number, half: number, a0: number, b0: number, a1: number, b1: number, c: RGB) {
  m.face(s, [at(i, half, a0), at(i + 1, half, b0), at(i + 1, half, b1), at(i, half, a1)], c);
  m.face(s, [at(i + 1, -half, b0), at(i, -half, a0), at(i, -half, a1), at(i + 1, -half, b1)], c);
  m.face(s, [at(i, half, a1), at(i + 1, half, b1), at(i + 1, -half, b1), at(i, -half, a1)], c);
}

/** Creepers in clumps over the top of a bay, more on some than on others; flowers and leaves mixed. */
function climbers(items: Items, a: number[], b: number[], top: number, kind: NonNullable<Fence['climber']>) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 0.55), yaw = Math.atan2(b[1] - a[1], b[0] - a[0]);
  for (let i = 0; i < n; i++) {
    const r = Math.abs(Math.sin((a[0] + i) * 91.7 + a[1] * 47.3) * 4375.85) % 1, q = (r * 57.3) % 1, turned = q > 0.5;
    const t = (i + 0.1 + r * 0.5 + (turned ? 0.8 : 0)) / (n + 1), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
    const thick = Math.sin(x * 0.55 + y * 0.35) + Math.sin(x * 0.21 - y * 0.47);
    if (thick < -0.35) continue;
    const high = Math.min(top * 0.85, 0.3 + 0.4 * (thick + 0.35) * (0.4 + q) + r * 0.4), tones = CLIMBER[kind], rise = (b[2] - a[2]) / l;
    // every other clump is turned round and hangs at its own height, so no rows of leaves show
    items.put('hedge_leaves', x, y, a[2] + (b[2] - a[2]) * t + top + 0.1 + q * 0.12 - high, yaw + (turned ? Math.PI : 0), 0.85 + r * 0.3, high, 0.62 + q * 0.2, turned ? -rise : rise, tones[q < 0.72 || tones.length < 2 ? 0 : 1]);
  }
}

/** Metres of hedge per repeated piece of leaves. */
export const HEDGE_BAY = 0.9;
/** Metres between the cuts of the body, which the leaves hide from near by. */
const CUT = 1.6;
const PROFILE: XY[] = [[0.3, 0], [0.42, 0.3], [0.44, 0.62], [0.36, 0.88], [0.16, 1], [-0.16, 1], [-0.36, 0.88], [-0.44, 0.62], [-0.42, 0.3], [-0.3, 0]];
/** A clipped hedge: a rounded body, uneven the way leaves are, closed at the ends of a run, and the places of the leaves on it. */
function hedge(m: Meshes, items: Items, a: number[], b: number[], h: number, c: RGB, behind: number, starts: boolean, stops: boolean) {
  const part = m.part('hedge'), d = dir(a, b), l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / CUT)), rows = PROFILE.length, first = part.pos.length / 3;
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = a[0] + (b[0] - a[0]) * t - d[1] * behind, y = a[1] + (b[1] - a[1]) * t + d[0] * behind, z = a[2] + (b[2] - a[2]) * t;
    PROFILE.forEach(([u, v], k) => {
      const w = Math.sin(x * 5.1 + k * 2.3) * Math.cos(y * 4.7 - k) * 0.07 + 1, nz = v * 2 - 0.9, l2 = Math.hypot(u * 2, nz) || 1;
      part.vertex([x + d[1] * u * w, y - d[0] * u * w, z - 0.05 + v * h * (0.96 + (w - 1) * 0.7)], [(d[1] * u * 2) / l2, (-d[0] * u * 2) / l2, nz / l2], shade(c, 0.55 + v * 0.55), v);
      if (i < n && k < rows - 1) { const p = first + i * rows + k; part.idx.push(p, p + rows, p + 1, p + 1, p + rows, p + rows + 1); }
    });
  }
  for (let k = 1; k < rows - 1; k++) {
    if (starts) part.idx.push(first, first + k, first + k + 1);
    if (stops) { const p = first + n * rows; part.idx.push(p, p + k + 1, p + k); }
  }
  const bays = Math.max(1, Math.round(l / HEDGE_BAY)), yaw = Math.atan2(d[1], d[0]);
  for (let i = 0; i < bays; i++) {
    const t = i / bays;
    items.put('hedge_leaves', a[0] + (b[0] - a[0]) * t - d[1] * behind, a[1] + (b[1] - a[1]) * t + d[0] * behind, a[2] + (b[2] - a[2]) * t, yaw, l / bays / HEDGE_BAY, h, 1, (b[2] - a[2]) / bays / HEDGE_BAY);
  }
}
