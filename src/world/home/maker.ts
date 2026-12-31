// Makes one piece of furniture out of simple shapes. In its own frame x runs along the wall, y up and z out into the room; it stands at x = 0 with its back at z = 0.
import type { Paint, Stuff, V } from './paint.ts';

export interface Spot { u: number; v: number; nu: number; nv: number }

export class Maker {
  /** Floor under this piece, metres above the floor of the house. */
  z = 0;
  private s: Spot = { u: 0, v: 0, nu: 0, nv: 1 };
  readonly paint: Paint;
  readonly fine: boolean;
  constructor(paint: Paint, fine: boolean) { this.paint = paint; this.fine = fine;}

  stand(s: Spot, z: number) { this.s = s; this.z = z; }
  at(x: number, y: number, z: number): V { const s = this.s; return [s.u - s.nv * x + s.nu * z, s.v + s.nu * x + s.nv * z, this.z + y]; }
  way(x: number, y: number, z: number): V { const s = this.s; return [-s.nv * x + s.nu * z, s.nu * x + s.nv * z, y]; }

  quad(pts: [number, number, number][], n: [number, number, number], m: Stuff, map?: [number, number][]) {
    const nn = this.way(...n), to = pts.map((p) => this.at(...p)); let i = 0;
    if (!map) { this.paint.face(to, m, undefined, nn); return; }
    const own = new Map(to.map((q) => [q, map[i++]])); this.paint.face(to, m, (q) => own.get(q) ?? [0, 0], nn);
  }

  /** A block: middle x, bottom y, middle z, sizes. The picture follows its faces in metres. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, m: Stuff, sides = 'lrtbfk') {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, t = y + h;
    if (sides.includes('f')) this.quad([[a, y, e], [b, y, e], [b, t, e], [a, t, e]], [0, 0, 1], m, [[a, y], [b, y], [b, t], [a, t]]);
    if (sides.includes('k')) this.quad([[a, y, c], [b, y, c], [b, t, c], [a, t, c]], [0, 0, -1], m, [[a, y], [b, y], [b, t], [a, t]]);
    if (sides.includes('l')) this.quad([[a, y, c], [a, y, e], [a, t, e], [a, t, c]], [-1, 0, 0], m, [[c, y], [e, y], [e, t], [c, t]]);
    if (sides.includes('r')) this.quad([[b, y, c], [b, y, e], [b, t, e], [b, t, c]], [1, 0, 0], m, [[c, y], [e, y], [e, t], [c, t]]);
    if (sides.includes('t')) this.quad([[a, t, c], [b, t, c], [b, t, e], [a, t, e]], [0, 1, 0], m, [[a, c], [b, c], [b, e], [a, e]]);
    if (sides.includes('b')) this.quad([[a, y, c], [b, y, c], [b, y, e], [a, y, e]], [0, -1, 0], m, [[a, c], [b, c], [b, e], [a, e]]);
  }

  /** A block with round edges, for cushions, mattresses and porcelain; `lean` tips it back, radians. */
  soft(x: number, y: number, z: number, w: number, h: number, d: number, r: number, m: Stuff, lean = 0) {
    const n = this.fine ? 3 : 1, k = Math.min(r, w / 2, h / 2, d / 2), c = Math.cos(lean), s = Math.sin(lean), H = [w / 2 - k, h / 2 - k, d / 2 - k];
    // Each side is a grid whose rim is wound round the edge.
    const line = (half: number) => { const l: [number, number][] = []; for (let i = 0; i <= n; i++) l.push([-half, -1 + i / n]); for (let i = 0; i <= n; i++) l.push([half, i / n]); return l; };
    for (const [ax, sign] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]] as const) {
      const p = (ax + 1) % 3, q = (ax + 2) % 3, L = line(H[p]), M = line(H[q]), rows: number[][] = [];
      for (const [pa, ea] of L) rows.push(M.map(([qa, eb]) => {
        const dir = [0, 0, 0]; dir[ax] = sign; dir[p] = ea; dir[q] = eb; const l = Math.hypot(dir[0], dir[1], dir[2]), e = dir.map((v) => v / l), o = [0, 0, 0]; o[ax] = sign * H[ax]; o[p] = pa; o[q] = qa;
        const v = o.map((v, i) => v + e[i] * k), Y = v[1] * c + v[2] * s, Z = v[2] * c - v[1] * s, ny = e[1] * c + e[2] * s, nz = -e[1] * s + e[2] * c;
        return this.paint.corner(this.at(x + v[0], y + h / 2 + Y, z + Z), this.way(e[0], ny, nz), m, v[p], v[q]);
      }));
      for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < M.length - 1; j++) { const a = rows[i][j], b = rows[i + 1][j], f = rows[i + 1][j + 1], g = rows[i][j + 1]; if (sign > 0) { this.paint.tri(a, b, f); this.paint.tri(a, f, g); } else { this.paint.tri(a, f, b); this.paint.tri(a, g, f); } }
    }
  }

  /** An upright round shape: radius below and above. */
  round(x: number, y: number, z: number, r: number, h: number, m: Stuff, r2 = r, lid = true) {
    const n = this.fine ? 14 : 8, a: number[] = [], b: number[] = [], up = (r - r2) / (h || 1), l = Math.hypot(1, up);
    for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), w = this.way(c / l, up / l, s / l), g = t * Math.max(r, r2); a.push(this.paint.corner(this.at(x + c * r, y, z + s * r), w, m, g, 0)); b.push(this.paint.corner(this.at(x + c * r2, y + h, z + s * r2), w, m, g, h)); }
    for (let i = 0; i < n; i++) { this.paint.tri(a[i], b[i + 1], a[i + 1]); this.paint.tri(a[i], b[i], b[i + 1]); }
    if (!lid || r2 < 0.004) return;
    const mid = this.paint.corner(this.at(x, y + h, z), this.way(0, 1, 0), m, 0, 0), rim: number[] = []; for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI * 2; rim.push(this.paint.corner(this.at(x + Math.cos(t) * r2, y + h, z + Math.sin(t) * r2), this.way(0, 1, 0), m, Math.cos(t) * r2, Math.sin(t) * r2)); }
    for (let i = 0; i < n; i++) this.paint.tri(mid, rim[i + 1], rim[i]);
  }

  /** Four legs of a table or chair. */
  legs(w: number, d: number, z: number, h: number, t: number, m: Stuff, x = 0) { for (const a of [-1, 1]) for (const b of [-1, 1]) this.box(x + a * (w / 2 - t), 0, z + b * (d / 2 - t), t, h, t, m, 'lrfk'); }

  /** A leaf seen from both sides: from a point out along (dx, dz), bending down. */
  leaf(x: number, y: number, z: number, dx: number, dz: number, long: number, wide: number, rise: number, m: Stuff) {
    const l = Math.hypot(dx, dz) || 1, a = dx / l, b = dz / l, px = -b * wide, pz = a * wide, mx = x + a * long * 0.5, mz = z + b * long * 0.5, my = y + rise, ex = x + a * long, ez = z + b * long, ey = y + rise * 0.55;
    for (const n of [1, -1]) { this.quad([[x, y, z], [mx + px, my - wide * 0.3, mz + pz], [mx, my, mz]], [0, n, 0], m); this.quad([[x, y, z], [mx, my, mz], [mx - px, my - wide * 0.3, mz - pz]], [0, n, 0], m); this.quad([[mx, my, mz], [mx + px, my - wide * 0.3, mz + pz], [ex, ey, ez]], [0, n, 0], m); this.quad([[mx, my, mz], [ex, ey, ez], [mx - px, my - wide * 0.3, mz - pz]], [0, n, 0], m); }
  }
}
