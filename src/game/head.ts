// How a head moves on its neck, so that first person feels like being somebody and not like carrying a camera: it goes with the
// steps and the breath of the body, gives way when one lands or the car pushes, and looks into a bend. The eyes hold the picture still.
import * as THREE from 'three';

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = THREE.MathUtils.clamp;

export const HEAD = {
  /** Share of the clip's own movement that is felt, metres it may be at most, and seconds over which the middle of it is found. */
  felt: 0.75, most: 0.07, middle: 0.9,
  /** Metres to the point that the eyes hold on to while the head moves. */
  hold: 7,
  /** Radians the head tips for a metre of sway. */
  tip: 0.22,
  /** Knees after a fall: metres a second they give for each one of the fall, how stiff, how damped, and at most. */
  knees: { give: 0.32, stiff: 90, damp: 13, most: 0.34 },
  /** At the wheel: metres of the head for a metre per second² (across, up, along), how stiff and damped the neck is, and at most. */
  neck: { much: [0.0065, 0.004, 0.0075], stiff: 70, damp: 11, most: [0.07, 0.045, 0.09] },
  /** Into a bend: seconds one looks ahead, and radians at most. */
  bend: 0.3, turn: 0.3,
};

/** The least turn of the body under a head that looks to `look`: standing, the neck does it alone up to a point; walking, the hips go with the way. */
export function bodyUnder(look: number, body: number, vx: number, vz: number, turning: boolean): { to: number; turning: boolean } {
  const off = wrap(look - body);
  if (Math.hypot(vx, vz) < 0.3) { const on = Math.abs(off) > 0.95 || (turning && Math.abs(off) > 0.12); return { to: on ? look : body, turning: on }; }
  let way = wrap(Math.atan2(vx, vz) - look);
  if (Math.abs(way) > 1.75) way = wrap(way + Math.PI);
  return { to: look + way * 0.6, turning: false };
}

/** Degrees up and down that the eyes see; a tall narrow screen shows more of it, or one would look through a slit. */
export const eyeFov = (usual: number, aspect: number) => clamp((2 * Math.atan(Math.tan(0.44) / aspect) * 180) / Math.PI, usual, 78);

export class Head {
  /** Metres off its usual place: to the right, up, forward. */
  readonly off = new THREE.Vector3();
  /** Radians that the eyes turn against it, and the head tips; and how far it looks into the bend. */
  pitch = 0; yaw = 0; roll = 0; bend = 0;
  /** 1 as it is; less for people who asked their device for less movement. */
  much = 1;
  private readonly mean = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private readonly was = new THREE.Vector3();
  private readonly push = new THREE.Vector3();
  private knee = 0;
  private kneeV = 0;
  private fresh = true;

  /** Begin anew, somewhere else or in another way of moving. */
  rest() { this.fresh = true; this.off.set(0, 0, 0); this.v.set(0, 0, 0); this.push.set(0, 0, 0); this.pitch = this.yaw = this.roll = this.bend = this.knee = this.kneeV = 0; }

  /** On foot. `at`: where the clip has the head, in the body's frame: right, up, forward. `fell`: speed of a fall that just ended. */
  walk(dt: number, at: THREE.Vector3, fell: number) {
    if (this.fresh) { this.mean.copy(at); this.fresh = false; }
    this.mean.lerp(at, 1 - Math.exp(-dt / HEAD.middle));
    const K = HEAD.knees, o = this.off;
    this.kneeV -= Math.max(0, fell - 1.2) * K.give * 3;
    for (let left = Math.min(dt, 0.1); left > 0; left -= 0.01) { const h = Math.min(left, 0.01); this.kneeV += (-this.knee * K.stiff - this.kneeV * K.damp) * h; this.knee = Math.max(-K.most, this.knee + this.kneeV * h); }
    o.subVectors(at, this.mean).multiplyScalar(HEAD.felt * this.much).clampLength(0, HEAD.most); o.y += this.knee * this.much;
    this.gaze(o.x, o.y);
  }

  /** At the wheel. `v`: speed of the car in its own frame: right, up, forward; `rate`: radians a second it turns, to the left. */
  drive(dt: number, v: THREE.Vector3, rate: number) {
    if (this.fresh) { this.was.copy(v); this.fresh = false; }
    const N = HEAD.neck, o = this.off, h = Math.max(dt, 1e-3), t = Math.min(dt, 0.1);
    // What the body feels: the change of speed, and in a bend the push to the outside.
    const feel = this.push, k = 1 - Math.exp(-dt * 14);
    feel.x += (clamp((v.x - this.was.x) / h - rate * v.z, -12, 12) - feel.x) * k; feel.y += (clamp((v.y - this.was.y) / h, -14, 14) - feel.y) * k; feel.z += (clamp((v.z - this.was.z) / h, -14, 14) - feel.z) * k;
    this.was.copy(v);
    for (let left = t; left > 0; left -= 0.01) for (const [i, a] of (['x', 'y', 'z'] as const).entries()) {
      const s = Math.min(left, 0.01), to = -feel[a] * N.much[i] * this.much;
      this.v[a] += ((to - o[a]) * N.stiff - this.v[a] * N.damp) * s; o[a] = clamp(o[a] + this.v[a] * s, -N.most[i], N.most[i]);
    }
    this.bend += (clamp(rate * HEAD.bend * Math.min(1, Math.abs(v.z) / 4), -HEAD.turn, HEAD.turn) * this.much - this.bend) * (1 - Math.exp(-dt * 3.5));
    this.gaze(o.x * 0.5, o.y); this.roll = -o.x * 0.6;
  }

  /** The eyes stay on the same point while the head goes aside. */
  private gaze(right: number, up: number) { this.pitch = -Math.atan(up / HEAD.hold); this.yaw = Math.atan(right / HEAD.hold); this.roll = -right * HEAD.tip; }
}
