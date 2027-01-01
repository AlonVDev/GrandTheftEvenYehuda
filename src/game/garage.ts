// The cars of the town. Most stand at the kerb as light models that never move; those near you are real ones that can be pushed, entered and
// driven, and the nearest of these are drawn in full.
import type * as Rapier from '@dimforge/rapier3d';
import * as THREE from 'three';
import { CarModel, grown } from '../render/carmodel.ts';
import type { Fleet } from '../render/fleet.ts';
import { Under } from '../render/under.ts';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Physics } from '../world/physics.ts';
import type { World } from '../world/query.ts';
import { Car, type CarLook } from './car.ts';
import { BOOK, type BookKind } from './carbook.ts';
import { type CarKind, SPECS, deal, noise, pickCar } from './carspecs.ts';
import { type Near, nextKinds } from './carqueue.ts';
import { GARAGE } from './config.ts';

/** x, y (data frame) and heading of a place to park; with a kind, that one always stands there. */
/** East, north, heading; and where it is known, what kind of car stands there and in which colour. */
export type Spot = [number, number, number, CarKind?, string?];
interface Parked { kind: CarKind; color: number; at: THREE.Vector3; turn: THREE.Quaternion; id: number; body: Rapier.RigidBody | null; bb: number[] }
interface Kit { fleet: Fleet; load: (kind: CarKind) => Promise<GLTF>; /** What shows behind open doors. */ inner: (kind: CarKind) => Promise<GLTF>; envMap: THREE.Texture; detail: 'full' | 'far'; /** Windows in a slot, see CarModel. */ slots: boolean; live: number; /** Cars within `reach` metres get the finest light model, the `most` nearest of them. */ fine: { files: string[]; reach: number; most: number } }

/** The kind whose file a car is drawn from. */
const baseOf = (kind: CarKind) => (BOOK.get(kind as BookKind)?.base ?? kind) as CarKind;
/** Metres between two rings in which cars are counted. */
const RING = 4;

/** A real car that is drawn as one of the light ones. */
class Light implements CarLook {
  readonly full = null;
  constructor(readonly fleet: Fleet, readonly id: number, private readonly size: number) {}
  place(at: THREE.Vector3, turn: THREE.Quaternion) { this.fleet.place(this.id, at, turn, this.size); }
  setWheel() {}
  setLamps() {}
  setTurn() {}
}

export class Garage {
  /** Real cars; the first is the one driven last. */
  readonly live: Car[] = [];
  readonly parked = new Set<Parked>();
  private readonly waiting: Spot[];
  private readonly models = new Map<CarKind, CarModel[]>();
  private readonly loading = new Map<CarKind, Promise<void>>();
  private kit: Kit | null = null;
  private readonly under = new Under(GARAGE.shades);
  private tick = 0;
  private readonly near: Near[] = [];
  private cursor = 0;
  private readonly rings = new Uint16Array(40);
  /** Told about every car that becomes a real one. */
  onReal: (car: Car) => void = () => {};
  /** Somebody to sit at the wheel of a car that is drawn in full, and the way back. */
  crew: { board: (car: Car) => void; empty: (car: Car) => void } | null = null;
  private readonly tmp = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(private readonly physics: Physics, private readonly world: World, private readonly scene: THREE.Scene, first: Car, spots: Spot[], private readonly there: (x: number, y: number) => boolean) {
    this.live.push(first); this.waiting = deal(spots, GARAGE.full);
  }

  get current() { return this.live[0]; }

  /** The light models have come: the streets fill up. */
  open(kit: Kit) { this.kit = kit; this.scene.add(kit.fleet.mesh, this.under.mesh); }

  /** The real car whose side is nearest, within reach. */
  nearest(p: THREE.Vector3, reach: number): Car | null {
    let best: Car | null = null, least = reach;
    for (const c of this.live) {
      const bb = c.shape.bb, q = this.tmp.copy(p).sub(c.position).applyQuaternion(this.turn.copy(c.turn).invert());
      const d = Math.hypot(Math.max(0, Math.abs(q.x) - bb[3]), Math.max(0, q.z - bb[5], bb[2] - q.z));
      if (d < least && Math.abs(q.y) < 2) { least = d; best = c; }
    }
    return best;
  }

  enter(car: Car) {
    if (this.kit) this.show(car);
    this.live.splice(this.live.indexOf(car), 1); this.live.unshift(car); car.driven = true;
  }

  /** Once a frame. `at` is where the player is, in the frame of the picture. */
  update(at: THREE.Vector3) {
    const kit = this.kit;
    if (!kit) return;
    this.tick++;
    this.settle(at); this.shade(at);
    if (this.tick % 10) return;
    const fine = this.sharp(at);
    for (const c of this.live) if (!c.dressed.full) kit.fleet.level((c.dressed as Light).id, this.grade(c.position.distanceTo(at), fine));
    for (const p of this.parked) {
      const d = p.at.distanceTo(at);
      kit.fleet.show(p.id, d < GARAGE.seen); kit.fleet.level(p.id, this.grade(d, fine));
      if (d < GARAGE.solid && !p.body) p.body = this.block(p); else if (d > GARAGE.solid + 15 && p.body) { this.physics.world.removeRigidBody(p.body); p.body = null; }
    }
    // A wreck stays a wreck for as long as there are not too many of them.
    let wrecks = 0; for (const c of this.live) if (c.wrecked) wrecks++;
    for (const c of [...this.live]) if (!c.driven && !c.pilot && !c.wait && c !== this.current && c.position.distanceTo(at) > (c.wrecked && wrecks < 5 ? GARAGE.seen : GARAGE.back)) this.retire(c);
    let next: Parked | null = null, least: number = GARAGE.real;
    for (const p of this.parked) { const d = p.at.distanceTo(at); if (d < least) { least = d; next = p; } }
    if (next) this.wake(next);
    this.choose(at); this.bring(at);
  }

  private grade(d: number, fine: number) { const top = this.kit!.fine.files.length - 1; return d < fine ? top : d < GARAGE.middle ? top - 1 : 0; }

  /** How far the finest models reach just now: less where many cars stand together. */
  private sharp(at: THREE.Vector3): number {
    const { reach, most } = this.kit!.fine, n = this.rings.fill(0), put = (p: THREE.Vector3) => { const i = Math.floor(p.distanceTo(at) / RING); if (i < n.length) n[i]++; };
    for (const c of this.live) put(c.position); for (const p of this.parked) put(p.at);
    let sum = 0, i = 0; while (i < n.length && i * RING < reach && (sum += n[i]) <= most) i++;
    return Math.min(reach, i * RING);
  }

  /** Soft shade on the road under every car nearby that stands on its wheels. */
  private shade(at: THREE.Vector3) {
    const u = this.under; u.start();
    for (const c of this.live) if (!c.aloft && c.position.distanceTo(at) < GARAGE.shade) u.add(c.position, c.turn, c.shape.bb);
    for (const p of this.parked) if (p.at.distanceTo(at) < GARAGE.shade) u.add(p.at, p.turn, p.bb);
    u.done();
  }

  /** The nearest cars are drawn in full, as many as this device can draw; the model of a kind exists once. */
  private choose(at: THREE.Vector3) {
    const order = this.live.filter((c) => c.driven || c.wait || c.position.distanceTo(at) < GARAGE.detail).sort((a, b) => (a.driven || a.wait ? -1 : a.position.distanceTo(at)) - (b.driven || b.wait ? -1 : b.position.distanceTo(at)));
    let room = this.kit!.live + 1;
    const want = new Set<Car>(); for (const c of order) { if (!room) break; want.add(c); room--; }
    for (const c of this.live) if (c.dressed.full && !want.has(c) && c.position.distanceTo(at) > (want.size > this.kit!.live ? 0 : GARAGE.back)) this.hide(c);
    // One a turn, because dressing a car takes time; one whose model is still on its way keeps nobody waiting.
    for (const c of want) if (!c.dressed.full && this.show(c)) break;
  }

  /** Ask for the models of the nearest cars, and on foot or at walking pace for those one comes to next. */
  private bring(at: THREE.Vector3) {
    const calm = !this.current.driven || Math.abs(this.current.speed) < GARAGE.calm, reach = calm ? GARAGE.early : GARAGE.detail, n = this.near; n.length = 0;
    for (const c of this.live) if (!c.dressed.full) { const distance = c.driven || c.wait ? -1 : c.position.distanceTo(at); if (distance < reach) n.push({ kind: c.kind, distance }); }
    for (const p of this.parked) { const distance = p.at.distanceTo(at); if (distance < reach) n.push({ kind: p.kind, distance }); }
    for (const kind of nextKinds(n, (k) => this.models.has(k), this.loading, this.kit!.live + (calm ? 2 : 1), GARAGE.lines)) this.fetch(kind);
  }

  /** Somebody is about to get in: it needs its doors. */
  ready(car: Car) { car.wait = true; this.show(car); }

  /** Draw a car in full, if its model is here and free. Says whether it did. */
  private show(c: Car): boolean {
    if (c.dressed.full || !this.kit) return false;
    const model = this.models.get(c.kind)?.pop();
    if (!model) {
      if (!this.models.has(c.kind)) { if (c.driven || c.wait) this.fetch(c.kind); return false; }
      const other = this.live.find((o) => o !== c && o.kind === c.kind && o.dressed.full && !o.driven && !o.wait);
      if (!other || !(c.driven || c.wait)) return false;
      this.hide(other); return this.show(c);
    }
    const light = c.dressed as Light;
    this.kit.fleet.drop(light.id); model.setPaint(c.color); c.dress(model); c.draw(1); this.scene.add(model.group);
    if (c.pilot) this.crew?.board(c);
    return true;
  }

  private hide(c: Car) {
    const full = c.dressed.full, fleet = this.kit!.fleet, id = fleet.add(c.kind, new THREE.Color(c.color));
    if (!full || id < 0) return;
    this.scene.remove(full.group); const same = this.models.get(c.kind) ?? []; this.models.delete(c.kind); this.models.set(c.kind, [...same, full]); // last in the row: the last to be forgotten
    c.dress(new Light(fleet, id, SPECS[c.kind].size)); c.draw(1); this.crew?.empty(c);
  }

  /** A new real car, for the traffic. Null when the light models are all in use. */
  make(kind: CarKind, color: number, at: THREE.Vector3, heading: number, turn?: THREE.Quaternion, id = this.kit?.fleet.add(kind, new THREE.Color(color)) ?? -1): Car | null {
    if (id < 0) return null;
    const car = new Car(this.physics, this.world, this.shape(kind), new Light(this.kit!.fleet, id, SPECS[kind].size), SPECS[kind], at, heading, turn);
    car.kind = kind; car.color = color; this.live.push(car); this.onReal(car);
    return car;
  }

  /** Out of the world, without a trace. */
  remove(c: Car) {
    if (c.dressed.full) this.hide(c);
    this.live.splice(this.live.indexOf(c), 1); this.kit!.fleet.drop((c.dressed as Light).id); this.physics.world.removeRigidBody(c.rigid);
  }

  /** Find the exact place of the cars in one bay whose street has loaded: on even ground, clear of everything. */
  private settle(at: THREE.Vector3) {
    for (let n = 0; n < 6 && this.waiting.length; n++) {
      const i = this.cursor++ % this.waiting.length, [x, y, h, kept, paint] = this.waiting[i];
      if (Math.hypot(x - at.x, -y - at.z) > GARAGE.seen || !this.there(x, y)) continue;
      const { kind, color } = pickCar(noise(x, y, 2), noise(x, y, 3), kept, paint); if (!this.primed(kind)) { this.cursor--; return; }
      this.waiting.splice(i, 1);
      const shape = this.shape(kind), side = [Math.cos(h), -Math.sin(h)];
      // The town's streets are redrawn from time to time: a car stands beside today's kerb, not in the place it once had.
      for (const out of [0, 0.25, 0.5, 0.75, 1, -0.25]) {
        const p = new THREE.Vector3(x + side[0] * out, 0, -y + side[1] * out), turn = new THREE.Quaternion();
        if (this.stand(p, turn, h, shape.bb)) { this.park(kind, color, p, turn); return; }
      }
      return;
    }
  }

  /** Whether a car of this kind can be set down without making anybody wait; asking brings it nearer. */
  /** All kinds of car there are. */
  get kinds() { return Object.keys(SPECS) as CarKind[]; }
  primed(kind: CarKind) { return this.kit?.fleet.ready(kind) ?? false; }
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
    if ([...this.parked].some((q) => this.touch(p, h, bb, q.at, q.turn, this.shape(q.kind).bb)) || this.live.some((q) => this.touch(p, h, bb, q.position, q.turn, q.shape.bb))) return false;
    const { R, world } = this.physics;
    return !world.intersectionWithShape({ x: p.x, y: mid + 0.95, z: p.z }, turn, new R.Cuboid(bb[3] + 0.1, 0.6, (bb[5] - bb[2]) / 2 + 0.35));
  }

  /** Would two cars touch? Each is a row of circles as wide as the car. */
  private touch(p: THREE.Vector3, h: number, a: number[], q: THREE.Vector3, turn: THREE.Quaternion, b: number[]): boolean {
    if (p.distanceTo(q) > a[5] + b[5] + 1) return false;
    const f = this.tmp.set(0, 0, 1).applyQuaternion(turn), reach = a[3] + b[3] + 0.15;
    for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) {
      const u = (i / 2) * (a[5] - a[3]), v = (k / 2) * (b[5] - b[3]);
      if (Math.hypot(p.x + Math.sin(h) * u - q.x - f.x * v, p.z + Math.cos(h) * u - q.z - f.z * v) < reach) return true;
    }
    return false;
  }

  private park(kind: CarKind, color: number, at: THREE.Vector3, turn: THREE.Quaternion) {
    const kit = this.kit!, id = kit.fleet.add(kind, new THREE.Color(color));
    if (id < 0) return;
    kit.fleet.place(id, at, turn, SPECS[kind].size);
    const p: Parked = { kind, color, at: at.clone(), turn: turn.clone(), id, body: null, bb: this.shape(kind).bb };
    p.body = this.block(p); this.parked.add(p);
  }

  private block(p: Parked): Rapier.RigidBody {
    const { R, world } = this.physics, bb = this.shape(p.kind).bb;
    // Not a fixed body: the ground is whatever is fixed, and nobody should land on a roof.
    const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(p.at.x, p.at.y, p.at.z).setRotation(p.turn));
    world.createCollider(R.ColliderDesc.cuboid(bb[3] - 0.05, (bb[4] - 0.3) / 2, (bb[5] - bb[2]) / 2 - 0.05).setTranslation(0, 0.3 + (bb[4] - 0.3) / 2, (bb[5] + bb[2]) / 2), body);
    return body;
  }

  /** A parked car near the player becomes a real one. */
  private wake(p: Parked) {
    this.parked.delete(p); if (p.body) this.physics.world.removeRigidBody(p.body);
    this.make(p.kind, p.color, p.at, 0, p.turn, p.id);
  }

  private fetch(kind: CarKind) {
    if (this.loading.has(kind)) return;
    const kit = this.kit!, made = BOOK.get(kind as BookKind);
    this.loading.set(kind, kit.load(baseOf(kind)).then((g) => { const m = new CarModel(g, 0xffffff, kit.detail, kit.envMap, SPECS[kind].size, made, kit.slots); this.models.set(kind, [m]); this.fit(kind, m); this.forget(); }, (e) => console.warn(e)).finally(() => this.loading.delete(kind)));
  }

  /** Models of kinds that nobody has been near for the longest time go, when there are too many. */
  private forget() {
    let over = this.models.size - (this.kit!.detail === 'full' ? GARAGE.kinds : GARAGE.kinds / 3);
    for (const [k, list] of this.models) { if (over <= 0) return; if (!list.length || this.live.some((c) => c.kind === k)) continue; over--; for (const m of list) m.dispose(); this.models.delete(k); }
  }

  /** The insides of the doors come after the car itself. */
  fit(kind: CarKind, m: CarModel) { this.kit?.inner(baseOf(kind)).then((g) => m.line(g), (e) => console.warn(e)); }

  /** Far away again: back to a light model where it was left. */
  private retire(c: Car) {
    this.remove(c); this.park(c.kind, c.color, c.position, c.turn);
  }
}
