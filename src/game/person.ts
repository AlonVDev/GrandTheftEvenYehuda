// The person you walk with: a capsule in the physics world and the animated model that follows it.
import type * as Rapier from '@dimforge/rapier3d';
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Actions } from '../input/input.ts';
import type { Physics } from '../world/physics.ts';
import type { World } from '../world/query.ts';
import { FLY, WALK } from './config.ts';

type Clip = 'idle' | 'walk' | 'run';

export class Person {
  readonly model: THREE.Object3D;
  /** Feet, Three.js frame, smoothed between physics steps. */
  readonly position = new THREE.Vector3();
  heading: number;
  speed = 0;
  private readonly body: Rapier.RigidBody;
  private readonly collider: Rapier.Collider;
  private readonly control: Rapier.KinematicCharacterController;
  private readonly mixer: THREE.AnimationMixer;
  private readonly clips = {} as Record<Clip, THREE.AnimationAction>;
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly v = { x: 0, y: 0, z: 0 };
  private grounded = true;
  /** Debug mode: through the air and through walls. */
  flying = false;
  private readonly half = WALK.height / 2 - WALK.radius;

  constructor(physics: Physics, private readonly world: World, gltf: GLTF, far: boolean, at: THREE.Vector3, heading: number) {
    const { R, world: w } = physics;
    this.body = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, at.y + WALK.height / 2, at.z));
    this.collider = w.createCollider(R.ColliderDesc.capsule(this.half, WALK.radius), this.body);
    this.control = w.createCharacterController(0.02);
    this.control.setMaxSlopeClimbAngle((WALK.slope * Math.PI) / 180);
    this.control.enableAutostep(WALK.step, 0.15, false);
    this.control.enableSnapToGround(WALK.snap);
    this.control.setApplyImpulsesToDynamicBodies(false);
    this.position.copy(at); this.from.copy(at); this.to.copy(at);
    this.heading = heading;
    this.model = gltf.scene;
    this.model.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (/^person(_far)?/.test(o.name) && !o.name.startsWith(far ? 'person_far' : 'person')) o.visible = false;
      if (!far && o.name.startsWith('person_far')) o.visible = false;
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (/hair|opacity/.test(mat.name)) { mat.alphaTest = 0.4; mat.transparent = false; mat.depthWrite = true; mat.side = THREE.DoubleSide; }
    });
    this.mixer = new THREE.AnimationMixer(this.model);
    for (const c of ['idle', 'walk', 'run'] as const) {
      const a = this.mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, c)!);
      a.play(); a.setEffectiveWeight(c === 'idle' ? 1 : 0); this.clips[c] = a;
    }
  }

  get rigid() { return this.body; }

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
    this.body.setTranslation({ x: t.x, y: t.y + WALK.height / 2, z: t.z }, false);
    this.speed = 0;
    if (Math.hypot(v.x, v.z) > 1) { const d = Math.atan2(v.x, v.z) - this.heading; this.heading += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * WALK.turn); }
  }

  /** Take the person out of the world while driving, or put them back. */
  setPresent(on: boolean) { this.model.visible = on; this.collider.setEnabled(on); this.flying = false; }

  place(x: number, y: number, z: number, heading = this.heading) {
    this.body.setTranslation({ x, y: y + WALK.height / 2, z }, true);
    this.from.set(x, y, z); this.to.copy(this.from); this.position.copy(this.from);
    this.v.x = this.v.y = this.v.z = 0; this.heading = heading;
  }

  /** One physics step. yaw: heading of the camera. */
  step(dt: number, a: Actions, yaw: number) {
    const s = Math.sin(yaw), c = Math.cos(yaw), speed = a.run ? WALK.run : WALK.walk, k = Math.min(1, dt * WALK.grip);
    this.v.x += ((-s * a.moveY + c * a.moveX) * speed - this.v.x) * k;
    this.v.z += ((-c * a.moveY - s * a.moveX) * speed - this.v.z) * k;
    this.v.y = this.grounded ? (a.jump ? WALK.jump : -0.5) : this.v.y - WALK.gravity * dt;
    const t = this.body.translation(), [mx, my] = this.world.allowed(t.x, -t.z, this.v.x * dt, -this.v.z * dt);
    if (this.v.y > 0) this.control.disableSnapToGround(); else this.control.enableSnapToGround(WALK.snap);
    this.control.computeColliderMovement(this.collider, { x: mx, y: this.v.y * dt, z: -my });
    const m = this.control.computedMovement();
    this.grounded = this.control.computedGrounded();
    this.body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });
    this.speed = Math.hypot(m.x, m.z) / dt;
    this.from.copy(this.to);
    this.to.set(t.x + m.x, t.y + m.y - WALK.height / 2, t.z + m.z);
    if (Math.hypot(this.v.x, this.v.z) > 0.25) {
      const d = Math.atan2(this.v.x, this.v.z) - this.heading;
      this.heading += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * WALK.turn);
    }
    // Fell out of the world, for example through a tile that is still loading: back to the ground.
    if (this.to.y < -50) this.place(this.to.x, (this.world.ground(this.to.x, 200, this.to.z, 300) ?? 60) + 0.2, this.to.z);
  }

  /** alpha: how far the drawn moment lies between the last two physics steps. */
  draw(dt: number, alpha: number) {
    this.position.lerpVectors(this.from, this.to, alpha);
    this.model.position.copy(this.position);
    this.model.rotation.y = this.heading;
    const s = this.speed, walk = Math.min(1, s / 0.9), run = THREE.MathUtils.smoothstep(s, WALK.walk * 1.15, WALK.run * 0.8), k = Math.min(1, dt * 8);
    const want: Record<Clip, number> = { idle: 1 - walk, walk: walk * (1 - run), run: walk * run };
    for (const c of ['idle', 'walk', 'run'] as const) { const a = this.clips[c]; a.setEffectiveWeight(a.getEffectiveWeight() + (want[c] - a.getEffectiveWeight()) * k); }
    this.clips.walk.setEffectiveTimeScale(THREE.MathUtils.clamp(s / WALK.walk, 0.5, 1.5));
    this.clips.run.setEffectiveTimeScale(THREE.MathUtils.clamp(s / WALK.run, 0.6, 1.2));
    this.mixer.update(dt);
  }
}
