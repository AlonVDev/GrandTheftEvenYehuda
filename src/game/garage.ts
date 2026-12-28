// The cars of the town. Most stand at the kerb as light models; the few near you are real ones that can be pushed, entered and driven.
import type * as Rapier from '@dimforge/rapier3d';
import * as THREE from 'three';
import { CarModel, grown } from '../render/carmodel.ts';
import type { Fleet } from '../render/fleet.ts';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Physics } from '../world/physics.ts';
import type { World } from '../world/query.ts';
import { Car } from './car.ts';
import { type CarKind, SPECS, pickCar } from './carspecs.ts';
import { GARAGE } from './config.ts';

/** x, y (data frame) and heading of a place at the kerb. */
export type Spot = [number, number, number];
interface Parked { kind: CarKind; color: number; at: THREE.Vector3; turn: THREE.Quaternion; id: number; body: Rapier.RigidBody | null }
interface Kit { fleet: Fleet; load: (kind: CarKind) => Promise<GLTF>; envMap: THREE.Texture; detail: 'full' | 'far'; live: number }

const noise = (x: number, y: number, k: number) => { const s = Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };

export class Garage {
  /** Real cars; the first is the one driven last. */
  readonly live: Car[] = [];
  readonly parked = new Set<Parked>();
  private readonly waiting: Spot[];
  private readonly models = new Map<CarKind, CarModel[]>();
  private readonly loading = new Map<CarKind, Promise<void>>();
  private kit: Kit | null = null;
  private tick = 0;
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(private readonly physics: Physics, private readonly world: World, private readonly scene: THREE.Scene, first: Car, spots: Spot[], private readonly there: (x: number, y: number) => boolean) {
    this.live.push(first); scene.add(first.model.group); this.waiting = [...spots];
  }

  get current() { return this.live[0]; }

  /** The light models have come: the streets fill up. */
  open(kit: Kit) { this.kit = kit; this.scene.add(kit.fleet.mesh); }

  /** The real car whose side is nearest, within reach. */
  nearest(p: THREE.Vector3, reach: number): Car | null {
    let best: Car | null = null, least = reach;
    for (const c of this.live) { const d = Math.max(0, p.distanceTo(c.position) - c.size.long / 2 + 2.1); if (d < least) { least = d; best = c; } }
    return best;
  }

  enter(car: Car) { this.live.splice(this.live.indexOf(car), 1); this.live.unshift(car); car.driven = true; }

  /** Once a frame. `at` is where the player is, in the frame of the picture. */
  update(at: THREE.Vector3) {
    const kit = this.kit;
    if (!kit) return;
    this.tick++;
    this.settle(at);
    if (this.tick % 10) return;
    for (const p of this.parked) {
      const d = p.at.distanceTo(at);
      kit.fleet.show(p.id, d < GARAGE.seen);
      if (d < GARAGE.solid && !p.body) p.body = this.block(p); else if (d > GARAGE.solid + 15 && p.body) { this.physics.world.removeRigidBody(p.body); p.body = null; }
    }
    for (const c of [...this.live]) if (!c.driven && c !== this.current && c.position.distanceTo(at) > GARAGE.back) this.retire(c);
    let next: Parked | null = null, least = GARAGE.real;
    for (const p of this.parked) { const d = p.at.distanceTo(at); if (d < least) { least = d; next = p; } }
    if (next) this.wake(next, at);
  }

  /** Find the exact place of the cars in one bay whose street has loaded: on even ground, clear of everything. */
  private settle(at: THREE.Vector3) {
    for (let n = 0; n < 6 && this.waiting.length; n++) {
      const i = (this.tick * 6 + n) % this.waiting.length, [x, y, h] = this.waiting[i];
      if (Math.hypot(x - at.x, -y - at.z) > GARAGE.seen || !this.there(x, y)) continue;
      this.waiting.splice(i, 1);
      if (noise(x, y, 1) > GARAGE.full) return;
      const { kind, color } = pickCar(noise(x, y, 2), noise(x, y, 3)), shape = this.shape(kind), side = [Math.cos(h), -Math.sin(h)];
      // The town's streets are redrawn from time to time: a car stands beside today's kerb, not in the place it once had.
      for (const out of [0, 0.25, 0.5, 0.75, 1, -0.25]) {
        const p = new THREE.Vector3(x + side[0] * out, 0, -y + side[1] * out), turn = new THREE.Quaternion();
        if (this.stand(p, turn, h, shape.bb)) { this.park(kind, color, p, turn); return; }
      }
      return;
    }
  }

  private shape(kind: CarKind) { return grown(this.kit!.fleet.index[kind], SPECS[kind].size); }

  /** Put p on the ground and tilt turn to it, or say that a car doesn't fit there. */
  private stand(p: THREE.Vector3, turn: THREE.Quaternion, h: number, bb: number[]): boolean {
    const s = Math.sin(h), c = Math.cos(h), g: number[] = [], w = bb[3] + 0.08, l = bb[5];
    for (const [a, b] of [[w, l], [-w, l], [w, -l], [-w, -l], [0, 0]]) { const y = this.world.ground(p.x + c * a + s * b, 200, p.z - s * a + c * b, 300); if (y === null) return false; g.push(y); }
    const pitch = (g[2] + g[3] - g[0] - g[1]) / 2 / (2 * l), roll = (g[0] + g[2] - g[1] - g[3]) / 2 / (2 * w), mid = (g[0] + g[1] + g[2] + g[3]) / 4;
    // A kerb under one wheel shows as a corner that is off the plane of the others, or as a steep tilt.
    if (Math.abs(g[0] + g[3] - g[1] - g[2]) > 0.09 || Math.abs(g[4] - mid) > 0.07 || Math.abs(roll) > 0.055 || Math.abs(pitch) > 0.2) return false;
    turn.setFromAxisAngle(this.up, h).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, 0, roll)));
    p.y = mid;
    for (const q of [...this.parked].map((c) => ({ at: c.at, long: this.shape(c.kind).bb[5] * 2 })).concat(this.live.map((c) => ({ at: c.position, long: c.size.long })))) if (q.at.distanceTo(p) < q.long / 2 + l + 0.4) return false;
    const { R, world } = this.physics;
    return !world.intersectionWithShape({ x: p.x, y: mid + 0.95, z: p.z }, turn, new R.Cuboid(bb[3] + 0.1, 0.6, (bb[5] - bb[2]) / 2 + 0.35));
  }

  private park(kind: CarKind, color: number, at: THREE.Vector3, turn: THREE.Quaternion) {
    const kit = this.kit!, id = kit.fleet.add(kind, new THREE.Color(color));
    if (id < 0) return;
    kit.fleet.place(id, at, turn, SPECS[kind].size);
    const p: Parked = { kind, color, at: at.clone(), turn: turn.clone(), id, body: null };
    p.body = this.block(p); this.parked.add(p);
  }

  private block(p: Parked): Rapier.RigidBody {
    const { R, world } = this.physics, bb = this.shape(p.kind).bb;
    // Not a fixed body: the ground is whatever is fixed, and nobody should land on a roof.
    const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(p.at.x, p.at.y, p.at.z).setRotation(p.turn));
    world.createCollider(R.ColliderDesc.cuboid(bb[3] - 0.05, (bb[4] - 0.3) / 2, (bb[5] - bb[2]) / 2 - 0.05).setTranslation(0, 0.3 + (bb[4] - 0.3) / 2, (bb[5] + bb[2]) / 2), body);
    return body;
  }

  /** A parked car near the player becomes a real one, when its model has loaded and there is room for one more. */
  private wake(p: Parked, at: THREE.Vector3) {
    const kit = this.kit!, free = this.models.get(p.kind);
    if (!free) { this.fetch(p.kind); return; }
    if (this.live.length > kit.live) {
      const far = this.live.filter((c) => !c.driven && c !== this.current).sort((a, b) => b.position.distanceTo(at) - a.position.distanceTo(at))[0];
      if (!far || far.position.distanceTo(at) < p.at.distanceTo(at) + 3) return;
      this.retire(far);
    }
    const model = free.pop();
    if (!model) { this.models.delete(p.kind); return; }
    this.parked.delete(p); kit.fleet.drop(p.id); if (p.body) this.physics.world.removeRigidBody(p.body);
    model.setPaint(p.color);
    const car = new Car(this.physics, this.world, model, SPECS[p.kind], p.at, 0, p.turn);
    car.kind = p.kind; car.color = p.color; this.live.push(car); this.scene.add(model.group);
  }

  private fetch(kind: CarKind) {
    if (this.loading.has(kind)) return;
    const kit = this.kit!;
    this.loading.set(kind, kit.load(kind).then((g) => { this.models.set(kind, [new CarModel(g, 0xffffff, kit.detail, kit.envMap, SPECS[kind].size)]); }, (e) => console.warn(e)).finally(() => this.loading.delete(kind)));
  }

  /** Far away again: back to a light model where it was left. */
  private retire(c: Car) {
    this.live.splice(this.live.indexOf(c), 1); this.scene.remove(c.model.group);
    this.physics.world.removeRigidBody(c.rigid);
    this.models.set(c.kind, [...(this.models.get(c.kind) ?? []), c.model]);
    this.park(c.kind, c.color, c.position, c.turn);
  }
}
