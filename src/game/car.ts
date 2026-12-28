// The car: a solid body on four springs. Every wheel looks for the road below it, carries its share of the weight and holds on with
// the grip that weight gives it (tyres.ts). Lean, nose-dive and slides come out of that; nothing is played on top.
import type * as Rapier from '@dimforge/rapier3d';
import * as THREE from 'three';
import type { Actions } from '../input/input.ts';
import type { CarModel, CarShape } from '../render/carmodel.ts';
import type { Physics } from '../world/physics.ts';
import type { World } from '../world/query.ts';
import type { CarSpec } from './carspecs.ts';
import { CAR } from './config.ts';
import { type Contact, type Rubber, steerLimit, tyreForce } from './tyres.ts';

const WHEELS: (keyof CarShape['wheels'])[] = ['fl', 'fr', 'rl', 'rr'], G = 9.81;
/** Free height under the solid body: more than the highest kerb with the nose dipped, or kerbs would stop the car dead. */
const LIFT = 0.36;
/** Metres above the wheel's middle from which it looks for the road. */
const EYE = 0.4;
/** Seconds on its side or roof before a driven car is put back on its wheels. */
const FLIPPED = 2;

interface Wheel { at: THREE.Vector3; offset: number; roll: number; load: number; hit: boolean; normal: THREE.Vector3; ground: THREE.Vector3 }

export class Car {
  readonly position = new THREE.Vector3();
  readonly turn = new THREE.Quaternion();
  /** Forward speed, m/s. */
  speed = 0;
  driven = false;
  private readonly body: Rapier.RigidBody;
  private readonly wheels: Wheel[];
  private readonly from = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  private readonly to = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  private readonly base: number;
  private readonly tyreR: number;
  private steer = 0;
  private flipped = 0;
  /** Angle between where the car points and where it goes. */
  private slide = 0;
  private held = false;
  private readonly tmp = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private readonly w = new THREE.Vector3();
  private readonly mid = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly left = new THREE.Vector3();
  private readonly speedAt = new THREE.Vector3();
  private readonly push = new THREE.Vector3();
  private readonly force: [number, number] = [0, 0];
  private readonly contact: Contact = { load: 0, along: 0, aside: 0, drive: 0, brake: 0, locked: false };
  private readonly rubber: Rubber;
  private readonly ray: Rapier.Ray;

  constructor(private readonly physics: Physics, private readonly world: World, readonly model: CarModel, readonly spec: CarSpec, at: THREE.Vector3, heading: number) {
    const { R, world: w } = physics, bb = model.shape.bb, q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading), s = model.shape.wheels;
    const wide = bb[3] - bb[0], high = bb[4] - bb[1], long = bb[5] - bb[2], hx = wide / 2 - 0.08, hy = (high - LIFT) / 2, hz = long / 2 - 0.05, m = spec.mass / 12;
    this.body = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(at.x, at.y + 0.02, at.z).setRotation(q).setAngularDamping(0.15).setCanSleep(false)
      .setAdditionalMassProperties(spec.mass, { x: 0, y: spec.low, z: (s.fl[2] + s.rl[2]) / 2 }, { x: m * (long ** 2 + high ** 2), y: m * (long ** 2 + wide ** 2), z: m * (wide ** 2 + high ** 2) }, { x: 0, y: 0, z: 0, w: 1 }));
    // The mass is given above; the shapes only touch things.
    w.createCollider(R.ColliderDesc.roundCuboid(hx - 0.1, hy * 0.45 - 0.1, hz - 0.1, 0.1).setTranslation(0, LIFT + hy * 0.45, (bb[5] + bb[2]) / 2).setDensity(0).setFriction(0.25), this.body);
    w.createCollider(R.ColliderDesc.cuboid(hx * 0.8, hy * 0.5, hz * 0.5).setTranslation(0, LIFT + hy * 1.45, -0.25).setDensity(0).setFriction(0.25), this.body);
    this.base = s.fl[2] - s.rl[2]; this.tyreR = model.shape.tireR;
    this.rubber = { grip: spec.grip, bestSlip: CAR.slipFront, slide: CAR.slide };
    this.wheels = WHEELS.map((k) => ({ at: new THREE.Vector3(...s[k]), offset: 0, roll: 0, load: 0, hit: false, normal: new THREE.Vector3(0, 1, 0), ground: new THREE.Vector3() }));
    this.ray = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    this.read(this.to); this.from.p.copy(this.to.p); this.from.q.copy(this.to.q); this.draw(1);
  }

  get rigid() { return this.body; }
  get heading() { this.tmp.set(0, 0, 1).applyQuaternion(this.turn); return Math.atan2(this.tmp.x, this.tmp.z); }

  step(dt: number, a: Actions | null) {
    if (this.held) return;
    this.locate();
    const s = this.spec, speed = this.v.dot(this.ahead), abs = Math.abs(speed);
    let engine = 0, brake = s.mass * CAR.coast, hand = !a;
    if (a) {
      const gas = a.moveY, slow = Math.max(0, abs - 0.5);
      if (gas > 0.05) { if (speed < -0.6) brake = s.mass * CAR.brake * gas; else { brake = 0; engine = gas * Math.min(s.mass * s.launch, s.power / Math.max(1, slow)) * fade(abs / s.top); } }
      else if (gas < -0.05) { if (speed > 0.6) brake = s.mass * CAR.brake * -gas; else { brake = 0; engine = gas * s.mass * s.launch * CAR.reverse * fade(abs / CAR.topReverse); } }
      hand = a.jumpHeld;
      this.turnWheel(dt, a.moveX, abs, speed);
    }
    this.model.setLamps(!!a && (hand || brake > s.mass), engine < 0);
    this.suspend();
    this.body.resetForces(false);
    for (let i = 0; i < 4; i++) this.roll(i, dt, engine, brake, hand);
    // Air holds a fast car back.
    this.push.copy(this.v).multiplyScalar(-CAR.drag * this.v.length() * dt);
    this.body.applyImpulse(this.push, true);
    if (a && !hand && Math.abs(this.slide) > 0.15) { const w = this.body.angvel(); this.body.setAngvel({ x: w.x, y: w.y * (1 - CAR.calm * dt), z: w.z }, true); }
    this.border(dt);
    this.speed = speed;
    this.flipped = a && this.up.y < 0.35 && abs < 2 ? this.flipped + dt : 0;
    if (this.p.y < -50 || this.flipped > FLIPPED) this.reset();
  }

  /** Where the body is and how it moves, for this step. */
  private locate() {
    const p = this.body.translation(), q = this.body.rotation(), v = this.body.linvel(), w = this.body.angvel(), m = this.body.worldCom();
    this.p.set(p.x, p.y, p.z); this.q.set(q.x, q.y, q.z, q.w); this.v.set(v.x, v.y, v.z); this.w.set(w.x, w.y, w.z); this.mid.set(m.x, m.y, m.z);
    this.up.set(0, 1, 0).applyQuaternion(this.q); this.ahead.set(0, 0, 1).applyQuaternion(this.q);
  }

  private turnWheel(dt: number, x: number, abs: number, speed: number) {
    const most = steerLimit(abs, this.base, CAR.lock, this.spec.grip, CAR.slipFront);
    this.left.set(1, 0, 0).applyQuaternion(this.q);
    // In a slide the wheels turn towards where the car is really going, as a driver's hands do.
    this.slide = this.v.length() > 4 && speed > 0 ? Math.atan2(this.v.dot(this.left), speed) : 0;
    const extra = Math.sign(this.slide) * Math.max(0, Math.abs(this.slide) - 0.05) * CAR.catch;
    const want = THREE.MathUtils.clamp(-x * most + extra, -CAR.lock, CAR.lock), rate = (CAR.turnRateFast + (CAR.turnRate - CAR.turnRateFast) / (1 + (abs / 12) ** 2)) * dt;
    this.steer += THREE.MathUtils.clamp(want - this.steer, -rate, rate);
  }

  /** Find the road under every wheel and share the weight out. */
  private suspend() {
    const { R, world } = this.physics, s = this.spec, c = CAR.spring, part = s.mass / 4, k = (2 * Math.PI * s.spring) ** 2 * part, rest = (part * G) / k, damp = 2 * Math.sqrt(k * part);
    this.ray.dir = this.push.copy(this.up).negate();
    for (const w of this.wheels) {
      this.tmp.set(w.at.x, w.at.y + EYE, w.at.z).applyQuaternion(this.q).add(this.p);
      this.ray.origin = this.tmp;
      const hit = world.castRayAndGetNormal(this.ray, EYE + this.tyreR + c.down, true, R.QueryFilterFlags.EXCLUDE_KINEMATIC, undefined, undefined, this.body);
      w.hit = !!hit; w.load = 0;
      if (!hit) { w.offset = -c.down; continue; }
      w.offset = Math.min(EYE, EYE + this.tyreR - hit.timeOfImpact);
      w.normal.set(hit.normal.x, hit.normal.y, hit.normal.z);
      w.ground.copy(this.tmp).addScaledVector(this.up, -hit.timeOfImpact);
      const closing = -this.at(w.ground).dot(w.normal);
      w.load = k * (rest + w.offset) + damp * (closing > 0 ? c.dampIn : c.dampOut) * THREE.MathUtils.clamp(closing, -4, 4) + (w.offset > c.up ? k * c.stop * (w.offset - c.up) : 0);
    }
    for (const i of [0, 2]) {
      const [a, b] = [this.wheels[i], this.wheels[i + 1]], f = k * c.bar * (a.offset - b.offset);
      if (a.hit) a.load += f; if (b.hit) b.load -= f;
    }
    for (const w of this.wheels) w.load = Math.max(0, Math.min(w.load, part * G * 6));
  }

  /** Speed of the body at a point of the world. */
  private at(p: THREE.Vector3) { return this.speedAt.copy(p).sub(this.mid).cross(this.w).negate().add(this.v); }

  private roll(i: number, dt: number, engine: number, brake: number, hand: boolean) {
    const w = this.wheels[i], front = i < 2, steer = front ? this.steer : 0, c = this.contact;
    if (!w.hit || !w.load) { w.roll += (this.speed / this.tyreR) * dt; return; }
    this.along.set(Math.sin(steer), 0, Math.cos(steer)).applyQuaternion(this.q).addScaledVector(w.normal, -this.along.dot(w.normal)).normalize();
    this.left.crossVectors(w.normal, this.along);
    const v = this.at(w.ground);
    c.load = w.load; c.along = v.dot(this.along); c.aside = v.dot(this.left);
    c.drive = (engine * (front ? this.spec.front : 1 - this.spec.front)) / 2; c.brake = (brake * (front ? CAR.brakeFront : 1 - CAR.brakeFront)) / 2;
    // The handbrake locks the rear wheels; a parked car stands on all four.
    c.locked = hand && (!front || !this.driven);
    this.rubber.bestSlip = front ? CAR.slipFront : CAR.slipRear;
    tyreForce(c, this.rubber, (this.spec.mass / 4) * 0.8, dt, this.force);
    if (!c.locked) w.roll = (w.roll + (c.along / this.tyreR) * dt) % (2 * Math.PI);
    this.push.copy(w.normal).multiplyScalar(w.load).addScaledVector(this.along, this.force[0]).addScaledVector(this.left, this.force[1]).multiplyScalar(dt);
    this.body.applyImpulseAtPoint(this.push, w.ground, true);
  }

  private border(dt: number) {
    const l = this.body.linvel(), [mx, my] = this.world.allowed(this.p.x, -this.p.z, l.x * dt, -l.z * dt);
    if (Math.abs(mx - l.x * dt) > 1e-6 || Math.abs(my + l.z * dt) > 1e-6) this.body.setLinvel({ x: mx / dt, y: l.y, z: -my / dt }, true);
  }

  /** After the world has moved. */
  read(into = this.to) {
    if (into === this.to) { this.from.p.copy(this.to.p); this.from.q.copy(this.to.q); }
    const p = this.body.translation(), q = this.body.rotation();
    into.p.set(p.x, p.y, p.z); into.q.set(q.x, q.y, q.z, q.w);
  }

  draw(alpha: number) {
    this.position.lerpVectors(this.from.p, this.to.p, alpha);
    this.turn.slerpQuaternions(this.from.q, this.to.q, alpha);
    this.model.group.position.copy(this.position); this.model.group.quaternion.copy(this.turn);
    for (let i = 0; i < 4; i++) { const w = this.wheels[i]; this.model.setWheel(i, WHEELS[i], -Math.min(w.offset, CAR.spring.up + 0.02), i < 2 ? this.steer : 0, w.roll); }
  }

  /** A car stands still while the street under it is not loaded. */
  hold(on: boolean) {
    if (on === this.held) return;
    this.held = on; this.body.setGravityScale(on ? 0 : 1, true);
    if (on) { this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true); }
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
  }

  /** Where the driver stands after getting out: the free side of the car. */
  exit(): { x: number; y: number; z: number } {
    for (const [sx, sz] of [[1.6, 0.2], [-1.6, 0.2], [0, -3], [0, 3]]) {
      this.tmp.set(sx, 0.7, sz).applyQuaternion(this.turn);
      const from = { x: this.position.x, y: this.position.y + 0.9, z: this.position.z }, d = Math.hypot(this.tmp.x, this.tmp.z);
      if (this.physics.ray(from, { x: this.tmp.x / d, y: 0, z: this.tmp.z / d }, d + 0.4, this.body) !== null) continue;
      const x = from.x + this.tmp.x, z = from.z + this.tmp.z, y = this.world.ground(x, from.y + 1, z, 5);
      if (y !== null) return { x, y: y + 0.05, z };
    }
    return { x: this.position.x, y: this.position.y + 1.7, z: this.position.z };
  }
}

/** The engine gives all it has up to nine tenths of the top speed and nothing beyond it. */
function fade(share: number) { return THREE.MathUtils.clamp((1 - share) * 10, 0, 1); }
