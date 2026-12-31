// What a driver's hands and feet do: they hold the rim and go round with it, take a new hold when an arm has gone far enough, never both at
// once, leave the wheel for the gear lever and the handbrake, and press the pedals. Numbers only; boarding.ts moves the body by them.
// Angles on the wheel are seen by the driver: 0 is nine o'clock, a quarter turn further is twelve, half a turn is three.
import * as THREE from 'three';

export const WHEEL = {
  /** Turns of the wheel for a turn of the road wheels, how quickly hands bring it there, and radians a second at most. */
  ratio: 4, quick: 13, fast: 7.5,
  /** Where hands rest above nine and three o'clock, how far one goes round with the wheel before it takes a new hold, how far ahead it takes that. */
  rest: 0.14, far: 1.35, ahead: 0.85,
  /** Seconds to take a new hold, metres the hand comes off the rim on the way. */
  swap: 0.32, lift: 0.045,
  /** Going straight on, a hand this far from its rest goes back after so many seconds. */
  off: 0.3, calm: 0.35,
  /** Seconds at the gear lever. */
  gear: 0.55,
};
const clamp = THREE.MathUtils.clamp, ease = (a: number, b: number, dt: number, k: number) => a + (b - a) * (1 - Math.exp(-dt * k));

export interface Hold { /** Place on the rim, going round with it. */ grip: number; /** 1 holds; below that it is on its way from `from` to `to`, places in the car. */ k: number; from: number; to: number }
/** What the driver wants and what the car does: steer is the angle of the road wheels, left +; gains in m/s², forward and to the left. */
export interface Drives { steer: number; gas: number; brake: boolean; hand: boolean; back: boolean; ahead: number; aside: number }

const REST = [WHEEL.rest, Math.PI - WHEEL.rest] as const;

export class Wheelman {
  /** How far the wheel is turned, left +. */
  angle = 0;
  private rate = 0;
  /** Left and right. */
  readonly hands: readonly [Hold, Hold] = [{ grip: REST[0], k: 1, from: 0, to: 0 }, { grip: REST[1], k: 1, from: 0, to: 0 }];
  /** 0 the right hand is at the wheel, 1 at the lever between the seats; how far the handbrake is pulled. */
  lever = 0; pull = 0;
  /** Pedals, 0..1. */
  gas = 0; brake = 0;
  /** Radians the body gives way, to the right and forward; how far it is turned to look back; and how far it leans to reach the wheel. */
  sway = 0; bow = 0; behind = 0; reach = 0;
  private calm = 0;
  private gear = 0;
  private wasBack = false;

  /** Where a hand is on the rim, as a place in the car, and how far it is off it, in metres. */
  at(i: 0 | 1): { place: number; off: number } {
    const h = this.hands[i];
    if (h.k >= 1) return { place: h.grip - this.angle, off: 0 };
    const s = h.k * h.k * (3 - 2 * h.k);
    return { place: h.from + (h.to - h.from) * s, off: Math.sin(h.k * Math.PI) * WHEEL.lift };
  }

  step(dt: number, d: Drives) {
    if (dt <= 0) return;
    const W = WHEEL, goal = d.steer * W.ratio, want = clamp((goal - this.angle) * W.quick, -W.fast, W.fast);
    this.rate = ease(this.rate, want, dt, 30); this.angle += this.rate * dt;
    if ((goal - this.angle) * want < 0) { this.angle = goal; this.rate = 0; }
    this.gas = ease(this.gas, d.brake ? 0 : Math.abs(d.gas), dt, 9); this.brake = ease(this.brake, d.brake ? 1 : 0, dt, 12);
    // The lever: once when the direction changes, and all the time that the handbrake is held.
    if (d.back !== this.wasBack) { this.wasBack = d.back; this.gear = W.gear; }
    this.gear = Math.max(0, this.gear - dt);
    const was = this.lever; this.lever = clamp(this.lever + (this.gear > 0.18 || d.hand ? dt : -dt) / 0.2, 0, 1); this.pull = ease(this.pull, d.hand && this.lever > 0.9 ? 1 : 0, dt, 14);
    if (was > 0 && this.lever === 0) this.hands[1].grip = clamp(this.hands[1].grip, REST[1] + this.angle - W.ahead, REST[1] + this.angle + W.ahead);
    this.sway = ease(this.sway, clamp(d.aside * 0.011, -0.11, 0.11), dt, 5); this.bow = ease(this.bow, clamp(-d.ahead * 0.007, -0.05, 0.08), dt, 5); this.behind = ease(this.behind, d.back && Math.abs(d.ahead) < 9 ? 1 : 0, dt, 4);
    this.calm = Math.abs(goal - this.angle) < 0.05 ? this.calm + dt : 0;
    this.holds(dt, goal);
  }

  private holds(dt: number, goal: number) {
    const W = WHEEL, H = this.hands;
    for (const h of H) if (h.k < 1 && (h.k += dt / W.swap) >= 1) { h.k = 1; h.grip = h.to + this.angle; }
    // Who lets go must know that the other one holds.
    if (H.some((h) => h.k < 1) || this.lever > 0) return;
    const off = H.map((h, i) => Math.abs(h.grip - this.angle - REST[i])), i = off[0] >= off[1] ? 0 : 1, h = H[i];
    if (off[i] > W.far || (this.calm > W.calm && off[i] > W.off && Math.abs(this.angle) < 0.25)) {
      h.from = h.grip - this.angle; h.to = REST[i] + clamp(goal - this.angle, -W.ahead, W.ahead); h.k = 0; this.calm = 0;
    }
  }

  /** Sit down afresh. */
  rest() { this.angle = this.rate = this.lever = this.pull = this.gas = this.brake = this.sway = this.bow = this.behind = this.reach = this.gear = 0; this.wasBack = false; this.hands.forEach((h, i) => { h.grip = REST[i]; h.k = 1; }); }
}

/** The rim of a steering wheel, in the car's frame: middle, the way to the driver's left, up along the wheel, and to the driver; the
 * outside of the rim every so many degrees from nine o'clock on, as distance from the middle and height over it. */
export interface Rim { middle: THREE.Vector3; left: THREE.Vector3; up: THREE.Vector3; out: THREE.Vector3; far: number[]; high: number[] }
const PARTS = 36, TAU = Math.PI * 2;

/** Measures the wheel's own shape. Points are in the car's frame; without points that make a ring it is taken to be round. */
export function measureRim(points: ArrayLike<number>, middle: readonly number[], axis: readonly number[], round = 0.185): Rim {
  const out = new THREE.Vector3(...(axis as [number, number, number])).normalize(), left = new THREE.Vector3(1, 0, 0).addScaledVector(out, -out.x).normalize(), up = left.clone().cross(out), at = new THREE.Vector3(), mid = new THREE.Vector3(...(middle as [number, number, number]));
  const far = new Array<number>(PARTS).fill(0), high = new Array<number>(PARTS).fill(0), n = new Array<number>(PARTS).fill(0), P: [number, number, number][] = [];
  for (let i = 0; i < points.length; i += 3) { at.set(points[i], points[i + 1], points[i + 2]).sub(mid); const x = at.dot(left), y = at.dot(up), r = Math.hypot(x, y), k = Math.round((((Math.atan2(y, x) + TAU) % TAU) / TAU) * PARTS) % PARTS; P.push([k, r, at.dot(out)]); far[k] = Math.max(far[k], r); }
  for (const [k, r, h] of P) if (r > far[k] - 0.035) { high[k] += h; n[k]++; }
  const good = far.filter((r) => r > 0.1 && r < 0.45).length;
  if (good < PARTS / 2) return { middle: mid, left, up, out, far: far.fill(round), high: high.fill(0) };
  for (let k = 0; k < PARTS; k++) high[k] = n[k] ? high[k] / n[k] : 0;
  // Where no point lies the neighbours tell.
  for (let k = 0; k < PARTS; k++) if (far[k] < 0.1) { let a = 1; while (far[(k + PARTS - a) % PARTS] < 0.1) a++; let b = 1; while (far[(k + b) % PARTS] < 0.1) b++; const p = (k + PARTS - a) % PARTS, q = (k + b) % PARTS; far[k] = (far[p] * b + far[q] * a) / (a + b); high[k] = (high[p] * b + high[q] * a) / (a + b); }
  return { middle: mid, left, up, out, far, high };
}

/** Distance and height of the rim at a place on it that goes round with the wheel. */
export function rimAt(r: Rim, place: number): [number, number] {
  const f = ((((place / TAU) % 1) + 1) % 1) * PARTS, i = Math.floor(f) % PARTS, j = (i + 1) % PARTS, k = f - Math.floor(f);
  return [r.far[i] * (1 - k) + r.far[j] * k, r.high[i] * (1 - k) + r.high[j] * k];
}
