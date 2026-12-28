// The car: a box on four sprung wheels (Rapier's ray-cast vehicle) and the model that follows it.
import type * as Rapier from '@dimforge/rapier3d';
import * as THREE from 'three';
import type { Actions } from '../input/input.ts';
import type { CarModel, CarShape } from '../render/carmodel.ts';
import type { Physics } from '../world/physics.ts';
import type { World } from '../world/query.ts';
import { CAR } from './config.ts';

const WHEELS: (keyof CarShape['wheels'])[] = ['fl', 'fr', 'rl', 'rr'];
/** Free height under the solid body: more than the highest kerb with the nose dipped, or kerbs would stop the car dead. */
const LIFT = 0.36;

export class Car {
  readonly position = new THREE.Vector3();
  readonly turn = new THREE.Quaternion();
  /** Forward speed, m/s. */
  speed = 0;
  driven = false;
  private readonly body: Rapier.RigidBody;
  private readonly vehicle: Rapier.DynamicRayCastVehicleController;
  private readonly from = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  private readonly to = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  private steer = 0;
  private held = false;
  private readonly tmp = new THREE.Vector3();

  constructor(private readonly physics: Physics, private readonly world: World, readonly model: CarModel, at: THREE.Vector3, heading: number) {
    const { R, world: w } = physics, bb = model.shape.bb, q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading);
    this.body = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(at.x, at.y + 0.1, at.z).setRotation(q).setLinearDamping(0.05).setAngularDamping(0.6).setCanSleep(false));
    const hx = (bb[3] - bb[0]) / 2 - 0.08, hy = (bb[4] - bb[1] - LIFT) / 2, hz = (bb[5] - bb[2]) / 2 - 0.05, density = CAR.mass / (8 * hx * hy * hz);
    // Low centre of mass: the box is split into a heavy floor and a light cabin.
    w.createCollider(R.ColliderDesc.roundCuboid(hx - 0.1, hy * 0.45 - 0.1, hz - 0.1, 0.1).setTranslation(0, LIFT + hy * 0.45, 0).setDensity(density * 2.05).setFriction(0.3), this.body);
    w.createCollider(R.ColliderDesc.cuboid(hx * 0.8, hy * 0.5, hz * 0.5).setTranslation(0, LIFT + hy * 1.45, -0.25).setDensity(density * 0.16).setFriction(0.3), this.body);
    this.vehicle = w.createVehicleController(this.body);
    this.vehicle.indexUpAxis = 1;
    this.vehicle.setIndexForwardAxis = 2;
    const s = CAR.suspension;
    WHEELS.forEach((k, i) => {
      const [x, y, z] = model.shape.wheels[k];
      this.vehicle.addWheel({ x, y: y + s.rest, z }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, s.rest, model.shape.tireR);
      this.vehicle.setWheelSuspensionStiffness(i, s.stiffness);
      this.vehicle.setWheelSuspensionCompression(i, s.compression);
      this.vehicle.setWheelSuspensionRelaxation(i, s.relaxation);
      this.vehicle.setWheelMaxSuspensionTravel(i, s.travel);
      this.vehicle.setWheelFrictionSlip(i, CAR.grip);
    });
    this.read(this.to); this.from.p.copy(this.to.p); this.from.q.copy(this.to.q); this.draw(1);
  }

  get rigid() { return this.body; }
  get heading() { this.tmp.set(0, 0, 1).applyQuaternion(this.turn); return Math.atan2(this.tmp.x, this.tmp.z); }

  step(dt: number, a: Actions | null) {
    if (this.held) return;
    const v = this.vehicle, speed = v.currentVehicleSpeed(), abs = Math.abs(speed);
    let engine = 0, brake = CAR.rolling, hand = 0;
    if (a) {
      const gas = a.moveY;
      if (gas > 0.05) { if (speed < -0.6) brake = CAR.brake; else engine = CAR.engine * gas * Math.max(0, 1 - (abs / CAR.topSpeed) ** 2); }
      else if (gas < -0.05) { if (speed > 0.6) brake = CAR.brake * -gas; else engine = CAR.reverse * gas * Math.max(0, 1 - abs / CAR.topReverse); }
      if (a.jumpHeld) hand = CAR.handBrake;
      const want = -a.moveX * (CAR.steerFast + (CAR.steer - CAR.steerFast) / (1 + (abs / 11) ** 2));
      this.steer += THREE.MathUtils.clamp(want - this.steer, -CAR.steerRate * dt, CAR.steerRate * dt);
      this.model.setLamps(brake > CAR.rolling || hand > 0, engine < 0);
    } else { brake = CAR.handBrake; this.model.setLamps(false, false); }
    for (let i = 0; i < 4; i++) {
      const front = i < 2;
      v.setWheelSteering(i, front ? this.steer : 0);
      v.setWheelEngineForce(i, front ? engine / 2 : 0);
      v.setWheelBrake(i, front ? brake : brake * 0.7 + hand);
      v.setWheelFrictionSlip(i, !front && hand ? CAR.grip * 0.45 : CAR.grip);
    }
    v.updateVehicle(dt, this.physics.R.QueryFilterFlags.EXCLUDE_KINEMATIC, undefined, (c) => c.parent()?.handle !== this.body.handle);
    const l = this.body.linvel(), p = this.body.translation(), [mx, my] = this.world.allowed(p.x, -p.z, l.x * dt, -l.z * dt);
    const drag = 1 - Math.min(0.2, (CAR.drag * abs * dt) / CAR.mass * 1.0);
    this.body.setLinvel({ x: (mx / dt) * drag, y: l.y, z: (-my / dt) * drag }, true);
    this.speed = speed;
    if (p.y < -50) this.reset();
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
    WHEELS.forEach((k, i) => this.model.setWheel(i, k, (this.vehicle.wheelSuspensionLength(i) ?? CAR.suspension.rest) - CAR.suspension.rest, i < 2 ? this.steer : 0, this.vehicle.wheelRotation(i) ?? 0));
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
    this.body.setTranslation({ x: p.x, y: y + 0.4, z: p.z }, true);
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
