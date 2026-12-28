// The car: a solid body on four springs. Along the road it moves by White City's rules (drive.ts); up and down, over kerbs and
// against walls it is a body like any other. Bends lean it and brakes dip its nose through the same springs.
import type * as Rapier from '@dimforge/rapier3d';
import * as THREE from 'three';
import type { Actions } from '../input/input.ts';
import type { CarModel, CarShape } from '../render/carmodel.ts';
import type { Physics } from '../world/physics.ts';
import type { World } from '../world/query.ts';
import type { CarKind, CarSpec } from './carspecs.ts';
import { CAR } from './config.ts';
import { type Motion, drive, springs } from './drive.ts';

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
  kind: CarKind = 'leon';
  color = 0x8a1214;
  private readonly body: Rapier.RigidBody;
  private readonly wheels: Wheel[];
  private readonly from = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  private readonly to = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  private readonly base: number;
  private readonly tyreR: number;
  private flipped = 0;
  private readonly motion: Motion = { ahead: 0, aside: 0, yaw: 0, steer: 0 };
  private readonly spring: { rate: number; travel: number; bar: number };
  private held = false;
  private readonly tmp = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private readonly w = new THREE.Vector3();
  private readonly mid = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();
  private readonly face = new THREE.Vector3();
  private readonly left = new THREE.Vector3();
  private readonly speedAt = new THREE.Vector3();
  private readonly push = new THREE.Vector3();
  private readonly ray: Rapier.Ray;

  constructor(private readonly physics: Physics, private readonly world: World, readonly model: CarModel, readonly spec: CarSpec, at: THREE.Vector3, heading: number, turn?: THREE.Quaternion) {
    const { R, world: w } = physics, bb = model.shape.bb, q = turn ?? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading), s = model.shape.wheels;
    const wide = bb[3] - bb[0], high = bb[4] - bb[1], long = bb[5] - bb[2], hx = wide / 2 - 0.08, hy = (high - LIFT) / 2, hz = long / 2 - 0.05, side = wide * 0.42, half = (s.fl[2] - s.rl[2]) / 2, m = spec.mass;
    this.body = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(at.x, at.y + 0.02, at.z).setRotation(q).setAngularDamping(0).setCanSleep(false)
      .setAdditionalMassProperties(spec.mass, { x: 0, y: CAR.low, z: (s.fl[2] + s.rl[2]) / 2 }, { x: m * 0.95 * half ** 2, y: (m * (long ** 2 + wide ** 2)) / 12, z: m * 1.05 * side ** 2 }, { x: 0, y: 0, z: 0, w: 1 }));
    // The mass is given above; the shapes only touch things.
    w.createCollider(R.ColliderDesc.roundCuboid(hx - 0.1, hy * 0.45 - 0.1, hz - 0.1, 0.1).setTranslation(0, LIFT + hy * 0.45, (bb[5] + bb[2]) / 2).setDensity(0).setFriction(0.05).setRestitution(0.22), this.body);
    w.createCollider(R.ColliderDesc.cuboid(hx * 0.8, hy * 0.5, hz * 0.5).setTranslation(0, LIFT + hy * 1.45, -0.25).setDensity(0).setFriction(0.05).setRestitution(0.22), this.body);
    this.base = s.fl[2] - s.rl[2]; this.tyreR = model.shape.tireR;
    this.spring = springs(spec, this.tyreR);
    // White City's springs stand a little further out than the wheels, and its body has no weight above them: the bars make up for both.
    this.spring.bar = ((1 + 2 * this.spring.bar) * 1.05 * (side / Math.abs(s.fl[0])) ** 2 - 1) / 2;
    this.wheels = WHEELS.map((k) => ({ at: new THREE.Vector3(...s[k]), offset: 0, roll: 0, load: 0, hit: false, normal: new THREE.Vector3(0, 1, 0), ground: new THREE.Vector3() }));
    this.ray = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    this.read(this.to); this.from.p.copy(this.to.p); this.from.q.copy(this.to.q); this.draw(1);
  }

  get rigid() { return this.body; }
  get size() { const b = this.model.shape.bb; return { long: b[5] - b[2], high: b[4] }; }
  get velocity() { return this.v; }
  get heading() { this.tmp.set(0, 0, 1).applyQuaternion(this.turn); return Math.atan2(this.tmp.x, this.tmp.z); }

  step(dt: number, a: Actions | null) {
    if (this.held) return;
    this.locate();
    const m = this.motion, before = m.ahead, hits = this.suspend(), hand = !a || a.jumpHeld, gas = a?.moveY ?? 0;
    // The ground plane under the wheels, with the car's directions on it.
    this.ahead.addScaledVector(this.face, -this.ahead.dot(this.face)).normalize(); this.left.crossVectors(this.face, this.ahead);
    const up = this.v.dot(this.face), was = this.v.dot(this.ahead), slip = this.v.dot(this.left);
    // What a knock added to the turning of the car fades by itself.
    const spin = THREE.MathUtils.clamp(this.w.dot(this.face) - m.yaw, -2.2, 2.2) * Math.exp(-CAR.calm * dt);
    m.ahead = was; m.aside = slip;
    drive(m, this.spec, this.base, gas, a?.moveX ?? 0, hand, !!a, hits > 0, dt);
    this.model.setLamps(!!a && (hand || gas * was < -0.4), !!a && gas < 0 && was < 0.5);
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
    } else { this.push.set(0, (-CAR.fall - this.physics.world.gravity.y) * this.spec.mass * dt, 0); this.body.applyImpulse(this.push, true); }
    const w = this.body.angvel(); this.push.set(w.x, w.y, w.z); this.push.addScaledVector(this.face, m.yaw + spin - this.push.dot(this.face));
    this.body.setAngvel(this.push, true);
    this.border(dt);
    this.speed = m.ahead;
    this.flipped = a && this.up.y < 0.35 && this.v.length() < 2 ? this.flipped + dt : 0;
    if (this.p.y < -50 || this.flipped > FLIPPED) this.reset();
  }

  /** Where the body is and how it moves, for this step. */
  private locate() {
    const p = this.body.translation(), q = this.body.rotation(), v = this.body.linvel(), w = this.body.angvel(), m = this.body.worldCom();
    this.p.set(p.x, p.y, p.z); this.q.set(q.x, q.y, q.z, q.w); this.v.set(v.x, v.y, v.z); this.w.set(w.x, w.y, w.z); this.mid.set(m.x, m.y, m.z);
    this.up.set(0, 1, 0).applyQuaternion(this.q); this.ahead.set(0, 0, 1).applyQuaternion(this.q);
  }

  /** Find the road under every wheel and share the weight out. Returns how many wheels stand on something. */
  private suspend(): number {
    const { R, world } = this.physics, s = this.spec, c = CAR.spring, part = s.mass / 4, k = (2 * Math.PI * this.spring.rate) ** 2 * part, rest = (part * G) / k, damp = 2 * Math.sqrt(k * part);
    let hits = 0;
    this.ray.dir = this.push.copy(this.up).negate(); this.face.set(0, 0, 0);
    for (const w of this.wheels) {
      this.tmp.set(w.at.x, w.at.y + EYE, w.at.z).applyQuaternion(this.q).add(this.p);
      this.ray.origin = this.tmp;
      const hit = world.castRayAndGetNormal(this.ray, EYE + this.tyreR + c.down, true, R.QueryFilterFlags.EXCLUDE_KINEMATIC, undefined, undefined, this.body);
      w.hit = !!hit; w.load = 0;
      if (!hit) { w.offset = -c.down; continue; }
      hits++;
      w.offset = Math.min(EYE, EYE + this.tyreR - hit.timeOfImpact);
      w.normal.set(hit.normal.x, hit.normal.y, hit.normal.z);
      w.ground.copy(this.tmp).addScaledVector(this.up, -hit.timeOfImpact);
      this.face.add(w.normal);
      const closing = -this.at(w.ground).dot(w.normal);
      w.load = k * (rest + w.offset) + damp * (closing > 0 ? c.dampIn : c.dampOut) * THREE.MathUtils.clamp(closing, -4, 4) + (w.offset > this.spring.travel ? k * c.stop * (w.offset - this.spring.travel) : 0);
    }
    for (const i of [0, 2]) {
      const [a, b] = [this.wheels[i], this.wheels[i + 1]], f = k * this.spring.bar * (a.offset - b.offset);
      if (a.hit) a.load += f; if (b.hit) b.load -= f;
    }
    for (const w of this.wheels) w.load = Math.max(0, Math.min(w.load, part * G * 6));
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
    if (into === this.to) { this.from.p.copy(this.to.p); this.from.q.copy(this.to.q); }
    const p = this.body.translation(), q = this.body.rotation();
    into.p.set(p.x, p.y, p.z); into.q.set(q.x, q.y, q.z, q.w);
  }

  draw(alpha: number) {
    this.position.lerpVectors(this.from.p, this.to.p, alpha);
    this.turn.slerpQuaternions(this.from.q, this.to.q, alpha);
    this.model.group.position.copy(this.position); this.model.group.quaternion.copy(this.turn);
    for (let i = 0; i < 4; i++) { const w = this.wheels[i]; this.model.setWheel(i, WHEELS[i], -Math.min(w.offset, this.spring.travel + 0.02), i < 2 ? this.motion.steer : 0, w.roll); }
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
    this.motion.ahead = this.motion.aside = this.motion.yaw = 0;
  }

  /** Where the driver stands after getting out: the free side of the car. */
  exit(): { x: number; y: number; z: number } {
    const bb = this.model.shape.bb, wide = bb[3] + 0.7, long = bb[5] + 0.9;
    for (const [sx, sz] of [[wide, 0.2], [-wide, 0.2], [0, -long], [0, long]]) {
      this.tmp.set(sx, 0.7, sz).applyQuaternion(this.turn);
      const from = { x: this.position.x, y: this.position.y + 0.9, z: this.position.z }, d = Math.hypot(this.tmp.x, this.tmp.z);
      if (this.physics.ray(from, { x: this.tmp.x / d, y: 0, z: this.tmp.z / d }, d + 0.4, this.body) !== null) continue;
      const x = from.x + this.tmp.x, z = from.z + this.tmp.z, y = this.world.ground(x, from.y + 1, z, 5);
      if (y !== null) return { x, y: y + 0.05, z };
    }
    return { x: this.position.x, y: this.position.y + 1.7, z: this.position.z };
  }
}
