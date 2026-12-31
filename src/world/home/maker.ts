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

  /** A block: middle x, bottom y, middle z, sizes. The picture follows its faces in metres, the grain of wood its longest side.
   *  Close to, no edge in a house is sharp: on fine devices the edges between the drawn sides are taken off. An x in `sides` keeps them. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, m: Stuff, sides = 'lrtbfk') {
    const H = [w / 2, h / 2, d / 2], C = [x, y + h / 2, z], small = Math.min(w, h, d), cut = this.fine && small > 0.011 && !sides.includes('x') ? Math.min(0.007, small * 0.22) : 0;
    const has = (a: number, s: number) => sides.includes('lrbtkf'[a * 2 + (s > 0 ? 1 : 0)]), grain = m.look === 'wood' || m.look === 'metal', shift = grain ? (x * 3.7 + y * 1.9 + z * 2.3) % 1 : 0, id = new Map<string, number>(), key = (a: number, s: number, i: number, j: number) => `${a}${s}${i}${j}`;
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      if (!has(a, s)) continue;
      const p = (a + 1) % 3, q = (a + 2) % 3, n = this.way(a === 0 ? s : 0, a === 1 ? s : 0, a === 2 ? s : 0), [e, g] = a === 0 ? [2, 1] : a === 1 ? [0, 2] : [0, 1], turn = grain && H[e] > H[g];
      const put = (i: number, j: number) => { const v = [0, 0, 0]; v[a] = C[a] + s * H[a]; v[p] = C[p] + i * (H[p] - (has(p, i) ? cut : 0)); v[q] = C[q] + j * (H[q] - (has(q, j) ? cut : 0)); const k = this.paint.corner(this.at(v[0], v[1], v[2]), n, m, (turn ? v[g] : v[e]) + shift, turn ? v[e] : v[g]); id.set(key(a, s, i, j), k); return k; };
      const c = [put(-1, -1), put(1, -1), put(1, 1), put(-1, 1)]; this.side(s > 0, c[0], c[1], c[2], c[3]);
    }
    if (!cut) return;
    for (let a = 0; a < 3; a++) { const b = (a + 1) % 3; for (const s of [-1, 1]) for (const t of [-1, 1]) if (has(a, s) && has(b, t)) this.side(s * t > 0, id.get(key(a, s, t, -1))!, id.get(key(b, t, -1, s))!, id.get(key(b, t, 1, s))!, id.get(key(a, s, t, 1))!); }
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) if (has(0, i) && has(1, j) && has(2, k)) { const a = id.get(key(0, i, j, k))!, b = id.get(key(1, j, k, i))!, c = id.get(key(2, k, i, j))!; if (i * j * k > 0) this.paint.tri(a, b, c); else this.paint.tri(a, c, b); }
  }
  /** Four corners as two triangles; `front`: already counter-clockwise from outside. */
  side(front: boolean, a: number, b: number, c: number, d: number) { const t = this.paint; if (front) { t.tri(a, b, c); t.tri(a, c, d); } else { t.tri(a, c, b); t.tri(a, d, c); } }

  /** A block with round edges, for cushions, mattresses and porcelain; `lean` tips it back, radians. What is round enough to be stuffed bulges a little. */
  soft(x: number, y: number, z: number, w: number, h: number, d: number, r: number, m: Stuff, lean = 0, puff = r >= 0.055 ? Math.min(0.022, Math.min(w, h, d) * 0.13) : 0) {
    const n = this.fine && r > 0.034 ? 2 : 1, k = Math.min(r, w / 2, h / 2, d / 2), c = Math.cos(lean), s = Math.sin(lean), H = [w / 2 - k, h / 2 - k, d / 2 - k], full = this.fine ? puff : 0;
    // Each side is a grid whose rim is wound round the edge.
    const line = (half: number) => { const l: [number, number][] = []; for (let i = 0; i <= n; i++) l.push([-half, -1 + i / n]); if (full) for (const t of [0]) l.push([half * t, 0]); for (let i = 0; i <= n; i++) l.push([half, i / n]); return l; }, hill = (t: number, half: number) => (half > 0.01 ? 1 - (t / half) ** 2 : 0);
    for (const [ax, sign] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]] as const) {
      const p = (ax + 1) % 3, q = (ax + 2) % 3, L = line(H[p]), M = line(H[q]), rows: number[][] = [];
      for (const [pa, ea] of L) rows.push(M.map(([qa, eb]) => {
        const dir = [0, 0, 0]; dir[ax] = sign; dir[p] = ea; dir[q] = eb; const l = Math.hypot(dir[0], dir[1], dir[2]), e = dir.map((v) => v / l), o = [0, 0, 0]; o[ax] = sign * H[ax]; o[p] = pa; o[q] = qa;
        const v = o.map((v, i) => v + e[i] * k), hp = hill(pa, H[p]), hq = hill(qa, H[q]);
        if (full && hp > 0 && hq > 0) { v[ax] += sign * full * hp * hq; e[p] += (full * 2 * pa * hq) / H[p] ** 2; e[q] += (full * 2 * qa * hp) / H[q] ** 2; const t = Math.hypot(e[0], e[1], e[2]); e.forEach((f, i) => { e[i] = f / t; }); }
        const Y = v[1] * c + v[2] * s, Z = v[2] * c - v[1] * s, ny = e[1] * c + e[2] * s, nz = -e[1] * s + e[2] * c;
        return this.paint.corner(this.at(x + v[0], y + h / 2 + Y, z + Z), this.way(e[0], ny, nz), m, v[p], v[q]);
      }));
      for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < M.length - 1; j++) this.side(sign > 0, rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]);
    }
  }

  /** A shape from the lathe: radius and height of its outline from below upwards; `sx` and `sz` press it into an oval. */
  turned(x: number, y: number, z: number, line: readonly (readonly [number, number])[], m: Stuff, sx = 1, sz = 1) {
    const most = Math.max(...line.map((q) => q[0])), n = this.fine ? (most > 0.12 ? 20 : most > 0.05 ? 14 : 9) : 9, rows = line.map(([r, h], i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], dr = b[0] - a[0], dh = b[1] - a[1], l = Math.hypot(dr, dh) || 1, out = dh / l, up = -dr / l, row: number[] = [];
      for (let j = 0; j <= n; j++) { const t = (j / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), nx = (c * out) / sx, nz = (s * out) / sz, k = Math.hypot(nx, up, nz) || 1; row.push(this.paint.corner(this.at(x + c * r * sx, y + h, z + s * r * sz), this.way(nx / k, up / k, nz / k), m, t * 0.15, h)); }
      return row;
    });
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n; j++) this.side(false, rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
  }

  /** A bent rod through some points: taps, handles, legs of chairs. `end`: radius at its last point. */
  tube(pts: readonly (readonly [number, number, number])[], r: number, m: Stuff, end = r) {
    const n = this.fine ? (r > 0.012 ? 7 : 5) : 4, rows = pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(t[0], t[1], t[2]) || 1, f = t.map((v) => v / l), up = Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const u = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]], ul = Math.hypot(u[0], u[1], u[2]); u.forEach((v, j) => { u[j] = v / ul; });
      const w = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]], R = r + ((end - r) * i) / Math.max(1, pts.length - 1), row: number[] = [];
      for (let j = 0; j <= n; j++) { const g = (j / n) * Math.PI * 2, c = Math.cos(g), s = Math.sin(g), v = [0, 1, 2].map((k) => u[k] * c + w[k] * s); row.push(this.paint.corner(this.at(p[0] + v[0] * R, p[1] + v[1] * R, p[2] + v[2] * R), this.way(v[0], v[1], v[2]), m, g * R, i * 0.1)); }
      return row;
    });
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n; j++) this.side(true, rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
  }

  /** A blanket over a block: its top is at y, it hangs `down` over the sides and over the edge at the far end, in folds. */
  drape(x: number, y: number, z0: number, z1: number, w: number, down: number, m: Stuff, front = true) {
    const n = this.fine ? (front ? 20 : 14) : 8, far = front ? down : 0, W = w / 2, P: number[][][] = [];
    for (let i = 0; i <= n; i++) { const row: number[][] = []; for (let j = 0; j <= n; j++) {
      const s = (W + down) * ((2 * i) / n - 1), t = z0 + (z1 - z0 + far) * (j / n), over = Math.max(0, Math.abs(s) - W, t - z1), side = Math.abs(s) - W, soft = Math.min(1, over / 0.05), fold = 0.014 * Math.sin((side > t - z1 ? t : s) * 17 + 1.3 * i * 0.1) * Math.min(1, over / 0.12), out = 0.03 * soft + fold;
      const bump = over > 0 ? 0 : 0.007 * Math.sin(s * 6.3 + t * 3.1) + 0.006 * Math.sin(t * 8.7 - s * 4.2);
      row.push([x + Math.sign(s) * (Math.min(Math.abs(s), W) + (side > 0 ? out : 0)), y - Math.max(0, over - 0.02) + bump, Math.min(t, z1) + (t > z1 ? out : 0)]);
    } P.push(row); }
    const id = P.map((row, i) => row.map((v, j) => {
      const a = P[Math.min(n, i + 1)][j], b = P[Math.max(0, i - 1)][j], c = P[i][Math.min(n, j + 1)], d = P[i][Math.max(0, j - 1)], e = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], f = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
      const g = [f[1] * e[2] - f[2] * e[1], f[2] * e[0] - f[0] * e[2], f[0] * e[1] - f[1] * e[0]], l = Math.hypot(g[0], g[1], g[2]), k = l > 1e-7 ? 1 / l : 0;
      return this.paint.corner(this.at(v[0], v[1], v[2]), k ? this.way(g[0] * k, g[1] * k, g[2] * k) : this.way(0, 1, 0), m, (W + down) * ((2 * i) / n), z0 + (z1 - z0 + far) * (j / n));
    }));
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) this.side(false, id[i][j], id[i + 1][j], id[i + 1][j + 1], id[i][j + 1]);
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

  /** A leaf seen from both sides: from a point out along (dx, dz), rising and bending over. */
  leaf(x: number, y: number, z: number, dx: number, dz: number, long: number, wide: number, rise: number, m: Stuff) {
    const l = Math.hypot(dx, dz) || 1, a = dx / l, b = dz / l, n = this.fine ? (long > 0.15 ? 5 : 3) : 2;
    for (const f of [1, -1]) {
      const rows: number[][] = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n, o = long * t, h = y + rise * (1.9 * t - 1.25 * t * t), g = (rise * (1.9 - 2.5 * t)) / long, k = Math.hypot(1, g), half = wide * Math.sin(Math.PI * Math.min(0.98, 0.08 + t * 0.92)) ** 0.8, up = this.way((-a * g * f) / k, f / k, (-b * g * f) / k);
        // The two halves rise a little from the rib between them.
        rows.push([-1, 0, 1].map((s) => this.paint.corner(this.at(x + a * o - b * half * s, h + Math.abs(s) * half * 0.35, z + b * o + a * half * s), up, m, half * s, o)));
      }
      for (let i = 0; i < n; i++) for (const s of [0, 1]) this.side(f < 0, rows[i][s], rows[i + 1][s], rows[i + 1][s + 1], rows[i][s + 1]);
    }
  }
}
