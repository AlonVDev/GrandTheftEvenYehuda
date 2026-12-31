// A drawn human being: the model with its bones and its walking, for the player and for everybody else in the streets.
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { WALK } from './config.ts';
import { BONES } from './moves.ts';

const CLIPS = ['idle', 'walk', 'run'] as const;
/** Seconds from a pose back to standing. */
const CALM = 0.4;

export class Figure {
  readonly model: THREE.Object3D;
  readonly bones: THREE.Object3D[];
  /** Height of the hips above the feet. */
  readonly hips: number;
  private readonly mixer: THREE.AnimationMixer;
  private readonly clips: THREE.AnimationAction[];
  /** Seconds left of the way from a pose back to standing, where the bones were then, and where the clips had them last. */
  private calm = 0;
  private readonly was: THREE.Quaternion[];
  private readonly clip: THREE.Quaternion[];

  /** `own`: this is the only one made from the file, so it needs no copy. */
  constructor(gltf: GLTF, far: boolean, own = false, shadow = true) {
    this.model = own ? gltf.scene : clone(gltf.scene);
    const two = this.model.getObjectByName('person') !== undefined;
    this.model.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (two && (o.name === 'person' || o.name === 'person_far')) o.visible = (o.name === 'person_far') === far;
      if (!m.isMesh) return;
      m.castShadow = shadow && (own || !/opacity|hair/.test((m.material as THREE.Material).name)); m.receiveShadow = true; m.frustumCulled = !own;
      // Room for every pose, so that nobody off the screen is drawn.
      if (!own) (m as THREE.SkinnedMesh).boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.7);
      const mat = m.material as THREE.MeshStandardMaterial;
      if (/hair|opacity/.test(mat.name)) { mat.alphaTest = 0.4; mat.transparent = false; mat.depthWrite = true; mat.side = THREE.DoubleSide; }
    });
    this.bones = BONES.map((n) => this.model.getObjectByName(n)!);
    this.hips = this.bones[0].position.y;
    this.was = this.bones.map((b) => b.quaternion.clone()); this.clip = this.bones.map((b) => b.quaternion.clone());
    this.mixer = new THREE.AnimationMixer(this.model);
    this.clips = CLIPS.map((c, i) => { const a = this.mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, c)!); a.play(); a.setEffectiveWeight(i ? 0 : 1); a.time = Math.random(); return a; });
  }

  /** Where the pose has the head, in the body's own frame: left, up, forward. The model must stand in its place. */
  head(out: THREE.Vector3) { this.model.updateMatrixWorld(true); return this.model.worldToLocal(out.setFromMatrixPosition(this.bones[3].matrixWorld)); }

  /** Stand, walk or run on, by speed in metres per second; `back`: with steps backwards. */
  walk(dt: number, s: number, back = false) {
    const walk = Math.min(1, s / 0.9), run = THREE.MathUtils.smoothstep(s, WALK.walk * 1.15, WALK.run * 0.8), k = Math.min(1, dt * 8);
    this.fade(0, 1 - walk, k); this.fade(1, walk * (1 - run), k); this.fade(2, walk * run, k);
    this.clips[1].setEffectiveTimeScale(THREE.MathUtils.clamp(s / WALK.walk, 0.5, 1.5) * (back ? -1 : 1));
    this.clips[2].setEffectiveTimeScale(THREE.MathUtils.clamp(s / WALK.run, 0.6, 1.2) * (back ? -1 : 1));
    if (this.calm <= 0) { this.mixer.update(dt); return; }
    // The clips only write what changed since their last frame, so the bones first go back to where they left them.
    this.bones.forEach((b, i) => b.quaternion.copy(this.clip[i]));
    this.mixer.update(dt); this.calm -= dt;
    const left = THREE.MathUtils.smoothstep(this.calm, 0, CALM);
    this.bones.forEach((b, i) => { this.clip[i].copy(b.quaternion); b.quaternion.slerp(this.was[i], left); });
  }

  /** A pose is over: upright on the feet, facing `heading`, and from there softly back to the clips. */
  stand(heading: number) {
    this.model.rotation.set(0, heading, 0);
    this.bones.forEach((b, i) => this.was[i].copy(b.quaternion));
    this.clips.forEach((a, i) => { a.stop(); a.play(); a.setEffectiveWeight(i ? 0 : 1); });
    this.still(); this.bones.forEach((b, i) => this.clip[i].copy(b.quaternion)); this.calm = CALM;
  }

  private fade(i: number, to: number, k: number) { const a = this.clips[i], w = a.getEffectiveWeight(); a.setEffectiveWeight(w + (to - w) * k); }
  /** Hips back in their place, after walking and before a pose. */
  still() { this.bones[0].position.y = this.hips; }
}
