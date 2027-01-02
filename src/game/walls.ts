// Garden walls, fences and hedges give way where a car hits them: a light knock pushes them out of line, a hard one breaks a hole just there.
// The map does not change; when its tile is loaded anew the wall is whole.
import type * as Rapier from '@dimforge/rapier3d';
import * as THREE from 'three';
import { Broken, type Piece, loosen, press, pull } from '../render/broken.ts';
import { type Gap, buckle, crumble, split } from '../render/crumple.ts';
import { type Blast, crater } from '../render/shatter.ts';
import type { Town } from '../render/town.ts';
import type { Physics } from '../world/physics.ts';
import type { World } from '../world/query.ts';
import type { Car } from './car.ts';
import type { Debris } from './debris.ts';
import { rubble } from './rubble.ts';

/** Metres per second across the wall at which it breaks, and more for every metre of its height; a hedge alone; the most of its speed a car loses. */
const WALL = { from: 6.5, tall: 2.2, hedge: 2, most: 0.72, grain: 0.24, reach: 1.7 };
/** Numbers per stretch in a tile's list, half the thickness of a wall and how far a hedge stands beside its line. */
const BAY = 9, HALF = 0.12, BESIDE = 0.66;
const PANELS = { ey_fen3_rail: 1, ey_fen3_slat: 1, ey_fen3_mesh: 1, ey_fen3_reed: 1, ey_fen3_picket: 1 }, LEAVES = { hedge_leaves: 1 };

interface Stretch { ax: number; ya: number; az: number; bx: number; yb: number; bz: number; high: number; full: number; hedge: number }
/** A stretch that was hit before: its pieces, the holes in it and the blocks that still stand. */
interface Hurt { masonry: (Piece & { coping: boolean })[]; panels: Piece[]; rubble: Piece[]; holes: [number, number][]; blocks: Rapier.Collider[] | null }

export class Walls {
  private readonly hurt = new Map<string, Map<number, Hurt>>();
  private readonly inv = new THREE.Quaternion();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  /** Holes made so far. */
  opened = 0;

  constructor(private readonly town: Town, private readonly physics: Physics, private readonly world: World, private readonly broken: Broken, private readonly debris: Debris, private readonly phone: boolean, private readonly dust: (x: number, y: number, z: number, wide: number) => void) {}

  drop(key: string) { this.hurt.delete(key); }

  private stretch(l: Float32Array, i: number): Stretch { return { ax: l[i], ya: l[i + 1], az: l[i + 2], bx: l[i + 3], yb: l[i + 4], bz: l[i + 5], high: l[i + 6], full: l[i + 7], hedge: l[i + 8] }; }

  /** Before a step of the world: a car fast enough goes through what it is about to hit. */
  check(c: Car, dt: number) {
    const v = c.velocity, fast = Math.hypot(v.x, v.z);
    if (fast < WALL.hedge) return;
    const p = c.position, bb = c.shape.bb, reach = bb[5] + 1 + fast * dt * 2, size = this.town.size;
    this.inv.copy(c.turn).invert();
    for (const t of this.town.stretches()) {
      if (p.x < t.x0 - 6 || p.x > t.x0 + size + 6 || -p.z < t.y0 - 6 || -p.z > t.y0 + size + 6) continue;
      const l = t.bays;
      for (let i = 0; i < l.length; i += BAY) {
        const mx = (l[i] + l[i + 3]) / 2 - p.x, mz = (l[i + 2] + l[i + 5]) / 2 - p.z;
        if (mx * mx + mz * mz > (reach + 2) ** 2) continue;
        const long = Math.hypot(l[i + 3] - l[i], l[i + 5] - l[i + 2]) || 1, nx = -(l[i + 5] - l[i + 2]) / long, nz = (l[i + 3] - l[i]) / long, across = Math.abs(v.x * nx + v.z * nz), high = l[i + 6];
        const need = (high ? WALL.from + WALL.tall * high : WALL.hedge) * (1200 / c.spec.mass) ** 0.4;
        if (across < need || (l[i] - p.x) * nx * (v.x * nx + v.z * nz) + (l[i + 2] - p.z) * nz * (v.x * nx + v.z * nz) < 0) continue;
        const s = this.touch(c, l, i, fast * dt * 2 + 0.16);
        if (s === null) continue;
        const w = this.stretch(l, i), x = w.ax + (w.bx - w.ax) * (s / long), z = w.az + (w.bz - w.az) * (s / long), y = w.ya + (w.yb - w.ya) * (s / long);
        if (Math.abs(y - p.y) > 1.3 || this.whole(t.key, i, s) === false) continue;
        // A wall that holds back the earth of a garden does not fall.
        if (high && this.holdsEarth(x, y, z, nx, nz)) continue;
        const half = Math.min(2, (bb[3] - bb[0]) / 2 + 0.12 + (across - need) * 0.05), k = Math.sign(v.x * nx + v.z * nz) || 1;
        this.hit(t, i, { ax: w.ax, az: w.az, bx: w.bx, bz: w.bz, ya: w.ya, yb: w.yb, at: s, half, high, push: Math.min(0.3, across * 0.018), dx: nx * k, dz: nz * k, seed: Math.random() * 100 }, w, 1.35);
        c.struck(this.a.set(x, p.y + Math.min(0.62, Math.max(0.35, high * 0.7)), z), high ? Math.min(WALL.most, 0.2 + (0.5 * need) / across) : 0.1, bb[3] - bb[0], high > 0);
      }
    }
  }

  /** A car hit something and stopped: if it was a wall or a fence, that is pushed out of line there. Says whether it was one. */
  bump(c: Car, at: THREE.Vector3, lost: number): boolean {
    for (const t of this.town.stretches()) {
      const near = this.nearest(t.bays, at, 0.5); if (!near) continue;
      const [best, where] = near, l = t.bays;
      const w = this.stretch(l, best), long = Math.hypot(w.bx - w.ax, w.bz - w.az) || 1, nx = -(w.bz - w.az) / long, nz = (w.bx - w.ax) / long, k = (w.ax - c.position.x) * nx + (w.az - c.position.z) * nz > 0 ? 1 : -1;
      if (lost >= 2.2 && (w.high || !w.hedge)) this.hit(t, best, { ax: w.ax, az: w.az, bx: w.bx, bz: w.bz, ya: w.ya, yb: w.yb, at: where, half: 0, high: w.high, push: Math.min(0.2, 0.02 + (lost - 1.5) * 0.024), dx: nx * k, dz: nz * k, seed: Math.random() * 100 }, w, Math.min(0.95, 0.08 + lost * (w.high > 0.8 ? 0.04 : 0.1)));
      return true;
    }
    return false;
  }

  /** Where along the stretch the nose, the tail or a side of the car meets it, metres, or null. */
  private touch(c: Car, l: Float32Array, i: number, air: number): number | null {
    const bb = c.shape.bb, a = this.a.set(l[i], c.position.y, l[i + 2]).sub(c.position).applyQuaternion(this.inv), b = this.b.set(l[i + 3], c.position.y, l[i + 5]).sub(c.position).applyQuaternion(this.inv);
    // Cut the line down to what lies within the car's box, grown by the way it goes before the next look.
    let from = 0, to = 1; const w = HALF + 0.02;
    for (const [p, q, lo, hi] of [[a.x, b.x, bb[0] - w, bb[3] + w], [a.z, b.z, bb[2] - air - w, bb[5] + air + w]]) {
      const d = q - p;
      if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) return null; continue; }
      const u = (lo - p) / d, v = (hi - p) / d; from = Math.max(from, Math.min(u, v)); to = Math.min(to, Math.max(u, v));
    }
    return from > to ? null : ((from + to) / 2) * Math.hypot(l[i + 3] - l[i], l[i + 5] - l[i + 2]);
  }

  private whole(key: string, i: number, s: number) { return !this.hurt.get(key)?.get(i)?.holes.some(([a, b]) => s > a - 0.2 && s < b + 0.2); }
  private holdsEarth(x: number, y: number, z: number, nx: number, nz: number) {
    const g = (k: number) => this.world.ground(x + nx * k, y + 1.6, z + nz * k, 4), a = g(0.75), b = g(-0.75);
    return a !== null && b !== null && Math.abs(a - b) > 0.5;
  }

  private hit(t: { key: string; group: THREE.Group }, i: number, g: Gap, w: Stretch, angle: number) {
    const known = this.hurt.get(t.key)?.has(i), h = this.record(t, i, g, w); if (known) this.broken.remove(t.key, [...h.masonry, ...h.panels]);
    const x = g.ax + ((g.bx - g.ax) * g.at) / this.long(g), z = g.az + ((g.bz - g.az) * g.at) / this.long(g), y = g.ya + ((g.yb - g.ya) * g.at) / this.long(g), near = g.half + WALL.reach;
    const close = (a: number, _: number, b: number) => (a - x) ** 2 + (b - z) ** 2 < near * near, grain = WALL.grain * (this.phone ? 1.6 : 1);
    for (const p of h.masonry) p.soup = crumble(split(p.soup, p.coping ? grain * 1.6 : grain, close), g, p.coping);
    for (const p of h.panels) p.soup = buckle(split(p.soup, grain * 0.8, close), g, angle, g.half ? Math.max(0.9, g.half) : 0.75);
    this.broken.add(t.key, t.group, [...h.masonry, ...h.panels]);
    if (!g.half) return;
    this.opened++;
    if (w.hedge) { press(t.group, { ...g, high: w.hedge }, w.high ? BESIDE : 0); this.flatten(g, w.high ? BESIDE : 0); }
    h.holes.push([g.at - g.half, g.at + g.half]);
    h.blocks = this.physics.open(t.key, { ax: g.ax, ya: g.ya, az: g.az, bx: g.bx, yb: g.yb, bz: g.bz, high: w.full }, HALF, this.standing(h.holes, this.long(g)), h.blocks);
    if (w.high) {
      const from = h.masonry.find((p) => !p.coping)?.soup.col ?? [0.6, 0.58, 0.54, 0.6], tone = [0, 1, 2].map((k) => from[k] * 0.55 + 0.16);
      h.rubble.push(...rubble(t, { x, y, z, dx: g.dx, dz: g.dz, half: g.half, high: g.high, tone }, this.town.masonry, this.world, this.broken, this.debris, this.phone));
    }
    this.dust(x, y + w.high * 0.5, z, g.half);
  }

  /** A fist or a foot against a garden wall, a fence or a hedge. `dint` says what it does to masonry. Returns what was there, or null. */
  punch(at: THREE.Vector3, dx: number, dz: number, much: number, dint: () => Blast | null): 'wall' | 'fence' | 'hedge' | null {
    for (const t of this.town.stretches()) {
      const i = this.nearest(t.bays, at, 0.4); if (!i) continue;
      const w = this.stretch(t.bays, i[0]), long = Math.hypot(w.bx - w.ax, w.bz - w.az) || 1, foot = w.ya + (w.yb - w.ya) * (i[1] / long);
      if (!this.whole(t.key, i[0], i[1])) return null;
      const g: Gap = { ax: w.ax, az: w.az, bx: w.bx, bz: w.bz, ya: w.ya, yb: w.yb, at: i[1], half: 0, high: w.high, push: 0.002 + 0.006 * much, dx, dz, seed: Math.random() * 100 };
      if (w.high && at.y < foot + w.high + 0.04) {
        const b = dint(), h = this.record(t, i[0], g, w); if (!b || !h.masonry.length) return 'wall';
        this.broken.remove(t.key, h.masonry); for (const p of h.masonry) p.soup = crater(p.soup, b, false); this.broken.add(t.key, t.group, h.masonry); return 'wall';
      }
      if (w.hedge) return 'hedge';
      this.hit(t, i[0], g, w, 0.015 + 0.03 * much); return 'fence';
    }
    return null;
  }

  private record(t: { key: string; group: THREE.Group }, i: number, g: Gap, w: Stretch): Hurt {
    let tile = this.hurt.get(t.key); if (!tile) this.hurt.set(t.key, (tile = new Map()));
    let h = tile.get(i); if (!h) tile.set(i, (h = { masonry: w.high ? pull(t.group, g, w.full) : [], panels: this.panels(g), rubble: [], holes: [], blocks: null }));
    return h;
  }

  /** The stretch of a tile that runs by a place, and how many metres along it. */
  private nearest(l: Float32Array, at: THREE.Vector3, least: number): [number, number] | null {
    let best: [number, number] | null = null;
    for (let i = 0; i < l.length; i += BAY) {
      const dx = l[i + 3] - l[i], dz = l[i + 5] - l[i + 2], long = Math.hypot(dx, dz) || 1, s = ((at.x - l[i]) * dx + (at.z - l[i + 2]) * dz) / long;
      if (s < -0.1 || s > long + 0.1 || Math.abs(at.y - l[i + 1]) > 2.2) continue;
      const d = Math.abs((at.x - l[i]) * dz - (at.z - l[i + 2]) * dx) / long; if (d < least) { least = d; best = [i, s]; }
    }
    return best;
  }

  private long(g: Gap) { return Math.hypot(g.bx - g.ax, g.bz - g.az) || 1; }

  /** What is left between the holes. */
  private standing(holes: [number, number][], long: number): [number, number][] {
    const out: [number, number][] = []; let from = 0;
    for (const [a, b] of [...holes].sort((p, q) => p[0] - q[0])) { if (a > from) out.push([from, a]); from = Math.max(from, b); }
    if (from < long) out.push([from, long]);
    return out;
  }

  /** The panels that stand on this stretch. */
  private panels(g: Gap): Piece[] {
    const l = this.long(g), dx = (g.bx - g.ax) / l, dz = (g.bz - g.az) / l, out: Piece[] = [], f = this.town.field;
    f.near(PANELS, (g.ax + g.bx) / 2, (g.az + g.bz) / 2, l / 2 + 0.5, (name, list, i) => {
      const x = list[i] - g.ax, z = list[i + 2] - g.az, s = x * dx + z * dz;
      if (s < -0.05 || s > l - 0.05 || Math.abs(x * dz - z * dx) > 0.1 || Math.abs(list[i + 1] - g.ya) > 5) return;
      const it = f.take(name, list, i); if (it) out.push(...loosen(it, !this.phone));
    });
    return out;
  }

  private flatten(g: Gap, behind: number) {
    const l = this.long(g), dx = (g.bx - g.ax) / l, dz = (g.bz - g.az) / l;
    this.town.field.near(LEAVES, (g.ax + g.bx) / 2, (g.az + g.bz) / 2, l / 2 + 1, (_, list, i) => {
      const x = list[i] - g.ax, z = list[i + 2] - g.az, s = x * dx + z * dz + 0.45;
      if (Math.abs(x * dz - z * dx) < behind + 0.2 && Math.abs(s - g.at) < g.half) list[i + 5] *= 0.35;
    });
    this.town.field.refresh();
  }
}
