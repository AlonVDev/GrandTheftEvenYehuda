// Third-person camera for walking and driving. It never goes through walls.
import type * as Rapier from '@dimforge/rapier3d';
import * as THREE from 'three';
import type { Actions } from '../input/input.ts';
import type { Physics } from '../world/physics.ts';
import { VIEW } from './config.ts';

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

  constructor(readonly camera: THREE.PerspectiveCamera, private readonly physics: Physics) {}

  /** Follow at once instead of gliding there, after a change of place. */
  jump() { this.fresh = true; }

  /** Jump behind something at once, for a start or a change of place. */
  behind(heading: number) { this.yaw = heading + Math.PI; this.fresh = true; }

  update(dt: number, a: Actions, target: THREE.Vector3, skip: Rapier.RigidBody, car: { heading: number; speed: number } | null, through = false) {
    const v = car ? VIEW.car : VIEW.foot;
    this.yaw -= a.lookX;
    this.pitch = THREE.MathUtils.clamp(this.pitch + a.lookY, -0.45, 1.35);
    this.idle = a.lookX || a.lookY ? 0 : this.idle + dt;
    if (car && this.idle > 0.8 && Math.abs(car.speed) > 1.5) {
      const d = car.heading + (car.speed < -1.5 ? 0 : Math.PI) - this.yaw, k = Math.min(1, dt * 2.6);
      this.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * k;
      this.pitch += (v.pitch - this.pitch) * k * 0.5;
    }
    this.zoom = THREE.MathUtils.clamp(this.zoom * (1 + a.zoom * 0.12), VIEW.min / v.distance, VIEW.max / v.distance);
    // Kerbs and steps move the body at once; the eye follows a little later.
    if (this.fresh) { this.smooth.copy(target); this.fresh = false; this.shown = v.distance * this.zoom; }
    this.smooth.x = target.x; this.smooth.z = target.z; this.smooth.y += (target.y - this.smooth.y) * Math.min(1, dt * VIEW.pull);
    this.dir.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    this.head.copy(this.smooth); this.head.y += v.height; this.head.x += Math.cos(this.yaw) * v.side; this.head.z -= Math.sin(this.yaw) * v.side;
    const wish = v.distance * this.zoom + (car ? Math.min(2, Math.abs(car.speed) * 0.05) : 0), hit = through ? null : this.physics.ray(this.head, this.dir, wish + 0.25, skip), want = hit === null ? wish : Math.max(0.5, hit - 0.25);
    this.shown = want < this.shown ? want : this.shown + (want - this.shown) * Math.min(1, dt * VIEW.ease);
    this.camera.position.copy(this.head).addScaledVector(this.dir, this.shown);
    this.camera.lookAt(this.head);
    this.camera.getWorldDirection(this.look);
    const fov = v.fov + (car ? Math.min(9, Math.abs(car.speed) * 0.28) : 0);
    if (Math.abs(fov - this.camera.fov) > 0.05) { this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 5); this.camera.updateProjectionMatrix(); }
  }
}
