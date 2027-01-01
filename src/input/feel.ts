// How fingers feel: numbers and small curves without the page, so that they can be tested.
export const TOUCH = {
  /** Pixels from the middle of the stick to its edge; how many of them the thumb may leave before the stick follows; from where on one runs. */
  radius: 56, follow: 1.5, run: 1.18,
  /** Share of the stick in which nothing happens yet, and how gently steering begins. */
  dead: 0.06, steer: 1.2,
  /** Above this share of the screen a finger always looks around. */
  top: 0.25,
  /** How fast wheel and pedals follow, whole ways a second. */
  wheel: 11.5, gas: 8,
  /** How fast the view follows the finger, 1/s. */
  glide: 28,
  /** Milliseconds of buzz under a button. */
  buzz: 8,
} as const;

/** -1..1 from the stick: nothing in the middle, gentle at first, everything at the edge. */
export function eased(v: number, power: number): number {
  const l = Math.min(1, Math.abs(v));
  return l <= TOUCH.dead ? 0 : Math.sign(v) * ((l - TOUCH.dead) / (1 - TOUCH.dead)) ** power;
}
/** One step from `now` towards `want`. */
export const ramp = (now: number, want: number, dt: number, rate: number) => now + Math.max(-rate * dt, Math.min(rate * dt, want - now));
/** Where to walk: the way the stick is pushed, never longer than 1. */
export function tilt(raw: readonly number[], out: [number, number]) {
  const l = Math.hypot(raw[0], raw[1]), k = l > TOUCH.dead ? Math.min(1, (l - TOUCH.dead) / (0.9 - TOUCH.dead)) / l : 0;
  out[0] = raw[0] * k; out[1] = raw[1] * k;
}
