// The numbers that decide how moving feels. One object per system.
export const WALK = {
  height: 1.76, eye: 1.64, radius: 0.32, walk: 2.1, run: 5.8, jump: 3.1, gravity: 9.81,
  slope: 50, step: 0.45, snap: 0.4,
  /** How fast speed and heading follow the stick, per second. */
  grip: 9, turn: 11,
};

/** Debug mode. Flying in m/s; feet stay between the land and `ceiling` metres over it. */
export const FLY = { slow: 14, fast: 60, grip: 6, ceiling: 400 };

/** Metres: free room a person or car needs where it arrives, how far such a spot is looked for, how much the street may differ from the coarse land, and a height above everything. */
export const TRAVEL = { person: 0.7, car: 2.7, reach: 90, level: 2.2, sky: 600 };

/** What every car shares. The numbers of one kind of car are in carspecs.ts. */
export const CAR = {
  /** Springs: share of full bounce damped going in and coming out, metres to the stops, how much harder the stop is, stiffness of the anti-roll bars. */
  spring: { dampIn: 0.35, dampOut: 0.5, up: 0.085, down: 0.12, stop: 9, bar: 0.35 },
  /** Best slip angles of front and rear tyres (the rear grips first, so the nose runs wide before the tail does), and what a sliding tyre keeps. */
  slipFront: 0.115, slipRear: 0.095, slide: 0.72,
  /** Steering: lock, how fast the wheel turns when parked and at speed, and how much it turns into a slide by itself. */
  lock: 0.6, turnRate: 3.2, turnRateFast: 1, catch: 0.9,
  /** Once the handbrake is let go, a sliding car's spin fades by this share per second, so that a slide can be caught. */
  calm: 2.6,
  /** Share of the brakes in front, m/s² of braking and of rolling out, share of the engine in reverse, m/s backwards. */
  brakeFront: 0.64, brake: 9.6, coast: 0.7, reverse: 0.7, topReverse: 9,
  drag: 0.42, enter: 3.2,
};

export const VIEW = {
  foot: { fov: 50, distance: 3.9, height: 1.5, side: 0.32, pitch: 0.16 },
  car: { fov: 55, distance: 6.4, height: 1.35, side: 0, pitch: 0.2 },
  near: 0.12, far: 4000, min: 1.6, max: 14, pull: 14, ease: 4,
};
