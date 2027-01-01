// Roofs: flat with a parapet, hipped, rising from every edge, or made of tiled wings with flat pits.
import { ShapeUtils, Vector2 } from 'three';
import { type XY, pointInRing } from '../geom.ts';
import type { Building } from '../schema.gen.ts';
import { type Meshes, type RGB, type V3, rgb } from './mesh.ts';

const RIDGE = { half: 0.12, high: 0.09, pieces: 3 };
/** The metal roof of a hut: how far it reaches over the wall, and its thickness. */
const SHEET = { over: 0.3, thick: 0.14 };
const EAVES = 0.45, MAX_RISE = 4.6;
const TRIM = rgb('#efece5'), SOFFIT = rgb('#d9d4ca');
export const PARAPET = 0.65;

export interface Wing { x: number; y: number; w: number; d: number; c: number; s: number; ends: number; pitch: number }

export const wing = (r: number[]): Wing => ({ x: r[0], y: r[1], w: r[2], d: r[3], c: Math.cos(r[4]), s: Math.sin(r[4]), ends: r[5] ?? 0, pitch: r[6] || 0.56 });
const inWing = (r: Wing, x: number, y: number, m: number) => {
  const dx = x - r.x, dy = y - r.y;
  return Math.abs(dx * r.c + dy * r.s) < r.w / 2 + m && Math.abs(-dx * r.s + dy * r.c) < r.d / 2 + m;
};
const alongW = (r: Wing) => r.w >= r.d || r.ends > 3;

/** Height of a wing's tiles over the eaves at a point, 0 outside. */
export function wingHeight(r: Wing, x: number, y: number): number {
  const dx = x - r.x, dy = y - r.y, u = Math.abs(dx * r.c + dy * r.s), v = Math.abs(-dx * r.s + dy * r.c), lu = alongW(r);
  const l = (lu ? r.w : r.d) / 2 - (lu ? u : v), w = (lu ? r.d : r.w) / 2 - (lu ? v : u);
  const q = (r.ends & 3) === 3 ? w : Math.min(l, w);
  return Math.max(0, Math.min(MAX_RISE, (q + EAVES) * r.pitch));
}

/** A horizontal cap over any ring. */
export function cap(m: Meshes, s: 'paint' | 'roof' | 'glass', ring: readonly number[][], z: number, color: RGB) {
  const pts = ring.map((p) => new Vector2(p[0], p[1]));
  const ccw = ShapeUtils.area(pts) > 0, part = m.part(s), first = part.pos.length / 3;
  for (const p of ring) part.vertex([p[0], p[1], z], [0, 0, 1], color, 1);
  for (const [a, b, c] of ShapeUtils.triangulateShape(pts, [])) part.idx.push(first + a, first + (ccw ? b : c), first + (ccw ? c : b));
}

/** The wall top that stands above a flat roof, with its painted cap, along part of an edge. */
export function parapet(m: Meshes, a: XY, c: XY, t0: number, t1: number, z: number, wall: RGB, surface: 'plaster' | 'stone') {
  const l = Math.hypot(c[0] - a[0], c[1] - a[1]), ux = (c[0] - a[0]) / l, uy = (c[1] - a[1]) / l, mid = (t0 + t1) / 2;
  const x = a[0] + ux * mid - uy * 0.09, y = a[1] + uy * mid + ux * 0.09, half = (t1 - t0) / 2 + 0.04;
  const at = (t: number, v: number, h: number): V3 => [x + ux * t - uy * v, y + uy * t + ux * v, z + h], lo = PARAPET, hi = PARAPET + 0.06, out: V3 = [uy, -ux, 0], back: V3 = [-uy, ux, 0];
  m.face(surface, [at(-half, -0.09, 0), at(half, -0.09, 0), at(half, -0.09, lo), at(-half, -0.09, lo)], wall, out);
  m.face(surface, [at(half, 0.09, 0), at(-half, 0.09, 0), at(-half, 0.09, lo), at(half, 0.09, lo)], wall, back);
  // The cap: its ends are inside the next one.
  m.face('paint', [at(half, -0.14, lo), at(-half, -0.14, lo), at(-half, 0.14, lo), at(half, 0.14, lo)], TRIM, [0, 0, -1]);
  m.face('paint', [at(-half, -0.14, lo), at(half, -0.14, lo), at(half, -0.14, hi), at(-half, -0.14, hi)], TRIM, out);
  m.face('paint', [at(half, 0.14, lo), at(-half, 0.14, lo), at(-half, 0.14, hi), at(half, 0.14, hi)], TRIM, back);
  m.face('paint', [at(-half, -0.14, hi), at(half, -0.14, hi), at(half, 0.14, hi), at(-half, 0.14, hi)], TRIM, [0, 0, 1]);
}

function cutPits(face: V3[], pits: Wing[]): V3[][] {
  let list = [face];
  for (const f of pits) {
    const out: V3[][] = [];
    for (let q of list) {
      for (const [ux, uy, half] of [[f.c, f.s, f.w / 2], [-f.c, -f.s, f.w / 2], [-f.s, f.c, f.d / 2], [f.s, -f.c, f.d / 2]]) {
        const d = q.map((p) => (p[0] - f.x) * ux + (p[1] - f.y) * uy - half);
        const outside: V3[] = [], inside: V3[] = [];
        for (let i = 0; i < q.length; i++) {
          const j = (i + 1) % q.length;
          (d[i] > 0 ? outside : inside).push(q[i]);
          if (d[i] > 0 !== d[j] > 0) {
            const t = d[i] / (d[i] - d[j]);
            const p: V3 = [q[i][0] + (q[j][0] - q[i][0]) * t, q[i][1] + (q[j][1] - q[i][1]) * t, q[i][2] + (q[j][2] - q[i][2]) * t];
            outside.push(p); inside.push(p);
          }
        }
        if (outside.length > 2) out.push(outside);
        q = inside;
        if (q.length < 3) break;
      }
    }
    list = out;
  }
  return list;
}

/** Turn a face so its front looks up or outward along n. */
function facing(q: V3[], n: V3): V3[] {
  const [a, b, c] = q;
  const cx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), cy = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), cz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  return cx * n[0] + cy * n[1] + cz * n[2] < 0 ? [...q].reverse() : q;
}

const along = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** A row of ridge tiles: two narrow slopes that meet over the edge, left out over a pit. */
const inPit = (p: V3, pits: Wing[]) => pits.some((f) => inWing(f, p[0], p[1], 0.1));
function ridge(m: Meshes, a: V3, b: V3, color: RGB, pits: Wing[]) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (l < 0.1 || inPit(along(a, b, 0.5), pits)) return;
  const nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l;
  for (const k of [1, -1]) {
    const n: V3 = [nx * k * 0.6, ny * k * 0.6, 0.8], low = (p: V3): V3 => [p[0] + nx * k * RIDGE.half, p[1] + ny * k * RIDGE.half, p[2]], high = (p: V3): V3 => [p[0], p[1], p[2] + RIDGE.high];
    m.face('paint', facing([low(a), low(b), high(b), high(a)], n), color, n);
  }
}

function wingRoof(m: Meshes, r: Wing, z: number, tiles: RGB, wall: RGB, pits: Wing[], plain = false, open = false) {
  const lu = alongW(r), W = (lu ? r.w : r.d) / 2 + EAVES, D = (lu ? r.d : r.w) / 2 + EAVES;
  const rise = Math.min(MAX_RISE, D * r.pitch), k = rise / r.pitch, c = lu ? r.c : r.s, s = lu ? r.s : -r.c;
  const at = (u: number, h: number, v: number): V3 => [r.x + u * c - v * s, r.y + u * s + v * c, z + h];
  const g0 = r.ends & 1, g1 = r.ends & 2, flat = D - k > 0.05, r0 = g0 ? -W : -W + k, r1 = g1 ? W : W - k, mid = D - k;
  const nz = Math.cos(Math.atan(r.pitch)), nh = Math.sin(Math.atan(r.pitch));
  const face = (q: V3[], u: number, v: number, up: number) => {
    const n: V3 = [u * c - v * s, u * s + v * c, up];
    for (const p of cutPits(q, pits)) if (p.length > 2) m.face('roof', facing(p, n), tiles, n);
  };
  face([at(-W, 0, -D), at(W, 0, -D), at(r1, rise, -mid), at(r0, rise, -mid)], 0, -nh, nz);
  face([at(W, 0, D), at(-W, 0, D), at(r0, rise, mid), at(r1, rise, mid)], 0, nh, nz);
  if (!g0) face(flat ? [at(-W, 0, D), at(-W, 0, -D), at(r0, rise, -mid), at(r0, rise, mid)] : [at(-W, 0, D), at(-W, 0, -D), at(r0, rise, 0)], -nh, 0, nz);
  if (!g1) face(flat ? [at(W, 0, -D), at(W, 0, D), at(r1, rise, mid), at(r1, rise, -mid)] : [at(W, 0, -D), at(W, 0, D), at(r1, rise, 0)], nh, 0, nz);
  if (flat) face([at(r0, rise, -mid), at(r1, rise, -mid), at(r1, rise, mid), at(r0, rise, mid)], 0, 0, 1);
  // The wall under a gable end.
  for (const e of [-1, 1]) {
    if (e < 0 ? !g0 : !g1) continue;
    const u = e * (W - EAVES), h = rise - EAVES * r.pitch, n: V3 = [e * c, e * s, 0];
    m.face('plaster', facing([at(u, 0, -D + EAVES), at(u, 0, D - EAVES), at(u, h, mid), at(u, h, -mid)], n), wall, n);
  }
  if (plain) return;
  // Darker tiles over the ridge and the hips.
  const dark: RGB = [tiles[0] * 0.62, tiles[1] * 0.58, tiles[2] * 0.55], hips: [V3, V3][] = flat ? [] : [[at(r0, rise, 0), at(r1, rise, 0)]];
  for (const v of [-1, 1]) { if (!g0) hips.push([at(-W, 0, v * D), at(r0, rise, v * mid)]); if (!g1) hips.push([at(W, 0, v * D), at(r1, rise, v * mid)]); }
  for (const [a, b] of hips) {
    const cut = [1, 3, 5].some((k) => inPit(along(a, b, k / 6), pits)), n = cut ? RIDGE.pieces : 1;
    for (let i = 0; i < n; i++) ridge(m, along(a, b, i / n), along(a, b, (i + 1) / n), dark, pits);
  }
  // Boxed eaves: the underside and the white board at its edge.
  const w = W - EAVES, d = D - EAVES, under = open ? [[-W, W, -D, -d], [-W, W, d, D], [-W, -w, -d, d], [w, W, -d, d]] : [[-W, W, -D, D]];
  for (const [u0, u1, v0, v1] of under) m.face('paint', facing([at(u0, -0.02, v0), at(u1, -0.02, v0), at(u1, -0.02, v1), at(u0, -0.02, v1)], [0, 0, -1]), SOFFIT, [0, 0, -1]);
  // The boards meet at the corners, so their ends are never seen.
  for (const k of [-1, 1]) for (const [u, v, a, b] of [[0, k, W, 0], [k, 0, 0, D]]) {
    const edge = (side: number, out: number, h: number) => at(u * (W - out) + a * side, h, v * (D - out) + b * side), n: V3 = [u * c - v * s, u * s + v * c, 0];
    for (const [out, way] of [[0, 1], [0.04, -1]]) { const f: V3 = [n[0] * way, n[1] * way, 0]; m.face('paint', facing([edge(-1, out, -0.14), edge(1, out, -0.14), edge(1, out, 0.03), edge(-1, out, 0.03)], f), TRIM, f); }
    m.face('paint', facing([edge(-1, 0, 0.03), edge(1, 0, 0.03), edge(1, 0.04, 0.03), edge(-1, 0.04, 0.03)], [0, 0, 1]), TRIM, [0, 0, 1]);
  }
}

/** Walls and floor of a flat opening in the tiles. Returns the floor height. */
function pit(m: Meshes, f: Wing, wings: Wing[], z: number, floor: RGB, wall: RGB): number {
  const at = (u: number, v: number): XY => [f.x + u * f.c - v * f.s, f.y + u * f.s + v * f.c];
  const c = [at(-f.w / 2, -f.d / 2), at(f.w / 2, -f.d / 2), at(f.w / 2, f.d / 2), at(-f.w / 2, f.d / 2)];
  const top = (x: number, y: number) => wings.reduce((h, r) => Math.max(h, wingHeight(r, x, y)), 0);
  const hs = c.map((p) => top(p[0], p[1])), lo = Math.min(...hs), hi = Math.max(...hs, top(f.x, f.y));
  const fl = z + Math.max(0.04, Math.min(lo, hi - 1.1) - 0.25);
  cap(m, 'paint', c, fl, floor);
  for (let i = 0; i < 4; i++) {
    const a = c[i], b = c[(i + 1) % 4], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1));
    for (let k = 0; k < n; k++) {
      const p: XY = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], q: XY = [a[0] + ((b[0] - a[0]) * (k + 1)) / n, a[1] + ((b[1] - a[1]) * (k + 1)) / n];
      const hp = z + top(p[0], p[1]) + 0.1, hq = z + top(q[0], q[1]) + 0.1;
      m.face('plaster', [[q[0], q[1], fl], [p[0], p[1], fl], [p[0], p[1], hp], [q[0], q[1], hq]], wall);
    }
  }
  return fl;
}

const inset = (ring: XY[], by: number): XY[] => ring.map((p, i) => {
  const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length];
  const l1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, l2 = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1;
  const n1: XY = [-(p[1] - a[1]) / l1, (p[0] - a[0]) / l1], n2: XY = [-(b[1] - p[1]) / l2, (b[0] - p[0]) / l2];
  const k = by / Math.max(0.35, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
  return [p[0] + (n1[0] + n2[0]) * k, p[1] + (n1[1] + n2[1]) * k];
});

/** Builds the roof of a house whose ring runs counter-clockwise; `plain` leaves out parapets and boards for the distant copy. Returns spots for a water heater: x, y, z. */
export function roof(m: Meshes, b: Pick<Building, 'roof' | 'roofColor' | 'rect' | 'wings' | 'pits' | 'annex' | 'joined'>, ring: XY[], z: number, wall: RGB, surface: 'plaster' | 'stone', plain = false): V3[] {
  const color = rgb(b.roofColor), n = ring.length, spots: V3[] = [];
  const cx = ring.reduce((s, p) => s + p[0], 0) / n, cy = ring.reduce((s, p) => s + p[1], 0) / n;
  if (b.roof === 5 && b.wings) {
    const wings = b.wings.map(wing), pits = (b.pits ?? []).map(wing);
    // A wing in whose room one looks up to the roof has no ceiling here.
    const open = !!(b.annex && b.joined);
    if (!open) cap(m, 'paint', ring, z + 0.02, rgb('#b9b4a8'));
    for (const r of wings) wingRoof(m, r, z, color, wall, pits, plain, open);
    for (const f of pits) spots.push([f.x, f.y, pit(m, f, wings, z, rgb('#bdb7ab'), wall)]);
    for (let i = 0; i < n && !plain; i++) {
      const a = ring[i], c = ring[(i + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]), N = Math.max(1, Math.round(l / 1.2));
      if (l < 0.6) continue;
      let from = -1;
      for (let k = 0; k <= N; k++) {
        const t = (k + 0.5) / N, x = a[0] + (c[0] - a[0]) * t - ((c[1] - a[1]) / l) * 0.1, y = a[1] + (c[1] - a[1]) * t + ((c[0] - a[0]) / l) * 0.1;
        const open = k < N && !wings.some((r) => inWing(r, x, y, 0.4));
        if (open && from < 0) from = k;
        else if (!open && from >= 0) { parapet(m, a, c, (from / N) * l, (k / N) * l, z, wall, surface); from = -1; }
      }
    }
    return spots;
  }
  if (b.roof === 1 && b.rect) { wingRoof(m, wing([...b.rect.slice(0, 5), 0, 0.62]), z, color, wall, [], plain); return spots; }
  if (b.roof === 4) {
    const outer = inset(ring, -EAVES);
    let d = 2.4, inner = inset(ring, d);
    for (let t = 0; t < 5 && inner.some((q) => !pointInRing(q[0], q[1], ring)); t++) { d *= 0.7; inner = inset(ring, d); }
    const h = z + (d + EAVES) * 0.55;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; m.face('roof', [[...outer[i], z], [...outer[j], z], [...inner[j], h], [...inner[i], h]], color); }
    if (!plain) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, p = outer[i], q = outer[j];
      m.face('paint', [[...ring[i], z - 0.02], [...ring[j], z - 0.02], [...q, z - 0.02], [...p, z - 0.02]], SOFFIT, [0, 0, -1]);
      for (const f of [[p, q], [q, p]]) m.face('paint', [[...f[0], z - 0.14], [...f[1], z - 0.14], [...f[1], z + 0.03], [...f[0], z + 0.03]], TRIM);
    }
    cap(m, 'roof', inner, h, color);
    return spots;
  }
  if (b.roof === 6) {
    // A thin sheet that reaches over the walls, with no parapet.
    const outer = inset(ring, -SHEET.over), up = z + SHEET.thick;
    cap(m, 'paint', outer, up, color);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, p = outer[i], q = outer[j];
      m.face('paint', [[...p, z], [...q, z], [...q, up], [...p, up]], color);
      if (!plain) m.face('paint', [[...ring[i], z], [...ring[j], z], [...q, z], [...p, z]], SOFFIT, [0, 0, -1]);
    }
    return spots;
  }
  cap(m, 'paint', ring, z + 0.02, color);
  if (plain) return spots;
  for (let i = 0; i < n; i++) {
    const a = ring[i], c = ring[(i + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (l > 0.05) parapet(m, a, c, 0, l, z, wall, surface);
  }
  for (const k of [0.45, 0.25]) for (let i = 0; i < n && spots.length < 4; i += Math.max(1, Math.floor(n / 4))) {
    const p: V3 = [cx + (ring[i][0] - cx) * k, cy + (ring[i][1] - cy) * k, z + 0.03];
    if (pointInRing(p[0], p[1], ring) && spots.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 3)) spots.push(p);
  }
  return spots;
}
