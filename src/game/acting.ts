// What somebody does on top of standing and walking: hits, gives way, ducks, falls and gets up. Recorded movements, laid over the
// steps of the mixer; the way a movement goes over the ground is handed to whoever moves the body, so that feet don't slide.
import * as THREE from 'three';
import { Loose } from './loose.ts';
import { type Clip, POSE, clip, mix, sample } from './clips.ts';

export type Doing = 'hit' | 'react' | 'dodge' | 'fall' | 'rise';
interface Now { c: Clip; kind: Doing; t: number; /** How fast, up to the contact and after it. */ before: number; after: number; x: number; z: number; loop: boolean; /** Metres one goes nearer until it lands. */ far: number; /** Seconds it is held at its end, and what comes then. */ wait: number; then: string | null }
const smooth = THREE.MathUtils.smoothstep, LEGS = 10;
/** Men's hook is 26 % faster than women's (20 men and 20 women who box, 2024); taken for all blows, which is a guess. */
const FAST = { man: 1.12, woman: 1.12 / 1.26 };
/** How women stand with bent knees, against men: degrees the thighs are closer together, and the elbows to the body. The thighs are measured on runners; the elbows are a guess. */
const CLOSER = { thigh: 3.5, elbow: 7 };
/** Radians a wrist is bent back, so that the knuckles are in line with the forearm. */
const WRIST = 0.42;
/** Radians the chest may be turned to the side while the fists are only held up. */
const SIDE = 0.2;
const Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0);

export class Acting {
  now: Now | null = null;
  /** Seconds the fists stay up. */
  guard = 0;
  /** Wants to be ducked; and how far down one is, 0 to 1. */
  low = false;
  down = 0;
  /** Metres gone since the last frame, to the left and forward of the body, and radians turned. */
  readonly gone = { x: 0, z: 0, turn: 0 };
  /** Where the blow should land, for the last centimetres. */
  aim: THREE.Vector3 | null = null;
  /** Left and right changed over, for somebody who leads with the other hand. */
  other = false;
  readonly loose = new Loose();
  private weight = 0;
  /** How fast one straightens up when it is over. */
  private ends = 7;
  private since = 1;
  private ease = 0.09;
  private step = 0;
  private bounce = Math.random();
  private readonly last = new Float32Array(POSE);
  private readonly from = new Float32Array(POSE);
  private readonly pose = new Float32Array(POSE);
  private readonly duck = new Float32Array(POSE);
  /** A knock goes on through the body like through a spring: how far it is bent, left and forward, and how fast. */
  private readonly shock = { x: 0, z: 0, vx: 0, vz: 0 };
  private readonly q = new THREE.Quaternion();
  private readonly r = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();

  private readonly bones: THREE.Object3D[];
  private readonly rest: THREE.Vector3;
  readonly woman: boolean;

  constructor(bones: THREE.Object3D[], rest: THREE.Vector3, woman: boolean) { this.bones = bones; this.rest = rest; this.woman = woman; }

  get fists() { return this.weight > 0.3 && (this.guard > 0 || this.now?.kind === 'hit'); }
  /** On the ground, or on the way down or up. */
  get floored() { return this.now?.kind === 'fall' || this.now?.kind === 'rise'; }
  /** Before the blow has landed. */
  get coming() { return this.now?.kind === 'hit' && this.now.t < this.now.c.c!; }

  play(name: string, kind: Doing, o: { pace?: number; loop?: boolean; wait?: number; then?: string; far?: number; /** Begins at its end: lies there already. */ over?: boolean } = {}) {
    if (kind === 'hit') this.other = name.endsWith('~');
    const c = clip(name), pace = (o.pace ?? 1) * (0.95 + Math.random() * 0.1) * (kind === 'hit' ? FAST[this.woman ? 'woman' : 'man'] : 1);
    this.now = { c, kind, t: 0, before: pace, after: kind === 'hit' ? Math.max(1, pace) : pace, x: 0, z: 0, loop: !!o.loop, far: o.far ?? 0, wait: o.wait ?? 0, then: o.then ?? null };
    this.from.set(this.last); this.since = 0; if (o.over) { const p = c.p, i = (c.n - 1) * 4; Object.assign(this.now, { t: c.T, x: p[i], z: p[i + 3] }); this.bones.forEach((b, j) => b.quaternion.toArray(this.from, j * 4)); this.from[65] = this.bones[0].position.y - this.rest.y; this.weight = 1; }
    this.ease = o.over ? 0.3 : kind === 'react' ? 0.06 : kind === 'rise' ? 0.45 : 0.09; this.aim = null;
  }
  /** Down on the back or on the face, `lie` seconds there, and up again. */
  fall(front: boolean, lie: number, over = false) { const s = Math.random() < 0.5 ? '~' : ''; this.play((front ? 'dnF' : 'fallB') + s, 'fall', { pace: 1.25, over, wait: lie, then: (front ? 'getupF' : 'getupB') + s }); this.low = false; this.guard = 0; }
  /** A knock from a way in the body's own frame. */
  knock(x: number, z: number) { this.shock.vx += x; this.shock.vz += z; this.loose.drop(Math.hypot(x, z) * 0.22); }
  /** Everything over at once, for somebody who gets into a car. */
  stop() { this.now = null; this.loose.reset(); this.guard = this.down = this.weight = this.gone.x = this.gone.z = this.gone.turn = 0; this.low = false; this.aim = null; Object.assign(this.shock, { x: 0, z: 0, vx: 0, vz: 0 }); }

  /** After the mixer has set the bones for this frame, for somebody who goes `speed` metres per second. */
  update(dt: number, speed: number, root: THREE.Quaternion) {
    const g = this.gone, B = this.bones, hips = B[0].position; g.x = g.z = g.turn = 0;
    this.guard = Math.max(0, this.guard - dt);
    const want = this.low && !this.now ? 1 : 0; this.down += (want - this.down) * (1 - Math.exp(-dt * 9)); if (Math.abs(want - this.down) < 0.004) this.down = want;
    if (this.down > 0) {
      // Ducked: the recorded steps when one goes, one picture of them when one stays. Arms too, unless they are up.
      const c = clip('crouch'), go = smooth(speed, 0.05, 0.5); this.step = (this.step + (dt * speed * c.T) / c.dist!) % c.T;
      sample(c, c.T * 0.12, this.woman, this.pose); sample(c, this.step, this.woman, this.duck);
      for (let j = 0; j < 16; j++) { mix(this.duck, j * 4, this.pose, j * 4, this.duck, j * 4, go); this.q.fromArray(this.duck, j * 4); B[j].quaternion.slerp(this.q, this.down); }
      hips.y += (this.rest.y + this.pose[65] * (1 - go) + this.duck[65] * go - hips.y) * this.down;
      if (this.woman) this.closer(this.down, 0);
    }
    const n = this.now;
    if (n) this.play_(n, dt);
    const on = this.now ?? (this.guard > 0 ? 'guard' : null);
    this.weight += ((on ? 1 : 0) - this.weight) * (1 - Math.exp(-dt * (this.now ? 24 : on ? 10 : this.ends)));
    if (this.weight < 0.01) { this.weight = 0; for (let j = 0; j < 16; j++) B[j].quaternion.toArray(this.last, j * 4); this.last[65] = hips.y - this.rest.y; }
    else {
      const P = this.pose; this.bounce += dt * 0.62;
      if (this.now) sample(this.now.c, this.now.t, this.woman, P); else if (on) { sample(clip(this.other ? 'guard~' : 'guard'), this.bounce, this.woman, P); this.square(P); }
      // Over: straight back to standing from the last pose, and not by way of the bent stance of somebody who fights.
      else P.set(this.last);
      this.since += dt; const k = smooth(this.since, 0, this.ease);
      if (k < 1 && on) { for (let j = 0; j < 16; j++) if (this.from[j * 4 + 3] || this.from[j * 4]) mix(P, j * 4, this.from, j * 4, P, j * 4, k); P[65] = this.from[65] * (1 - k) + P[65] * k; }
      this.last.set(P);
      // With the fists up one still walks with the legs of a walk, or stays ducked.
      const free = this.now ? 0 : Math.max(smooth(speed, 0.15, 0.9), this.down), legs = this.weight * (1 - free), arms = this.weight * (1 - 0.3 * free);
      for (let j = 0; j < 16; j++) { this.q.fromArray(P, j * 4); B[j].quaternion.slerp(this.q, j === 0 || j >= LEGS ? legs : free && j < 4 ? arms * (1 - free * 0.6) : arms); }
      hips.y += (this.rest.y + P[65] - hips.y) * legs;
      if (this.woman && !this.floored) this.closer(legs, arms);
      if (this.fists) this.wrists(arms);
      // Whoever hits keeps the eyes on the other one: the head stays nearly upright over a bent back.
      if (!this.now || this.now.kind === 'hit') B[3].quaternion.slerp(this.q.copy(B[0].quaternion).multiply(B[1].quaternion).multiply(B[2].quaternion).invert(), 0.65 * arms);
    }
    this.spring(dt); if (!this.floored) { this.loose.update(dt, B, root, this.fists); this.loose.give(dt, B); } else this.loose.reset();
    if (this.aim && this.now?.kind === 'hit') this.reach(this.now);
  }

  private play_(n: Now, dt: number) {
    const was = n.t, T = n.c.T, g = this.gone; n.t += dt * (n.c.c !== undefined && was < n.c.c ? n.before : n.after);
    if (n.loop) n.t %= T;
    const t = Math.min(n.t, T), x = (t / T) * (n.c.n - 1), i = Math.min(n.c.n - 2, Math.floor(x)), u = x - i, p = n.c.p, px = p[i * 4] * (1 - u) + p[i * 4 + 4] * u, pz = p[i * 4 + 3] * (1 - u) + p[i * 4 + 7] * u;
    if (!n.loop) { g.x = px - n.x; g.z = pz - n.z; n.x = px; n.z = pz; }
    if (n.far && n.c.c) { const end = n.c.c * 0.95; g.z += n.far * (smooth(t, 0, end) - smooth(was, 0, end)); }
    if (n.loop || n.t < T) return;
    if (n.then) {
      if ((n.wait -= dt) > 0) return;
      this.play(n.then, 'rise', { pace: 1.5 }); const turn = (g.turn = this.now!.c.yaw ?? 0);
      // The body turns under the lying person, who stays where they are.
      this.q.setFromAxisAngle(Y, -turn).multiply(this.r.fromArray(this.from, 0)).toArray(this.from, 0);
    } else if ((n.wait -= dt) <= 0) { this.ends = n.kind === 'rise' ? 3.6 : 6; this.now = null; this.from.set(this.last); this.since = 0; this.ease = 0.2; }
  }

  /** Recorded boxers stand side-on, which looks wrong on somebody who just waits with the fists up: turned on the spot until the chest looks almost straight ahead. */
  private square(P: Float32Array) {
    const q = this.q.fromArray(P, 0).multiply(this.r.fromArray(P, 4)).multiply(this.r.fromArray(P, 8)), off = Math.atan2(2 * (q.x * q.z + q.y * q.w), 1 - 2 * (q.x * q.x + q.y * q.y));
    this.q.setFromAxisAngle(Y, THREE.MathUtils.clamp(off, -SIDE, SIDE) - off).multiply(this.r.fromArray(P, 0)).toArray(P, 0);
  }

  /** Women's knees and elbows, a little closer together. */
  private closer(legs: number, arms: number) {
    for (const [i, s] of [[10, -1], [13, 1]] as const) { this.q.setFromAxisAngle(Z, THREE.MathUtils.degToRad(CLOSER.thigh * s * legs)); this.bones[i].quaternion.premultiply(this.q); this.bones[i + 2].quaternion.premultiply(this.q.invert()); }
    for (const [i, s] of [[4, -1], [7, 1]] as const) { this.q.setFromAxisAngle(Z, THREE.MathUtils.degToRad(CLOSER.elbow * s * arms)); this.bones[i].quaternion.premultiply(this.q); }
  }

  /** Left: palm to the leg and a little back; the wrist turns about the way the thumb points. */
  private wrists(k: number) { for (const [i, s] of [[6, 1], [9, -1]] as const) this.bones[i].quaternion.setFromAxisAngle(this.a.set(-s * 0.436, 0, 0.9).normalize(), s * WRIST * k); }

  private spring(dt: number) {
    const s = this.shock, n = Math.min(6, Math.ceil(dt * 120)), h = dt / Math.max(1, n);
    for (let i = 0; i < n; i++) { s.vx += (-150 * s.x - 15 * s.vx) * h; s.vz += (-150 * s.z - 15 * s.vz) * h; s.x += s.vx * h; s.z += s.vz * h; }
    if (Math.abs(s.x) + Math.abs(s.z) < 0.002) return;
    const x = THREE.MathUtils.clamp(s.x, -0.35, 0.35), z = THREE.MathUtils.clamp(s.z, -0.35, 0.35);
    for (const [j, k] of [[1, 0.7], [2, 0.6], [3, -1.1], [4, -0.9], [7, -0.9]] as const) this.bones[j].quaternion.premultiply(this.q.setFromEuler(this.e.set(z * k, 0, -x * k)));
  }

  /** Around the contact, the arm or leg turns towards the real place of what it hits. */
  private reach(n: Now) {
    const c = n.c, at = c.c!, w = smooth(n.t, at - 0.13, at - 0.01) * (1 - smooth(n.t, at + 0.03, at + 0.17)), l = c.limb; if (w < 0.02 || !l) return;
    const side = l[1] === 'R' ? 3 : 0, top = this.bones[(l[0] === 'h' || l[0] === 'f' ? 4 : 10) + side], end = this.bones[(l[0] === 'h' ? 6 : l[0] === 'f' ? 5 : l[0] === 'o' ? 12 : 11) + side];
    top.updateWorldMatrix(true, true); end.getWorldPosition(this.a); top.worldToLocal(this.a).normalize(); top.worldToLocal(this.b.copy(this.aim!)).normalize();
    const off = this.a.angleTo(this.b); if (off > 0.7) return;
    top.quaternion.multiply(this.q.setFromUnitVectors(this.a, this.b).slerp(this.r.identity(), 1 - w));
  }
}

/** How the whole body leans, from the ankles up, so that it doesn't fall over: into what it gains in speed and into a bend. Radians, forward and to the left. */
export class Lean {
  x = 0; z = 0;
  private speed = 0;
  private heading = 0;
  private gain = 0;
  private rate = 0;
  update(dt: number, speed: number, heading: number) {
    if (dt <= 0) return;
    const k = 1 - Math.exp(-dt * 7), d = Math.atan2(Math.sin(heading - this.heading), Math.cos(heading - this.heading));
    this.gain += ((speed - this.speed) / dt - this.gain) * k; this.rate += (THREE.MathUtils.clamp(d / dt, -4, 4) - this.rate) * k; this.speed = speed; this.heading = heading;
    // Below a jog one just puts a foot out.
    const some = smooth(speed, 1.8, 4); this.x = THREE.MathUtils.clamp(Math.atan2(this.gain, 9.81), -0.14, 0.3) * some; this.z = THREE.MathUtils.clamp(Math.atan2(speed * this.rate, 9.81), -0.24, 0.24) * some;
  }
  rest() { this.x = this.z = this.speed = this.gain = this.rate = 0; }
}
