// Which places of a house are still free: furniture goes against walls, clear of doors, windows and stairs, and never closes a way through.
import type { Spot } from './maker.ts';
import { type Face, HOME, type Plan, type Room, within } from './plan.ts';

export interface Block { u: number; v: number; hu: number; hv: number; du: number; dv: number; /** Height of its underside and top. */ low?: number; high?: number }
export interface Want { w: number; d: number; h: number; front?: number; /** For what hangs: height of its underside. */ low?: number }
interface Floor { u0: number; v0: number; nu: number; nv: number; grid: Uint8Array }
const CELL = 0.2, BODY = 0.36;

const corners = (b: Block) => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => [b.u + b.du * b.hu * x - b.dv * b.hv * y, b.v + b.dv * b.hu * x + b.du * b.hv * y] as const);
export function overlap(a: Block, b: Block): boolean {
  if (Math.hypot(a.u - b.u, a.v - b.v) > Math.hypot(a.hu, a.hv) + Math.hypot(b.hu, b.hv)) return false;
  const p = corners(a), q = corners(b);
  for (const [x, y] of [[a.du, a.dv], [-a.dv, a.du], [b.du, b.dv], [-b.dv, b.du]]) { let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity; for (const [u, v] of p) { const t = u * x + v * y; a0 = Math.min(a0, t); a1 = Math.max(a1, t); } for (const [u, v] of q) { const t = u * x + v * y; b0 = Math.min(b0, t); b1 = Math.max(b1, t); } if (a1 <= b0 + 0.005 || b1 <= a0 + 0.005) return false; }
  return true;
}

/** One storey while it is being furnished. */
export class Storey {
  readonly taken: Block[] = [];
  private readonly hung: Block[] = [];
  /** Kept free for walking, but light things may hang over it. */
  private readonly ways: Block[] = [];
  /** Points between which people must be able to walk, by zone. */
  private readonly gates = new Map<number, [number, number][]>();

  private readonly floors = new Map<number, Floor>();
  readonly p: Plan;
  readonly k: number;
  constructor(p: Plan, k: number) { this.p = p; this.k = k;
    for (const f of p.faces) if (f.k === k) for (const q of f.holes) if (q.kind !== 'window') this.way(f.room, f.u + f.du * q.t, f.v + f.dv * q.t, f.nu, f.nv, q.w / 2 + 0.08, q.kind === 'front' ? 1.4 : 0.95);
    const s = p.stairs, room = p.rooms.findIndex((r) => r.k === k && r.use === 'stairs');
    if (s && room >= 0) { const c = HOME.lane + HOME.spine / 2; this.way(room, s.u + s.su * c, s.v + s.sv * c, -s.du, -s.dv, c, 1.0); }
  }
  private way(room: number, u: number, v: number, nu: number, nv: number, half: number, deep: number) {
    this.ways.push({ u: u + (nu * deep) / 2, v: v + (nv * deep) / 2, hu: half, hv: deep / 2, du: nv, dv: -nu });
    const z = this.p.rooms[room].zone, l = this.gates.get(z) ?? []; l.push([u + nu * 0.5, v + nv * 0.5]); this.gates.set(z, l);
  }

  faces(i: number): Face[] { return this.p.faces.filter((f) => f.room === i); }

  fits(i: number, b: Block, flat = false): boolean {
    const r = this.p.rooms[i];
    for (const [u, v] of corners(b)) { const a = u + (b.u - u) * 0.03, c = v + (b.v - v) * 0.03; if (a < r.u0 - 0.01 || a > r.u1 + 0.01 || c < r.v0 - 0.01 || c > r.v1 + 0.01 || !within(this.p.ring, a, c)) return false; }
    // The outline may have a corner that sticks into the middle.
    for (const [u, v] of this.p.ring) { const x = (u - b.u) * b.du + (v - b.v) * b.dv, y = -(u - b.u) * b.dv + (v - b.v) * b.du; if (Math.abs(x) < b.hu - 0.03 && Math.abs(y) < b.hv - 0.03) return false; }
    if (flat) return true;
    return !this.taken.some((t) => overlap(t, b)) && !this.ways.some((t) => overlap(t, b)) && this.open(r, b);
  }

  /** The floor of a zone as a grid: 1 where the middle of a person can be, with all that has been put there so far. */
  private floor(zone: number): Floor {
    let f = this.floors.get(zone); if (f) return f;
    const rooms = this.p.rooms.filter((q) => q.k === this.k && q.zone === zone && q.use !== 'stairs'), u0 = Math.min(...rooms.map((q) => q.u0)), v0 = Math.min(...rooms.map((q) => q.v0));
    const nu = Math.ceil((Math.max(...rooms.map((q) => q.u1)) - u0) / CELL), nv = Math.ceil((Math.max(...rooms.map((q) => q.v1)) - v0) / CELL), grid = new Uint8Array(nu * nv);
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const u = u0 + (i + 0.5) * CELL, v = v0 + (j + 0.5) * CELL; if (rooms.some((q) => u > q.u0 && u < q.u1 && v > q.v0 && v < q.v1) && within(this.p.ring, u, v)) grid[j * nu + i] = 1; }
    f = { u0, v0, nu, nv, grid }; for (const t of this.taken) this.stamp(f, grid, t);
    this.floors.set(zone, f); return f;
  }
  private stamp(f: Floor, grid: Uint8Array, b: Block) {
    const r = Math.hypot(b.hu, b.hv) + BODY * 1.5, i1 = Math.min(f.nu, Math.ceil((b.u + r - f.u0) / CELL)), j1 = Math.min(f.nv, Math.ceil((b.v + r - f.v0) / CELL));
    for (let i = Math.max(0, Math.floor((b.u - r - f.u0) / CELL)); i < i1; i++) for (let j = Math.max(0, Math.floor((b.v - r - f.v0) / CELL)); j < j1; j++) { const du = f.u0 + (i + 0.5) * CELL - b.u, dv = f.v0 + (j + 0.5) * CELL - b.v; if (Math.abs(du * b.du + dv * b.dv) < b.hu + BODY && Math.abs(dv * b.du - du * b.dv) < b.hv + BODY) grid[j * f.nu + i] = 0; }
  }

  /** Can one still walk between all doors of a zone with this in the way? */
  private open(r: Room, add: Block): boolean {
    const gates = this.gates.get(r.zone) ?? []; if (gates.length < 2) return true;
    const f = this.floor(r.zone), { nu, nv } = f, grid = f.grid.slice(); this.stamp(f, grid, add);
    const cell = ([u, v]: [number, number]) => { const a = Math.floor((u - f.u0) / CELL), b = Math.floor((v - f.v0) / CELL); let best = -1, d = 1; for (let i = Math.max(0, a - 5); i < Math.min(nu, a + 6); i++) for (let j = Math.max(0, b - 5); j < Math.min(nv, b + 6); j++) if (grid[j * nu + i]) { const e = Math.hypot(f.u0 + (i + 0.5) * CELL - u, f.v0 + (j + 0.5) * CELL - v); if (e < d) { d = e; best = j * nu + i; } } return best; };
    const from = cell(gates[0]); if (from < 0) return false;
    const queue = [from]; grid[from] = 2;
    while (queue.length) { const c = queue.pop()!, x = c % nu; for (const n of [x > 0 ? c - 1 : -1, x < nu - 1 ? c + 1 : -1, c - nu, c + nu]) if (n >= 0 && n < grid.length && grid[n] === 1) { grid[n] = 2; queue.push(n); } }
    return gates.every((g) => { const c = cell(g); return c >= 0 && grid[c] === 2; });
  }

  static block(s: Spot, w: number, d: number): Block { return { u: s.u + (s.nu * d) / 2, v: s.v + (s.nv * d) / 2, hu: w / 2, hv: d / 2, du: -s.nv, dv: s.nu }; }

  /** The best place against a wall. `like` gives a price to a place: the way to its nearest corner, and the wall. */
  against(i: number, want: Want, like: (s: Spot, corner: number, f: Face, t: number) => number, hung = false): (Spot & { face: Face; t: number }) | null {
    const list: { s: Spot & { face: Face; t: number }; price: number }[] = [], w = want.w + 0.03;
    for (const f of this.faces(i)) for (let t = w / 2; ; t += 0.2) {
      const last = t >= f.l - w / 2, x = last ? f.l - w / 2 : t; if (x < w / 2 - 0.001) break;
      if (!f.holes.some((q) => Math.abs(q.t - x) < (q.w + w) / 2 + (hung ? 0.9 : 0) && (q.kind !== 'window' || q.z0 < want.h - 0.02))) { const gap = hung ? 0 : 0.02, s = { u: f.u + f.du * x + f.nu * gap, v: f.v + f.dv * x + f.nv * gap, nu: f.nu, nv: f.nv, face: f, t: x }; list.push({ s, price: like(s, Math.min(x, f.l - x) - w / 2, f, x) }); }
      if (last) break;
    }
    list.sort((a, b) => a.price - b.price);
    const clash = (s: Spot, t: Block) => (t.high ?? 0) > (want.low ?? 0) - 0.05 && (t.low ?? 0) < want.h + 0.05 && overlap(t, Storey.block(s, w + 0.1, 0.25));
    for (const { s } of list) if (hung ? !this.taken.some((t) => clash(s, t)) && !this.hung.some((t) => clash(s, t)) : (this.fits(i, Storey.block(s, w, want.d + (want.front ?? 0) * 0.6)))) return s;
    return null;
  }

  /** The best place in the middle of a room, along or across it. */
  free(i: number, want: Want, room = 0.6): Spot | null {
    const r = this.p.rooms[i], cu = (r.u0 + r.u1) / 2, cv = (r.v0 + r.v1) / 2, list: { s: Spot; price: number }[] = [];
    for (const [nu, nv] of [[0, 1], [1, 0]]) for (let u = r.u0 + 0.4; u < r.u1; u += 0.3) for (let v = r.v0 + 0.4; v < r.v1; v += 0.3) list.push({ s: { u: u - (nu * want.d) / 2, v: v - (nv * want.d) / 2, nu, nv }, price: Math.hypot(u - cu, v - cv) });
    list.sort((a, b) => a.price - b.price);
    for (const { s } of list) { const b = Storey.block(s, want.w, want.d); if (this.fits(i, { ...b, hu: b.hu + room * 0.5, hv: b.hv + room * 0.5 })) return s; }
    return null;
  }
  hang(s: Spot, w: number, low: number, high: number) { this.hung.push({ ...Storey.block(s, w, 0.25), low, high }); }
  take(s: Spot, w: number, d: number, high = 1) { const b = { ...Storey.block(s, w, d), high }; this.taken.push(b); for (const f of this.floors.values()) this.stamp(f, f.grid, b); }
}
