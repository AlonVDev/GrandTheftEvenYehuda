// How each kind of car drives. Its sizes come with its model.
export interface CarSpec {
  /** Kilograms, and metres of the centre of mass above the road. */
  mass: number; low: number;
  /** Strongest push off the line in m/s², watts at the wheels, m/s. */
  launch: number; power: number; top: number;
  /** Share of the engine at the front wheels. */
  front: number;
  /** Sideways hold in g, and bounces per second of the springs. */
  grip: number; spring: number;
}

export const SPECS = {
  hatch: { mass: 1250, low: 0.52, launch: 5.6, power: 98000, top: 47, front: 1, grip: 0.98, spring: 1.5 },
} satisfies Record<string, CarSpec>;
export type CarKind = keyof typeof SPECS;
