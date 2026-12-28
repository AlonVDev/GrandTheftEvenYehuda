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

/** What every car shares, from White City. The numbers of one kind of car are in carspecs.ts. */
export const CAR = {
  /** Springs: share of full bounce damped going in and coming out, metres a wheel can hang down, how much harder the stop is. */
  spring: { dampIn: 0.26, dampOut: 0.42, down: 0.12, stop: 9 },
  /** Metres of the centre of mass above the road, how much of its push the nose feels when braking, m/s² down in the air, share of a knock's spin that fades per second. */
  low: 0.5, dive: 0.8, fall: 19, calm: 3.2,
  /** Metres from the side of a car from which one can get in. */
  enter: 1.8,
};

/** Cars of the town, metres from the player: drawn, solid, a real car, back to a light one; and the share of places at the kerb that are taken. */
export const GARAGE = { seen: 190, solid: 45, real: 16, back: 30, full: 0.85 };

export const VIEW = {
  foot: { fov: 50, distance: 3.9, height: 1.5, side: 0.32, pitch: 0.16 },
  /** White City's chase camera; length and height of the car are added to distance and height. */
  car: { fov: 52, distance: 4.1, height: 1.2, side: 0, pitch: 0.13 },
  near: 0.12, far: 4000, min: 1.6, max: 14, pull: 14, ease: 4,
};
