// Shapes one real car out of another: a detailed car file is bent until length, width, height, wheels, windscreen, roof and tail lie where the
// real car of a recipe (src/game/carbook.ts) has them. Every part goes through the same map, so doors, cabin, hinges and seats stay together.
import * as THREE from 'three';
import BASES from '../../data/config/carbase.json' with { type: 'json' };
import type { CarShape } from './carmodel.ts';

/** What tools/export/carbase.py measured: z from tail to nose, `top` the height on the middle line every 5 cm; screen and back: [z, y] below and above. */
export interface Base { z: [number, number]; wide: number; high: number; front: number; rear: number; track: number; tyre: number; axle: number; screen: [number, number][]; back: [number, number][] | null; belt: number; top: number[] }
/** The real car, in metres. Points are given from the front axle, backwards is minus. */
export interface Sizes {
  long: number; wide: number; high: number; axles: number; tyre: number;
  /** From the front axle to the nose. */ nose: number;
  /** Foot and top of the windscreen, behind the front axle. */ screen?: [number, number]; /** Top and foot of the rear window, in front of the tail. */ back?: [number, number];
  /** Heights: foot of the windscreen, edge of the bonnet in front, foot of the rear window, edge of the tail. */ cowl?: number; bonnet?: number; deck?: number; tail?: number;
}

/** A monotone curve through the points, so that nothing folds and no dent runs over the body. */
export function curve(x: readonly number[], y: readonly number[]): (v: number) => number {
  const n = x.length, d: number[] = [], m: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  return (v) => {
    if (v <= x[0]) return y[0] + (v - x[0]) * m[0]; if (v >= x[n - 1]) return y[n - 1] + (v - x[n - 1]) * m[n - 1];
    let i = 0; while (v > x[i + 1]) i++;
    const h = x[i + 1] - x[i], t = (v - x[i]) / h, u = 1 - t;
    return y[i] * (1 + 2 * t) * u * u + h * m[i] * t * u * u + y[i + 1] * t * t * (3 - 2 * t) - h * m[i + 1] * t * t * u;
  };
}
/** Always a little further than the one before: a pane that stands upright must not divide by nothing. */
const rising = (v: number[]) => { for (let i = 1; i < v.length; i++) v[i] = Math.max(v[i], v[i - 1] + 0.02); return v; };
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Remake {
  /** The four curves along the car, every centimetre: z below, z above, height of the middle line, how much it is raised. */
  private readonly t: Float32Array;
  private readonly from: number;
  private readonly b: Base;
  private readonly kx: number;
  private readonly sizes: Sizes;
  readonly tyre: number;
  /** Where the axles come to stand. */
  readonly axles: { front: number; rear: number };

  constructor(base: string, sizes: Sizes) {
    this.sizes = sizes; const b = this.b = (BASES as unknown as Record<string, Base>)[base], r = sizes;
    const mid = (r.long / 2 - r.nose), front = mid, rear = front - r.axles, z0 = -r.long / 2, z1 = r.long / 2, kt = r.tyre / b.tyre, k = r.axles / (b.front - b.rear), up = r.high / b.high;
    this.tyre = r.tyre; this.axles = { front, rear }; this.kx = r.wide / b.wide;
    // Below: the wheel arches keep their round shape, what lies between and beyond them stretches.
    const R = b.tyre * 1.14, Q = r.tyre * 1.14, a = (z: number, c: number, d: number) => Math.min(Math.max(z, c), d);
    const n0 = b.z[0], n1 = b.z[1], inB = [n0, a(b.rear - R, n0 + 0.12, 9), b.rear + R, b.front - R, a(b.front + R, -9, n1 - 0.12), n1], inR = [z0, a(rear - Q, z0 + 0.12, 9), rear + Q, front - Q, a(front + Q, -9, z1 - 0.12), z1];
    const low = curve(rising(inB), rising(inR));
    // Above: windscreen, roof and rear window.
    const back = b.back ?? [[n0 + 0.12, b.belt], [n0 + 0.2, b.high * 0.94]], s = b.screen, own = (z: number) => front + (z - b.front) * k;
    const cowl = r.screen ? front - r.screen[0] : own(s[0][0]), header = r.screen ? front - r.screen[1] : own(s[1][0]);
    const foot = r.back ? z0 + r.back[1] : z0 + (back[0][0] - n0) * (z0 - rear) / (n0 - b.rear), head = r.back ? z0 + r.back[0] : foot + (back[1][0] - back[0][0]) * k;
    const high = curve(rising([n0, back[0][0], back[1][0], s[1][0], s[0][0], n1]), rising([z0, foot, head, header, cowl, z1]));
    // Heights along the middle: as in the file, raised or lowered at the places that the recipe names.
    const tops = b.top, at = (z: number) => { const v = Math.min(tops.length - 1.001, Math.max(0, (z - n0) / 0.05)), i = Math.floor(v); return tops[i] + (tops[i + 1] - tops[i]) * (v - i); };
    const soft = tops.map((_, i) => { let q = 0, w = 0; for (let e = -3; e <= 3; e++) { const t = tops[Math.min(tops.length - 1, Math.max(0, i + e))], g = 4 - Math.abs(e); q += t * g; w += g; } return q / w; });
    const top = (z: number) => { const v = Math.min(soft.length - 1.001, Math.max(0, (z - n0) / 0.05)), i = Math.floor(v); return soft[i] + (soft[i + 1] - soft[i]) * (v - i); };
    const want = (y: number | undefined, z: number) => (y === undefined ? up : y / Math.max(0.3, at(z)));
    const edge = n1 - 0.32, end = n0 + 0.14, roof = up;
    const raise = curve(rising([n0, end + 0.02, back[0][0] + 0.06, back[1][0] - 0.02, s[1][0] + 0.02, s[0][0], edge, n1]),
      [want(r.tail, end), want(r.tail, end), want(r.deck, back[0][0]), roof, roof, want(r.cowl, s[0][0]), want(r.bonnet, edge), want(r.bonnet, edge)]);
    this.kt = kt; this.from = n0 - 0.3;
    const n = Math.ceil((n1 - n0 + 0.6) * 100) + 2; this.t = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const z = this.from + i / 100; this.t.set([low(z), high(z), top(z), raise(z)], i * 4); }
  }
  private readonly kt: number;

  /** One point, in place. */
  point(p: THREE.Vector3): THREE.Vector3 {
    const { b, t } = this, v = Math.min(t.length / 4 - 1.001, Math.max(0, (p.z - this.from) * 100)), i = Math.floor(v), f = v - i, o = i * 4, q = (k: number) => t[o + k] + (t[o + k + 4] - t[o + k]) * f;
    const over = smooth(b.belt * 0.62, b.belt * 1.02, p.y), low = q(0), z = low + (q(1) - low) * over;
    // Up to the axle the tyre sets the height, from there to the top line it is shared out.
    const top = q(2), axle = b.axle, y1 = top * q(3), y0 = axle * this.kt, y = p.y <= axle ? p.y * this.kt : y0 + (p.y - axle) * ((y1 - y0) / Math.max(0.2, top - axle));
    return p.set(p.x * this.kx, y, z);
  }

  /** The numbers that come with a car file: wheels, box, seat, steering wheel, hinges. */
  frame<T extends CarShape & { hinge?: Record<string, number[]> }>(s: T): T {
    const v = new THREE.Vector3(), move = (p: readonly number[]) => { this.point(v.set(p[0], p[1], p[2])); return [v.x, v.y, v.z, ...p.slice(3)]; }, { front, rear } = this.axles, x = s.wheels.fl[0] * this.kx, w = (x1: number, z: number): [number, number, number] => [x1, this.tyre, z];
    const r = this.sizes, bb = [-r.wide / 2, 0, -r.long / 2, r.wide / 2, r.high, r.long / 2];
    return { ...s, wheels: { fl: w(x, front), fr: w(-x, front), rl: w(x, rear), rr: w(-x, rear) }, tireR: this.tyre, bb, eye: move(s.eye), ...(s.steer && { steer: move(s.steer) }), ...(s.hinge && { hinge: Object.fromEntries(Object.entries(s.hinge).map(([k, h]) => [k, move(h)])) }) } as T;
  }

  /** Every point of a shape, with the directions of its surface. */
  shape(g: THREE.BufferGeometry) {
    const p = g.getAttribute('position'), n = g.getAttribute('normal') as THREE.BufferAttribute | undefined, a = new THREE.Vector3(), e = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], o = new THREE.Vector3(), N = new THREE.Vector3(), H = 0.004, m = new THREE.Matrix3();
    for (let i = 0; i < p.count; i++) {
      a.fromBufferAttribute(p, i); o.copy(a); this.point(a); p.setXYZ(i, a.x, a.y, a.z);
      if (!n) continue;
      N.fromBufferAttribute(n, i);
      e[0].set(this.kx, 0, 0); e[1].copy(o); e[1].y += H; this.point(e[1]).sub(a).divideScalar(H); e[2].copy(o); e[2].z += H; this.point(e[2]).sub(a).divideScalar(H);
      m.set(e[0].x, e[1].x, e[2].x, e[0].y, e[1].y, e[2].y, e[0].z, e[1].z, e[2].z); if (Math.abs(m.determinant()) < 1e-6) continue;
      N.applyMatrix3(m.invert().transpose()).normalize(); n.setXYZ(i, N.x, N.y, N.z);
    }
    p.needsUpdate = true; if (n) n.needsUpdate = true;
  }
}
