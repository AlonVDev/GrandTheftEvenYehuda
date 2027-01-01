// What makes a body alive besides walking: it breathes, blinks, looks at things, shifts about while it stands, and its face shows what it feels.
// Legs, feet, arms and the way of walking stay as the recorded movements have them.
import * as THREE from 'three';
import type { Living } from '../render/people.ts';

export type Mood = 'calm' | 'talk' | 'scared' | 'hurt' | 'glad';
/** Jaw, smile and brows of a mood. */
const FACES: Record<Mood, [number, number, number]> = { calm: [0, 0.26, 0.08], talk: [0, 0.3, 0.15], scared: [0.6, -0.55, 1], hurt: [0.45, -1, -1], glad: [0.05, 0.95, 0.35] };
/** Blinks of an eye: seconds to shut and to open again. */
const SHUT = 0.07, OPEN = 0.16, EYES = 0.5, HEAD = 0.85;

export class Alive {
  mood: Mood = 'calm';
  /** What somebody looks at, in the world; null: about the street. */
  target: THREE.Vector3 | null = null;
  /** How warm it is and how hard somebody worked: 0 dry to 1 wet with sweat. */
  sweat = 0;
  /** 1 under an umbrella or a roof. */
  dry = 0;
  /** Too far away for anybody to see a face: only the recorded movement. */
  far = false;
  private readonly living: Living;
  private readonly chest: THREE.Object3D;
  private readonly head: THREE.Object3D;
  private readonly eyes: THREE.Object3D[];
  private t: number;
  private blink = 1;
  private next = 1;
  private tired = 0;
  private yaw = 0;
  private pitch = 0;
  private gaze = [0, 0];
  private glance = [0, 0];
  private until = 0;
  private speed = 0;
  private stride = 0;
  private readonly was: [THREE.Quaternion, THREE.Quaternion];
  private moved = false;
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly to = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();

  constructor(living: Living, chest: THREE.Object3D, head: THREE.Object3D, eyes: THREE.Object3D[], who: number) {
    this.living = living; this.chest = chest; this.head = head; this.eyes = eyes;
    this.t = who * 3.7; this.was = [chest.quaternion.clone(), head.quaternion.clone()];
  }

  /** Take back what was added to the recorded movement: clips only write a bone that changed. */
  rest() { if (!this.moved) return; this.chest.quaternion.copy(this.was[0]); this.head.quaternion.copy(this.was[1]); this.moved = false; }

  /** After the recorded movement of this frame, for somebody who goes `speed` metres per second. */
  move(dt: number, speed: number) {
    this.t += dt; if (this.far) { this.rest(); return; }
    const t = this.t, still = 1 - Math.min(1, speed / 0.6); this.rest(); this.was[0].copy(this.chest.quaternion); this.was[1].copy(this.head.quaternion); this.moved = true;
    // Standing, the weight goes slowly from one side to the other, and the head stays nearly level.
    const lean = (Math.sin(t * 0.37) + 0.5 * Math.sin(t * 0.83 + 1)) * 0.016 * still;
    this.chest.quaternion.multiply(this.q.setFromEuler(this.e.set(Math.sin(t * 0.29) * 0.008 * still, lean * 0.9, lean)));
    this.look(dt, still); this.head.quaternion.multiply(this.q.setFromEuler(this.e.set(this.pitch, this.yaw, -lean * 0.8)));
    this.face(dt, speed);
  }

  /** For somebody whose body is held in a pose: at a wheel, or on the ground. Only the face lives. */
  sit(dt: number) { this.t += dt; if (!this.far) this.face(dt, 0); }

  private look(dt: number, still: number) {
    let yaw = this.glance[0], pitch = this.glance[1];
    if (this.target) {
      // The way to it in the frame of the chest, which the head turns in.
      this.chest.matrixWorld.decompose(this.to, this.turn, SCALE); this.to.setFromMatrixPosition(this.head.matrixWorld); this.to.y += 0.1;
      this.to.subVectors(this.target, this.to).applyQuaternion(this.turn.invert()); yaw = Math.atan2(this.to.x, this.to.z); pitch = -Math.atan2(this.to.y, Math.hypot(this.to.x, this.to.z));
      if (Math.abs(yaw) > 1.5) yaw = pitch = 0;
    } else if (this.t > this.until) { this.until = this.t + 1.2 + Math.random() * 3.5; this.glance = Math.random() < 0.45 ? [0, 0.04] : [(Math.random() - 0.5) * (0.5 + 0.5 * still), (Math.random() - 0.4) * 0.2]; yaw = this.glance[0]; pitch = this.glance[1]; }
    yaw = THREE.MathUtils.clamp(yaw, -1.25, 1.25); pitch = THREE.MathUtils.clamp(pitch, -0.5, 0.5);
    // The eyes jump there at once, the head follows slowly and does not go all the way.
    const k = Math.min(1, dt * 5), far = Math.abs(yaw) > 0.18 || this.target ? HEAD : 0.4; this.yaw += (yaw * far - this.yaw) * k; this.pitch += (pitch * far - this.pitch) * k;
    // Where the head itself looks, with the tilt that the recorded movement gives it.
    if (this.target && (yaw || pitch)) { this.turn.setFromRotationMatrix(this.chest.matrixWorld).multiply(this.head.quaternion).multiply(this.q.setFromEuler(this.e.set(this.pitch, this.yaw, 0))); this.to.setFromMatrixPosition(this.head.matrixWorld); this.to.y += 0.1; this.to.subVectors(this.target, this.to).applyQuaternion(this.turn.invert()); yaw = this.yaw + Math.atan2(this.to.x, this.to.z); pitch = this.pitch - Math.atan2(this.to.y, Math.hypot(this.to.x, this.to.z)); }
    const j = Math.min(1, dt * 30); this.gaze[0] += (THREE.MathUtils.clamp(yaw - this.yaw, -EYES, EYES) - this.gaze[0]) * j; this.gaze[1] += (THREE.MathUtils.clamp(pitch - this.pitch, -0.3, 0.3) - this.gaze[1]) * j;
    for (const e of this.eyes) e.rotation.set(this.gaze[1], this.gaze[0], 0);
  }

  private face(dt: number, speed: number) {
    const { face, body, swing } = this.living, t = this.t, k = Math.min(1, dt * 7);
    this.next -= dt; if (this.next < 0) { this.next = 1.6 + Math.random() * 4.2; this.blink = 0; }
    if (this.blink < 1) this.blink = Math.min(1, this.blink + dt / (SHUT + OPEN));
    const shut = this.blink * (SHUT + OPEN), lid = this.blink >= 1 ? 0 : shut < SHUT ? shut / SHUT : 1 - (shut - SHUT) / OPEN, wide = this.mood === 'scared' ? -0.12 : this.mood === 'hurt' ? 0.55 : this.mood === 'glad' ? 0.18 : 0;
    // Looking down, the lids come along.
    face.x = Math.max(lid, wide + Math.max(0, this.gaze[1]) * 0.9);
    const [jaw, smile, brow] = FACES[this.mood], says = this.mood === 'talk' ? Math.max(0, Math.sin(t * 13) * 0.45 + Math.sin(t * 7.3) * 0.4 + Math.sin(t * 3.1) * 0.25) * 0.55 : 0;
    face.y += (jaw + says + 0.18 * this.tired - face.y) * Math.min(1, dt * 16); face.z += (smile - face.z) * k; face.w += (brow + (this.mood === 'talk' ? 0.35 * Math.sin(t * 1.7) : 0) - face.w) * k;
    // Breath: fifteen a minute, deeper and faster after running.
    this.tired += ((speed > 3.5 ? 1 : 0) - this.tired) * Math.min(1, dt * (speed > 3.5 ? 0.25 : 0.08));
    const b = Math.sin(t * (1.6 + 2.2 * this.tired)); body.x = (0.5 + 0.5 * b) * (1 + 1.6 * this.tired); body.y = Math.max(this.sweat, this.tired * 0.6); body.z += (this.dry - body.z) * k;
    // Hair and wide clothes come after the body, and swing with every step.
    const a = THREE.MathUtils.clamp((speed - this.speed) / Math.max(dt, 0.001), -12, 12), step = Math.sin((this.stride = (this.stride + dt * speed * 1.95) % (2 * Math.PI))); this.speed = speed;
    swing.z += (-0.007 * speed - 0.004 * a - swing.z) * k; swing.x = step * 0.006 * Math.min(1.6, speed) + Math.sin(t * 1.1) * 0.0015; swing.y = Math.abs(step) * 0.004 * Math.min(2, speed);
  }
}
const SCALE = new THREE.Vector3();
