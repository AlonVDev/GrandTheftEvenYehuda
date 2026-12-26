// The numbers that decide how moving feels. One object per system.
export const WALK = {
  height: 1.76, eye: 1.64, radius: 0.32, walk: 2.1, run: 5.8, jump: 3.1, gravity: 9.81,
  slope: 50, step: 0.45, snap: 0.4,
  /** How fast speed and heading follow the stick, per second. */
  grip: 9, turn: 11,
};

export const CAR = {
  mass: 1250, engine: 5600, reverse: 2400, brake: 34, handBrake: 60, rolling: 1.6, topSpeed: 38, topReverse: 9,
  steer: 0.58, steerFast: 0.09, steerRate: 2.6, drag: 0.42,
  suspension: { rest: 0.2, travel: 0.17, stiffness: 34, compression: 2.6, relaxation: 3.4 },
  grip: 2.3, enter: 3.2,
};

export const VIEW = {
  foot: { fov: 50, distance: 3.9, height: 1.5, side: 0.32, pitch: 0.16 },
  car: { fov: 55, distance: 6.4, height: 1.35, side: 0, pitch: 0.2 },
  near: 0.12, far: 4000, min: 1.6, max: 14, pull: 14, ease: 4,
};
