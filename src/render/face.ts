// The faces of the cars that are made from others: headlamps, grille, bumper, tail lamps, plate and rims, by the names in src/game/carbook.ts. Shapes are our
// own drawings of what each kind of car has; no maker's badge. u: 0 the middle, 1 the side of the car; v: 0 the lower edge of the bumper, 1 the upper edge of the face.
import * as THREE from 'three';
import { CHANNEL } from './carlook.ts';
import { Field, type Skin } from './facefield.ts';
import { BITS } from './carbits.ts';
import type { CarShape } from './carmodel.ts';
import { Corner } from './corners.ts';
import { plate } from './cardepth.ts';
import { merge, packed } from './carshapes.ts';

type P = [number, number];
type Rgb = [number, number, number];
export interface Style { lamp: string; grille: string; tail: string; wheel: string }
export interface Sheet { g: THREE.BufferGeometry; part: Uint8Array; to: 'paint' | 'solid' | 'lamps' | 'lens' }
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
  cshape: { out: [[0.54, 0.8], [0.94, 0.84], [0.99, 1], [0.56, 0.94]], day: [[0.7, 0.8], [0.84, 0.77], [0.87, 0.69], [0.81, 0.57], [0.7, 0.55]], bowls: [[0.66, 0.875, 4], [0.81, 0.9, 3.8]] },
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
  private readonly bins = { solid: { pos: [] as number[], nrm: [] as number[], col: [] as number[], srf: [] as number[], part: [] as number[] }, lamps: { pos: [] as number[], nrm: [] as number[], col: [] as number[], srf: [] as number[], part: [] as number[], kind: [] as number[] }, lens: { pos: [] as number[], nrm: [] as number[], col: [] as number[], srf: [] as number[], part: [] as number[] } };
  /** What is cut out of the face, seen straight on. */
  private readonly openings: { shape: P[]; box: number[]; both: boolean }[] = [];
  private readonly n = new THREE.Vector3();
  readonly tall: number;
  /** `piece`: the longest edge that is laid on the car, metres; `small`: details under so many metres are left out. */
  constructor(readonly f: Field, private readonly piece = 0.045, private readonly small = 0) { this.tall = f.high - f.low; }
  get fine() { return !this.small; }
  at(p: P): P { return [p[0] * this.f.half, this.f.low + p[1] * this.tall]; }

  /** A flat shape, in metres, laid onto the car, `off` millimetres above it; on both sides unless `once`. */
  lay(shape: P[], off: number, c: Rgb, rough: number, metal: number, kind = -1, once = false, holes: P[][] = [], /** A clear cover, this solid. */ cover = 0) {
    const V = (l: P[]) => l.map(([x, y]) => new THREE.Vector2(x, y)), flat = V(shape), inner = holes.map(V); if (THREE.ShapeUtils.isClockWise(flat)) flat.reverse(); for (const h of inner) if (!THREE.ShapeUtils.isClockWise(h)) h.reverse();
    const pts = [flat, ...inner].flat(), f = this.f, b = cover ? this.bins.lens : kind < 0 ? this.bins.solid : this.bins.lamps;
    const put = (q: THREE.Vector2[], flip: number) => { const part = f.partAt(((q[0].x + q[1].x + q[2].x) / 3) * flip, (q[0].y + q[1].y + q[2].y) / 3), list = flip * f.to > 0 ? q : [q[0], q[2], q[1]]; for (const v of list) { const x = v.x * flip; b.pos.push(x, v.y, this.small ? f.z(x, v.y, 0.006 + Math.max(0, off) / 700) : f.inner(x, v.y, off / 1000)); f.normal(x, v.y, this.n).toArray(b.nrm, b.nrm.length); b.col.push(...c); if (cover) b.col.push(cover); b.srf.push(rough, metal); if (kind >= 0) this.bins.lamps.kind.push(kind); } b.part.push(part); };
    const cut = (a: THREE.Vector2, d: THREE.Vector2, e: THREE.Vector2, deep: number): void => {
      const l = [a.distanceTo(d), d.distanceTo(e), e.distanceTo(a)], m = l.indexOf(Math.max(...l));
      if (l[m] < this.piece || deep > 9) { put([a, d, e], 1); if (!once) put([a, d, e], -1); return; }
      const [p, q, r] = m === 0 ? [a, d, e] : m === 1 ? [d, e, a] : [e, a, d], h = p.clone().add(q).multiplyScalar(0.5); cut(p, h, r, deep + 1); cut(h, q, r, deep + 1);
    };
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(flat, inner)) cut(pts[i], pts[j], pts[k], 0);
  }
  /** An opening cut into the face, `deep` millimetres, with a back of this colour and walls that go down to it. */
  open(shape: P[], deep: number, c: Rgb, rough: number, metal: number, once = false, kind = -1, wall: Rgb = c) {
    this.lay(shape, this.small ? 2 : -deep, c, rough, metal, kind, once); if (this.small) return;
    const x = shape.map((p) => p[0]), y = shape.map((p) => p[1]); this.openings.push({ shape, box: [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)], both: !once });
    this.sweep([...shape, shape[0]], [[0, 2], [0, -deep]], wall, 0.4, 0, -1, once);
    // A lip all round hides where the sheet is cut.
    this.sweep([...shape, shape[0]], [[-0.0045, -3], [-0.0042, 1.6], [-0.001, 3.2], [0.003, 2.2], [0.0042, -4]], BLACK, 0.35, 0, -1, once);
  }
  /** Whether a place lies in one of the openings. */
  get cut(): ((x: number, y: number) => boolean) | null {
    if (!this.openings.length) return null;
    return (x, y) => this.openings.some(({ shape, box, both }) => { if (both) x = Math.abs(x); if (x < box[0] || x > box[1] || y < box[2] || y > box[3]) return false; let odd = false; for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) { const a = shape[i], b = shape[j]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) odd = !odd; } return odd; });
  }
  /** A bar with this profile along a way: metres to the left of it, millimetres off the face. A way that ends where it begins runs anticlockwise round an opening, and left is inwards. */
  sweep(path: P[], profile: readonly P[], c0: Rgb, rough: number, metal: number, kind = -1, once = false) {
    if (this.small) return;
    const f = this.f, b = kind < 0 ? this.bins.solid : this.bins.lamps, ring = Math.hypot(path[0][0] - path[path.length - 1][0], path[0][1] - path[path.length - 1][1]) < 1e-6; let turn = 0; for (let i = 0; i + 1 < path.length; i++) turn += path[i][0] * path[i + 1][1] - path[i + 1][0] * path[i][1]; if (ring && turn < 0) path = path.slice().reverse();
    const way: P[] = []; for (let i = 0; i + 1 < path.length; i++) { const p = path[i], q = path[i + 1], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / this.piece)); if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6) continue; for (let k = 0; k < n; k++) way.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]); } way.push(path[path.length - 1]); const last = way.length - 1;
    const left = way.map((_, i): P => { const p = way[i > 0 ? i - 1 : ring ? last - 1 : 0], q = way[i < last ? i + 1 : ring ? 1 : last], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]; });
    const last1 = last + 1, wide = profile.length, B = new THREE.Vector3(), C = new THREE.Vector3();
    for (const flip of once ? [1] : [1, -1]) {
      const good = flip * f.to > 0, at: THREE.Vector3[] = [], side: THREE.Vector3[] = [];
      for (let i = 0; i < last1; i++) for (const [s, off] of profile) { const x = (way[i][0] + left[i][0] * s) * flip, y = way[i][1] + left[i][1] * s; at.push(new THREE.Vector3(x, y, f.inner(x, y, off / 1000))); }
      // The surface is known in cells; a bar runs over them without a wave.
      if (!ring && kind < 0) for (let e = 0; e < 3; e++) { const z = at.map((p) => p.z); for (let i = 1; i < last; i++) for (let k = 0; k < wide; k++) at[i * wide + k].z = (z[i * wide + k] * 2 + z[(i - 1) * wide + k] + z[(i + 1) * wide + k]) / 4; }
      for (let i = 0; i < last; i++) for (let k = 0; k + 1 < wide; k++) { const o = i * wide + k, n = new THREE.Vector3().crossVectors(B.copy(at[o + wide]).sub(at[o]), C.copy(at[o + 1]).sub(at[o])).normalize(); side.push(good ? n : n.negate()); }
      const round = (i: number, k: number) => { const a = i > 0 ? i - 1 : ring ? last - 1 : 0, c = i < last ? i : ring ? 0 : last - 1; return new THREE.Vector3().addVectors(side[a * (wide - 1) + k], side[c * (wide - 1) + k]).normalize(); };
      for (let i = 0; i < last; i++) for (let k = 0; k + 1 < wide; k++) {
        const o = i * wide + k, q = [at[o], at[o + wide], at[o + wide + 1], at[o + 1]], a = round(i, k), c = round(i + 1, k), n = [a, c, c, a], part = f.partAt(q[0].x, q[0].y);
        for (const t of [[0, 1, 2], [0, 2, 3]]) { for (const v of good ? t : [t[0], t[2], t[1]]) { b.pos.push(q[v].x, q[v].y, q[v].z); b.nrm.push(n[v].x, n[v].y, n[v].z); b.col.push(...c0); b.srf.push(rough, metal); if (kind >= 0) this.bins.lamps.kind.push(kind); } b.part.push(part); }
      }
    }
  }
  /** A rod across an opening or a bead on the face, `wide` metres, rounded, from `low` to `top` millimetres. */
  rod(way: P[], wide: number, low: number, top: number, c: Rgb, rough: number, metal: number, kind = -1, once = false) {
    if (this.small) { this.line(way, wide, 5, c, rough, metal, kind, once); return; }
    const h = top - low, w = wide / 2; this.sweep(way, [[-w, low], [-w, low + h * 0.6], [-w * 0.55, top - h * 0.08], [0, top], [w * 0.55, top - h * 0.08], [w, low + h * 0.6], [w, low]], c, rough, metal, kind, once);
  }
  /** A round dish or dome: radius in metres and millimetres off the face, from the outside in. */
  dish(x: number, y: number, steps: readonly P[], c: Rgb, rough: number, metal: number, kind = -1) {
    if (this.small) { this.disc(x, y, steps[0][0], 6, c, rough, metal, kind); return; }
    const n = 24, r0 = steps[0][0], ring = Array.from({ length: n + 1 }, (_, i): P => [x + Math.cos((i / n) * Math.PI * 2) * r0, y + Math.sin((i / n) * Math.PI * 2) * r0]); this.sweep(ring, steps.map(([r, z]): P => [(r0 - r) * 0.9999, z]), c, rough, metal, kind);
  }
  /** Flat boards on one another, leaning with the body and clear of it everywhere: half as wide, half as high, millimetres off, colour. */
  board(x: number, y: number, list: readonly (readonly [number, number, number, Rgb])[]) {
    const f = this.f, b = this.bins.solid, [W, H] = list[0], z = (i: number, j: number) => f.z(x + (i / 4) * W, y + (j / 2) * H) * f.to, lean = Math.max(-0.028, Math.min(0.028, (z(0, 2) - z(0, -2)) / 2)); let out = -99;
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
    for (const to of ['solid', 'lamps', 'lens'] as const) {
      const b = this.bins[to]; if (!b.pos.length) continue;
      const g = made(b.pos, b.nrm, Array.from({ length: b.pos.length / 3 }, (_, i) => i)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, to === 'lens' ? 4 : 3)); g.setAttribute('surf', packed(b.srf));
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

/** The case of a lamp, sunk into the car, and the clear cover over it. */
function housing(pen: Pen, o: P[], c: Rgb, deep: number, glass: Rgb, solid: number, kind = -1) { pen.open(o, deep, c, 0.3, 0, false, kind, GLOSS); if (pen.fine) pen.lay(o, 1, glass, 0.03, 0, -1, false, [], solid); }

function front(pen: Pen, s: Style) {
  const M = (l: P[]) => l.map((p) => pen.at(p)), L = LAMPS[s.lamp], G = GRILLES[s.grille], cm = 0.01;
  // The intake below, and what lies under it.
  const deep = G.out.length ? Math.min(...G.out.map((p) => p[1])) : 1, top = Math.min(0.42, deep - 0.06);
  if (top > 0.16) { const o = round(whole(M([[0.4, 0.1], [0.58, 0.12], [0.66, top * 0.75], [0.6, top], [0.4, top]]))); pen.open(o, 42, BLACK, 0.8, 0, true); for (const l of hatch(o, 0.03, false)) pen.rod(l, 0.01, -34, -9, [0.022, 0.022, 0.024], 0.45, 0.1, -1, true); }
  pen.rod(M([[0, 0.05], [0.86, 0.06]]), 0.045, -8, 16, [0.02, 0.02, 0.021], 0.55, 0);
  if (s.lamp !== 'split') { const o = round(M([[0.72, 0.18], [0.9, 0.2], [0.92, 0.42], [0.78, 0.36]])); pen.open(o, 44, BLACK, 0.5, 0); const [x, y] = pen.at([0.82, 0.3]), r = 3 * cm; pen.dish(x, y, [[r * 1.2, -24], [r * 1.2, -7], [r * 1.08, -4], [r, -7]], CHROME, 0.15, 1); pen.dish(x, y, [[r, -7], [r * 0.8, -15], [r * 0.45, -21], [0.001, -23]], CLEAR, 0.1, 1, CHANNEL.bowl); pen.dish(x, y, [[r * 0.3, -21], [r * 0.24, -14], [0.001, -11]], [0.9, 0.92, 0.95], 0.1, 0); }
  if (G.out.length) {
    const mid = G.out[0][0] === 0, o = round(mid ? whole(M(G.out)) : M(G.out)), smile = s.grille === 'smile', bright = !!G.frame;
    if (smile) pen.lay(o, 2.5, CHROME, 0.15, 1, -1, mid); else pen.open(o, 40, BLACK, 0.8, 0, mid);
    if (G.fill === 'bars') for (const l of hatch(o, 0.05, false)) pen.rod(l, 0.017, -32, -4, bright ? STEEL : [0.03, 0.03, 0.033], 0.25, bright ? 0.9 : 0.4, -1, mid);
    if (G.fill === 'ribs') for (const l of hatch(o, 0.032, true)) pen.rod(l, 0.009, -32, -3, STEEL, 0.22, 0.9, -1, mid);
    if (G.fill === 'mesh') for (const up of [false, true]) for (const l of hatch(o, up ? 0.042 : 0.026, up)) pen.rod(l, up ? 0.005 : 0.007, -24, up ? -12 : -7, [0.028, 0.028, 0.031], 0.3, 0.4, -1, mid);
    if (G.fill === 'plain' && !smile) for (const l of hatch(o, 0.02, false)) pen.rod(l, 0.006, -24, -8, [0.022, 0.022, 0.024], 0.4, 0.2, -1, mid);
    // The frame runs all round, or from side to side under the grille like a wing.
    if (G.frame) { const low = Math.min(...o.map((p) => p[1])), hi = Math.max(...o.map((p) => p[1])), under = o.filter((p) => p[1] < low + (hi - low) * 0.8).sort((a, b) => a[0] - b[0]); pen.rod(G.frame === 'under' ? under : [...o, o[0]], 0.017, -5, 9, CHROME, 0.12, 1, -1, mid); }
  }
  if (s.grille === 'slots') for (let i = 0; i < 4; i++) { const x = 0.045 + i * 0.115; pen.open(round(M([[x, 0.62], [x + 0.06, 0.62], [x + 0.06, 0.93], [x, 0.93]])), 38, BLACK, 0.7, 0); }
  if (L.out.length) { housing(pen, round(M(L.out)), GLOSS, 52, [0.05, 0.055, 0.06], 0.1); }
  if (L.low) housing(pen, round(M(L.low)), GLOSS, 52, [0.05, 0.055, 0.06], 0.1);
  for (const [u, v, size] of L.bowls) {
    const [x, y] = pen.at([u, v]), r = size * cm;
    // A large round lamp stands in the bumper by itself; the others are in the housing, each a bowl with a lens in it.
    if (size > 7) { const ring = Array.from({ length: 28 }, (_, i): P => [x + Math.cos((i / 28) * Math.PI * 2) * r * 1.06, y + Math.sin((i / 28) * Math.PI * 2) * r * 1.06]); housing(pen, ring, GLOSS, 52, [0.05, 0.055, 0.06], 0.08); pen.dish(x, y, [[r * 1.12, 0], [r * 1.1, 6], [r * 1.02, 6], [r * 0.99, 0]], CHROME, 0.12, 1); }
    pen.dish(x, y, [[r, -30], [r, -9], [r * 0.95, -7], [r * 0.88, -10]], STEEL, 0.15, 1);
    pen.dish(x, y, [[r * 0.88, -10], [r * 0.74, -19], [r * 0.52, -26], [0.001, -29]], CLEAR, 0.07, 1, CHANNEL.bowl);
    pen.dish(x, y, [[r * 0.46, -27], [r * 0.44, -16], [r * 0.34, -11], [r * 0.18, -8.5], [0.001, -8]], [0.9, 0.92, 0.95], 0.08, 0, CHANNEL.day);
  }
  if (L.day.length) pen.rod(M(L.day), 0.012, -16, s.lamp === 'cshape' || s.lamp === 'fang' ? 5 : -7, LED, 0.2, 0, CHANNEL.day);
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
  // The back of the lamp lies under a cover of red glass.
  if (pen.fine) { pen.open(o, 30, [0.16, 0.003, 0.006], 0.2, 0, false, CHANNEL.tail, [0.03, 0.004, 0.005]); pen.lay(o, 1.5, [0.3, 0.004, 0.008], 0.03, 0, -1, false, [], 0.42); } else pen.lay(o, 4, [0.16, 0.003, 0.006], 0.07, 0, CHANNEL.tail);
  // Inside: the brake lamp, the reversing lamp and the indicator.
  const box = [Math.min(...T.out.map((p) => p[0])), Math.max(...T.out.map((p) => p[0])), Math.min(...T.out.map((p) => p[1])), Math.max(...T.out.map((p) => p[1]))], in1 = (u: number, v: number) => pen.at([box[0] + (box[1] - box[0]) * u, box[2] + (box[3] - box[2]) * v]), upright = (box[3] - box[2]) * pen.tall > (box[1] - box[0]) * pen.f.half;
  for (const [k, c, kind] of [[0.26, CLEAR, CHANNEL.reverse], [0.5, AMBER, CHANNEL.turn], [0.74, RED, CHANNEL.brake]] as const) { const [x, y] = upright ? in1(0.6, k) : in1(k, 0.42); pen.lay(round([[x - 0.028, y - 0.014], [x + 0.028, y - 0.014], [x + 0.028, y + 0.014], [x - 0.028, y + 0.014]]), pen.fine ? -14 : 6, c, 0.15, 0, kind); }
  if (T.line.length) pen.rod(M(T.line), 0.013, T.join ? 1 : -18, T.join ? 7 : -5, [0.8, 0.02, 0.025], 0.2, 0, CHANNEL.tail);
  if (s.tail === 'claw') for (const u of [0.76, 0.88]) pen.rod(M([[u, 0.77], [u + 0.04, 0.87]]), 0.018, -18, -5, [0.8, 0.02, 0.025], 0.2, 0, CHANNEL.tail);
  if (s.tail === 'round') for (const u of [0.72, 0.87]) { const [x, y] = pen.at([u, 0.81]); pen.dish(x, y, [[0.036, -20], [0.035, -8], [0.028, -5], [0.02, -8], [0.018, -16]], [0.8, 0.02, 0.025], 0.2, 0, CHANNEL.tail); }
  if (s.tail === 'pixel') for (let i = 0; i < 6; i++) for (const e of [0, 1]) { const [x, y] = pen.at([0.64 + i * 0.055, 0.8 + e * 0.055]); pen.lay([[x - 0.015, y - 0.012], [x + 0.015, y - 0.012], [x + 0.015, y + 0.012], [x - 0.015, y + 0.012]], 7, [0.8, 0.02, 0.025], 0.2, 0, CHANNEL.tail); }
  number(pen, pen.tall > 0.75 ? 0.5 : 0.42);
}

/** `light`: with few points, for cars further away. Both faces of a car. `bb`: its box; `floor`: the lower edge of its bumpers. */
export interface Faces { sheets: Sheet[]; fields: Field[]; corners: Corner[] }
/** One end of a car: 1 the front, -1 the back. `deep`: how far back the two may go. */
export function end(to: 1 | -1, skins: Skin[], s: Style, bb: readonly number[], floor: number, light: boolean, deep: readonly [number, number]): Faces {
  const high = bb[4], far = to > 0 ? bb[5] : -bb[2], top = Math.min(high * 0.78, 1.32), corner = light ? null : new Corner(skins, to, Math.min(-bb[0], bb[3]), floor, top, far, far - deep[to > 0 ? 0 : 1], floor / 0.62 * 2.25), own = corner?.skins() ?? [];
  const f = new Field([...skins, ...own], to, (Math.min(-bb[0], bb[3])), floor, top, far, deep[to > 0 ? 0 : 1], to < 0 && s.tail.startsWith('tall'), light ? 37 : 73, light ? 21 : 49, null, !light), pen = new Pen(f, ...(light ? ([0.11, 0.0125] as const) : []));
  if (to > 0) front(pen, s); else rear(pen, s);
  const h = f.sheet(pen.cut), g = made(h.pos, h.nrm, h.idx);
  const sheets: Sheet[] = [{ g, part: Uint8Array.from(h.part), to: 'paint' }];
  sheets.push(...pen.sheets(), ...own.map((o): Sheet => { const left = kept(o.g, [f, f]), idx = o.g.index!.array; o.g.setIndex(left.flatMap((t) => [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]])); return { g: o.g, part: Uint8Array.from(left, (t) => o.part[t]), to: 'paint' }; }));
  return { sheets, fields: [f], corners: corner ? [corner] : [] };
}
export function faces(skins: Skin[], s: Style, bb: readonly number[], floor: number, light: boolean, deep: readonly [number, number]): Faces {
  const a = end(1, skins, s, bb, floor, light, deep), b = end(-1, skins, s, bb, floor, light, deep);
  return { sheets: [...a.sheets, ...b.sheets], fields: [...a.fields, ...b.fields], corners: [...a.corners, ...b.corners] };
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
export const hidden = (name: string, kind: string, style: Style) => style.lamp === 'own' ? name.startsWith('wheel_') && !/ubber/.test(name) : /^body_(lampx|plate|cover|gapline|Vh_Car|PolishedAlumin1)|^(int|body)_lamp/.test(name) || kind === 'brk' || (name.startsWith('wheel_') && !/ubber/.test(name));

interface Piece { g: THREE.BufferGeometry; part: Uint8Array; bit: Uint8Array }
type Mats = Record<'paint' | 'solid' | 'lamps' | 'glass' | 'lens', THREE.Material>;
/** Adds the faces to the shapes of a car. What is low and belongs to no door comes off with the bumper. */
export function drawFaces(groups: Map<THREE.Material, Piece[]>, m: Mats, style: Style, s: CarShape, ready?: Faces): Faces | null {
  if (style.lamp === 'own') return null;
  const skins: Skin[] = []; if (!ready) for (const [mat, list] of groups) if (mat !== m.lens) for (const q of list) skins.push({ g: q.g, part: q.part, glass: mat === m.glass });
  const all = ready ?? faces(skins, style, s.bb, floorOf(s), false, deepOf(s)), { sheets, fields, corners } = all;
  // What the new faces stand for goes, or its edges would look out between them.
  for (const [mat, list] of groups) for (const q of list) { const old = q.g.index!.array, keep = kept(q.g, fields, mat === m.glass, corners); if (keep.length === old.length / 3) continue; const left = new Uint32Array(keep.length * 3); keep.forEach((t, i) => { left[i * 3] = old[t * 3]; left[i * 3 + 1] = old[t * 3 + 1]; left[i * 3 + 2] = old[t * 3 + 2]; }); q.g.setIndex(new THREE.BufferAttribute(left, 1)); q.part = Uint8Array.from(keep, (t) => q.part[t]); q.bit = Uint8Array.from(keep, (t) => q.bit[t]); }
  for (const f of sheets) {
    const n = f.g.getAttribute('position').count, p = f.g.getAttribute('position').array, idx = f.g.index!.array, bit = new Uint8Array(f.part.length), top = s.bb[4] * 0.4;
    if (f.to === 'paint') { f.g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); f.g.setAttribute('surf', packed(Array.from({ length: n * 2 }, (_, i) => (i % 2 ? 0 : 0.35)))); }
    if (s.bb[4] < 2.15) for (let t = 0; t < bit.length; t++) if (!f.part[t] && p[idx[t * 3] * 3 + 1] < top) bit[t] = BITS.indexOf(p[idx[t * 3] * 3 + 2] > 0 ? 'bumperF' : 'bumperR') + 1;
    const mat = m[f.to]; groups.set(mat, [...(groups.get(mat) ?? []), { g: f.g, part: f.part, bit }]);
  }
  return all;
}
/** The triangles that no new face lies over, by number. Changes the points of `g`: a triangle that is only partly under a face dives below it. */
export function kept(g: THREE.BufferGeometry, fields: readonly Field[], glass = false, corners: readonly Corner[] = []): number[] {
  const p = g.getAttribute('position').array as Float32Array, idx = g.index!.array, out: number[] = [], hid = new Uint8Array(p.length / 3);
  for (let i = 0; i < hid.length; i++) {
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], f = fields[z > 0 ? 0 : 1]; if (!f || z * f.to < f.back || (glass && y > f.sill)) continue;
    const how = f.over(x, y, z); if (how) { hid[i] = how; const low = f.z(x, y, f.dive(x, y)); if (z * f.to > low * f.to) p[i * 3 + 2] = low; }
    else {
      const c = corners[z > 0 ? 0 : 1]?.under(x, y, z); if (c) { hid[i] = c[2]; p[i * 3] = c[0]; p[i * 3 + 2] = c[1]; }
      if (!glass) p[i * 3 + 2] = f.tuck(p[i * 3], y, p[i * 3 + 2]);
    }
  }
  for (let t = 0; t < idx.length; t += 3) if (!(hid[idx[t]] === 2 && hid[idx[t + 1]] === 2 && hid[idx[t + 2]] === 2)) out.push(t / 3);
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
