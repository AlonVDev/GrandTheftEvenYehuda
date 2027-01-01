// People who drive round the town: they keep to the right, slow down for bends, stop for whatever stands in their way and never hurry.
import * as THREE from 'three';
import { type Actions, NO_ACTIONS } from '../input/input.ts';
import type { XY } from '../world/geom.ts';
import type { World } from '../world/query.ts';
import { type DriveGraph, type RoadGraph, driveGraph } from '../world/roadgraph.ts';
import type { Car } from './car.ts';
import { pickCar } from './carspecs.ts';
import { TRAFFIC } from './config.ts';
import type { Garage } from './garage.ts';

const STEP = 4, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Points of a way in Three.js x and z, a car's width to the right of the middle. */
export function lane(pts: readonly XY[], reverse: boolean, right: number): XY[] {
  const p = reverse ? [...pts].reverse() : pts, out: XY[] = [];
  let left = 0;
  for (let i = 0; i + 1 < p.length; i++) {
    const [ax, ay] = p[i], [bx, by] = p[i + 1], l = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / (l || 1), dy = (by - ay) / (l || 1);
    for (; left < l; left += STEP) out.push([ax + dx * left + dy * right, -(ay + dy * left - dx * right)]);
    left -= l;
  }
  return out;
}

class Pilot {
  private readonly way: XY[] = [];
  private edge: number;
  private reverse: boolean;
  private stuck = 0;
  private bold = 0;
  private dazed = 0;
  private aside = 0;
  private back = 0;
  private jam = 0;
  /** Seconds in which it has hardly moved. */
  idle = 0;
  private readonly out: Actions = { ...NO_ACTIONS };

  constructor(readonly car: Car, private readonly g: DriveGraph, edge: number, reverse: boolean, from: number, private readonly town: Traffic) {
    this.edge = edge; this.reverse = reverse; this.way = this.points(edge, reverse).slice(from);
    car.pilot = (dt) => this.drive(dt);
  }

  private points(edge: number, reverse: boolean) { const e = this.g.edges[edge], p = lane(e.pts, reverse, e.oneway ? 0 : Math.min(1.75, e.w / 4)); return p.length > 4 ? p.slice(1, -1) : p; }

  /** On to the next street. Service roads lead to gates and yards, so nobody turns into one. */
  private extend() {
    const e = this.g.edges[this.edge], node = this.reverse ? e.a : e.b, all = this.g.out.get(node) ?? [], on = all.filter((o) => o.edge !== this.edge && this.g.edges[o.edge].kind !== 'service'), next = on[Math.floor(Math.random() * on.length)] ?? all.find((o) => o.edge === this.edge) ?? all[0];
    if (!next) return false;
    this.edge = next.edge; this.reverse = next.reverse; this.way.push(...this.points(next.edge, next.reverse));
    return true;
  }

  startled(lost: number) { this.dazed = Math.max(this.dazed, 1 + lost * 0.3); }

  private drive(dt: number): Actions {
    const c = this.car, a = this.out, p = c.rigid.translation(), h = c.heading, s = Math.sin(h), k = Math.cos(h), v = c.speed;
    while (this.way.length < 14 && this.extend());
    while (this.way.length > 2 && (this.way[0][0] - p.x) * s + (this.way[0][1] - p.z) * k < 1 + Math.max(0, v) * 0.1 && Math.hypot(this.way[0][0] - p.x, this.way[0][1] - p.z) < 9) this.way.shift();
    const far = Math.min(this.way.length - 1, 1 + Math.floor(Math.max(0, v) / 5)), aim = this.way[far], on = this.way[Math.min(this.way.length - 1, far + 3)];
    // A car at the kerb: pass it on the left.
    const shift = this.town.squeeze(c, this.way, s, k, this.bold > 0); this.aside += (shift - this.aside) * Math.min(1, dt * 1.5);
    const d = wrap(Math.atan2(aim[0] + k * this.aside - p.x, aim[1] - s * this.aside - p.z) - h), bend = Math.abs(wrap(Math.atan2(on[0] - p.x, on[1] - p.z) - h));
    let want = THREE.MathUtils.lerp(TRAFFIC.speed, TRAFFIC.bend, Math.min(1, Math.max(Math.abs(d), bend) / 0.8));
    this.dazed = Math.max(0, this.dazed - dt); this.bold = Math.max(0, this.bold - dt);
    const gap = this.town.gap(c, s, k, this.bold > 0);
    if (gap < 1.2 || this.dazed) want = 0; else want = Math.min(want, gap * 0.8);
    // It wants to go and can't: something it doesn't see is in the way. Back a little, then try again.
    this.jam = want > 1 && Math.abs(v) < 0.3 ? this.jam + dt : 0; if (this.jam > 2) { this.back = 1.6; this.jam = 0; }
    if ((this.back -= dt) > 0) { a.moveX = THREE.MathUtils.clamp(d * 2, -1, 1); a.moveY = v > -2 ? -0.5 : 0; a.jumpHeld = false; return a; }
    if (want < 0.5 && !this.dazed) { this.stuck += dt; if (this.stuck > 5) { this.bold = 7; this.stuck = 0; } } else this.stuck = 0;
    this.idle = Math.abs(v) < 0.4 ? this.idle + dt : 0;
    a.moveX = THREE.MathUtils.clamp(-d * 2.4, -1, 1);
    a.jumpHeld = want < 0.3 && v < 1.2;
    a.moveY = a.jumpHeld ? 0 : v > want + 0.4 ? (v > 1.5 ? -Math.min(0.8, (v - want) * 0.4) : 0) : Math.min(0.7, Math.max(0, want - v) * 0.4);
    return a;
  }
}

export class Traffic {
  readonly pilots: Pilot[] = [];
  private readonly g: DriveGraph;
  private readonly starts: { edge: number; reverse: boolean; from: number; x: number; z: number; h: number }[] = [];
  private tick = 0;
  /** The next car to set out. */
  private next: ReturnType<typeof pickCar> | null = null;
  private n = 1;
  private readonly at = new THREE.Vector3();

  constructor(graph: RoadGraph, private readonly garage: Garage, private readonly world: World, private readonly most: number, private readonly reach: number, private readonly there: (x: number, y: number) => boolean, /** Where people stand, x and z one after the other; the player is the first. */ private readonly people: number[]) {
    this.g = driveGraph(graph);
    this.g.edges.forEach((e, edge) => {
      if (e.len < 40 || e.kind === 'service' || (this.g.out.get(e.b)?.length ?? 0) < 2) return;
      for (const reverse of e.oneway ? [false] : [false, true]) { const p = lane(e.pts, reverse, e.oneway ? 0 : Math.min(1.75, e.w / 4)); for (let i = 3; i < p.length - 5; i += 5) this.starts.push({ edge, reverse, from: i, x: p[i][0], z: p[i][1], h: Math.atan2(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) }); }
    });
  }

  /** Free metres ahead of a car. */
  gap(c: Car, s: number, k: number, bold: boolean): number {
    const p = c.rigid.translation(), bb = c.shape.bb, look = 5 + Math.max(0, c.speed) * 1.5; let gap = 99;
    const see = (x: number, z: number, half: number, long: number) => { const dx = x - p.x, dz = z - p.z, f = dx * s + dz * k - bb[5] - long; if (f < look && f > -long - 1 && Math.abs(dx * k - dz * s) < bb[3] + half) gap = Math.min(gap, Math.max(0, f)); };
    for (const o of this.garage.live) if (o !== c && Math.abs(o.position.y - p.y) < 3) {
      const q = o.rigid.translation(), along = Math.abs(Math.sin(o.heading) * s + Math.cos(o.heading) * k), l = o.shape.bb[5] * along + o.shape.bb[3] * (1 - along), w = o.shape.bb[3] * along + o.shape.bb[5] * (1 - along);
      // Two that wait for each other: after a while one of them goes.
      if (!(bold && o.pilot)) see(q.x, q.z, w + 0.25, l);
    }
    for (let i = 0; i < this.people.length; i += 2) see(this.people[i], this.people[i + 1], 0.6, bold ? 0.5 : 2.6);
    return gap;
  }

  /** How far to the left the way must go round cars that stand in it. */
  squeeze(c: Car, way: XY[], s: number, k: number, patient: boolean): number {
    const p = c.rigid.translation(), half = c.shape.bb[3]; let shift = 0;
    const pass = (x: number, z: number, w: number) => {
      const f = (x - p.x) * s + (z - p.z) * k;
      if (f < -5 || f > 18) return;
      let near = 99, side = 0;
      for (let i = 0; i + 1 < Math.min(8, way.length); i++) { const dx = way[i + 1][0] - way[i][0], dz = way[i + 1][1] - way[i][1], l = Math.hypot(dx, dz) || 1, ox = x - way[i][0], oz = z - way[i][1], along = (ox * dx + oz * dz) / l, off = (ox * dz - oz * dx) / l; if (along > -5 && along < l + 1 && Math.abs(off) < near) { near = Math.abs(off); side = off; } }
      if (side < 0.7 && side > -3.6) shift = Math.max(shift, side + w + half + 0.35);
    };
    for (const q of this.garage.parked) if (Math.abs(q.at.x - p.x) < 22 && Math.abs(q.at.z - p.z) < 22) pass(q.at.x, q.at.z, 0.9);
    for (const o of this.garage.live) if (o !== c && !o.pilot && !o.driven && Math.abs(o.speed) < 0.3) pass(o.position.x, o.position.z, o.shape.bb[3]);
    // Somebody who stands in the road for long is passed too.
    if (patient) for (let i = 0; i < this.people.length; i += 2) pass(this.people[i], this.people[i + 1], 0.5);
    return Math.min(2.6, shift);
  }

  /** Once a frame. `look` is where the camera looks. */
  update(at: THREE.Vector3, look: THREE.Vector3) {
    if (++this.tick % 12) return;
    const far = Math.min(TRAFFIC.far, this.reach - 8);
    for (let i = this.pilots.length - 1; i >= 0; i--) {
      const { car, idle } = this.pilots[i], d = car.position.distanceTo(at), ahead = (car.position.x - at.x) * look.x + (car.position.z - at.z) * look.z > 0;
      if (!car.pilot) { this.pilots.splice(i, 1); continue; }
      if (car.wait) continue;
      if (d > far + 25 || !this.there(car.position.x, -car.position.z) || (d > 30 && !ahead && (d > far || idle > 12)) || (idle > 15 && d > 50)) { this.pilots.splice(i, 1); this.garage.remove(car); }
    }
    if (this.pilots.length >= this.most) return;
    for (let n = 0; n < 40; n++) {
      const s = this.starts[Math.floor(Math.random() * this.starts.length)], dx = s.x - at.x, dz = s.z - at.z, d = Math.hypot(dx, dz), seen = dx * look.x + dz * look.z > d * 0.35;
      if (d > far || d < (seen ? Math.max(TRAFFIC.near, far * 0.72) : TRAFFIC.near * 0.7) || !this.there(s.x, -s.z)) continue;
      if (this.garage.live.some((c) => Math.hypot(c.position.x - s.x, c.position.z - s.z) < 14) || [...this.garage.parked].some((p) => Math.hypot(p.at.x - s.x, p.at.z - s.z) < 5.5)) continue;
      const y = this.world.ground(s.x, 200, s.z, 300);
      if (y === null) continue;
      const { kind, color } = this.next ??= pickCar(Math.random(), Math.random()); if (!this.garage.primed(kind)) return;
      const car = this.garage.make(kind, color, this.at.set(s.x, y + 0.03, s.z), s.h);
      this.next = null; if (car) this.pilots.push(new Pilot(car, this.g, s.edge, s.reverse, s.from, this));
      return;
    }
    this.n++;
  }

  /** A driver who was hit stops for a moment. */
  startled(car: Car, lost: number) { this.pilots.find((p) => p.car === car)?.startled(lost); }
}
