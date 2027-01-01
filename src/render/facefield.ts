// The front or the back of a car seen straight on, as a map of how far out its surface lies: new lamps, grilles and bumpers are drawn onto it.
import * as THREE from 'three';

export interface Skin { g: THREE.BufferGeometry; part: Uint8Array; glass: boolean }

export class Field {
  /** Metres out, along z times `to`. */
  private far: Float32Array<ArrayBuffer>;
  private readonly part: Uint8Array;
  /** The way the car's own surface faces, and how much that counts: all at the rim, nothing 5 cells in. No seam shows. */
  private readonly own: Float32Array; private readonly rim: Float32Array;
  /** Here the surface faces the looker. */
  private readonly ok: Uint8Array;
  /** 0 at the edge of the face and beyond, 1 from two cells in: how deep something may lie in it there. */
  private readonly room: Float32Array;
  readonly low: number;
  /** Nothing further back than this, along z times `to`, has to do with the face. */
  readonly back: number;
  /** Where the window begins. */
  readonly sill: number;
  readonly high: number;

  /** `to`: 1 the front, -1 the back; `half`: half the width; from `y0` up to `y1`. */
  constructor(skins: readonly Skin[], readonly to: 1 | -1, readonly half: number, private readonly y0: number, private readonly y1: number, end: number, /** How far back it may go: up to the wheel arch. */ deep: number, /** Beside the window too: for lamps that climb up the corners. */ tall: boolean, /** Columns and rows. */ private readonly nx = 73, private readonly ny = 49, /** A corner of the car (corners.ts): how many cells its holes close over, and what belongs to it. */ corner: { close: number; within: (x: number, y: number, z: number, part: number) => boolean } | null = null, /** The corners are clean bodywork already: there the face follows them as they are. */ clean = false) {
    this.back = end - deep - 0.1; const NX = nx, NY = ny, far = this.far = new Float32Array(NX * NY).fill(-99), part = this.part = new Uint8Array(NX * NY), own = this.own = new Float32Array(NX * NY * 3); this.rim = new Float32Array(NX * NY); this.ok = new Uint8Array(NX * NY); this.room = new Float32Array(NX * NY);
    const near = corner?.close ?? (NX > 50 ? 5 : 2), pane = new Uint8Array(NX * NY), dx = (half * 2) / (NX - 1), dy = (y1 - y0) / (NY - 1), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (const s of skins) {
      const p = s.g.getAttribute('position'), nr = s.g.getAttribute('normal'), idx = s.g.index!;
      for (let t = 0; t < idx.count; t += 3) {
        a.fromBufferAttribute(p, idx.getX(t)); if (a.z * to < end - (corner ? deep : 0.75)) continue;
        b.fromBufferAttribute(p, idx.getX(t + 1)); c.fromBufferAttribute(p, idx.getX(t + 2));
        const x0 = Math.max(0, Math.ceil((Math.min(a.x, b.x, c.x) + half) / dx)), x1 = Math.min(NX - 1, Math.floor((Math.max(a.x, b.x, c.x) + half) / dx)), r0 = Math.max(0, Math.ceil((Math.min(a.y, b.y, c.y) - y0) / dy)), r1 = Math.min(NY - 1, Math.floor((Math.max(a.y, b.y, c.y) - y0) / dy));
        const d = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y); if (Math.abs(d) < 1e-9) continue;
        for (let j = r0; j <= r1; j++) for (let i = x0; i <= x1; i++) {
          const x = i * dx - half, y = y0 + j * dy, u = ((b.y - c.y) * (x - c.x) + (c.x - b.x) * (y - c.y)) / d, v = ((c.y - a.y) * (x - c.x) + (a.x - c.x) * (y - c.y)) / d;
          if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
          const z = (u * a.z + v * b.z + (1 - u - v) * c.z) * to, k = j * NX + i; if (z > far[k]) { if (nr) for (let e = 0; e < 3; e++) own[k * 3 + e] = nr.getComponent(idx.getX(t), e) * u + nr.getComponent(idx.getX(t + 1), e) * v + nr.getComponent(idx.getX(t + 2), e) * (1 - u - v); far[k] = z; part[k] = to > 0 && !corner ? 0 : s.part[t / 3]; /* the bonnet begins behind the lamps */ pane[k] = s.glass ? 1 : 0; }
        }
      }
    }
    // The window begins here; glass further down belongs to the old lamps.
    let sill = 0; const inner = (j: number) => { for (let i = Math.ceil(NX * 0.3); i < NX * 0.7; i++) if (pane[j * NX + i]) return true; return false; }; while (sill < NY && !(inner(sill) && inner(Math.min(NY - 1, sill + 1)))) sill++;
    pane.fill(0, 0, Math.max(0, sill - 1) * NX); this.sill = y0 + (sill - 1) * dy;
    // Slits, lamps and grilles of the old face close: the largest within 5 cm, and back again.
    const raw = far.slice(), over = (f: Float32Array, n: number, best: (a: number, b: number) => number): Float32Array<ArrayBuffer> => { let q: Float32Array<ArrayBuffer> = f.slice(); for (let e = 0; e < n; e++) { const o = q.slice(); for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i; for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (i + x >= 0 && i + x < NX && j + y >= 0 && j + y < NY) o[k] = best(o[k], q[k + y * NX + x]); } q = o; } return q; };
    let f = over(over(raw, near, Math.max), near, Math.min);
    const calm = (f: Float32Array<ArrayBuffer>, n: number) => { for (let e = 0; e < n; e++) { const o = f.slice(); for (let j = 1; j < NY - 1; j++) for (let i = 1; i < NX - 1; i++) { const k = j * NX + i; if (f[k] < -50) continue; let s = f[k] * 2, w = 2; for (const q of [k - 1, k + 1, k - NX, k + NX]) if (f[q] > -50 && Math.abs(f[q] - f[k]) < 0.12) { s += f[q]; w++; } o[k] = s / w; } f = o; } return f; };
    f = calm(f, near + 2);
    // Below the lamps the face follows the corners; beside the lamps it goes straight on, for the lamps to lie on, and ends where it leaves the body.
    const gone = new Uint8Array(f.length);
    if (clean) { const own = calm(raw.slice(), 2); for (let k = 0; k < f.length; k++) if (raw[k] > -50) { const w = THREE.MathUtils.smoothstep(Math.abs((k % NX) / (NX - 1) - 0.5) * 2, 0.62, 0.8); f[k] += (own[k] - f[k]) * w * (1 - THREE.MathUtils.smoothstep(k / f.length, 0.42, 0.52)); if (w > 0.5 && f[k] - own[k] > 0.025) gone[k] = 1; }
      for (let k = 0; k < f.length; k++) { const i = k % NX, u = Math.abs(i / (NX - 1) - 0.5) * 2; if (u > 0.7 && k < f.length * 0.55 && Math.abs(f[k - i + Math.min(NX - 1, i + 1)] - f[k - i + Math.max(0, i - 1)]) > dx * 3.4) gone[k] = 1; } }
    for (let k = 0; k < f.length; k++) f[k] = f[k] + 0.004;
    // Where the lamps are it may be steeper.
    const mid = (i: number, j: number) => j > NY * 0.4 && Math.abs(i / (NX - 1) - 0.5) < 0.45;
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i, l = f[j * NX + Math.max(0, i - 1)], r = f[j * NX + Math.min(NX - 1, i + 1)], u = f[Math.min(NY - 1, j + 1) * NX + i], w = f[Math.max(0, j - 1) * NX + i];
      this.ok[k] = !gone[k] && f[k] > end - deep && !pane[k] && raw[k] > -50 && Math.abs(r - l) < dx * 2 * (mid(i, j) ? 5 : clean ? 1.7 : 2.8) && Math.abs(u - w) < dy * 2 * (mid(i, j) ? 5 : 2.4) ? 1 : 0;
    }
    const inside = () => { if (corner) for (let k = 0; k < f.length; k++) if (!corner.within((k % NX) * dx - half, y0 + Math.floor(k / NX) * dy, f[k], part[k])) this.ok[k] = 0; };
    inside();
    // No holes and no bays: what lies within 9 cm of the face on both sides belongs to it, but for windows.
    const grow = (from: Uint8Array, v: number) => { const o = from.slice(); for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + x, b = j + y; if (from[j * NX + i] === v && a >= 0 && a < NX && b >= 0 && b < NY) o[b * NX + a] = v; } return o; };
    let m = this.ok.slice(); for (let e = 0; e < near; e++) m = grow(m, 1); for (let e = 0; e < near; e++) m = grow(m, 0);
    for (let k = 0; k < m.length; k++) if (m[k] && !gone[k] && !pane[k] && f[k] > end - deep && raw[k] > f[k] - 0.16) this.ok[k] = 1;
    this.patch(f, pane); inside();
    // Both sides alike, and nothing that hangs on by a corner.
    if (!corner) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i, m = j * NX + NX - 1 - i; if (!this.ok[m]) this.ok[k] = 0; if (i < NX / 2) f[k] = f[m] = Math.max(f[k], f[m]); }
    if (clean) this.patch(f, pane);
    // It ends below the window: round the glass the car keeps its own frame.
    for (let j = Math.max(0, sill - 1); j < NY; j++) for (let i = 0; i < NX; i++) if (!tall || Math.abs(i / (NX - 1) - 0.5) < 0.4) this.ok[j * NX + i] = 0;
    // One cell less all round, also where the map itself ends: the side of the car.
    const less = (from: Uint8Array) => { const o = grow(from, 0); for (let j = 0; j < NY; j++) o[j * NX] = o[j * NX + NX - 1] = 0; return o; };
    // The face of a car is one large swelling: what is left of the old grille and lamps in the middle of it would be a dent. Towards its edge it stays what it was.
    const flat = calm(f, corner ? near : near * 7); let core = this.ok.slice(); const far2 = near * 2; for (let e = 1; e <= far2; e++) { core = less(core); for (let k = 0; k < f.length; k++) if (core[k]) f[k] += (flat[k] - f[k]) / (far2 - e + 1); }
    this.far = f; let deepIn = this.ok.slice(); const rim = this.rim; for (let e = 5; e > 0; e--) { const o = less(deepIn); for (let k = 0; k < o.length; k++) if (deepIn[k] && !o[k]) rim[k] = e / 5; deepIn = o; }
    for (let k = 0; k < f.length; k++) if (rim[k] && Math.abs(raw[k] - f[k]) < 0.03) f[k] += (raw[k] + 0.0015 - f[k]) * rim[k]; else if (rim[k]) rim[k] = 0;
    let edge = this.ok.slice(); for (let e = 0; e < 3; e++) { for (let k = 0; k < edge.length; k++) if (edge[k]) this.room[k] = e / 2; edge = less(edge); }
    const axis = (NX - 1) / 2, col = (j: number) => this.ok[j * NX + axis] + this.ok[j * NX + axis - Math.round(NX / 9)] > 0;
    let lo = 0; while (lo < NY - 1 && !col(lo)) lo++; let hi = NY - 1; while (hi > lo && !col(hi)) hi--;
    this.low = y0 + lo * dy; this.high = y0 + hi * dy;
    // Beyond its edge the map goes on as the nearest known place, round the corner as it bends there.
    for (let e = 0; e < 40; e++) { let holes = 0; const o = this.far.slice(); for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i; if (o[k] > -50) continue; holes++; for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (i + x >= 0 && i + x < NX && j + y >= 0 && j + y < NY && o[k + y * NX + x] > -50) { const near = o[k + y * NX + x], on = i + 2 * x >= 0 && i + 2 * x < NX ? o[k + 2 * x] : near; this.far[k] = near - (x && on > -50 ? Math.min(dx * 1.3, Math.max(0.004, on - near)) : y < 0 && clean && to > 0 ? dy * 1.6 : 0.004); break; } } if (!holes) break; }
  }

  /** What is shut in on all sides by the face or by a window, like the bed of an old lamp, is covered too, level with what is round it. */
  private patch(f: Float32Array, pane: Uint8Array) {
    const NX = this.nx, NY = this.ny, out = new Uint8Array(NX * NY), todo: number[] = [], look = (i: number, j: number) => { const k = j * NX + i; if (i >= 0 && j >= 0 && i < NX && j < NY && !out[k] && !this.ok[k] && !pane[k]) { out[k] = 1; todo.push(k); } };
    for (let i = 0; i < NX; i++) { look(i, 0); look(i, NY - 1); } for (let j = 0; j < NY; j++) { look(0, j); look(NX - 1, j); }
    while (todo.length) { const k = todo.pop()!, i = k % NX, j = (k - i) / NX; look(i + 1, j); look(i - 1, j); look(i, j + 1); look(i, j - 1); }
    const holes: number[] = []; for (let k = 0; k < f.length; k++) if (!this.ok[k] && !out[k] && !pane[k]) holes.push(k);
    const known = this.ok.slice(); for (const k of holes) f[k] = 0;
    for (let e = 0; e < 80; e++) for (const k of holes) { let s = 0, w = 0; for (const q of [k - 1, k + 1, k - NX, k + NX]) if (known[q]) { s += f[q]; w++; } if (w) { f[k] = s / w; known[k] = 1; } }
    for (const k of holes) if (known[k]) this.ok[k] = 1;
  }

  private cell(x: number, y: number): [number, number, number, number] { const NX = this.nx, NY = this.ny, u = Math.min(NX - 1.001, Math.max(0, ((x + this.half) / (this.half * 2)) * (NX - 1))), v = Math.min(NY - 1.001, Math.max(0, ((y - this.y0) / (this.y1 - this.y0)) * (NY - 1))); return [Math.floor(u), Math.floor(v), u % 1, v % 1]; }
  /** How far out the surface is, as z. */
  z(x: number, y: number, off = 0): number { const NX = this.nx, [i, j, u, v] = this.cell(x, y), k = j * NX + i, f = this.far; return this.to * ((f[k] * (1 - u) + f[k + 1] * u) * (1 - v) + (f[k + NX] * (1 - u) + f[k + NX + 1] * u) * v + off); }
  /** How far below the surface the old body has to be here, so that it shows in no opening. */
  dive(x: number, y: number): number { const [i, j, u, v] = this.cell(x, y); return -0.014 - 0.075 * this.room[(j + Math.round(v)) * this.nx + i + Math.round(u)]; }
  /** As z(), for something `off` metres from the surface that lies in an opening when that is less than 0: at the edge of the face, where nothing can be cut out, it comes up and lies on it. */
  inner(x: number, y: number, off: number): number {
    const NX = this.nx, [i, j, u, v] = this.cell(x, y), k = j * NX + i, r = this.room, w = (r[k] * (1 - u) + r[k + 1] * u) * (1 - v) + (r[k + NX] * (1 - u) + r[k + NX + 1] * u) * v;
    return this.z(x, y, off * w + (1 - w) * (0.008 + off / 9));
  }
  partAt(x: number, y: number): number { const [i, j, u, v] = this.cell(x, y); return this.part[(j + Math.round(v)) * this.nx + i + Math.round(u)]; }
  open(x: number, y: number): boolean { const [i, j, u, v] = this.cell(x, y); return !!this.ok[(j + Math.round(v)) * this.nx + i + Math.round(u)]; }
  /** 2: the sheet lies over this place, close enough to stand for it; 1: the same at its very edge, where what lies below has to stay; 0: it doesn't. */
  over(x: number, y: number, z: number): 0 | 1 | 2 {
    const u = ((x + this.half) / (this.half * 2)) * (this.nx - 1), v = ((y - this.y0) / (this.y1 - this.y0)) * (this.ny - 1); if (!(u >= 0 && v >= 0 && u < this.nx - 1 && v < this.ny - 1)) return 0;
    const i = u | 0, j = v | 0, k = j * this.nx + i, o = this.ok, f = this.far, a = u - i, b = v - j, n = this.nx; if (!(o[k] && o[k + 1] && o[k + n] && o[k + n + 1])) return 0;
    // At its edge the sheet may stand on end: what lies behind it there goes on past it and has to stay.
    const r = this.room, w = (r[k] * (1 - a) + r[k + 1] * a) * (1 - b) + (r[k + n] * (1 - a) + r[k + n + 1] * a) * b;
    return z * this.to > (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + n] * (1 - a) + f[k + n + 1] * a) * b - 0.012 - 0.088 * w ? (w > 0.45 ? 2 : 1) : 0;
  }
  /** Outside the sheet, where the lamps reach round the corner: how far back a point goes that would look out of them. */
  tuck(x: number, y: number, z: number): number { const o = this.z(x, y) * this.to, d = z * this.to - o; return y > this.y0 + (this.y1 - this.y0) * 0.4 && y < this.sill && Math.abs(x) < this.half * 0.97 && d > -0.007 && d < 0.05 ? (o - 0.007) * this.to : z; }
  normal(x: number, y: number, o: THREE.Vector3): THREE.Vector3 { const e = 0.02; return o.set(-(this.z(x + e, y) - this.z(x - e, y)) / (2 * e), -(this.z(x, y + e) - this.z(x, y - e)) / (2 * e), 1).multiplyScalar(this.to).normalize(); }

  /** Cuts a cell where the edge of an opening goes through it into ever smaller ones, and gives those outside the opening to `keep`. False: nothing of it lies in an opening. */
  private open2(q: [number, number][], cut: (x: number, y: number) => boolean, deep: number, keep: (q: [number, number][]) => void): boolean {
    const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], m = [mid(q[0], q[1]), mid(q[1], q[2]), mid(q[2], q[3]), mid(q[3], q[0])], c = mid(m[0], m[2]), inside = [...q, ...m, c].filter(([x, y]) => cut(x, y)).length;
    if (!inside) { if (deep) keep(q); return false; }
    if (inside === 9) return true;
    if (deep === 2) { if (!cut(...c)) keep(q); return true; }
    for (const s of [[q[0], m[0], c, m[3]], [m[0], q[1], m[1], c], [c, m[1], q[2], m[2]], [m[3], c, m[2], q[3]]]) this.open2(s, cut, deep + 1, keep);
    return true;
  }

  /** The whole face in one smooth sheet with a rim that goes back into the body. `cut`: whether a place lies in an opening of it. */
  sheet(cut: ((x: number, y: number) => boolean) | null = null): { pos: number[]; nrm: number[]; idx: number[]; part: number[] } {
    const NX = this.nx, NY = this.ny, pos: number[] = [], nrm: number[] = [], idx: number[] = [], part: number[] = [], at = new Int32Array(NX * NY).fill(-1), n = new THREE.Vector3(), X = (i: number) => (i / (NX - 1)) * this.half * 2 - this.half, Y = (j: number) => this.y0 + (j / (NY - 1)) * (this.y1 - this.y0);
    const put = (k: number, back = 0) => { const [x, y] = moved.get(k) ?? [X(k % NX), Y(Math.floor(k / NX))]; this.normal(x, y, n); const w = this.rim[k], q = k * 3; if (w && this.own[q + 2] * this.to > 0 && (Math.abs(x) > this.half * 0.6 || n.x * this.own[q] + n.y * this.own[q + 1] + n.z * this.own[q + 2] > 0.88)) n.set(n.x + (this.own[q] - n.x) * w, n.y + (this.own[q + 1] - n.y) * w, n.z + (this.own[q + 2] - n.z) * w).normalize(); pos.push(x, y, this.z(x, y, -back)); nrm.push(n.x, n.y, n.z); return pos.length / 3 - 1; };
    const vert = (k: number) => (at[k] < 0 ? (at[k] = put(k)) : at[k]), full = (i: number, j: number) => i >= 0 && j >= 0 && i < NX - 1 && j < NY - 1 && this.ok[j * NX + i] && this.ok[j * NX + i + 1] && this.ok[(j + 1) * NX + i] && this.ok[(j + 1) * NX + i + 1];
    // The edge runs in cells: pulled straight, or it would look torn. Each of its points goes to the middle of its two neighbours, a few times.
    const edge = new Map<number, number[]>(), moved = new Map<number, [number, number]>();
    for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) if (full(i, j)) { const k = j * NX + i, q = [k, k + 1, k + NX + 1, k + NX]; for (const [e, x, y] of [[0, 0, -1], [1, 1, 0], [2, 0, 1], [3, -1, 0]]) if (!full(i + x, j + y)) for (const [a, b] of [[q[e], q[(e + 1) % 4]], [q[(e + 1) % 4], q[e]]]) edge.set(a, [...(edge.get(a) ?? []), b]); }
    for (const k of edge.keys()) moved.set(k, [X(k % NX), Y(Math.floor(k / NX))]);
    for (let e = 0; e < 4; e++) { const next = new Map(moved); for (const [k, l] of edge) if (l.length === 2) { const [a, b, c] = [moved.get(k)!, moved.get(l[0])!, moved.get(l[1])!]; next.set(k, [(a[0] * 2 + b[0] + c[0]) / 4, (a[1] * 2 + b[1] + c[1]) / 4]); } for (const [k, v] of next) moved.set(k, v); }
    const tri = (a: number, b: number, c: number, p: number) => { if (this.to > 0) idx.push(a, b, c); else idx.push(a, c, b); part.push(p); };
    for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) {
      if (!full(i, j)) continue;
      const k = j * NX + i, p = this.part[k], q = [k, k + 1, k + NX + 1, k + NX], v = q.map(vert); if (!cut || !this.open2(q.map((o) => moved.get(o) ?? [X(o % NX), Y(Math.floor(o / NX))]), cut, 0, (pts) => { const w = pts.map(([x, y]) => { this.normal(x, y, n); pos.push(x, y, this.z(x, y)); nrm.push(n.x, n.y, n.z); return pos.length / 3 - 1; }); tri(w[0], w[1], w[2], p); tri(w[0], w[2], w[3], p); })) { tri(v[0], v[1], v[2], p); tri(v[0], v[2], v[3], p); }
      for (const [e, x, y] of [[0, 0, -1], [1, 1, 0], [2, 0, 1], [3, -1, 0]]) if (!full(i + x, j + y)) { const a = v[e], b = v[(e + 1) % 4], c = put(q[e], 0.03), d = put(q[(e + 1) % 4], 0.03); tri(a, c, b, p); tri(b, c, d, p); }
    }
    return { pos, nrm, idx, part };
  }
}
