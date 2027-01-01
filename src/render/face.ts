// The faces of the cars that are made from others: headlamps, grille, bumper, tail lamps, plate and rims, by the names in src/game/carbook.ts. Shapes are our
// own drawings of what each kind of car has; no maker's badge. u: 0 the middle, 1 the side of the car; v: 0 the lower edge of the bumper, 1 the upper edge of the face.
import * as THREE from 'three';
import { CHANNEL } from './carlook.ts';
import { Field, type Skin } from './facefield.ts';
import { BITS } from './carbits.ts';
import type { CarShape } from './carmodel.ts';
import { plate } from './cardepth.ts';
import { merge, packed } from './carshapes.ts';

type P = [number, number];
type Rgb = [number, number, number];
export interface Style { lamp: string; grille: string; tail: string; wheel: string }
export interface Sheet { g: THREE.BufferGeometry; part: Uint8Array; to: 'paint' | 'solid' | 'lamps' }
const BLACK: Rgb = [0.008, 0.008, 0.009], GLOSS: Rgb = [0.014, 0.015, 0.017], CHROME: Rgb = [0.72, 0.73, 0.74], STEEL: Rgb = [0.3, 0.31, 0.32], RED: Rgb = [0.36, 0.006, 0.01], CLEAR: Rgb = [0.78, 0.8, 0.82], LED: Rgb = [0.95, 0.96, 1], AMBER: Rgb = [0.7, 0.24, 0.02], YELLOW: Rgb = [0.86, 0.6, 0.03];

/** Headlamps: the outline, the line of light in it, and where the round bowls sit with their radius in centimetres. */
const LAMPS: Record<string, { out: P[]; day: P[]; bowls: [number, number, number][]; low?: P[] }> = {
  slim: { out: [[0.5, 0.8], [0.95, 0.9], [0.99, 1], [0.8, 0.99], [0.5, 0.88]], day: [[0.52, 0.81], [0.74, 0.84], [0.95, 0.915]], bowls: [[0.68, 0.885, 3], [0.82, 0.93, 3]] },
  hawk: { out: [[0.5, 0.79], [0.7, 0.75], [0.95, 0.86], [1, 1.02], [0.75, 0.97], [0.52, 0.88]], day: [[0.53, 0.81], [0.7, 0.775], [0.93, 0.875], [0.97, 0.98]], bowls: [[0.66, 0.86, 4], [0.82, 0.9, 3.6]] },
  almond: { out: [[0.54, 0.76], [0.74, 0.7], [0.94, 0.8], [0.99, 0.99], [0.8, 0.98], [0.58, 0.88]], day: [[0.57, 0.77], [0.74, 0.725], [0.92, 0.815]], bowls: [[0.7, 0.82, 4.6], [0.85, 0.87, 4]] },
  tall: { out: [[0.62, 0.68], [0.84, 0.64], [0.95, 0.78], [0.98, 1.02], [0.84, 1], [0.66, 0.86]], day: [[0.65, 0.7], [0.83, 0.665], [0.93, 0.8]], bowls: [[0.76, 0.78, 5], [0.87, 0.9, 4]] },
  block: { out: [[0.56, 0.74], [0.97, 0.74], [0.99, 0.95], [0.56, 0.94]], day: [[0.58, 0.915], [0.58, 0.765], [0.95, 0.765]], bowls: [[0.68, 0.85, 4.4], [0.83, 0.85, 4.4]] },
  round: { out: [], day: [], bowls: [[0.74, 0.82, 9.5]] },
  roundlow: { out: [[0.55, 0.9], [0.96, 0.95], [0.97, 1], [0.56, 0.95]], day: [[0.57, 0.925], [0.94, 0.975]], bowls: [[0.76, 0.7, 8]] },
  split: { out: [[0.52, 0.89], [0.97, 0.93], [0.99, 0.99], [0.54, 0.95]], day: [[0.54, 0.92], [0.96, 0.96]], bowls: [[0.76, 0.66, 4.4], [0.86, 0.66, 4]], low: [[0.66, 0.57], [0.93, 0.59], [0.94, 0.75], [0.69, 0.74]] },
  boomer: { out: [[0.5, 0.88], [0.72, 0.76], [0.96, 0.92], [0.99, 1.02], [0.76, 0.95]], day: [[0.53, 0.89], [0.73, 0.795], [0.95, 0.945]], bowls: [[0.74, 0.88, 3.6]] },
  wing: { out: [[0.42, 0.8], [0.6, 0.72], [0.97, 0.84], [1, 0.98], [0.6, 0.93]], day: [[0.45, 0.9], [0.62, 0.78], [0.94, 0.87]], bowls: [[0.7, 0.86, 3.6], [0.83, 0.89, 3.4]] },
  cshape: { out: [[0.54, 0.8], [0.94, 0.84], [0.99, 1], [0.56, 0.94]], day: [[0.72, 0.82], [0.9, 0.79], [0.93, 0.7], [0.86, 0.56], [0.74, 0.54]], bowls: [[0.66, 0.875, 4], [0.81, 0.9, 3.8]] },
  fang: { out: [[0.54, 0.83], [0.95, 0.88], [0.99, 1.01], [0.58, 0.94]], day: [[0.88, 0.86], [0.86, 0.68], [0.84, 0.46]], bowls: [[0.66, 0.89, 3.4], [0.77, 0.905, 3.4]] },
  hammer: { out: [[0.55, 0.77], [0.93, 0.78], [0.99, 0.97], [0.57, 0.93]], day: [[0.6, 0.85], [0.95, 0.865]], bowls: [[0.68, 0.9, 2.6], [0.68, 0.81, 2.6], [0.83, 0.92, 2.6]] },
  twin: { out: [[0.46, 0.8], [0.94, 0.78], [0.99, 0.95], [0.72, 0.97], [0.48, 0.92]], day: [], bowls: [[0.62, 0.87, 5], [0.81, 0.87, 5]] },
  pixel: { out: [[0.5, 0.8], [0.96, 0.8], [0.97, 0.93], [0.5, 0.93]], day: [], bowls: [] },
};
/** Grilles: outline of the right half, how it is filled, and whether a bright frame runs round it. */
const GRILLES: Record<string, { out: P[]; fill: 'mesh' | 'bars' | 'ribs' | 'plain'; frame?: 'chrome' | 'under' }> = {
  slot: { out: [[0, 0.8], [0.48, 0.82], [0.5, 0.87], [0, 0.87]], fill: 'plain' }, slotbig: { out: [[0, 0.76], [0.5, 0.78], [0.54, 0.91], [0, 0.92]], fill: 'mesh', frame: 'chrome' },
  hex: { out: [[0, 0.44], [0.36, 0.44], [0.5, 0.7], [0.4, 0.9], [0, 0.9]], fill: 'mesh' }, hexbig: { out: [[0, 0.4], [0.42, 0.42], [0.58, 0.72], [0.48, 0.93], [0, 0.93]], fill: 'bars', frame: 'chrome' }, hexlow: { out: [[0, 0.3], [0.5, 0.3], [0.62, 0.48], [0.5, 0.66], [0, 0.66]], fill: 'mesh' },
  trap: { out: [[0, 0.22], [0.62, 0.22], [0.5, 0.6], [0, 0.62]], fill: 'mesh' }, trapbig: { out: [[0, 0.36], [0.55, 0.38], [0.52, 0.92], [0, 0.93]], fill: 'bars', frame: 'chrome' }, bars: { out: [[0, 0.68], [0.5, 0.7], [0.53, 0.92], [0, 0.92]], fill: 'bars' },
  ribs: { out: [[0, 0.62], [0.4, 0.64], [0.48, 0.84], [0.44, 0.93], [0, 0.95]], fill: 'ribs', frame: 'chrome' }, shieldwide: { out: [[0, 0.5], [0.34, 0.54], [0.5, 0.76], [0.48, 0.92], [0, 0.92]], fill: 'mesh', frame: 'under' }, shieldmask: { out: [[0, 0.6], [0.42, 0.62], [0.5, 0.9], [0, 0.92]], fill: 'bars', frame: 'chrome' },
  vee: { out: [[0, 0.5], [0.22, 0.54], [0.44, 0.9], [0, 0.92]], fill: 'mesh', frame: 'under' }, framebig: { out: [[0, 0.5], [0.42, 0.54], [0.5, 0.72], [0.46, 0.88], [0, 0.9]], fill: 'bars' }, frame: { out: [[0, 0.42], [0.34, 0.42], [0.46, 0.56], [0.46, 0.86], [0.4, 0.93], [0, 0.93]], fill: 'bars', frame: 'chrome' },
  kidney: { out: [[0.03, 0.66], [0.32, 0.68], [0.39, 0.8], [0.35, 0.93], [0.03, 0.94]], fill: 'ribs', frame: 'chrome' }, star: { out: [[0, 0.58], [0.44, 0.6], [0.5, 0.78], [0.42, 0.93], [0, 0.94]], fill: 'bars', frame: 'chrome' }, slots: { out: [], fill: 'plain' }, smile: { out: [[0, 0.76], [0.36, 0.79], [0.38, 0.81], [0, 0.785]], fill: 'plain' },
  spindle: { out: [[0, 0.18], [0.56, 0.18], [0.36, 0.6], [0.46, 0.93], [0, 0.94]], fill: 'mesh', frame: 'chrome' }, none: { out: [], fill: 'plain' },
};
/** Tail lamps: outline, the line that burns, and whether a strip joins both sides. */
const TAILS: Record<string, { out: P[]; line: P[]; join?: number }> = {
  vert: { out: [[0.84, 0.52], [0.97, 0.52], [0.98, 0.95], [0.85, 0.95]], line: [[0.88, 0.56], [0.88, 0.91]] }, tall: { out: [[0.82, 0.6], [0.98, 0.6], [0.99, 1.1], [0.88, 1.1]], line: [[0.86, 0.64], [0.91, 1.04]] }, tallL: { out: [[0.6, 0.72], [0.98, 0.7], [0.99, 1.15], [0.9, 1.15], [0.85, 0.84], [0.6, 0.82]], line: [[0.63, 0.77], [0.89, 0.77], [0.93, 1.1]] },
  boom: { out: [[0.5, 0.76], [0.97, 0.66], [0.99, 0.92], [0.78, 0.93], [0.52, 0.87]], line: [[0.54, 0.84], [0.76, 0.88], [0.93, 0.87], [0.94, 0.71]] }, wrap: { out: [[0.56, 0.72], [0.98, 0.7], [0.99, 0.92], [0.58, 0.88]], line: [[0.6, 0.75], [0.95, 0.735], [0.96, 0.88]] }, claw: { out: [[0.5, 0.74], [0.98, 0.74], [0.99, 0.92], [0.52, 0.88]], line: [[0.64, 0.77], [0.68, 0.86]], join: 0.02 },
  slim: { out: [[0.46, 0.78], [0.98, 0.78], [0.99, 0.92], [0.5, 0.87]], line: [[0.5, 0.82], [0.95, 0.845]] }, bar: { out: [[0.62, 0.74], [0.98, 0.72], [0.99, 0.9], [0.63, 0.87]], line: [[0.02, 0.82], [0.95, 0.835]], join: 0.035 }, split: { out: [[0.6, 0.84], [0.98, 0.84], [0.99, 0.92], [0.61, 0.9]], line: [[0.63, 0.87], [0.95, 0.88]], join: 0.02 },
  block: { out: [[0.72, 0.62], [0.97, 0.62], [0.98, 0.88], [0.73, 0.88]], line: [[0.77, 0.67], [0.77, 0.83], [0.93, 0.83], [0.93, 0.67]] }, round: { out: [[0.54, 0.76], [0.97, 0.72], [0.99, 0.9], [0.56, 0.86]], line: [[0.7, 0.8], [0.88, 0.8]] }, cwrap: { out: [[0.5, 0.75], [0.98, 0.7], [0.99, 0.92], [0.52, 0.86]], line: [[0.56, 0.84], [0.94, 0.89], [0.95, 0.74], [0.72, 0.755]] },
  vee: { out: [[0.62, 0.78], [0.98, 0.7], [0.99, 0.96], [0.86, 0.94]], line: [[0.94, 0.75], [0.7, 0.81], [0.94, 0.92]] }, arc: { out: [[0.7, 0.66], [0.98, 0.72], [0.99, 0.88], [0.72, 0.78]], line: [[0.02, 0.66], [0.5, 0.68], [0.95, 0.84]], join: 0.03 }, pixel: { out: [[0.6, 0.76], [0.97, 0.76], [0.97, 0.9], [0.6, 0.9]], line: [] }, none: { out: [[0.86, 0.4], [0.97, 0.4], [0.97, 0.56], [0.86, 0.56]], line: [] },
};

/** Corners cut round, twice. */
function round(p: P[]): P[] { let q = p; for (let e = 0; e < 2; e++) q = q.flatMap((a, i) => { const b = q[(i + 1) % q.length], k = e ? 0.25 : 0.14; return [[a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], [b[0] + (a[0] - b[0]) * k, b[1] + (a[1] - b[1]) * k]] as P[]; }); return q; }

/** The right half of a shape that reaches the middle, with its left half. */
const whole = (p: P[]): P[] => [...p, ...p.slice().reverse().map(([x, y]) => [-x, y] as P)].filter((a, i, l) => i === 0 || Math.hypot(a[0] - l[i - 1][0], a[1] - l[i - 1][1]) > 1e-4);

class Pen {
  private readonly bins = { solid: { pos: [] as number[], nrm: [] as number[], col: [] as number[], srf: [] as number[], part: [] as number[] }, lamps: { pos: [] as number[], nrm: [] as number[], col: [] as number[], srf: [] as number[], part: [] as number[], kind: [] as number[] } };
  private readonly n = new THREE.Vector3();
  readonly tall: number;
  /** `piece`: the longest edge that is laid on the car, metres; `small`: details under so many metres are left out. */
  constructor(readonly f: Field, private readonly piece = 0.045, private readonly small = 0) { this.tall = f.high - f.low; }
  at(p: P): P { return [p[0] * this.f.half, this.f.low + p[1] * this.tall]; }

  /** A flat shape, in metres, laid onto the car, `off` millimetres above it; on both sides unless `once`. */
  lay(shape: P[], off: number, c: Rgb, rough: number, metal: number, kind = -1, once = false, holes: P[][] = []) {
    const V = (l: P[]) => l.map(([x, y]) => new THREE.Vector2(x, y)), flat = V(shape), inner = holes.map(V); if (THREE.ShapeUtils.isClockWise(flat)) flat.reverse(); for (const h of inner) if (!THREE.ShapeUtils.isClockWise(h)) h.reverse();
    const pts = [flat, ...inner].flat(), f = this.f, b = kind < 0 ? this.bins.solid : this.bins.lamps;
    const put = (q: THREE.Vector2[], flip: number) => { const part = f.partAt(((q[0].x + q[1].x + q[2].x) / 3) * flip, (q[0].y + q[1].y + q[2].y) / 3), list = flip * f.to > 0 ? q : [q[0], q[2], q[1]]; for (const v of list) { const x = v.x * flip; b.pos.push(x, v.y, f.z(x, v.y, this.small ? 0.006 + off / 700 : off / 1000)); f.normal(x, v.y, this.n).toArray(b.nrm, b.nrm.length); b.col.push(...c); b.srf.push(rough, metal); if (kind >= 0) this.bins.lamps.kind.push(kind); } b.part.push(part); };
    const cut = (a: THREE.Vector2, d: THREE.Vector2, e: THREE.Vector2, deep: number): void => {
      const l = [a.distanceTo(d), d.distanceTo(e), e.distanceTo(a)], m = l.indexOf(Math.max(...l));
      if (l[m] < this.piece || deep > 9) { put([a, d, e], 1); if (!once) put([a, d, e], -1); return; }
      const [p, q, r] = m === 0 ? [a, d, e] : m === 1 ? [d, e, a] : [e, a, d], h = p.clone().add(q).multiplyScalar(0.5); cut(p, h, r, deep + 1); cut(h, q, r, deep + 1);
    };
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(flat, inner)) cut(pts[i], pts[j], pts[k], 0);
  }
  /** Flat boards on one another, leaning with the body and clear of it everywhere: half as wide, half as high, millimetres off, colour. */
  board(x: number, y: number, list: readonly (readonly [number, number, number, Rgb])[]) {
    const f = this.f, b = this.bins.solid, [W, H] = list[0], z = (i: number, j: number) => f.z(x + (i / 4) * W, y + (j / 2) * H) * f.to, lean = Math.max(-0.09, Math.min(0.09, (z(0, 2) - z(0, -2)) / 2)); let out = -99;
    for (let i = -4; i <= 4; i++) for (let j = -2; j <= 2; j++) out = Math.max(out, z(i, j) - (j / 2) * lean);
    if (!this.small) {
      // Pressed sheet in a holder, turned round for the back.
      const s = plate(list[1][0], list[1][1]), part = f.partAt(x, y), n = new THREE.Vector3();
      for (let i = 0; i < s.pos.length; i += 3) { b.pos.push(x + s.pos[i] * f.to, y + s.pos[i + 1], f.to * (out + (s.pos[i + 1] / H) * lean + s.pos[i + 2] + 0.006)); n.set(s.nrm[i] * f.to, s.nrm[i + 1] - s.nrm[i + 2] * lean / H, s.nrm[i + 2] * f.to).normalize().toArray(b.nrm, b.nrm.length); }
      for (const c of s.col) b.col.push(c); for (const c of s.srf) b.srf.push(c); for (let i = 0; i < s.pos.length / 9; i++) b.part.push(part); return;
    }
    for (const [w, h, off, c] of list) {
      const at = (sx: number, sy: number): [number, number, number] => [x + sx * w, y + sy * h, f.to * (out + sy * (h / H) * lean + off / 1000 + (this.small ? 0.012 : 0))], q = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], part = f.partAt(x, y);
      for (const t of [[0, 1, 2], [0, 2, 3]]) { for (const i of f.to > 0 ? t : [t[0], t[2], t[1]]) { b.pos.push(...q[i]); b.nrm.push(0, 0, f.to); b.col.push(...c); b.srf.push(0.45, 0); } b.part.push(part); }
    }
  }
  /** A line `wide` metres wide. */
  line(way: P[], wide: number, off: number, c: Rgb, rough: number, metal: number, kind = -1, once = false) {
    if (wide < this.small) return;
    const side = way.map((p, i) => { const a = way[Math.max(0, i - 1)], b = way[Math.min(way.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(-(b[1] - a[1]) / l) * wide / 2, ((b[0] - a[0]) / l) * wide / 2]; });
    for (let i = 0; i < way.length - 1; i++) { const a = way[i], b = way[i + 1], s = side[i], t = side[i + 1]; this.lay([[a[0] + s[0], a[1] + s[1]], [a[0] - s[0], a[1] - s[1]], [b[0] - t[0], b[1] - t[1]], [b[0] + t[0], b[1] + t[1]]], off, c, rough, metal, kind, once); }
  }
  disc(x: number, y: number, r: number, off: number, c: Rgb, rough: number, metal: number, kind = -1) { const n = this.small ? 7 : 18; if (r > this.small * 3) this.lay(Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * r, y + Math.sin((i / n) * Math.PI * 2) * r] as P), off, c, rough, metal, kind); }

  sheets(): Sheet[] {
    const out: Sheet[] = [];
    for (const to of ['solid', 'lamps'] as const) {
      const b = this.bins[to]; if (!b.pos.length) continue;
      const g = made(b.pos, b.nrm, Array.from({ length: b.pos.length / 3 }, (_, i) => i)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3)); g.setAttribute('surf', packed(b.srf));
      if (to === 'lamps') g.setAttribute('kind', new THREE.Float32BufferAttribute(this.bins.lamps.kind, 1));
      out.push({ g, part: Uint8Array.from(b.part), to });
    }
    return out;
  }
}
function made(pos: number[], nrm: number[], idx: number[]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx); return g; }

/** Lines across a shape, `step` metres apart, cut off at its outline. */
function hatch(shape: P[], step: number, upright: boolean, from = 0): P[][] {
  const a = upright ? 0 : 1, b = 1 - a, lo = Math.min(...shape.map((p) => p[a])), hi = Math.max(...shape.map((p) => p[a])), out: P[][] = [];
  for (let v = lo + step * (0.5 + from); v < hi; v += step) {
    const cut: number[] = []; shape.forEach((p, i) => { const q = shape[(i + 1) % shape.length]; if ((p[a] - v) * (q[a] - v) < 0) cut.push(p[b] + ((v - p[a]) / (q[a] - p[a])) * (q[b] - p[b])); }); cut.sort((x, y) => x - y);
    for (let i = 0; i + 1 < cut.length; i += 2) out.push(upright ? [[v, cut[i]], [v, cut[i + 1]]] : [[cut[i], v], [cut[i + 1], v]]);
  }
  return out;
}

function front(pen: Pen, s: Style) {
  const M = (l: P[]) => l.map((p) => pen.at(p)), L = LAMPS[s.lamp], G = GRILLES[s.grille], cm = 0.01;
  // The intake below, and what lies under it.
  const deep = G.out.length ? Math.min(...G.out.map((p) => p[1])) : 1, top = Math.min(0.42, deep - 0.06);
  if (top > 0.16) { const o = round(whole(M([[0.4, 0.1], [0.58, 0.12], [0.66, top * 0.75], [0.6, top], [0.4, top]]))); pen.lay(o, 2, BLACK, 0.6, 0, -1, true); for (const l of hatch(o, 0.045, false)) pen.line(l, 0.007, 5, [0.03, 0.03, 0.032], 0.4, 0.1, -1, true); }
  pen.line(M([[0, 0.05], [0.86, 0.06]]), 0.045, 3, [0.02, 0.02, 0.021], 0.55, 0);
  if (s.lamp !== 'split') { const o = round(M([[0.72, 0.18], [0.9, 0.2], [0.92, 0.42], [0.78, 0.36]])); pen.lay(o, 2, BLACK, 0.5, 0); const [x, y] = pen.at([0.82, 0.3]); pen.disc(x, y, 3 * cm, 5, CLEAR, 0.12, 1, CHANNEL.bowl); }
  if (G.out.length) {
    const mid = G.out[0][0] === 0, o = round(mid ? whole(M(G.out)) : M(G.out)), smile = s.grille === 'smile', bright = !!G.frame;
    pen.lay(o, 2.5, smile ? CHROME : BLACK, smile ? 0.15 : 0.45, smile ? 1 : 0, -1, mid);
    if (G.fill === 'bars') for (const l of hatch(o, 0.05, false)) pen.line(l, 0.013, 6, bright ? STEEL : [0.05, 0.05, 0.055], 0.25, 0.8, -1, mid);
    if (G.fill === 'ribs') for (const l of hatch(o, 0.032, true)) pen.line(l, 0.008, 6, STEEL, 0.25, 0.8, -1, mid);
    if (G.fill === 'mesh') for (const up of [false, true]) for (const l of hatch(o, up ? 0.05 : 0.034, up)) pen.line(l, 0.006, 5, [0.045, 0.045, 0.05], 0.3, 0.4, -1, mid);
    // The frame runs all round, or from side to side under the grille like a wing.
    if (G.frame) { const low = Math.min(...o.map((p) => p[1])), hi = Math.max(...o.map((p) => p[1])), under = o.filter((p) => p[1] < low + (hi - low) * 0.8).sort((a, b) => a[0] - b[0]); pen.line(G.frame === 'under' ? under : [...o, o[0]], 0.016, 7, CHROME, 0.12, 1, -1, mid); }
  }
  if (s.grille === 'slots') for (let i = 0; i < 4; i++) { const x = 0.045 + i * 0.115; pen.lay(round(M([[x, 0.62], [x + 0.06, 0.62], [x + 0.06, 0.93], [x, 0.93]])), 3, BLACK, 0.5, 0); }
  if (L.out.length) { const o = round(M(L.out)); pen.lay(o, 4, GLOSS, 0.06, 0); pen.line([...o, o[0]], 0.006, 5, [0.02, 0.02, 0.02], 0.3, 0); }
  if (L.low) pen.lay(round(M(L.low)), 4, GLOSS, 0.08, 0);
  for (const [u, v, r] of L.bowls) { const [x, y] = pen.at([u, v]), ring = r > 7; if (ring) pen.disc(x, y, r * cm * 1.12, 4, CHROME, 0.12, 1); pen.disc(x, y, r * cm, 7, STEEL, 0.15, 1); pen.disc(x, y, r * cm * 0.82, 10, CLEAR, 0.08, 1, CHANNEL.bowl); pen.disc(x, y, r * cm * 0.34, 13, [0.9, 0.92, 0.95], 0.1, 0, CHANNEL.day); }
  if (L.day.length) pen.line(M(L.day), 0.014, 8, LED, 0.2, 0, CHANNEL.day);
  if (s.lamp === 'pixel') for (const u of [0.58, 0.7]) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const [x, y] = pen.at([u, 0.865]), k = 0.034, q: P = [x + (a - 0.5) * 0.045, y + (b - 0.5) * 0.045]; pen.lay([[q[0] - k / 2, q[1] - k / 2], [q[0] + k / 2, q[1] - k / 2], [q[0] + k / 2, q[1] + k / 2], [q[0] - k / 2, q[1] + k / 2]], 7, LED, 0.2, 0, CHANNEL.day); }
  if (s.grille === 'none') pen.line(M([[0, 0.9], [0.5, 0.9]]), 0.004, 4, BLACK, 0.4, 0);
  number(pen, G.out.length && deep < 0.5 ? 0.46 : 0.5);
}

/** The yellow plate, without a number: 52 x 11 cm. */
function number(pen: Pen, v: number) { const [, y] = pen.at([0, v]); pen.board(0, y, [[0.268, 0.063, 2, BLACK], [0.26, 0.055, 8, YELLOW]]); }

function rear(pen: Pen, s: Style) {
  const M = (l: P[]) => l.map((p) => pen.at(p)), T = TAILS[s.tail], o = round(M(T.out));
  pen.lay(round(whole(M([[0.4, 0.02], [0.8, 0.03], [0.86, 0.2], [0.4, 0.22]]))), 2, [0.016, 0.016, 0.017], 0.6, 0, -1, true);
  pen.lay(round(M([[0.76, 0.275], [0.9, 0.28], [0.9, 0.31], [0.76, 0.305]])), 3, [0.2, 0.004, 0.007], 0.15, 0, CHANNEL.tail);
  if (T.join) { const v = T.line.length ? T.line[0][1] : 0.8; pen.lay(M([[0, v - T.join], [T.out[0][0] + 0.03, v - T.join], [T.out[0][0] + 0.03, v + T.join], [0, v + T.join]]), 3.5, GLOSS, 0.08, 0); if (s.tail === 'claw') pen.line(M([[0, v], [0.52, v]]), 0.006, 5, [0.1, 0.004, 0.006], 0.2, 0); }
  pen.lay(o, 4, [0.16, 0.003, 0.006], 0.07, 0, CHANNEL.tail); pen.line([...o, o[0]], 0.006, 5, [0.03, 0.004, 0.005], 0.3, 0);
  // Inside: the brake lamp, the reversing lamp and the indicator.
  const box = [Math.min(...T.out.map((p) => p[0])), Math.max(...T.out.map((p) => p[0])), Math.min(...T.out.map((p) => p[1])), Math.max(...T.out.map((p) => p[1]))], in1 = (u: number, v: number) => pen.at([box[0] + (box[1] - box[0]) * u, box[2] + (box[3] - box[2]) * v]), upright = (box[3] - box[2]) * pen.tall > (box[1] - box[0]) * pen.f.half;
  for (const [k, c, kind] of [[0.26, CLEAR, CHANNEL.reverse], [0.5, AMBER, CHANNEL.turn], [0.74, RED, CHANNEL.brake]] as const) { const [x, y] = upright ? in1(0.6, k) : in1(k, 0.42); pen.lay(round([[x - 0.028, y - 0.014], [x + 0.028, y - 0.014], [x + 0.028, y + 0.014], [x - 0.028, y + 0.014]]), 6, c, 0.15, 0, kind); }
  if (T.line.length) pen.line(M(T.line), 0.013, 8, [0.8, 0.02, 0.025], 0.2, 0, CHANNEL.tail);
  if (s.tail === 'claw') for (const u of [0.76, 0.88]) pen.line(M([[u, 0.77], [u + 0.04, 0.87]]), 0.018, 8, [0.8, 0.02, 0.025], 0.2, 0, CHANNEL.tail);
  if (s.tail === 'round') for (const u of [0.72, 0.87]) { const [x, y] = pen.at([u, 0.81]); pen.disc(x, y, 0.036, 7, [0.8, 0.02, 0.025], 0.2, 0, CHANNEL.tail); pen.disc(x, y, 0.02, 9, [0.1, 0.004, 0.006], 0.1, 0); }
  if (s.tail === 'pixel') for (let i = 0; i < 6; i++) for (const e of [0, 1]) { const [x, y] = pen.at([0.64 + i * 0.055, 0.8 + e * 0.055]); pen.lay([[x - 0.015, y - 0.012], [x + 0.015, y - 0.012], [x + 0.015, y + 0.012], [x - 0.015, y + 0.012]], 7, [0.8, 0.02, 0.025], 0.2, 0, CHANNEL.tail); }
  number(pen, pen.tall > 0.75 ? 0.5 : 0.42);
}

/** `light`: with few points, for cars further away. Both faces of a car. `bb`: its box; `floor`: the lower edge of its bumpers. */
export interface Faces { sheets: Sheet[]; fields: Field[] }
/** One end of a car: 1 the front, -1 the back. `deep`: how far back the two may go. */
export function end(to: 1 | -1, skins: Skin[], s: Style, bb: readonly number[], floor: number, light: boolean, deep: readonly [number, number]): Faces {
  const high = bb[4], f = new Field(skins, to, (Math.min(-bb[0], bb[3])), floor, Math.min(high * 0.78, 1.32), to > 0 ? bb[5] : -bb[2], deep[to > 0 ? 0 : 1], to < 0 && s.tail.startsWith('tall'), ...(light ? ([37, 21] as const) : [])), pen = new Pen(f, ...(light ? ([0.11, 0.0125] as const) : [])), h = f.sheet(), g = made(h.pos, h.nrm, h.idx);
  const sheets: Sheet[] = [{ g, part: Uint8Array.from(h.part), to: 'paint' }];
  if (to > 0) front(pen, s); else rear(pen, s);
  sheets.push(...pen.sheets());
  return { sheets, fields: [f] };
}
export function faces(skins: Skin[], s: Style, bb: readonly number[], floor: number, light: boolean, deep: readonly [number, number]): Faces {
  const a = end(1, skins, s, bb, floor, light, deep), b = end(-1, skins, s, bb, floor, light, deep);
  return { sheets: [...a.sheets, ...b.sheets], fields: [...a.fields, ...b.fields] };
}

/** A rim in a tyre of radius one: `hole` the radius inside the rubber, `half` half its width. The outer side is +x. */
export function rim(style: string, hole: number, half: number): { pos: number[]; nrm: number[]; col: number[]; srf: number[]; idx: number[] } {
  const all = { pos: [] as number[], nrm: [] as number[], col: [] as number[], srf: [] as number[], idx: [] as number[] }, dark: Rgb = [0.03, 0.031, 0.034], bright: Rgb = [0.55, 0.56, 0.58];
  const add = (g: THREE.BufferGeometry, c: Rgb, rough: number, metal: number) => { const n = all.pos.length / 3; g.computeVertexNormals(); all.pos.push(...g.getAttribute('position').array); all.nrm.push(...g.getAttribute('normal').array); for (let i = 0; i < g.getAttribute('position').count; i++) { all.col.push(...c); all.srf.push(rough, metal); } const idx = g.index; for (let i = 0; i < idx!.count; i++) all.idx.push(idx!.getX(i) + n); };
  const R = hole * 1.015, face = half * 0.8;
  add(new THREE.LatheGeometry([[R * 0.9, -half * 0.9], [R * 0.86, -half * 0.3], [R * 0.86, face * 0.6], [R * 0.93, face * 0.92], [R, face], [R * 1.01, face * 0.9]].map(([r, x]) => new THREE.Vector2(r, x)), 56).rotateZ(-Math.PI / 2), style === 'steel' ? STEEL : dark, 0.3, 0.8);
  add(new THREE.LatheGeometry([[R * 0.945, face * 0.95], [R * 0.975, face * 1.03], [R * 1.01, face * 0.96]].map(([r, x]) => new THREE.Vector2(r, x)), 56).rotateZ(-Math.PI / 2), bright, 0.2, 1);
  // The brake disc behind.
  add(new THREE.CylinderGeometry(R * 0.62, R * 0.62, 0.05, 36).rotateZ(Math.PI / 2).translate(-half * 0.1, 0, 0), [0.2, 0.2, 0.2], 0.35, 0.9);
  const spoke = (turn: number, a: number, b: number, skew: number, c: Rgb, dip = 0) => { const r0 = R * 0.12, r1 = R * 0.95, n = 5, pos: number[] = [], idx: number[] = []; for (let i = 0; i <= n; i++) { const t = i / n, r = r0 + (r1 - r0) * t, w = (a + (b - a) * t) * (1 + 0.5 * (2 * t - 1) ** 4), m = skew * t * t, x = face * (0.8 + 0.17 * t - dip * Math.sin(t * Math.PI)); for (const [e, d] of [[-1, -0.13], [-0.86, -0.012], [-0.3, 0], [0.3, 0], [0.86, -0.012], [1, -0.13]]) pos.push(x + d, r, m + e * w); } for (let i = 0; i < n; i++) for (let k = 0; k < 5; k++) { const o = i * 6 + k; idx.push(o, o + 6, o + 1, o + 1, o + 6, o + 7); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.rotateX(turn); add(g, c, 0.36, 0.7); };
  const T = Math.PI * 2, ring = (n: number, f: (a: number) => void) => { for (let i = 0; i < n; i++) f((i / n) * T); };
  if (style === 'five') ring(5, (a) => spoke(a, 0.1, 0.13, 0, bright, 0.05)); else if (style === 'six') ring(6, (a) => spoke(a, 0.09, 0.11, 0, bright)); else if (style === 'ten') ring(10, (a) => spoke(a, 0.042, 0.05, 0, bright, 0.04)); else if (style === 'multi') ring(16, (a) => spoke(a, 0.026, 0.03, 0, bright));
  else if (style === 'twin') ring(5, (a) => { spoke(a - 0.17, 0.035, 0.04, 0.05, bright); spoke(a + 0.17, 0.035, 0.04, -0.05, bright); }); else if (style === 'turbine') { ring(9, (a) => spoke(a, 0.075, 0.15, 0.2, dark)); ring(9, (a) => spoke(a + 0.02, 0.012, 0.02, 0.2, bright)); }
  else { add(new THREE.LatheGeometry([[0.04, face * 0.9], [R * 0.3, face * 0.95], [R * 0.55, face * 0.75], [R * 0.8, face * 0.88], [R * 0.93, face * 0.86]].map(([r, x]) => new THREE.Vector2(r, x)).reverse(), 40).rotateZ(-Math.PI / 2), STEEL, 0.35, 0.7); ring(10, (a) => add(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 12).rotateZ(Math.PI / 2).translate(face * 0.86, R * 0.68, 0).rotateX(a), BLACK, 0.8, 0)); }
  add(new THREE.CylinderGeometry(R * 0.15, R * 0.18, 0.06, 24).rotateZ(-Math.PI / 2).translate(face * 0.86, 0, 0), dark, 0.3, 0.6); ring(5, (a) => add(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 6).rotateZ(Math.PI / 2).translate(face * 0.86, R * 0.23, 0).rotateX(a + 0.6), STEEL, 0.3, 1));
  return all;
}

/** Parts of the old faces that a car made from another file doesn't take over. */
export const hidden = (name: string, kind: string, style: Style) => style.lamp === 'own' ? name.startsWith('wheel_') && !/ubber/.test(name) : /^body_(lampx|plate|cover|gapline)|^(int|body)_lamp/.test(name) || kind === 'brk' || (name.startsWith('wheel_') && !/ubber/.test(name));

interface Piece { g: THREE.BufferGeometry; part: Uint8Array; bit: Uint8Array }
type Mats = Record<'paint' | 'solid' | 'lamps' | 'glass' | 'lens', THREE.Material>;
/** Adds the faces to the shapes of a car. What is low and belongs to no door comes off with the bumper. */
export function drawFaces(groups: Map<THREE.Material, Piece[]>, m: Mats, style: Style, s: CarShape, ready?: Faces): Field[] {
  if (style.lamp === 'own') return [];
  const skins: Skin[] = []; if (!ready) for (const [mat, list] of groups) if (mat !== m.lens) for (const q of list) skins.push({ g: q.g, part: q.part, glass: mat === m.glass });
  const { sheets, fields } = ready ?? faces(skins, style, s.bb, floorOf(s), false, deepOf(s));
  // What the new faces stand for goes, or its edges would look out between them.
  for (const [mat, list] of groups) if (mat !== m.lens) for (const q of list) { const keep = kept(q.g, fields, mat === m.glass), all = q.g.index!.array; if (keep.length === all.length / 3) continue; const left = new Uint32Array(keep.length * 3); keep.forEach((t, i) => { left[i * 3] = all[t * 3]; left[i * 3 + 1] = all[t * 3 + 1]; left[i * 3 + 2] = all[t * 3 + 2]; }); q.g.setIndex(new THREE.BufferAttribute(left, 1)); q.part = Uint8Array.from(keep, (t) => q.part[t]); q.bit = Uint8Array.from(keep, (t) => q.bit[t]); }
  for (const f of sheets) {
    const n = f.g.getAttribute('position').count, p = f.g.getAttribute('position').array, idx = f.g.index!.array, bit = new Uint8Array(f.part.length), top = s.bb[4] * 0.4;
    if (f.to === 'paint') { f.g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); f.g.setAttribute('surf', packed(Array.from({ length: n * 2 }, (_, i) => (i % 2 ? 0 : 0.35)))); }
    if (s.bb[4] < 2.15) for (let t = 0; t < bit.length; t++) if (!f.part[t] && p[idx[t * 3] * 3 + 1] < top) bit[t] = BITS.indexOf(p[idx[t * 3] * 3 + 2] > 0 ? 'bumperF' : 'bumperR') + 1;
    const mat = m[f.to]; groups.set(mat, [...(groups.get(mat) ?? []), { g: f.g, part: f.part, bit }]);
  }
  return fields;
}
/** The triangles that no new face lies over, by number. Changes the points of `g`: a triangle that is only partly under a face dives below it. */
export function kept(g: THREE.BufferGeometry, fields: readonly Field[], glass = false): number[] {
  const p = g.getAttribute('position').array as Float32Array, idx = g.index!.array, out: number[] = [], hid = new Uint8Array(p.length / 3);
  for (let i = 0; i < hid.length; i++) {
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], f = fields[z > 0 ? 0 : 1]; if (!f || z * f.to < f.back || (glass && y > f.sill)) continue;
    if (f.over(x, y, z)) { hid[i] = 1; const low = f.z(x, y, -0.012); if (z * f.to > low * f.to) p[i * 3 + 2] = low; }
    else if (!glass) p[i * 3 + 2] = f.tuck(x, y, z);
  }
  for (let t = 0; t < idx.length; t += 3) if (!(hid[idx[t]] && hid[idx[t + 1]] && hid[idx[t + 2]])) out.push(t / 3);
  return out;
}
/** How far the faces go back in front and behind: not into the wheel arches. */
export const deepOf = (s: CarShape): [number, number] => [s.bb[5] - s.wheels.fl[2], s.wheels.rl[2] - s.bb[2]].map((v) => Math.min(0.55, v - s.tireR * 1.18)) as [number, number];
/** How low the bumpers reach. */
export const floorOf = (s: CarShape) => s.tireR * 0.62;

/** Puts a rim into the tyre; returns half the width of the wheel. */
export function drawRim(style: string, rubber: THREE.BufferGeometry[], half: number, put: (g: THREE.BufferGeometry) => void): number {
  const p = merge(rubber).getAttribute('position'); let hole = 1, side = 0;
  for (let i = 0; i < p.count; i++) { hole = Math.min(hole, Math.hypot(p.getY(i), p.getZ(i))); side = Math.max(side, Math.abs(p.getX(i))); }
  const r = rim(style, hole, side), g = made(r.pos, r.nrm, r.idx); g.setAttribute('color', new THREE.Float32BufferAttribute(r.col, 3)); g.setAttribute('surf', packed(r.srf)); put(g);
  return Math.max(side, Math.min(half, side));
}
