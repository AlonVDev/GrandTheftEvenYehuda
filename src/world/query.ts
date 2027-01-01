// What the game may ask about the world. Player, cars and camera go through here and never look at meshes or map files.
import type { Physics } from './physics.ts';
import type { PlayArea } from './playarea.ts';

/** What can be smashed, for the game. */
export { MODELS, THING } from './build/things.ts';

export type { Plan } from './plan.ts';
/** Houses one can walk into, and their rooms. */
export type { Home } from './home/plan.ts';
export type { BuiltHome } from './home/home.ts';
export { type XY, pointInRing } from './geom.ts';

export class World {
  private readonly physics: Physics;
  private readonly area: PlayArea;
  /** How well the roads hold a tyre now, as a share of dry asphalt. */
  road = 1;
  constructor(physics: Physics, area: PlayArea) { this.physics = physics; this.area = area; }

  /** Height of the highest solid thing below y, Three.js frame. */
  ground(x: number, y: number, z: number, down = 40): number | null {
    const d = this.physics.below({ x, y, z }, down);
    return d === null ? null : y - d;
  }

  /** Keep a step (metres, data frame) inside the play area. */
  allowed(x: number, y: number, dx: number, dy: number): [number, number] { return this.area.stop(x, y, dx, dy); }

  /** The place itself, or the nearest one inside the border. */
  inside(x: number, y: number): [number, number] { return this.area.snapInside(x, y) as [number, number]; }

  /** Distance to the border of the play area, metres. */
  toEdge(x: number, y: number): number { return -this.area.signed(x, y).d; }
}
