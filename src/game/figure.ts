// A drawn human being: the model with its bones and its walking, for the player and for everybody else in the streets.
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { type FaceFacts, type Living, dress } from '../render/people.ts';
import type { Outfit } from '../render/clothes.ts';
import { gripping, type Hold } from '../render/grip.ts';
import { Acting, Lean } from './acting.ts';
import { Alive } from './alive.ts';
import { jogOf } from './clips.ts';
import { BONES } from './moves.ts';

const smooth = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp;
/** Seconds from a pose back to standing. */
const CALM = 0.4;

const ACROSS = new THREE.Vector3(1, 0, 0), TURN = new THREE.Quaternion();
const HANDS = new WeakMap<THREE.BufferGeometry, boolean>();
/** Whether a shape has hands: hair, eyes and shoes are shapes of their own. */
function handed(m: THREE.SkinnedMesh): boolean {
  let has = HANDS.get(m.geometry);
  if (has === undefined) {
    const k = ['hL', 'hR'].map((n) => m.skeleton.bones.findIndex((b) => b.name === n)), I = m.geometry.getAttribute('skinIndex'), W = m.geometry.getAttribute('skinWeight'); has = false;
    for (let i = 0; i < I.count && !has; i++) for (let j = 0; j < 4; j++) if (k.includes(I.getComponent(i, j)) && W.getComponent(i, j) > 0.5) has = true;
    HANDS.set(m.geometry, has);
  }
  return has;
}

export class Figure {
  readonly model: THREE.Object3D;
  readonly bones: THREE.Object3D[];
  /** Height of the hips above the feet. */
  readonly hips: number;
  private readonly mixer: THREE.AnimationMixer;
  /** Standing, walk, jog and full sprint, and metres gone in one round of the last three. */
  private readonly clips: THREE.AnimationAction[];
  private readonly paces: number[];
  /** How far through a round the steps are, 0 to 1. All three begin with the same foot, so one blends into the next. */
  round = Math.random();
  private readonly rest: THREE.Vector3;
  private readonly hip: THREE.Vector3;
  readonly woman: boolean;
  /** Hits, ducks and falls. */
  readonly acting: Acting;
  readonly lean = new Lean();
  /** Seconds left of the way from a pose back to standing, where the bones were then, and where the clips had them last. */
  private calm = 0;
  /** The shapes that have hands, and where those hold a rod, left and right. */
  private readonly bodies: { mesh: THREE.SkinnedMesh; open?: THREE.BufferGeometry }[] = [];
  private fists: 'rod' | 'fist' | null = null;
  holds: [Hold, Hold] | null = null;
  private readonly was: THREE.Quaternion[];
  private readonly clip: THREE.Quaternion[];

  /** The shapes from close to far; a file for phones has no close one. */
  private readonly levels: THREE.Object3D[];
  private shown = -1;
  readonly living: Living;
  readonly life: Alive;

  /** `own`: this is the only one made from the file, so it needs no copy. `who` counts the people, `copy` how often the file was used before. */
  constructor(gltf: GLTF, outfit: Outfit, own = false, shadow = true, who = 0, copy = 0) {
    this.model = own ? gltf.scene : clone(gltf.scene);
    this.living = dress(this.model, gltf.userData as unknown as FaceFacts, who, copy, outfit);
    this.levels = ['person', 'person_mid', 'person_far'].flatMap((n) => this.model.getObjectByName(n) ?? []);
    this.model.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isMesh) return;
      m.castShadow = shadow && (own || !/opacity|hair/.test((m.material as THREE.Material).name)); m.receiveShadow = true; m.frustumCulled = !own;
      // Room for every pose, so that nobody off the screen is drawn.
      if (!own) (m as THREE.SkinnedMesh).boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.7);
      if ((m as THREE.SkinnedMesh).isSkinnedMesh && handed(m as THREE.SkinnedMesh)) this.bodies.push({ mesh: m as THREE.SkinnedMesh });
    });
    this.bones = BONES.map((n) => this.model.getObjectByName(n)!);
    this.rest = this.bones[0].position.clone(); this.hips = this.rest.y; this.hip = this.rest.clone();
    this.was = this.bones.map((b) => b.quaternion.clone()); this.clip = this.bones.map((b) => b.quaternion.clone());
    this.mixer = new THREE.AnimationMixer(this.model);
    const facts = gltf.userData as { name?: string; woman: boolean; walk: number; run: number }, file = (n: string) => THREE.AnimationClip.findByName(gltf.animations, n)!, [walk, sprint] = [file('walk'), file('run')];
    this.woman = facts.woman; const jog = jogOf(facts.name ?? '', facts.woman, this.rest);
    this.paces = [walk.duration * facts.walk, jog.dist, sprint.duration * facts.run];
    this.clips = [file('idle'), walk, jog.clip, sprint].map((c, i) => { const a = this.mixer.clipAction(c); a.play(); a.setEffectiveWeight(i ? 0 : 1); if (i) a.setEffectiveTimeScale(0); else a.time = Math.random(); return a; });
    this.acting = new Acting(this.bones, this.rest, this.woman);
    this.life = new Alive(this.living, this.bones[2], this.bones[3], ['eL', 'eR'].map((n) => this.model.getObjectByName(n)!), who); this.level(0);
  }

  /** How finely somebody is drawn: 0 close, 1 from ten metres on, 2 from twenty-five on. */
  level(k: number) {
    k = this.levels.length - 3 + k; k = Math.max(0, Math.min(this.levels.length - 1, k));
    if (this.life) this.life.far = this.levels.length > 1 && k === this.levels.length - 1;
    if (k === this.shown) return;
    const on = this.fists; if (on) this.hold(null);
    this.levels.forEach((l, i) => { l.visible = i === k; }); this.shown = k; if (on) this.hold(on);
  }
  /** By the distance to whoever looks, with a step back so that nobody flickers between two shapes; `close`: metres for the finest one, 0 for none. */
  seen(d: number, close: number) { const was = this.shown - (this.levels.length - 3), back = 1.15; this.level(d < close * (was === 0 ? back : 1) ? 0 : d < 24 * (was <= 1 ? back : 1) ? 1 : 2); }

  /** Hands round a wheel, fists, or open hands again. */
  hold(on: 'rod' | 'fist' | null) {
    if (on === this.fists) return;
    this.fists = on;
    for (const b of this.bodies) { if (on && !b.mesh.parent?.visible) continue; if (!on && !b.open) continue; b.open ??= b.mesh.geometry; const g = on ? gripping(b.mesh, on === 'fist') : null; if (g && on === 'rod') this.holds = g.holds; b.mesh.geometry = g ? g.geometry : b.open; }
  }

  /** Where the pose has the head, in the body's own frame: left, up, forward. The model must stand in its place. */
  head(out: THREE.Vector3) { this.model.updateMatrixWorld(true); return this.model.worldToLocal(out.setFromMatrixPosition(this.bones[3].matrixWorld)); }

  /** Stand, walk, jog or sprint on, by speed in metres per second; `back`: with steps backwards. Then whatever else one does at the same time. */
  walk(dt: number, s: number, back = false) {
    this.hold(this.acting.fists ? 'fist' : null); this.life.rest();
    const on = Math.min(1, s / 0.9), jog = smooth(s, 1.9, 2.9), run = smooth(s, 4.4, 6.4), k = Math.min(1, dt * 8), [W, J, S] = this.paces;
    this.fade(0, 1 - on, k); this.fade(1, on * (1 - jog), k); this.fade(2, on * jog * (1 - run), k); this.fade(3, on * jog * run, k);
    // The feet stay where they touch the ground: a round takes as long as its steps are long. Slow steps are shorter.
    const long = lerp(lerp(W * lerp(0.8, 1, smooth(s, 0.4, 1.1)), J, jog), S, run);
    this.round = (this.round + ((back ? -1 : 1) * s * dt) / long + 1) % 1; for (let i = 1; i < 4; i++) this.clips[i].time = this.round * this.clips[i].getClip().duration;
    // The clips only write what changed since their last frame, so the bones first go back to where they left them.
    this.bones.forEach((b, i) => b.quaternion.copy(this.clip[i])); this.bones[0].position.copy(this.hip);
    this.mixer.update(dt); this.bones.forEach((b, i) => this.clip[i].copy(b.quaternion)); this.hip.copy(this.bones[0].position);
    if (this.calm > 0) { this.calm -= dt; const left = smooth(this.calm, 0, CALM); this.bones.forEach((b, i) => b.quaternion.slerp(this.was[i], left)); }
    if (run > 0) this.drive(run); this.acting.update(dt, s, this.model.quaternion); this.life.move(dt, s);
  }

  /** At full speed the knee of the free leg comes higher and the fist in front too, more than in the recordings, which were made in a small hall. */
  private drive(much: number) {
    for (const [top, low, arm] of [[10, 11, 0], [13, 14, 0], [4, 5, 1], [7, 8, 1]]) {
      const t = this.bones[top].quaternion, l = this.bones[low].quaternion, ahead = -2 * Math.asin(t.x * Math.sign(t.w || 1)), bent = Math.abs(2 * Math.asin(Math.min(1, Math.hypot(l.x, l.y, l.z))));
      const k = much * smooth(ahead, arm ? 0 : 0.15, arm ? 0.6 : 0.7) * (arm ? 1 : smooth(bent, 0.7, 1.4)); if (k > 0) (arm ? l : t).premultiply(TURN.setFromAxisAngle(ACROSS, -k * (arm ? 0.35 : 0.34)));
    }
  }

  /** A pose is over: upright on the feet, facing `heading`, and from there softly back to the clips. */
  stand(heading: number) {
    this.model.rotation.set(0, heading, 0, 'XYZ'); this.life.rest(); this.lean.rest(); this.acting.loose.reset();
    this.bones.forEach((b, i) => this.was[i].copy(b.quaternion));
    this.clips.forEach((a, i) => { a.stop(); a.play(); a.setEffectiveWeight(i ? 0 : 1); if (i) a.setEffectiveTimeScale(0); });
    this.still(); this.hip.copy(this.rest); this.bones.forEach((b, i) => this.clip[i].copy(b.quaternion)); this.calm = CALM;
  }

  private fade(i: number, to: number, k: number) { const a = this.clips[i], w = a.getEffectiveWeight(); a.setEffectiveWeight(w + (to - w) * k); }
  /** Hips back in their place, after walking and before a pose. */
  still() { this.bones[0].position.copy(this.rest); }
}
