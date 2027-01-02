// The camera behind somebody who walks or drives, which never goes through walls, and the view out of one's own eyes.
import type * as Rapier from '@dimforge/rapier3d';
import * as THREE from 'three';
import type { Actions } from '../input/input.ts';
import type { Physics } from '../world/physics.ts';
import { VIEW, WALK } from './config.ts';
import type { Figure } from './figure.ts';
import { eyeFov, Head } from './head.ts';

export interface Chased { heading: number; speed: number; velocity: THREE.Vector3; size: { long: number; high: number }; position: THREE.Vector3; turn: THREE.Quaternion; shape: { eye: readonly number[]; bb: readonly number[] } }
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class ChaseCamera {
  yaw = 0;
  pitch = VIEW.foot.pitch;
  readonly look = new THREE.Vector3();
  private zoom = 1;
  private shown = VIEW.foot.distance;
  private idle = 9;
  private readonly head = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private readonly smooth = new THREE.Vector3();
  private fresh = true;
  /** Behind a car, as in White City: how fast the view swings, how far it looks ahead and falls back, how it leans. */
  private swing = 0;
  private readonly lead = new THREE.Vector2();
  private back = 0;
  private lean = 0;
  private faced = 0;
  /** Out of one's own eyes, at the wheel and on foot; how far the head is turned and bowed. */
  inside = false;
  /** Speed of the walker, and how far the eyes are ahead of the feet for it. */
  pace = 0;
  private bent = VIEW.ahead[0];
  /** The body whose eyes these are, and the speed of a fall that has just ended. */
  body: Figure | null = null;
  fell = 0;
  readonly nods = new Head();
  /** How hard the view was just shaken, by a blow. */
  jolt = 0;
  /** How far down one is ducked, eased. */
  private low = 0;
  /** 0 open to 1 shut: a hard knock makes one blink. */
  lids = 0;
  /** What one did last, seen from inside; what is left of the way from there to the new place of the eyes, and for how long. */
  private doing: 'foot' | 'door' | 'seat' | null = null;
  private readonly left = new THREE.Vector3();
  private readonly last = new THREE.Vector3();
  private going = 0;
  private readonly at = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly level = new THREE.Quaternion();
  private hurt = 0;
  private settle = false;
  private neck = { yaw: 0, pitch: 0 };
  private readonly spin = new THREE.Quaternion();
  private readonly nod = new THREE.Euler(0, 0, 0, 'YXZ');

  constructor(readonly camera: THREE.PerspectiveCamera, private readonly physics: Physics) {}

  /** Follow at once instead of gliding there, after a change of place. */
  jump() { this.fresh = true; }

  /** Jump behind something at once, for a start or a change of place. */
  behind(heading: number) { this.yaw = heading + Math.PI; this.fresh = true; }

  update(dt: number, a: Actions, target: THREE.Vector3, skip: Rapier.RigidBody, car: Chased | null, through = false, walking = false) {
    this.jolt *= Math.exp(-dt * 9); const ducked = car || !this.body ? 0 : this.body.acting.down; this.low += (ducked - this.low) * Math.min(1, dt * 12);
    if (this.inside && !through) {
      const now = car ? 'seat' : walking ? 'foot' : 'door', c = this.camera, was = this.doing, f = eyeFov(VIEW.seat.fov, c.aspect);
      if (c.near !== VIEW.seat.near || Math.abs(c.fov - f) > 0.01) { c.near = VIEW.seat.near; c.fov = f; c.updateProjectionMatrix(); this.fresh = true; }
      if (was !== now) { this.nods.rest(); this.up.set(0, 1, 0); this.settle = was !== null; if (car) this.neck.yaw = was ? THREE.MathUtils.clamp(turn(this.yaw - car.heading - Math.PI), -VIEW.seat.yaw, VIEW.seat.yaw) : 0; if (was === 'door' || now === 'door') this.neck.pitch = car ? -this.pitch : 0; if (was === 'seat') this.pitch = -this.neck.pitch; }
      if (car) this.seat(dt, a, car); else if (walking) this.eyes(dt, a, target); else this.doors(dt, a);
      // From one place to the next the eyes go, they don't jump.
      if (was && was !== now) { this.left.subVectors(this.last, c.position); this.going = this.left.length() < 1.2 ? 1 : 0; }
      if (this.going > 0) { this.going = Math.max(0, this.going - dt / 0.4); c.position.addScaledVector(this.left, THREE.MathUtils.smoothstep(this.going, 0, 1)); }
      this.last.copy(c.position); this.doing = now; c.getWorldDirection(this.look);
      return;
    }
    this.doing = null; this.lids = 0;
    if (this.camera.near !== VIEW.near) { this.camera.near = VIEW.near; this.camera.updateProjectionMatrix(); this.fresh = true; }
    const v = car ? VIEW.car : VIEW.foot;
    this.yaw -= a.lookX;
    this.pitch = THREE.MathUtils.clamp(this.pitch + a.lookY, -0.45, 1.35);
    this.idle = a.lookX || a.lookY ? 0 : this.idle + dt;
    if (car) this.chase(dt, car);
    this.zoom = THREE.MathUtils.clamp(this.zoom * (1 + a.zoom * 0.12), VIEW.min / v.distance, VIEW.max / v.distance);
    // Kerbs and steps move the body at once; the eye follows a little later.
    if (this.fresh) { this.smooth.copy(target); this.fresh = false; this.shown = (v.distance + (car ? car.size.long * 0.76 : 0)) * this.zoom; }
    this.smooth.x = target.x; this.smooth.z = target.z; this.smooth.y += (target.y - this.smooth.y) * Math.min(1, dt * (car ? 9 : VIEW.pull));
    this.dir.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    this.head.copy(this.smooth); this.head.y += v.height - this.low * WALK.dip * 0.8 + (car ? car.size.high * 0.28 : 0); this.head.x += Math.cos(this.yaw) * v.side; this.head.z -= Math.sin(this.yaw) * v.side;
    if (car) { this.head.x += this.lead.x * 0.6; this.head.z += this.lead.y * 0.6; }
    const wish = (v.distance + (car ? car.size.long * 0.76 : 0)) * this.zoom + (car ? this.back : 0), hit = through ? null : this.physics.ray(this.head, this.dir, wish + 0.25, skip), want = hit === null ? wish : Math.max(0.5, hit - 0.25);
    this.shown = want < this.shown ? want : this.shown + (want - this.shown) * Math.min(1, dt * VIEW.ease);
    this.camera.position.copy(this.head).addScaledVector(this.dir, this.shown);
    this.camera.lookAt(this.head);
    if (car) this.camera.rotateZ(this.lean); else if (this.jolt > 0.02) { const j = this.jolt * 0.028 * this.nods.much; this.camera.rotateX(j * Math.sin(this.jolt * 31)); this.camera.rotateZ(j * 0.7); }
    this.camera.getWorldDirection(this.look);
    const fov = v.fov + (car ? Math.min(6, Math.abs(car.speed) * 0.16) : THREE.MathUtils.smoothstep(this.pace, 4, 7.4) * 7);
    if (Math.abs(fov - this.camera.fov) > 0.05) { this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 7); this.camera.updateProjectionMatrix(); }
  }

  /** On foot, out of the walker's eyes. */
  private eyes(dt: number, a: Actions, feet: THREE.Vector3) {
    const c = this.camera, h = this.nods;
    this.yaw -= a.lookX; this.pitch = THREE.MathUtils.clamp(this.pitch + a.lookY, -1.3, 1.35);
    if (this.fresh) { this.smooth.copy(feet); this.fresh = false; }
    this.smooth.x = feet.x; this.smooth.z = feet.z; this.smooth.y += (feet.y - this.smooth.y) * Math.min(1, dt * VIEW.pull);
    // The clip knows how a head goes with the steps: sideways, up and down. How far forward it leans is `bent`.
    if (this.body) { this.body.head(this.at); this.at.set(-this.at.x, this.at.y, 0); h.walk(dt, this.at, this.fell); }
    this.fell = 0; this.lids = 0;
    this.bent += (VIEW.ahead[0] + VIEW.ahead[1] * Math.min(1, this.pace / WALK.sprint) - this.bent) * Math.min(1, dt * 6);
    const s = Math.sin(this.yaw), k = Math.cos(this.yaw), ahead = this.bent + this.low * WALK.peer, j = this.jolt * 0.05 * h.much;
    c.position.set(this.smooth.x - s * ahead + k * h.off.x, this.smooth.y + VIEW.eyes - this.low * WALK.dip + h.off.y, this.smooth.z - k * ahead - s * h.off.x);
    c.quaternion.setFromEuler(this.nod.set(-this.pitch + h.pitch + j * Math.sin(this.jolt * 31), this.yaw + h.yaw, h.roll + j * 0.7));
  }

  /** Getting in and out: the eyes are where the body's head is, and look where it goes. */
  private doors(dt: number, a: Actions) {
    const b = this.body, c = this.camera, S = VIEW.seat;
    if (!b) return;
    const to = b.model.rotation.y + Math.PI, k = 1 - Math.exp(-dt * 5.5);
    this.yaw += turn(to - this.yaw) * k - a.lookX; this.pitch = THREE.MathUtils.clamp(this.pitch + (0.24 - this.pitch) * k * 0.7 + a.lookY, -S.up, -S.down);
    b.model.updateMatrixWorld(true); this.at.set(0, 0, 0); b.bones[3].localToWorld(this.at);
    // The bone ends where the neck begins: the eyes are over it and in front.
    c.position.copy(this.at); c.position.y += VIEW.bone[0]; c.position.x -= Math.sin(this.yaw) * VIEW.bone[1]; c.position.z -= Math.cos(this.yaw) * VIEW.bone[1];
    c.quaternion.setFromEuler(this.nod.set(-this.pitch, this.yaw, 0)); this.lids = 0; this.fresh = true;
  }

  /** The driver's own view: the head sits loosely in the car, holds itself upright and turns as far as a neck can. */
  private seat(dt: number, a: Actions, car: Chased) {
    const h = this.neck, S = VIEW.seat, c = this.camera, e = car.shape.eye, roof = car.shape.bb[4], n = this.nods;
    if (a.lookX || a.lookY) { this.idle = 0; this.settle = false; } else this.idle += dt;
    h.yaw = THREE.MathUtils.clamp(h.yaw - a.lookX, -S.yaw, S.yaw); h.pitch = THREE.MathUtils.clamp(h.pitch - a.lookY, S.down, S.up);
    if (this.settle || (this.idle > 1.6 && Math.abs(car.speed) > 2)) { const k = Math.exp(-dt * 3); h.yaw *= k; h.pitch *= k; if (Math.abs(h.yaw) + Math.abs(h.pitch) < 0.01) this.settle = false; }
    // Speed in the car's own frame, where left is x.
    const v = this.at.copy(car.velocity).applyQuaternion(this.spin.copy(car.turn).invert()), rate = turn(car.heading - this.faced) / Math.max(dt, 1e-3); v.x = -v.x;
    if (this.fresh) { this.faced = car.heading; this.hurt = v.length(); this.up.set(0, 1, 0).applyQuaternion(car.turn); n.rest(); this.fresh = false; }
    n.drive(dt, v, this.faced === car.heading ? 0 : THREE.MathUtils.clamp(rate, -2.5, 2.5)); this.faced = car.heading;
    const knock = Math.abs(v.length() - this.hurt); this.hurt = v.length();
    this.lids = knock > S.knock ? 1 : Math.max(0, this.lids - dt * 5);
    // The file's point is the crown of the head in a low car, and the eyes in a high one.
    c.position.set(e[0] - n.off.x, (roof - e[1] > 0.75 ? e[1] + 0.1 : roof - 0.21) + Math.min(0.03, n.off.y), e[2] + 0.02 + n.off.z).applyQuaternion(car.turn).add(car.position);
    // Bumps shake the car more than the head: it follows the lean of the car a little later.
    const own = this.dir.set(0, 1, 0).applyQuaternion(car.turn); this.up.lerp(own, 1 - Math.exp(-dt * 9)).normalize();
    c.quaternion.copy(this.level.setFromUnitVectors(own, this.up)).multiply(car.turn).multiply(this.spin.setFromEuler(this.nod.set(h.pitch + n.pitch, h.yaw + Math.PI + n.yaw + n.bend * (1 - Math.min(1, Math.abs(h.yaw))), n.roll)));
    this.yaw = car.heading + Math.PI + h.yaw; this.pitch = VIEW.car.pitch;
  }

  /** The view follows where the car goes rather than where it points, gently at once and firmly when nobody looks around. */
  private chase(dt: number, car: Chased) {
    const v = car.velocity, fast = Math.hypot(v.x, v.z), k = 1 - Math.exp(-dt * 3.5);
    if (this.fresh) { this.lead.set(0, 0); this.swing = this.back = this.lean = 0; this.faced = car.heading; }
    this.lead.x += (v.x * 0.07 - this.lead.x) * k; this.lead.y += (v.z * 0.07 - this.lead.y) * k; this.lead.clampLength(0, 1.6);
    let to = car.heading;
    if (fast > 3 && car.speed > -1) to += turn(Math.atan2(v.x, v.z) - car.heading) * 0.55;
    const free = Math.max(THREE.MathUtils.clamp((this.idle - 0.35) / 0.55, 0, 1), 0.38 * Math.min(1, Math.abs(car.speed) / 12));
    if (free > 0) {
      const w = 4.8 * free, e = turn(to + Math.PI - this.yaw);
      this.swing = THREE.MathUtils.clamp(this.swing + (e * w * w - 2 * w * this.swing) * Math.min(0.05, dt), -4, 4);
      this.yaw += this.swing * dt;
      this.pitch += (VIEW.car.pitch + Math.min(0.06, fast * 0.002) - this.pitch) * Math.min(1, dt * 2.6 * free);
    } else this.swing = 0;
    const rate = turn(car.heading - this.faced) / Math.max(dt, 1e-3); this.faced = car.heading;
    this.lean += (THREE.MathUtils.clamp(-rate * 0.035 * Math.min(1, fast / 12), -0.05, 0.05) - this.lean) * Math.min(1, dt * 4);
    this.back += (Math.min(2.6, fast * 0.06) - this.back) * Math.min(1, dt * 1.5);
  }
}
