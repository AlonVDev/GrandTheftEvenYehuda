// Feet and tyres on soft ground: they leave prints, throw grains and, when it is dry, dust.
import * as THREE from 'three';
import type { Puffs } from '../render/puffs.ts';
import type { Tracks } from '../render/tracks.ts';
import type { World } from '../world/query.ts';
import { SOFT, type Soft } from '../world/soft.ts';
import type { Car } from './car.ts';
import { Crumbs } from './crumbs.ts';

/** Metres between two prints of a tyre; half the width of a tyre and a sole, half a sole's length; metres of a step at walking and at running pace, and from the middle to one foot. */
const PRINT = 0.3, TYRE = 0.105, SOLE = [0.052, 0.15] as const, STRIDE = [0.72, 1.15] as const, FOOT = 0.1;
/** How deep a wheel and a foot sink, and the colour of what flies, by kind of ground. */
const GIVES: Record<Soft, { tyre: number; foot: number; loose: number; color: number }> = { 0: { tyre: 0, foot: 0, loose: 0, color: 0 }, 1: { tyre: 0.35, foot: 0.1, loose: 0.25, color: 0x6b5138 }, 2: { tyre: 0.55, foot: 0.25, loose: 0.5, color: 0x8a6f4c }, 3: { tyre: 0.9, foot: 0.75, loose: 1, color: 0xb89a6c }, 4: { tyre: 1, foot: 0.8, loose: 1, color: 0x8d5a3a } };
const FAR = 45;

interface Roll { x: number; z: number; run: number }

export class Trails {
  readonly crumbs: Crumbs;
  private readonly rolls = new WeakMap<Car, Roll[]>();
  private foot = 1;
  private readonly last = new THREE.Vector3(Infinity, 0, 0);
  private air = false;
  constructor(scene: THREE.Scene, private readonly world: World, private readonly tracks: Tracks, private readonly puffs: Puffs, private readonly most: number) { this.crumbs = new Crumbs(scene, most, (x, y, z) => world.ground(x, y, z, 6)); }

  /** `wet`: 0 dry to 1. `inside`: under a roof nobody leaves prints. */
  update(dt: number, at: THREE.Vector3, cars: Car[], walker: { position: THREE.Vector3; heading: number; speed: number; busy: boolean; flying: boolean }, wet: number, inside: boolean) {
    for (const c of cars) if (!c.asleep && c.position.distanceTo(at) < FAR) this.wheels(c, wet);
    if (!walker.busy && !walker.flying && !inside) this.steps(walker, wet); else this.last.x = Infinity;
    this.crumbs.update(dt);
  }

  private wheels(c: Car, wet: number) {
    let all = this.rolls.get(c); if (!all) this.rolls.set(c, (all = c.contacts.map((w) => ({ x: w.ground.x, z: w.ground.z, run: 0 }))));
    c.contacts.forEach((w, k) => {
      const r = all[k], dx = w.ground.x - r.x, dz = w.ground.z - r.z, l = Math.hypot(dx, dz);
      if (l < PRINT) return;
      const on = w.hit && l < 3 ? this.world.soft.at(w.ground.x, -w.ground.z) : SOFT.none, g = GIVES[on], x = r.x, z = r.z; r.x = w.ground.x; r.z = w.ground.z; r.run += l;
      if (!on) return;
      this.tracks.press(x + dx / 2, z + dz / 2, dx / 2, dz / 2, TYRE, g.tyre * (1 + 0.3 * wet), r.run - l / 2);
      const fast = Math.abs(c.speed), spin = Math.min(1, fast / 14 + Math.abs(c.motion.aside) / 5 + (c.does.hand ? 0.3 : 0)) * g.loose, many = spin * 2.4 * Math.min(1, this.most / 260);
      for (let i = Math.random(); i < many; i++) {
        // Thrown back and up by the tread, and out to the side in a slide.
        const s = Math.sign(c.speed || 1), a = Math.random() * 0.1 - 0.05, up = 0.8 + Math.random() * (1 + fast * 0.16);
        this.crumbs.throw(w.ground.x + a, w.ground.y + 0.04, w.ground.z + a, (dx / l) * (-s * 0.1 - 0.18 * Math.random()) * fast + (Math.random() - 0.5) * 1.6, up, (dz / l) * (-s * 0.1 - 0.18 * Math.random()) * fast + (Math.random() - 0.5) * 1.6, 0.006 + 0.02 * Math.random() ** 3, g.color);
      }
      if (fast > 1) this.crumbs.flight.kick(w.ground.x, w.ground.z, (dx / l) * fast * 0.3, (dz / l) * fast * 0.3, 0.16);
      if (wet < 0.25 && k > 1 && on !== SOFT.lawn && Math.random() < spin * 0.55) this.puffs.earth(w.ground.x, w.ground.y + 0.12, w.ground.z, g.color, 0.5 + fast / 20);
    });
  }

  private steps(p: { position: THREE.Vector3; heading: number; speed: number }, wet: number) {
    const q = p.position, l = Math.hypot(q.x - this.last.x, q.z - this.last.z), run = THREE.MathUtils.smoothstep(p.speed, 2, 4.5), stride = STRIDE[0] + (STRIDE[1] - STRIDE[0]) * run;
    const above = q.y - (this.world.ground(q.x, q.y + 0.3, q.z, 3) ?? q.y), fell = this.air && above < 0.06; this.air = above > 0.25;
    if (this.air || (l < stride && !fell)) return;
    const jump = !Number.isFinite(l) || l > 3; this.last.copy(q); if (jump) return;
    this.foot = -this.foot; const s = Math.sin(p.heading), c = Math.cos(p.heading);
    for (const side of fell ? [1, -1] : [this.foot]) {
      const x = q.x + c * side * FOOT, z = q.z - s * side * FOOT, on = this.world.soft.at(x, -z), g = GIVES[on]; if (!on) continue;
      this.tracks.press(x, z, s * SOLE[1], c * SOLE[1], SOLE[0], g.foot * (fell ? 1.25 : 1) * (1 + 0.4 * wet), null);
      const many = g.loose * (1 + run * 3 + (fell ? 7 : 0)) * Math.min(1, this.most / 200);
      for (let i = Math.random(); i < many; i++) this.crumbs.throw(x - s * 0.1, q.y + 0.03, z - c * 0.1, s * (0.3 + p.speed * 0.25) + (Math.random() - 0.5) * (fell ? 2.4 : 0.9), 0.4 + Math.random() * (0.6 + run * 1.3), c * (0.3 + p.speed * 0.25) + (Math.random() - 0.5) * (fell ? 2.4 : 0.9), 0.004 + 0.011 * Math.random() ** 2, g.color);
      this.crumbs.flight.kick(x, z, s * p.speed * 0.6, c * p.speed * 0.6, 0.14);
      if (wet < 0.25 && on !== SOFT.lawn && (fell || Math.random() < run * 0.7)) this.puffs.earth(x, q.y + 0.06, z, g.color, fell ? 0.5 : 0.25);
    }
  }
}
