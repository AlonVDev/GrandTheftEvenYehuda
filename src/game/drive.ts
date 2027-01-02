// How gas, brake, steering and handbrake change the speed of a car. Tyres hold only so much, as real ones do: what braking takes is gone for the bend,
// and a wet road holds less. Engines push with their power, air and tyres slow down.
// Pure numbers: metres, seconds, radians. Forward is +, left is +.
import type { CarSpec } from './carspecs.ts';

export interface Motion {
  /** Speed forward and to the left, how fast the car turns, how far the front wheels are turned. */
  ahead: number; aside: number; yaw: number; steer: number;
}

const G = 9.81;
/** Share of the engine's power that reaches the road, over all gears; the hardest pull of two driven wheels, in shares of the grip; watts of one horsepower. */
const REACHES = 0.8, PULL = 0.58, HP = 736;
/** m/s² that rolling and the engine take when nobody presses the gas; m/s of the reverse gear. */
const ROLL = 0.14, COAST = 0.9, REVERSE = 9;
/** Roads: how well they hold, as a share of dry asphalt. */
export const ROAD = { dry: 1, wet: 0.68 };
/** How fast the hands turn the wheel and let it back, and the car follows it, shares a second; at speed the hands are calmer. `grab`: how well tyres stop a slide, in shares of the grip: more than 1, as stability control brakes single wheels. */
const HANDS = { turn: 32, fast: 26, back: 36, follow: 30, slide: 4, grab: 1.4 };

/** The player's car turns this fast at full lock at any speed, on any road and while braking: radians a second. `follow`: how fast its path comes round to where its nose points, shares a second. */
export const SURE = { rate: 1.1, follow: 25 };

const toZero = (v: number, by: number) => v - Math.sign(v) * Math.min(Math.abs(v), by);
/** Metres per second at which the air takes all the engine gives. */
export const topSpeed = (s: CarSpec) => Math.cbrt((s.hp * HP * REACHES) / s.air);

/** One step. gas and turn are -1..1 (turn: right is +); `driven` is false for a car nobody sits in; `road` is how well the ground holds (ROAD);
 * `drag`: m/s² that soft ground takes; `sure` is true for the player's car, which the grip never keeps from turning (SURE). */
export function drive(m: Motion, spec: CarSpec, wheelBase: number, gas: number, turn: number, hand: boolean, driven: boolean, ground: boolean, dt: number, road = ROAD.dry, sure = false, drag = 0) {
  // At speed the same push on the key turns the wheel less: about as far as the tyres can follow, or for the player as far as the same turn needs.
  const hold = spec.grip * G * road, fast = Math.abs(m.ahead), most = Math.min(0.6, sure ? Math.atan((SURE.rate * wheelBase) / Math.max(1, fast)) : Math.atan((hold * 1.12 * wheelBase) / Math.max(1, fast * fast)) + 0.012);
  m.steer += (-turn * most - m.steer) * Math.min(1, dt * (Math.abs(turn) < 0.05 ? HANDS.back : HANDS.turn + (HANDS.fast - HANDS.turn) * (sure ? 0 : Math.min(1, fast / 28))));
  if (!ground) { m.yaw *= Math.exp(-0.8 * dt); return; }
  let v = m.ahead, pull = 0;
  if (gas !== 0 && Math.sign(gas) !== Math.sign(v) && fast > 0.9) pull = -Math.sign(v) * hold * 0.94 * Math.abs(gas);
  else if (gas > 0) pull = gas * Math.min(hold * PULL, (spec.hp * HP * REACHES) / (spec.mass * Math.max(3, fast)));
  else if (gas < 0) pull = gas * Math.min(2.6, hold * PULL) * Math.max(0, 1 - Math.max(0, -v) / REVERSE);
  else v = toZero(v, COAST * Math.min(1, fast / 4 + 0.25) * dt);
  // Braking ends at a stand. A car that stands still is never quite still, and must be free to go either way.
  const before = v; v += pull * dt; if (Math.abs(before) > 0.02 && v * before < 0) v = 0;
  v = toZero(v, (ROLL + drag + (spec.air * fast * fast) / spec.mass) * dt);
  if (hand) v = toZero(v, hold * (driven ? 0.55 : 0.9) * dt);
  // What is left of the grip for going round the bend. Brakes that don't lock leave the front wheels something.
  const spare = hold * Math.max(0.55, Math.sqrt(Math.max(0, 1 - (pull / hold) ** 2))), slide = hand && driven;
  const side = (v / wheelBase) * Math.tan(m.steer) * (slide && fast > 5 ? 1.9 : 1), can = Math.max(sure ? SURE.rate : 0, (spare * (slide ? 2.3 : 0.96)) / Math.max(1, Math.abs(v))), want = Math.max(-can, Math.min(can, side));
  // Sideways the tyres hold until they can't; the handbrake lets the rear ones go at once.
  m.aside = toZero(m.aside * Math.exp(-(slide ? 0.5 : 0) * dt), Math.min(Math.abs(m.aside) * (1 - Math.exp(-(sure ? SURE.follow : 15) * dt)), (slide ? 0.3 * hold : HANDS.grab * hold + (sure ? Math.abs(m.yaw * v) : 0)) * dt));
  m.yaw += (want - m.yaw) * Math.min(1, dt * (hand ? HANDS.slide : HANDS.follow));
  m.ahead = v;
}

/** The springs of this kind of car: bounces per second, metres to the stop, stiffness of the anti-roll bars. */
export function springs(spec: CarSpec, tyreR: number): { rate: number; travel: number; bar: number } {
  if (spec.mass > 2800) return { rate: 1.15, travel: 0.1, bar: 0.35 };
  if (spec.grip > 1.03) return { rate: 1.95, travel: 0.06, bar: 0.6 };
  if (tyreR > 0.385) return { rate: 1.3, travel: 0.12, bar: 0.175 };
  return { rate: 1.5, travel: 0.085, bar: 0.35 };
}
