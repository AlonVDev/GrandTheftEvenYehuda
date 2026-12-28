// White City's driving, number for number (its stepCar, v191): how gas, brake, steering and handbrake change the speed of a car.
// Pure numbers: metres, seconds, radians. Forward is +, left is +.
import type { CarSpec } from './carspecs.ts';

export interface Motion {
  /** Speed forward and to the left, how fast the car turns, how far the front wheels are turned. */
  ahead: number; aside: number; yaw: number; steer: number;
}

const toZero = (v: number, by: number) => v - Math.sign(v) * Math.min(Math.abs(v), by);

/** One step. gas and turn are -1..1 (turn: right is +); `driven` is false for a car nobody sits in. */
export function drive(m: Motion, spec: CarSpec, wheelBase: number, gas: number, turn: number, hand: boolean, driven: boolean, ground: boolean, dt: number) {
  const most = 0.62 / (1 + Math.abs(m.ahead) / 13) + 0.035;
  m.steer += (-turn * most - m.steer) * Math.min(1, dt * 9);
  if (!ground) { m.yaw *= Math.exp(-0.8 * dt); return; }
  let v = m.ahead;
  if (gas !== 0 && Math.sign(gas) !== Math.sign(v) && Math.abs(v) > 1.2) v = toZero(v, 24 * Math.abs(gas) * dt);
  else if (gas > 0) v += spec.acc * gas * Math.max(0, 1 - (Math.max(0, v) / spec.top) ** 1.6) * dt;
  else if (gas < 0) v += gas * spec.acc * 0.7 * Math.max(0, 1 - Math.max(0, -v) / 12) * dt;
  else v = toZero(v, 2.6 * dt);
  if (hand) v = toZero(v, (driven ? 9 : 12) * dt);
  // Beyond 6 m/s sideways the tyres have let go and hold only half as well; the handbrake lets them go at once.
  m.aside *= Math.exp(-(hand && driven ? 1.7 : spec.grip * (Math.abs(m.aside) > 6 ? 0.55 : 1)) * dt);
  const want = (v / wheelBase) * Math.tan(m.steer) * (hand && Math.abs(v) > 5 ? 1.35 : 1);
  m.yaw += (want - m.yaw) * Math.min(1, dt * (hand ? 5 : 9));
  m.ahead = v;
}

/** White City's springs for this kind of car: bounces per second, metres to the stop, stiffness of the anti-roll bars. */
export function springs(spec: CarSpec, tyreR: number): { rate: number; travel: number; bar: number } {
  if (spec.mass > 2400) return { rate: 1.15, travel: 0.1, bar: 0.35 };
  if (spec.top > 50) return { rate: 1.95, travel: 0.06, bar: 0.6 };
  if (tyreR > 0.385) return { rate: 1.3, travel: 0.12, bar: 0.175 };
  return { rate: 1.5, travel: 0.085, bar: 0.35 };
}
