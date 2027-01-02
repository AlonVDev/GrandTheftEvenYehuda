// The car: a solid body on four springs. Along the road it moves by White City's rules (drive.ts); up and down, over kerbs and
// against walls it is a body like any other. Bends lean it and brakes dip its nose through the same springs.
import { type Drives, Wheelman } from './wheelman.ts';
import type * as Rapier from '@dimforge/rapier3d';
import * as THREE from 'three';
import { type Actions, NO_ACTIONS } from '../input/actions.ts';
import type { CarModel, CarPart, CarShape } from '../render/carmodel.ts';
import type { Dash, Gauges } from '../render/dash.ts';
import type { Physics } from '../world/physics.ts';
import type { World } from '../world/query.ts';
import { wayOut } from './wayout.ts';
import { redo, show } from './wreckshow.ts';
import { type Break, Wreck } from './wreck.ts';
import type { CarKind, CarSpec } from './carspecs.ts';
import { Signal } from './signal.ts';
import { CAR } from './config.ts';
import { type Crash, type Hit, blows, touches } from './crash.ts';
import { NOT_LOOSE } from './debris.ts';
import type { Figure } from './figure.ts';
import { type Motion, drive, springs, topSpeed } from './drive.ts';

const WHEELS: (keyof CarShape['wheels'])[] = ['fl', 'fr', 'rl', 'rr'], G = 9.81, UP = new THREE.Vector3(0, 1, 0);
/** Free height under the solid body: more than the highest kerb with the nose dipped, or kerbs would stop the car dead. */
const LIFT = 0.36;
/** Metres above the wheel's middle from which it looks for the road. */
const EYE = 0.4;
const FLAPS: CarPart[] = ['FL', 'FR', 'RL', 'RR', 'hood', 'boot', 'boot2'];
/** Seconds on its side or roof before a driven car is put back on its wheels. */
const FLIPPED = 2;
/** What the driver does who wants to stop. */
const GAUGES: Gauges = { kmh: 0, steer: 0, hand: false, health: 1, reverse: false, hour: 12, x: 0, z: 0, heading: 0, top: 200 };
const BRAKES: Actions = { ...NO_ACTIONS, jumpHeld: true };

interface Wheel { at: THREE.Vector3; offset: number; soft: number; rise: number; roll: number; load: number; hit: boolean; normal: THREE.Vector3; ground: THREE.Vector3 }

/** How a car is drawn: the full model, or one of the light ones. */
export interface CarLook { place(at: THREE.Vector3, turn: THREE.Quaternion): void; setWheel(i: number, key: keyof CarShape['wheels'], drop: number, steer: number, roll: number): void; setLamps(brake: boolean, reverse: boolean): void; /** Which indicators shine now: 1 left, -1 right. */ setTurn(side: number): void; full: CarModel | null }
interface Swing { to: number; v: number; rate: number }

export class Car {
  /** Whoever steers when it is not the player, and the body at the wheel. */
  pilot: ((dt: number) => Actions) | null = null;
  driver: Figure | null = null;
  /** The brake lamps are on. */
  braking = false; /** Its reversing lamps shine; which indicators do, 1 left, -1 right. */ backing = false; turning = 0;
  /** The driver wants to get out: it brakes until it stands. */
  stopping = false;
  /** Somebody is getting in or out: it stands still. */
  wait = false;
  /** 1 as new, 0 as battered as it gets: it smokes, but it always drives (Amit). */
  health = 1;
  onCrash: ((c: Crash<Car>) => void) | null = null;
  /** A part flew off. */
  onLoose: ((part: THREE.Object3D, car: Car) => void) | null = null;
  readonly hits: Hit[] = [];
  private readonly swings = new Map<CarPart, Swing>();
  private readonly gone = new Set<CarPart>();
  /** Everything small that is broken: mirrors, panes, lamps, bumpers, tyres; and fire. */
  readonly wreck: Wreck;
  /** A pane burst, or a wheel or an engine went: for the splinters and the flames. `at` is in the world. */
  onBreak: ((what: 'glass' | 'boom', at: THREE.Vector3) => void) | null = null;
  private inside = false;
  /** Hands and feet of whoever sits at the wheel, and what they do now. */
  readonly hands = new Wheelman();
  readonly does: Drives = { steer: 0, gas: 0, brake: false, hand: false, back: false, ahead: 0, aside: 0 };
  private lights: CarModel | null = null;
  private readonly sent = new THREE.Vector3();
  private sore = 0;
  readonly position = new THREE.Vector3();
  readonly turn = new THREE.Quaternion();
  /** Forward speed, m/s. */
  speed = 0;
  driven = false;
  kind: CarKind = 'leon';
  color = 0x8a1214;
  private readonly body: Rapier.RigidBody;
  private readonly wheels: Wheel[];
  /** In the air, on its side or on its roof. */
  aloft = false;
  private readonly from = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  private readonly to = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  private readonly base: number;
  private readonly tyreR: number;
  private flipped = 0;
  private readonly signal = new Signal();
  readonly motion: Motion = { ahead: 0, aside: 0, yaw: 0, steer: 0 };
  private readonly spring: { rate: number; travel: number; bar: number };
  private held = false;
  private readonly tmp = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private readonly w = new THREE.Vector3();
  private readonly mid = new THREE.Vector3();
  get asleep() { return this.held; } /** Where the wheels touch the ground. */ get contacts(): readonly { ground: THREE.Vector3; hit: boolean }[] { return this.wheels; }
  readonly up = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();
  private readonly face = new THREE.Vector3();
  private readonly left = new THREE.Vector3();
  private readonly speedAt = new THREE.Vector3();
  private readonly push = new THREE.Vector3();
  private readonly ray: Rapier.Ray;

  constructor(private readonly physics: Physics, private readonly world: World, readonly shape: CarShape, private look: CarLook, readonly spec: CarSpec, at: THREE.Vector3, heading: number, turn?: THREE.Quaternion) {
    const { R, world: w } = physics, bb = shape.bb, q = turn ?? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading), s = shape.wheels;
    const wide = bb[3] - bb[0], high = bb[4] - bb[1], long = bb[5] - bb[2], hx = wide / 2 - 0.08, hy = (high - LIFT) / 2, hz = long / 2 - 0.05, side = wide * 0.42, half = (s.fl[2] - s.rl[2]) / 2, m = spec.mass;
    this.body = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(at.x, at.y + 0.02, at.z).setRotation(q).setAngularDamping(0).setCanSleep(false)
      .setAdditionalMassProperties(spec.mass, { x: 0, y: CAR.low, z: (s.fl[2] + s.rl[2]) / 2 }, { x: m * 0.95 * half ** 2, y: (m * (long ** 2 + wide ** 2)) / 12, z: m * 1.05 * side ** 2 }, { x: 0, y: 0, z: 0, w: 1 }));
    // The mass is given above; the shapes only touch things.
    w.createCollider(R.ColliderDesc.roundCuboid(hx - 0.1, hy * 0.45 - 0.1, hz - 0.1, 0.1).setTranslation(0, LIFT + hy * 0.45, (bb[5] + bb[2]) / 2).setDensity(0).setFriction(0.05).setRestitution(0.22), this.body);
    w.createCollider(R.ColliderDesc.cuboid(hx * 0.8, hy * 0.5, hz * 0.5).setTranslation(0, LIFT + hy * 1.45, -0.25).setDensity(0).setFriction(0.05).setRestitution(0.22), this.body);
    this.wreck = new Wreck(shape); this.base = s.fl[2] - s.rl[2]; this.tyreR = shape.tireR;
    this.spring = springs(spec, this.tyreR);
    // White City's springs stand a little further out than the wheels, and its body has no weight above them: the bars make up for both.
    this.spring.bar = ((1 + 2 * this.spring.bar) * 1.05 * (side / Math.abs(s.fl[0])) ** 2 - 1) / 2;
    this.wheels = WHEELS.map((k) => ({ at: new THREE.Vector3(...s[k]), offset: 0, soft: 0, rise: 0, roll: 0, load: 0, hit: false, normal: new THREE.Vector3(0, 1, 0), ground: new THREE.Vector3() }));
    this.ray = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    this.read(this.to); this.from.p.copy(this.to.p); this.from.q.copy(this.to.q); this.draw(1);
  }

  get rigid() { return this.body; }
  get size() { const b = this.shape.bb; return { long: b[5] - b[2], high: b[4] }; }
  get velocity() { return this.v; }
  get heading() { this.tmp.set(0, 0, 1).applyQuaternion(this.turn); return Math.atan2(this.tmp.x, this.tmp.z); }

  step(dt: number, a: Actions | null) {
    if (this.held) return;
    const sure = !!a;
    if (this.wait) a = null; else if (!a && this.pilot) a = this.pilot(dt);
    if (this.stopping && a) { BRAKES.moveX = a.moveX; a = BRAKES; }
    this.locate();
    const m = this.motion, before = m.ahead, hits = this.suspend(dt), hand = !a || a.jumpHeld, gas = a?.moveY ?? 0;
    // The ground plane under the wheels, with the car's directions on it.
    this.ahead.addScaledVector(this.face, -this.ahead.dot(this.face)).normalize(); this.left.crossVectors(this.face, this.ahead);
    const up = this.v.dot(this.face), was = this.v.dot(this.ahead), slip = this.v.dot(this.left);
    // What a knock added to the turning of the car fades by itself.
    const spin = THREE.MathUtils.clamp(this.w.dot(this.face) - m.yaw, -2.2, 2.2) * Math.exp(-CAR.calm * dt);
    m.ahead = was; m.aside = slip;
    const on = this.world.soft.holds(this.p.x, -this.p.z); drive(m, this.spec, this.base, gas, a?.moveX ?? 0, hand, !!a, hits > 0, dt, this.world.road * on.hold, sure, on.drag);
    const does = this.does; does.gas = gas; does.hand = !!a && !this.stopping && hand; does.brake = !!a && (this.stopping || gas * was < -0.4 || (hand && Math.abs(was) < 0.3)); does.back = !!a && (was < -0.4 || (gas < 0 && was < 0.4) || (does.back && was < 0.4 && gas <= 0)); does.aside = m.yaw * m.ahead; does.ahead += ((m.ahead - was) / dt - does.ahead) * Math.min(1, dt * 10);
    this.braking = !!a && (hand || gas * was < -0.4);
    this.backing = !!a && gas < 0 && was < 0.5; this.turning = this.signal.step(dt, a ? a.moveX : 0, was); this.look.setLamps(this.braking, this.backing); this.look.setTurn(this.turning);
    for (const w of this.wheels) { this.push.copy(w.normal).multiplyScalar(w.load * dt); if (w.hit) this.body.applyImpulseAtPoint(this.push, w.ground, true); if (!(hand && a)) w.roll = (w.roll + (m.ahead / this.tyreR) * dt) % (2 * Math.PI); }
    if (hits) {
      // The tyres answer to nothing but the rules above: a slope does not pull the car along.
      const g = -this.physics.world.gravity.y * dt, l = this.body.linvel();
      this.push.set(l.x, l.y, l.z); const lift = this.push.dot(this.face) - up;
      this.push.copy(this.ahead).multiplyScalar(m.ahead + g * this.ahead.y).addScaledVector(this.left, m.aside + g * this.left.y).addScaledVector(this.face, up + lift);
      this.body.setLinvel(this.push, true);
      // Weight stays behind: the body leans out of bends, dips its nose when braking and lifts it when starting.
      const gain = THREE.MathUtils.clamp((m.ahead - before) / dt, -12, 9), bend = THREE.MathUtils.clamp(m.yaw * m.ahead, -11, 11), k = this.spec.mass * CAR.low * dt;
      this.push.copy(this.ahead).multiplyScalar(bend * k).addScaledVector(this.left, -gain * CAR.dive * k);
      this.body.applyTorqueImpulse(this.push, true);
    }
    const w = this.body.angvel(); this.push.set(w.x, w.y, w.z); this.push.addScaledVector(this.face, m.yaw + spin - this.push.dot(this.face));
    this.upright(dt, hits); this.body.setAngvel(this.push, true);
    this.border(dt);
    const go = this.body.linvel(); this.sent.set(go.x, go.y, go.z);
    this.speed = m.ahead;
    this.flipped = a && this.up.y < 0.35 && this.v.length() < 2 ? this.flipped + dt : 0;
    if (this.p.y < -50 || this.flipped > FLIPPED) this.reset();
  }

  /** A car never tips over: past the lean of a hard bend, the roll in `push` turns back towards the road, or in the air towards level. */
  private upright(dt: number, hits: number) {
    const n = hits > 1 ? this.face : UP, side = this.tmp.set(1, 0, 0).applyQuaternion(this.q), tilt = Math.atan2(-side.dot(n), this.up.dot(n)), over = Math.abs(tilt) - CAR.lean;
    if (over <= 0) return;
    const to = Math.sign(tilt), back = Math.min(3.5, over * 9), roll = this.push.dot(this.ahead) * to;
    if (roll < back) this.push.addScaledVector(this.ahead, (back - roll) * to * Math.min(1, dt * 25));
  }

  /** Where the body is and how it moves, for this step. */
  private locate() {
    const p = this.body.translation(), q = this.body.rotation(), v = this.body.linvel(), w = this.body.angvel(), m = this.body.worldCom();
    this.p.set(p.x, p.y, p.z); this.q.set(q.x, q.y, q.z, q.w); this.v.set(v.x, v.y, v.z); this.w.set(w.x, w.y, w.z); this.mid.set(m.x, m.y, m.z);
    this.up.set(0, 1, 0).applyQuaternion(this.q); this.ahead.set(0, 0, 1).applyQuaternion(this.q);
  }

  /** Find the road under every wheel and share the weight out. Returns how many wheels stand on something. */
  private suspend(dt: number): number {
    const { R, world } = this.physics, s = this.spec, c = CAR.spring, part = s.mass / 4, k = (2 * Math.PI * this.spring.rate) ** 2 * part, rest = (part * G) / k, damp = 2 * Math.sqrt(k * part);
    const ease = 1 - Math.exp(-dt * (10 + Math.abs(this.motion.ahead) / c.soft));
    let hits = 0;
    this.ray.dir = this.push.copy(this.up).negate(); this.face.set(0, 0, 0);
    for (const [i, w] of this.wheels.entries()) {
      const R1 = this.tyreR * Wreck.radius(this.wreck.wheels[i]);
      this.tmp.set(w.at.x, w.at.y + EYE, w.at.z).applyQuaternion(this.q).add(this.p);
      this.ray.origin = this.tmp;
      const hit = world.castRayAndGetNormal(this.ray, EYE + R1 + c.down, true, R.QueryFilterFlags.EXCLUDE_KINEMATIC, NOT_LOOSE, undefined, this.body);
      w.hit = !!hit; w.load = 0;
      if (!hit) { w.offset = w.soft = -c.down; w.rise = 0; continue; }
      hits++;
      w.offset = Math.min(EYE, EYE + R1 - hit.timeOfImpact);
      w.normal.set(hit.normal.x, hit.normal.y, hit.normal.z);
      w.ground.copy(this.tmp).addScaledVector(this.up, -hit.timeOfImpact);
      this.face.add(w.normal);
      // The tyre and the arm swallow small and sudden steps: the spring feels the road averaged over a short way, not every edge in it.
      const was = w.soft, body = -this.at(w.ground).dot(w.normal);
      w.soft += body * dt; w.soft += (w.offset - w.soft) * ease;
      w.rise = (w.soft - was) / dt;
      const closing = THREE.MathUtils.clamp(w.rise, -4, 4), at = w.soft;
      w.load = k * (rest + at) + damp * (closing > 0 ? c.dampIn : c.dampOut) * closing + (at > this.spring.travel ? k * c.stop * (at - this.spring.travel) : 0);
    }
    for (const i of [0, 2]) {
      const [a, b] = [this.wheels[i], this.wheels[i + 1]], f = k * this.spring.bar * (a.soft - b.soft);
      if (a.hit) a.load += f; if (b.hit) b.load -= f;
    }
    for (const w of this.wheels) w.load = Math.max(0, Math.min(w.load, part * G * 6));
    this.aloft = hits < 2;
    if (hits) this.face.normalize(); else this.face.copy(this.up);
    return hits;
  }

  /** Speed of the body at a point of the world. */
  private at(p: THREE.Vector3) { return this.speedAt.copy(p).sub(this.mid).cross(this.w).negate().add(this.v); }

  private border(dt: number) {
    const l = this.body.linvel(), [mx, my] = this.world.allowed(this.p.x, -this.p.z, l.x * dt, -l.z * dt);
    if (Math.abs(mx - l.x * dt) > 1e-6 || Math.abs(my + l.z * dt) > 1e-6) this.body.setLinvel({ x: mx / dt, y: l.y, z: -my / dt }, true);
  }

  /** After the world has moved. */
  read(into = this.to) {
    if (into === this.to) { this.feel(); this.from.p.copy(this.to.p); this.from.q.copy(this.to.q); }
    const p = this.body.translation(), q = this.body.rotation();
    into.p.set(p.x, p.y, p.z); into.q.set(q.x, q.y, q.z, q.w);
  }

  draw(alpha: number, dt = 0) {
    this.position.lerpVectors(this.from.p, this.to.p, alpha);
    this.turn.slerpQuaternions(this.from.q, this.to.q, alpha);
    this.look.place(this.position, this.turn); this.swing(dt); const full = this.look.full, on = this.driven || !!this.pilot; if (full) { full.run(on); full.wipers?.update(dt, on); }
    for (let i = 0; i < 4; i++) { const w = this.wheels[i]; this.look.setWheel(i, WHEELS[i], -Math.min(w.offset, this.spring.travel + 0.02), i < 2 ? this.motion.steer : 0, w.roll); }
  }

  /** A blow changes the speed at once; nothing else does. The metal gives in proportion to the speed that was lost. */
  private feel() {
    this.sore = Math.max(0, this.sore - 1 / 60);
    if (this.held || !this.sent.lengthSq()) return;
    const v = this.body.linvel(), dx = v.x - this.sent.x, dz = v.z - this.sent.z, lost = Math.hypot(dx, dz);
    this.sent.set(0, 0, 0);
    if (lost < 1.4) return;
    const p = this.body.translation(), q = this.body.rotation(); this.tmp.set(p.x, p.y, p.z); this.q.set(q.x, q.y, q.z, q.w);
    const dir = new THREE.Vector3(dx, 0, dz).divideScalar(lost).applyQuaternion(this.q.clone().invert()), bb = this.shape.bb, { list, other, flat } = touches(this.physics, this.body);
    const all = blows(list, dir, flat);
    // Without a point of contact: the side that faces the blow.
    if (!all.length) { const k = Math.min(bb[3] / Math.max(0.01, Math.abs(dir.x)), bb[5] / Math.max(0.01, Math.abs(dir.z))); all.push({ at: new THREE.Vector3(-dir.x * k, 0.6, -dir.z * k), width: 0.8 }); }
    all.forEach((b, i) => this.hurt(b.at, dir, lost, b.width, other, i > 0));
  }

  /** What stopped it broke after all: some of the speed it lost comes back. `dir`: the way it was pushed, in the world. */
  ease(dir: THREE.Vector3, back: number) { const v = this.body.linvel(); this.body.setLinvel({ x: v.x - dir.x * back, y: v.y, z: v.z - dir.z * back }, true); }

  /** Something in the street gave way to the car: `cost` is the share of its speed it lost; a hedge leaves no dents. */
  struck(at: THREE.Vector3, cost: number, width: number, dents = true) {
    const v = this.body.linvel(), /* The heavier the car, the less the same thing holds it up. */ share = Math.min(0.75, cost * (1300 / this.spec.mass) ** 0.75), lost = Math.hypot(v.x, v.z) * share, k = 1 - share, inv = this.turn.clone().invert();
    const dir = new THREE.Vector3(-v.x, 0, -v.z).normalize().applyQuaternion(inv), p = at.clone().sub(this.position).applyQuaternion(inv), bb = this.shape.bb;
    p.x = THREE.MathUtils.clamp(p.x, bb[0], bb[3]); p.z = THREE.MathUtils.clamp(p.z, bb[2], bb[5]);
    this.body.setLinvel({ x: v.x * k, y: v.y, z: v.z * k }, true);
    // This loss is known: it is not one more blow after the step.
    if (this.sent.lengthSq()) this.sent.set(v.x * k, v.y, v.z * k);
    if (dents) this.hurt(p, dir, Math.max(lost, 1.5) * 1.6, width, null, false, true);
  }

  /** `also`: one more place of the same crash, which costs no health of its own. */
  hurt(at: THREE.Vector3, dir: THREE.Vector3, lost: number, width: number, other: Rapier.RigidBody | null, also = false, gave = false) {
    const heavy = (1200 / Math.max(800, this.spec.mass)) ** 0.35, depth = Math.min(0.4, Math.max(lost < 1 ? 0.005 : 0.018, (lost - 2.4) * 0.024) * THREE.MathUtils.clamp(1.7 / width, 1, 6) ** 0.28 * heavy);
    if (!also) this.health = Math.max(0, this.health - Math.max(0, lost - 5) ** 2 * 0.0032 * heavy);
    // Leaning on a wall is one blow, not sixty a second.
    if (also || this.sore <= 0 || lost > 4) { const h = { at: at.clone(), dir: dir.clone(), depth, width, seed: Math.random() * 100 }; this.hits.push(h); if (this.hits.length > 24) this.hits.shift(); this.look.full?.dent(h); }
    this.sore = 0.25;
    const front = at.z > this.shape.bb[5] * 0.55, rear = at.z < this.shape.bb[2] * 0.55, side = !front && !rear;
    this.breaks(this.wreck.hit(at, lost, width)); if (this.health <= 0) this.breaks(this.wreck.boom());
    const left = at.x > 0, back: CarPart = left ? 'RL' : 'RR', part: CarPart = side ? (at.z < this.shape.eye[2] - 0.55 && this.look.full?.has(back) ? back : left ? 'FL' : 'FR') : front ? 'hood' : 'boot';
    if (lost > (side ? 13 : 12)) this.lose(part); else if (lost > 7) this.door(part, true, 5, side ? 0.55 : 0.3);
    this.onCrash?.({ car: this, at: at.clone().applyQuaternion(this.turn).add(this.position), lost, other, dir: gave ? null : dir.clone().applyQuaternion(this.turn) });
  }

  /** Show what broke. */
  private breaks(list: Break[]) {
    show(list, this.wreck, this.look.full, (o) => this.onLoose?.(o, this), (at) => this.onBreak?.('glass', at));
    if (this.wreck.burning === 0) this.onBreak?.('boom', this.tmp.set(0, 0.8, this.shape.bb[5] * 0.65).applyQuaternion(this.turn).add(this.position));
  }

  private lose(part: CarPart) {
    if (this.gone.has(part)) return;
    this.gone.add(part); this.swings.delete(part);
    const o = this.look.full?.tear(part); if (o) this.onLoose?.(o, this);
  }

  /** Open or shut a door, the bonnet or the boot; `far` 0..1 is how wide. */
  door(part: CarPart, open: boolean, rate = 2, far = 1) {
    if (this.gone.has(part)) return;
    const s = this.swings.get(part);
    if (!s && !open) return;
    if (s) { s.to = open ? Math.max(far, s.to) : 0; s.rate = rate; } else this.swings.set(part, { to: far, v: 0, rate });
  }

  private swing(dt: number) {
    const full = this.look.full;
    if (this.wreck.burning !== null) this.wreck.burning += dt;
    if (this.wreck.hanging.size) for (const b of this.wreck.dragged(Math.abs(this.speed) * dt)) { const o = full?.snap(b); if (o) this.onLoose?.(o, this); }
    // The wind shuts what somebody left open; what a crash bent open keeps flapping.
    if (Math.abs(this.speed) > 4.5) for (const s of this.swings.values()) if (s.to === 1) s.to = 0;
    for (const [p, s] of this.swings) { s.v += THREE.MathUtils.clamp(s.to - s.v, -dt * s.rate, dt * s.rate); full?.setOpen(p, s.v * s.v * (3 - 2 * s.v)); if (!s.v && !s.to) this.swings.delete(p); }
    if (!full) return;
    const steered = this.inside || !!this.pilot || this.driven;
    full.arrange(this.swings.keys(), steered, this.inside); if (!steered) return;
    this.does.steer = this.motion.steer; if (this.wait || this.held) { this.does.gas = 0; this.does.hand = this.does.back = false; }
    this.hands.step(dt, this.does); full.setSteer(this.hands.angle);
  }

  /** The part somebody stands at, or null: small things first, as in White City. `p` is in the world. */
  partAt(p: THREE.Vector3): CarPart | null {
    const full = this.look.full;
    if (!full || this.pilot || this.wait || Math.abs(this.speed) > 0.6 || this.up.y < 0.8) return null;
    const at = this.tmp.copy(p).sub(this.position).applyQuaternion(this.q.copy(this.turn).invert()), bb = this.shape.bb, k = full.group.scale.x;
    let best: CarPart | null = null, least = 1.5;
    if (Math.abs(at.y) > 1.2) return null;
    const flap = full.hingeOf('fuel'), box = full.hingeOf('box');
    if (flap && Math.hypot(at.x - flap[0] * k, at.z - flap[2] * k) < 0.75) return 'fuel';
    if (box && this.opened(-1) > 0.6 && Math.hypot(at.x - bb[0], at.z - box[2] * k) < 0.85) return 'box';
    for (const part of FLAPS) {
      const h = full.hingeOf(part);
      if (!h) continue;
      const end = part === 'hood' || part === 'boot' || part === 'boot2', twin = end && part !== 'hood' && !!full.hingeOf('boot2') && Math.abs(h[0]) > 0.2;
      const d = end ? Math.hypot(Math.max(0, Math.abs(at.x - (twin ? Math.sign(h[0]) * 0.45 : 0)) - (twin ? 0.2 : 0.5)), at.z - (part === 'hood' ? bb[5] : bb[2])) : Math.hypot(at.x - (part.endsWith('L') ? bb[3] : bb[0]), Math.max(0, Math.abs(at.z - h[2] * k + 0.55) - 0.35));
      // Two lids above each other take turns.
      if (d < least || (d === least && part === 'boot2' && Math.abs(h[0]) < 0.2 && this.standsOpen('boot') !== this.standsOpen('boot2'))) { least = d; best = part; }
    }
    return best;
  }
  /** Open it if it is shut, shut it if it is open. Returns whether it opens. */
  toggle(part: CarPart): boolean { const on = !this.standsOpen(part); this.door(part, on, part === 'fuel' ? 2.4 : part === 'box' ? 1.7 : part === 'hood' || part === 'boot' ? 1.15 : 1.9); return on; }
  /** What the driver can open from the seat. */
  get glovebox(): CarPart | null { return this.look.full?.hingeOf('box') ? 'box' : null; }
  /** The nearest point of a part to `p`, in the world: where a hand goes. */
  grip(part: CarPart, p: THREE.Vector3): THREE.Vector3 { const at = p.clone().sub(this.position).applyQuaternion(this.turn.clone().invert()); this.look.full?.box(part).clampPoint(at, at); return at.applyQuaternion(this.turn).add(this.position); }
  standsOpen(part: CarPart) { return (this.swings.get(part)?.to ?? 0) > 0; }

  /** How wide a front door stands, 0..1; side 1 is the driver's. */
  opened(side: number) { const v = this.swings.get(side > 0 ? 'FL' : 'FR')?.v ?? 0; return v * v * (3 - 2 * v); }
  hinge(side: number) { return this.look.full?.turnOf(side > 0 ? 'FL' : 'FR') ?? null; }
  /** Null for a car without doors, too: you climb in. */
  doorway(side: number) { return this.hinge(side) ? this.look.full!.box(side > 0 ? 'FL' : 'FR') : null; }
  /** -1..1, left is positive. */
  get steering() { return THREE.MathUtils.clamp(this.motion.steer / 0.55, -1, 1); }

  /** The player looks out from the driver's seat, or no longer. */
  get seen() { return this.inside; }
  sitInside(on: boolean) { this.inside = on; this.look.full?.clear(on); }

  /** The instruments of the car you drive; every other car's are dark. Once a frame while driving. */
  instruments(dt: number, dash: Dash, hour: number, close: boolean) {
    if (this.lights !== this.look.full) { this.lights?.start(null); this.lights = this.look.full; this.lights?.start(dash); }
    const g = GAUGES; g.kmh = Math.abs(this.speed) * 3.6; g.top = topSpeed(this.spec) * 3.6; g.steer = this.motion.steer; g.hand = this.wait || this.stopping || this.braking && Math.abs(this.speed) < 0.3; g.health = this.health; g.reverse = this.speed < -0.4; g.hour = hour; g.x = this.position.x; g.z = this.position.z; g.heading = this.heading;
    dash.update(dt, g, close);
  }
  off() { this.lights?.start(null); this.lights = null; }

  get dressed() { return this.look; }
  /** Another way of being drawn; what is broken stays broken. */
  dress(look: CarLook) {
    this.look = look;
    const full = look.full;
    if (!full) return;
    full.mend(); for (const h of this.hits) full.dent(h);
    for (const p of this.gone) full.tear(p);
    redo(this.wreck, full); if (this.inside) full.clear(true);
  }
  get wrecked() { return this.hits.length > 0; }

  /** A car stands still while the street under it is not loaded. */
  hold(on: boolean) {
    if (on === this.held) return;
    // Locked, not only stopped: the smallest speed left would carry it under the ground before the street is back.
    this.held = on; this.body.setGravityScale(on ? 0 : 1, true); this.body.lockTranslations(on, true); this.body.lockRotations(on, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  /** Put on its wheels at another place. */
  place(x: number, y: number, z: number) {
    this.body.setTranslation({ x, y: y + 0.4, z }, true); this.reset();
    for (const s of [this.from, this.to]) s.p.set(x, y + 0.4, z);
    this.position.copy(this.to.p); this.speed = 0;
  }

  /** Back on its wheels where it stands. */
  reset() {
    const p = this.body.translation(), h = this.heading, y = this.world.ground(p.x, 200, p.z, 300) ?? p.y;
    this.flipped = 0;
    this.body.setTranslation({ x: p.x, y: y + 0.3, z: p.z }, true);
    this.body.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h), true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.motion.ahead = this.motion.aside = this.motion.yaw = 0;
  }

  /** Where the driver stands after getting out: the free side of the car. */
  exit() { return wayOut(this.physics, this.world, this.body, this.shape.bb, this.position, this.turn); }
}
