// The numbers that decide how moving feels. One object per system.
export const WALK = {
  height: 1.76, eye: 1.64, radius: 0.32, walk: 1.6, /** Full sprint of an ordinary young man and woman, and what is left of it when out of breath; a guess from sprint tests of people who don't race. */ sprint: 7.4, sprintHer: 6.4, tired: 5.2, jump: 3.1, gravity: 9.81,
  slope: 50, step: 0.45, snap: 0.4,
  /** How fast speed and heading follow the stick, per second. */
  grip: 7, turn: 9,
  /** Seconds in which most of the full speed is there, seconds of head start so that the first step is quick, seconds one can sprint and needs to get one's breath back. */
  push: 1.1, start: 0.45, breath: 14, rest: 9,
  /** Ducked: how tall one is, how fast one sneaks, and metres the eyes come down and forward. */
  low: 1.28, sneak: 1.15, dip: 0.5, peer: 0.2,
};
/** Fights: seconds the fists stay up; metres from which others see it, and at which whoever hits back gives up; share of people who hit back; metres a second of somebody who runs away, man and woman. */
export const BRAWL = { /** Seconds the fists stay up after a blow: against somebody, and against a wall or the air. */ guard: 2.5, idle: 0.2, /** Metres between two who fight, middle to middle. */ apart: 0.85, seen: 13, leave: 15, brave: 0.35, flee: [6.2, 5.4] };


/** Debug mode. Flying in m/s; feet stay between the land and `ceiling` metres over it. */
export const FLY = { slow: 14, fast: 60, grip: 6, ceiling: 400 };

/** Metres: free room a person or car needs where it arrives, how far such a spot is looked for, how much the street may differ from the coarse land, and a height above everything. */
export const TRAVEL = { person: 0.7, car: 2.7, reach: 90, level: 2.2, sky: 600 };

/** What every car shares, from White City. The numbers of one kind of car are in carspecs.ts. */
export const CAR = {
  /** Springs: share of full bounce damped going in and coming out, metres a wheel can hang down, how much harder the stop is, metres of road over which a bump is evened out. */
  spring: { dampIn: 0.35, dampOut: 0.5, down: 0.12, stop: 9, soft: 0.8 },
  /** Metres of the centre of mass above the road, how much of its push the nose feels when braking, share of a knock's spin that fades per second. */
  /** Radians a car may lean before it is held; the hardest bend takes less. */ lean: 0.11,
  low: 0.5, dive: 0.8, calm: 3.2,
  /** Metres from the side of a car from which one can get in. */
  /** Metres per second below which somebody can walk up and open the door. */ stopped: 3, enter: 1.8, /** Above this speed it brakes first when the driver wants to get out. */ leave: 2.6,
};

/** Cars of the town, metres from the player: drawn, solid, a real car, may be drawn in full, back to a light one, with shade under it;
 * the share of places at the kerb that are taken, and the most cars with such shade. */
export const GARAGE = {
  /** Detailed models kept in memory, by kind; a third of it on phones. */ kinds: 30, seen: 190, solid: 45, real: 18, detail: 24, back: 32, /** Models are fetched from here on, unless one drives faster than `calm`; how many files at once. */ early: 40, calm: 6, lines: 2, full: 0.85, /** The middle one of three light models, up to here. */ middle: 60, shade: 70, shades: 120 };

/** Traffic: metres per second on an open street and in a sharp bend; metres from the player at which cars appear, and vanish. */
export const TRAFFIC = { speed: 10.5, bend: 3.4, near: 45, far: 130 };
/** People in the streets: metres from the player at which they appear and vanish; how close a fast car must come before they jump aside. */
export const CROWD = { near: 22, far: 62, scare: 9 };

export const VIEW = {
  /** From the driver's seat: how far the head turns and nods, radians. */
  seat: { near: 0.08, fov: 62, yaw: 2.1, down: -0.75, up: 0.4, /** Metres per second lost at once that make one shut the eyes. */ knock: 3.5 },
  /** Metres from the ground to the eyes of somebody who walks. */
  eyes: 1.64,
  /** Metres from the bone of the head up and forward to the eyes. */
  bone: [0.1, 0.1],
  /** Metres that the eyes are in front of the middle of the body, standing, and how much more at a run, when it leans forward. */
  ahead: [0.15, 0.16],
  foot: { fov: 50, distance: 3.9, height: 1.5, side: 0.32, pitch: 0.16 },
  /** White City's chase camera; length and height of the car are added to distance and height. */
  car: { fov: 52, distance: 4.1, height: 1.2, side: 0, pitch: 0.13 },
  near: 0.12, far: 4000, min: 1.6, max: 14, pull: 14, ease: 4,
};
