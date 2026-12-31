// What stands about and is no wall, lamp or tree (benches, planters, rails, carports, play equipment ...) flies apart when it is hit hard enough.
// The wall of a house gets a crater just there: plaster and bricks come off, panes break, but the house keeps its shape and nobody gets in.
import * as THREE from 'three';
import { type Broken, type Piece, loosen, pick, shape } from '../render/broken.ts';
import { type Soup, soup } from '../render/crumple.ts';
import { type Blast, type Box, boxOf, copy, crater, pieces } from '../render/shatter.ts';
import type { Town } from '../render/town.ts';
import type { Physics } from '../world/physics.ts';
import { MODELS, THING, type World } from '../world/query.ts';
import type { Car } from './car.ts';
import type { Debris } from './debris.ts';
import { rubble } from './rubble.ts';

/** `from` and `more`: metres per second a car must lose for something of a kilogram, and what weight adds; `most`: enough for anything. `small`: metres, what is no longer goes to pieces as a whole;
 * `reach`: how far round the blow the rest breaks. `low`: metres above the wheels, what is lower is driven over. */
const SMASH = { from: 1.6, more: 0.42, most: 13, small: 2.8, reach: 1.1, wider: 0.05, low: 0.2, air: 0.22 };
/** Metres per second from which a house loses its plaster, from which windows and doors there break too; half the width and the depth of the crater. */
const HOUSE = { from: 5, frames: 7, r: 0.6, wider: 0.045, widest: 1.5, deep: 0.05, deeper: 0.02, deepest: 0.34 };
const SKIN = new Set(['plaster', 'stone', 'paint', 'brick', 'wood', 'shutter', 'glass', 'metal']), HANGS = { swing_seat: 1, swing_baby: 1 };

type Tile = { key: string; group: THREE.Group; things: Float32Array; x0: number; y0: number };
/** What is left of a model of which a part broke off. */
interface Rest { key: string; x: number; z: number; list: Piece[] }
interface Crater { key: string; x: number; y: number; z: number; list: (Piece & { pane: boolean })[] }

/** Metres per second a car has to lose to break something of this weight. */
export const needs = (mass: number, car: number) => Math.min(SMASH.most, (SMASH.from + SMASH.more * mass ** 0.45) * (1200 / car) ** 0.4);

export class Smash {
  private rests: Rest[] = [];
  private craters: Crater[] = [];
  private readonly frames: Record<string, unknown> = {};
  /** Things smashed and walls of houses hit so far. */
  things = 0;
  houses = 0;

  constructor(private readonly town: Town, private readonly physics: Physics, private readonly world: World, private readonly broken: Broken, private readonly debris: Debris, private readonly phone: boolean, private readonly dust: (x: number, y: number, z: number, wide: number) => void) {}

  drop(key: string) { this.rests = this.rests.filter((r) => r.key !== key); this.craters = this.craters.filter((c) => c.key !== key); }

  /** A car ran into something that stands about. Returns the share of its lost speed that it really cost, or null when nothing broke. */
  bump(c: Car, at: THREE.Vector3, dx: number, dz: number, lost: number): number | null {
    for (const t of this.town.stretches()) {
      if (!this.over(t, at)) continue;
      const l = t.things, low = c.position.y + SMASH.low; let hit = -1;
      for (let i = 0; i < l.length; i += THING) if (l[i + 8] > 0 && l[i + 1] + l[i + 5] > low && gap(l, i, at.x, at.y, at.z) < SMASH.air && (hit < 0 || l[i + 8] < l[hit + 8])) hit = i;
      if (hit < 0) continue;
      const all: number[] = [], box: Box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let i = 0; i < l.length; i += THING) if (l[i + 9] === l[hit + 9] && l[i + 8] > 0 && l[i + 1] + l[i + 5] > low) {
        const w = Math.abs(l[i + 6]) * l[i + 3] + Math.abs(l[i + 7]) * l[i + 4], d = Math.abs(l[i + 7]) * l[i + 3] + Math.abs(l[i + 6]) * l[i + 4];
        all.push(i); box[0] = Math.min(box[0], l[i] - w); box[2] = Math.min(box[2], l[i + 2] - d); box[3] = Math.max(box[3], l[i] + w); box[5] = Math.max(box[5], l[i + 2] + d);
      }
      const reach = Math.max(box[3] - box[0], box[5] - box[2]) < SMASH.small ? Infinity : SMASH.reach + lost * SMASH.wider;
      const go = all.filter((i) => i === hit || gap(l, i, at.x, at.y, at.z) < reach), mass = go.reduce((m, i) => m + l[i + 8], 0);
      if (lost < needs(mass, c.spec.mass)) return null;
      this.apart(t, l, hit, go, at, reach, mass, dx, dz, lost);
      return Math.min(0.8, mass / (mass + c.spec.mass) + 0.12);
    }
    return null;
  }

  private over(t: { x0: number; y0: number }, at: THREE.Vector3) { const s = this.town.size; return at.x > t.x0 - 4 && at.x < t.x0 + s + 4 && -at.z > t.y0 - 4 && -at.z < t.y0 + s + 4; }

  private apart(t: Tile, l: Float32Array, hit: number, go: number[], at: THREE.Vector3, reach: number, mass: number, dx: number, dz: number, lost: number) {
    const inside = (x: number, y: number, z: number) => go.some((i) => gap(l, i, x, y, z) < 0.015), foot = l[hit + 1] + l[hit + 5] * 0.5;
    this.physics.cut(t.key, inside, foot);
    let loose: Piece[] = [];
    if (l[hit + 10]) {
      const x = l[hit + 11], z = l[hit + 12]; let rest = this.rests.find((r) => r.key === t.key && Math.hypot(r.x - x, r.z - z) < 0.05);
      if (rest) this.broken.remove(t.key, rest.list);
      else { rest = { key: t.key, x, z, list: this.taken(MODELS, x, z, 0.05) }; if (rest.list.length) rest.list.push(...this.taken(HANGS, x, z, 2.4)); this.rests.push(rest); }
      const stays: Piece[] = [];
      for (const p of rest.list) for (const s of pieces(p.soup)) (away(boxOf(s), at) < reach ? loose : stays).push({ ...p, soup: s });
      rest.list = stays; this.broken.add(t.key, t.group, stays);
    } else loose = pick(t.group, SKIN, (a, b, c) => inside(a[0], a[1], a[2]) && inside(b[0], b[1], b[2]) && inside(c[0], c[1], c[2]) && Math.max(a[1], b[1], c[1]) > l[hit + 1] + 0.02).flatMap((p) => pieces(p.soup).map((s) => ({ ...p, soup: s })));
    for (const i of go) l[i + 8] = -1;
    this.things++;
    this.fly(loose, at, mass, dx, dz, lost, this.phone ? 4 : 9);
    this.dust(at.x, at.y, at.z, Math.min(1.2, 0.3 + mass / 400));
  }

  /** Models of these names round a place, taken out of the street. */
  private taken(names: Record<string, unknown>, x: number, z: number, reach: number): Piece[] {
    const out: Piece[] = [], f = this.town.field;
    f.near(names, x, z, reach, (name, list, i) => { if (list[i + 1] < -999) return; const it = f.take(name, list, i); if (it) out.push(...loosen(it, !this.phone)); });
    return out;
  }

  /** The largest pieces become bodies of their own, the small ones go with the nearest of them. */
  private fly(loose: Piece[], at: THREE.Vector3, mass: number, dx: number, dz: number, lost: number, most: number) {
    const all = loose.map((p) => { const b = boxOf(p.soup); return { p, b, x: (b[0] + b[3]) / 2, y: (b[1] + b[4]) / 2, z: (b[2] + b[5]) / 2, size: Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) }; }).sort((a, b) => b.size - a.size);
    const lead = all.slice(0, most).map((o) => ({ ...o, with: [o.p] })), R = () => Math.random() - 0.5;
    for (const o of all.slice(most)) { let best = lead[0], d = Infinity; for (const k of lead) { const e = Math.hypot(k.x - o.x, k.y - o.y, k.z - o.z); if (e < d) { d = e; best = k; } } best.with.push(o.p); }
    const whole = lead.reduce((s, o) => s + o.size, 0) || 1;
    for (const o of lead) {
      const look = new THREE.Group(), by = new Map<THREE.Material, Soup[]>(), near = Math.max(0.25, 1 - Math.hypot(o.x - at.x, o.z - at.z) / 3), v = Math.min(14, lost) * near;
      for (const p of o.with) by.set(p.material, [...(by.get(p.material) ?? []), { ...p.soup, pos: p.soup.pos.map((n, i) => n - [o.x, o.y, o.z][i % 3]) }]);
      for (const [material, list] of by) { const m = new THREE.Mesh(shape(list), material); m.castShadow = m.receiveShadow = true; look.add(m); }
      look.userData.own = true; look.position.set(o.x, o.y, o.z);
      this.debris.add(look, new THREE.Vector3(o.b[3] - o.b[0], o.b[4] - o.b[1], o.b[5] - o.b[2]).multiplyScalar(0.86), new THREE.Vector3(), Math.max(1.5, Math.min(120, (mass * o.size) / whole)), new THREE.Vector3(dx * v * 0.9 + R() * 2.5, 1 + Math.random() * v * 0.3, dz * v * 0.9 + R() * 2.5), new THREE.Vector3(R() * 7, R() * 5, R() * 7));
    }
  }

  /** A car ran into a house, or into something as heavy. */
  crater(c: Car, at: THREE.Vector3, dx: number, dz: number, lost: number) {
    if (lost < HOUSE.from) return;
    for (const t of this.town.stretches()) {
      if (!this.over(t, at)) continue;
      const over = lost - HOUSE.from, r = Math.min(HOUSE.widest, HOUSE.r + over * HOUSE.wider), b: Blast = { x: at.x, y: Math.max(at.y, c.position.y + 0.5), z: at.z, dx, dz, r, deep: Math.min(HOUSE.deepest, HOUSE.deep + over * HOUSE.deeper), seed: Math.random() * 100 };
      const p = new THREE.Vector3(b.x, b.y, b.z), tri = new THREE.Triangle(), q = new THREE.Vector3();
      const fresh = pick(t.group, SKIN, (u, v, w, n) => {
        if (Math.abs(n) > 0.7 || Math.min(u[0], v[0], w[0]) > b.x + r || Math.max(u[0], v[0], w[0]) < b.x - r || Math.min(u[2], v[2], w[2]) > b.z + r || Math.max(u[2], v[2], w[2]) < b.z - r) return false;
        tri.a.fromArray(u); tri.b.fromArray(v); tri.c.fromArray(w); return tri.closestPointToPoint(p, q).distanceTo(p) < r;
      });
      const old = this.craters.filter((k) => k.key === t.key && Math.hypot(k.x - at.x, k.z - at.z) < 4 && Math.abs(k.y - at.y) < 3);
      if (!fresh.length && !old.length) continue;
      const wall = this.town.masonry, tone = this.tone([...fresh, ...old.flatMap((k) => k.list)]);
      for (const k of old) { this.broken.remove(t.key, k.list); for (const o of k.list) o.soup = crater(o.soup, b, o.pane); this.broken.add(t.key, t.group, k.list); }
      if (fresh.length) {
        const list = fresh.map((o) => { const pane = o.name === 'glass'; return { soup: crater(o.soup, b, pane), material: o.material, shadow: o.shadow, pane }; });
        // Of a broken pane a dark hole stays: that part is drawn like the wall.
        for (const o of [...list]) if (o.pane) { const [hole, rest] = parted(o.soup); o.soup = rest; if (hole.pos.length) list.push({ soup: hole, material: wall, shadow: false, pane: true }); }
        this.craters.push({ key: t.key, x: b.x, y: b.y, z: b.z, list }); this.broken.add(t.key, t.group, list);
      }
      this.houses++;
      if (lost > HOUSE.frames) this.fly(this.loosened(b), at, 30, -dx, -dz, 3, 3);
      const y = this.world.ground(at.x - dx * 0.5, c.position.y + 1, at.z - dz * 0.5, 4);
      if (y !== null) rubble(t, { x: at.x - dx * 0.1, y, z: at.z - dz * 0.1, dx: -dx, dz: -dz, half: r * 0.8, high: 0.3 + over * 0.05, tone }, wall, this.world, this.broken, this.debris, this.phone);
      this.dust(at.x - dx * 0.4, at.y + 0.4, at.z - dz * 0.4, r);
      return;
    }
  }

  private tone(list: Piece[]): number[] { const c = list.reduce((a, p) => (p.soup.col.length > a.length ? p.soup.col : a), [] as number[]); return [0.3, 0.2, 0.15].map((v, k) => (c[k] ?? 0.5) * 0.4 + v * 0.5); }

  /** Window frames, bars and doors that lie in the crater. */
  private loosened(b: Blast): Piece[] {
    const f = this.town.field, out: Piece[] = [];
    if (!Object.keys(this.frames).length) for (const n of f.names(/^(kit_(?!gas|gset)|door_|part_|ac_unit)/)) this.frames[n] = 1;
    f.near(this.frames, b.x, b.z, b.r + 1.5, (name, list, i) => {
      // Its middle lies on the wall; it goes when the blow reached it.
      if (Math.hypot(list[i] - b.x, list[i + 2] - b.z) > b.r + 0.35 || Math.abs(list[i + 1] - b.y) > 1.6) return;
      const it = f.take(name, list, i); if (it) out.push(...loosen(it, !this.phone).flatMap((p) => pieces(p.soup).map((s) => ({ ...p, soup: s }))));
    });
    return out;
  }
}

/** Metres from a point to one solid piece, 0 inside. */
function gap(l: Float32Array, i: number, x: number, y: number, z: number): number {
  const p = x - l[i], q = z - l[i + 2], u = Math.abs(p * l[i + 6] + q * l[i + 7]) - l[i + 3], v = Math.abs(-p * l[i + 7] + q * l[i + 6]) - l[i + 4], h = Math.max(l[i + 1] - y, y - l[i + 1] - l[i + 5]);
  return Math.hypot(Math.max(0, u), Math.max(0, v), Math.max(0, h));
}
const away = (b: Box, p: THREE.Vector3) => Math.hypot(Math.max(0, b[0] - p.x, p.x - b[3]), Math.max(0, b[1] - p.y, p.y - b[4]), Math.max(0, b[2] - p.z, p.z - b[5]));

/** The nearly black triangles, and the others. */
function parted(s: Soup): [Soup, Soup] {
  const dark = soup(s.tones), rest = soup(s.tones);
  for (let t = 0; t < s.pos.length / 9; t++) copy(s, t, s.col[t * 3 * s.tones] < 0.0125 && s.col[t * 3 * s.tones + 2] < 0.0145 ? dark : rest);
  return [dark, rest];
}
