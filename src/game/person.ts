// The person you walk with: a capsule in the physics world and the animated model that follows it.
import type * as Rapier from '@dimforge/rapier3d';
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Actions } from '../input/input.ts';
import type { Physics } from '../world/physics.ts';
import type { World } from '../world/query.ts';
import { MINE } from '../render/clothes.ts';
import { FLY, WALK } from './config.ts';
import { Figure } from './figure.ts';
import { bodyUnder } from './head.ts';

export class Person {
  readonly figure: Figure;
  readonly model: THREE.Object3D;
  /** Something else moves the body now: getting into a car, or sitting in one. */
  busy = false;
  /** Out of one's own eyes the body turns with the look, not with the way: where the look goes, null from outside. */
  facing: number | null = null;
  /** Feet, Three.js frame, smoothed between physics steps. */
  readonly position = new THREE.Vector3();
  heading: number;
  speed = 0;
  private readonly body: Rapier.RigidBody;
  private readonly collider: Rapier.Collider;
  private readonly control: Rapier.KinematicCharacterController;
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly v = { x: 0, y: 0, z: 0 };
  private grounded = true;
  private turning = false;
  /** Metres a second of the fall that has just ended, until somebody asks. */
  private fell = 0;
  landed() { const f = this.fell; this.fell = 0; return f; }
  /** Debug mode: through the air and through walls. */
  flying = false;
  /** Metres from the feet to the top of the capsule; less when ducked. */
  private tall = WALK.height;
  /** Wants to be ducked; seconds of running without a stop, and how much breath is left, 0 to 1. */
  private ducks = false;
  private running = 0;
  private breath = 1;
  /** Metres a second that a blow, a knock or a fall moves the body. */
  private readonly moved = { x: 0, z: 0 };
  private readonly up = { x: 0, y: 1, z: 0 };

  constructor(physics: Physics, private readonly world: World, gltf: GLTF, at: THREE.Vector3, heading: number) {
    const { R, world: w } = physics; this.ray = (from, far) => physics.ray(from, this.up, far, this.body);
    this.body = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, at.y + WALK.height / 2, at.z));
    this.collider = w.createCollider(R.ColliderDesc.capsule(WALK.height / 2 - WALK.radius, WALK.radius), this.body);
    this.control = w.createCharacterController(0.02);
    this.control.setMaxSlopeClimbAngle((WALK.slope * Math.PI) / 180);
    this.control.enableAutostep(WALK.step, 0.15, false);
    this.control.enableSnapToGround(WALK.snap);
    this.control.setApplyImpulsesToDynamicBodies(false);
    this.position.copy(at); this.from.copy(at); this.to.copy(at);
    this.heading = heading;
    this.figure = new Figure(gltf, MINE, true); this.model = this.figure.model;
  }

  private readonly ray: (from: { x: number; y: number; z: number }, far: number) => number | null;
  get rigid() { return this.body; }

  /** Down, or up again once there is room for it. */
  duck() { this.ducks = !this.ducks; }
  private stature() {
    const act = this.figure.acting;
    // Whoever hits out of a crouch, is hit or falls stands upright afterwards.
    if (act.now && act.now.kind !== 'dodge') this.ducks = false;
    const low = this.ducks && !act.now, t = this.body.translation(), feet = t.y - this.tall / 2;
    const roof = !low && this.tall < WALK.height && this.ray({ x: t.x, y: feet + WALK.low - 0.1, z: t.z }, WALK.height - WALK.low + 0.12) !== null, tall = low || roof ? WALK.low : WALK.height;
    act.low = tall === WALK.low;
    if (tall === this.tall) return;
    this.tall = tall; this.collider.setHalfHeight(tall / 2 - WALK.radius); this.body.setTranslation({ x: t.x, y: feet + tall / 2, z: t.z }, true);
  }
  /** Metres a second one can go now: from standing to full speed takes a few seconds, and nobody sprints for long. */
  private pace(dt: number, a: Actions) {
    const go = Math.hypot(a.moveX, a.moveY) > 0.3, run = a.run && go && this.tall === WALK.height;
    this.running = run ? this.running + dt : 0;
    this.breath = THREE.MathUtils.clamp(this.breath + (this.speed > WALK.tired + 0.4 ? -dt / WALK.breath : dt / WALK.rest), 0, 1);
    if (!run) return this.tall < WALK.height ? WALK.sneak : WALK.walk;
    const full = WALK.tired + ((this.figure.woman ? WALK.sprintHer : WALK.sprint) - WALK.tired) * THREE.MathUtils.smoothstep(this.breath, 0, 0.25);
    return full * (1 - Math.exp(-(this.running + WALK.start) / WALK.push));
  }

  setFlying(on: boolean) { this.flying = on; this.collider.setEnabled(!on); this.v.x = this.v.y = this.v.z = 0; this.grounded = false; }

  /** One step of flight along the look of the camera; `land` is the height of the land below. */
  fly(dt: number, a: Actions, yaw: number, pitch: number, land: number) {
    const s = Math.sin(yaw), c = Math.cos(yaw), flat = Math.cos(pitch), speed = a.run ? FLY.fast : FLY.slow, k = Math.min(1, dt * FLY.grip), v = this.v;
    v.x += ((-s * flat * a.moveY + c * a.moveX) * speed - v.x) * k;
    v.z += ((-c * flat * a.moveY - s * a.moveX) * speed - v.z) * k;
    v.y += ((-Math.sin(pitch) * a.moveY + (a.jumpHeld ? 0.7 : 0) - (a.sink ? 0.7 : 0)) * speed - v.y) * k;
    const t = this.to, [mx, my] = this.world.allowed(t.x, -t.z, v.x * dt, -v.z * dt);
    this.from.copy(t);
    t.set(t.x + mx, THREE.MathUtils.clamp(t.y + v.y * dt, land, land + FLY.ceiling), t.z - my);
    this.body.setTranslation({ x: t.x, y: t.y + this.tall / 2, z: t.z }, false);
    this.speed = 0;
    if (Math.hypot(v.x, v.z) > 1) { const d = Math.atan2(v.x, v.z) - this.heading; this.heading += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * WALK.turn); }
  }

  /** Take the person out of the world while driving, or put them back. */
  setPresent(on: boolean) { this.figure.acting.stop(); this.ducks = false; if (on && this.busy) this.figure.stand(this.heading); this.busy = !on; this.collider.setEnabled(on); this.flying = false; }

  place(x: number, y: number, z: number, heading = this.heading) {
    this.body.setTranslation({ x, y: y + this.tall / 2, z }, true);
    this.from.set(x, y, z); this.to.copy(this.from); this.position.copy(this.from);
    this.v.x = this.v.y = this.v.z = 0; this.heading = heading;
  }

  /** One physics step. yaw: heading of the camera. */
  step(dt: number, a: Actions, yaw: number) {
    if (this.ducks && (a.jump || (a.run && Math.hypot(a.moveX, a.moveY) > 0.3))) this.ducks = false;
    this.stature(); const acts = this.figure.acting.now !== null;
    const s = Math.sin(yaw), c = Math.cos(yaw), speed = this.pace(dt, a), k = Math.min(1, dt * WALK.grip);
    this.v.x += ((-s * a.moveY + c * a.moveX) * speed - this.v.x) * k;
    this.v.z += ((-c * a.moveY - s * a.moveX) * speed - this.v.z) * k;
    // In a blow or a fall the recorded movement goes over the ground, not the stick.
    if (acts) { this.v.x = this.moved.x; this.v.z = this.moved.z; this.running = 0; }
    this.v.y = this.grounded ? (a.jump && !acts && this.tall === WALK.height ? WALK.jump : -0.5) : this.v.y - WALK.gravity * dt;
    const t = this.body.translation(), [mx, my] = this.world.allowed(t.x, -t.z, this.v.x * dt, -this.v.z * dt);
    if (this.v.y > 0) this.control.disableSnapToGround(); else this.control.enableSnapToGround(WALK.snap);
    this.control.computeColliderMovement(this.collider, { x: mx, y: this.v.y * dt, z: -my });
    const m = this.control.computedMovement();
    const air = !this.grounded; this.grounded = this.control.computedGrounded();
    if (air && this.grounded) { this.fell = Math.max(0, -this.v.y); if (this.fell > 1.5) this.figure.acting.loose.drop(this.fell * 0.3); }
    this.body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });
    this.speed = Math.hypot(m.x, m.z) / dt;
    this.from.copy(this.to);
    this.to.set(t.x + m.x, t.y + m.y - this.tall / 2, t.z + m.z);
    if (!acts && this.facing === null && Math.hypot(this.v.x, this.v.z) > 0.25) {
      const d = Math.atan2(this.v.x, this.v.z) - this.heading;
      this.heading += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * WALK.turn);
    }
    // Fell out of the world, for example through a tile that is still loading: back to the ground.
    if (this.to.y < -50) this.place(this.to.x, (this.world.ground(this.to.x, 200, this.to.z, 300) ?? 60) + 0.2, this.to.z);
  }

  /** alpha: how far the drawn moment lies between the last two physics steps. */
  draw(dt: number, alpha: number) {
    if (this.busy) return;
    this.position.lerpVectors(this.from, this.to, alpha);
    this.model.position.copy(this.position);
    const f = this.figure, acting = f.acting, acts = acting.now !== null;
    if (this.facing !== null && !acts) { const b = bodyUnder(this.facing, this.heading, this.v.x, this.v.z, this.turning), d = b.to - this.heading; this.turning = b.turning; this.heading += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * (this.speed > 0.3 ? 11 : 6)); }
    f.lean.update(dt, acts || !this.grounded ? 0 : this.speed, this.heading); this.model.rotation.set(f.lean.x, this.heading, -f.lean.z, 'YXZ');
    f.walk(dt, acts ? 0 : this.speed, this.facing !== null && this.v.x * Math.sin(this.heading) + this.v.z * Math.cos(this.heading) < -0.3);
    const g = acting.gone, s = Math.sin(this.heading), c = Math.cos(this.heading), per = dt > 0 ? 1 / dt : 0; this.moved.x = (g.x * c + g.z * s) * per; this.moved.z = (g.z * c - g.x * s) * per; this.heading += g.turn;
    if (g.turn) this.model.rotation.set(0, this.heading, 0, 'YXZ');
  }
}
