// How tyres hold the road and how far the wheels may turn. Pure numbers: metres, seconds, newtons, radians.

/** Shape of the grip curve: it peaks at 1 and falls slowly beyond, so a slide begins softly and can be caught. */
const C = 1.4, B = Math.tan(Math.PI / 2 / C);

/** Share of the full grip at a slip of x times the best slip angle. */
export function gripCurve(x: number): number { return Math.sign(x) * Math.sin(C * Math.atan(B * Math.abs(x))); }

export interface Contact {
  /** Weight on the wheel. */
  load: number;
  /** Speed of the contact point along the wheel and to its left. */
  along: number; aside: number;
  /** Wanted force of engine (forward) and brake (always against the motion). */
  drive: number; brake: number;
  locked: boolean;
}
export interface Rubber { grip: number; bestSlip: number; slide: number }

/** Force of one tyre on the car, [along, left]. share: the part of the car's mass this wheel can stop in one step of dt seconds. */
export function tyreForce(c: Contact, r: Rubber, share: number, dt: number, out: [number, number]): [number, number] {
  const most = r.grip * c.load, stop = share / dt;
  if (c.locked) {
    const v = Math.hypot(c.along, c.aside), f = Math.min(most * r.slide, v * stop);
    out[0] = v > 1e-6 ? (-c.along / v) * f : 0; out[1] = v > 1e-6 ? (-c.aside / v) * f : 0;
    return out;
  }
  const brake = Math.min(c.brake, Math.abs(c.along) * stop) * -Math.sign(c.along);
  // A little less than everything goes along the wheel, so a braking or spinning wheel can still be steered.
  const along = Math.max(-0.92 * most, Math.min(0.92 * most, c.drive + brake));
  const left = Math.sqrt(Math.max(0, most * most - along * along)), slip = Math.atan2(c.aside, Math.max(1.5, Math.abs(c.along)));
  const want = left * gripCurve(slip / r.bestSlip), hold = Math.abs(c.aside) * stop;
  out[0] = along; out[1] = -Math.max(-hold, Math.min(hold, want));
  return out;
}

/** The furthest the front wheels turn at this speed: the bend the tyres can just hold, never more than the steering lock. */
export function steerLimit(speed: number, wheelBase: number, lock: number, grip: number, bestSlip: number): number {
  return Math.min(lock, Math.atan((wheelBase * grip * 9.81) / Math.max(1, speed * speed)) + bestSlip);
}
