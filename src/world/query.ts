// What the game may ask about the world. Player, cars and camera go through here and never look at meshes or map files.
import type { Physics } from './physics.ts';
import type { PlayArea } from './playarea.ts';
import { SoftGround } from './soft.ts';

/** What can be smashed, for the game. */
export { MODELS, THING } from './build/things.ts';

export type { Plan } from './plan.ts';
/** Houses one can walk into, and their rooms. */
export type { Home } from './home/plan.ts';
export { MALL, floorOf, inPlan } from './mall/site.ts';
export { mallHome } from './mall/mall.ts';
export type { BuiltHome } from './home/home.ts';
export { type XY, pointInRing } from './geom.ts';

/** Metres to both sides. */
const BESIDE = [[0.09, 0.09], [-0.09, -0.09], [0.09, -0.09], [-0.09, 0.09]] as const;

export class World {
  private readonly physics: Physics;
  private readonly area: PlayArea;
  /** How well the roads hold a tyre now, as a share of dry asphalt. */
  road = 1;
  /** Lawn, sand and earth of the loaded tiles. */
  readonly soft: SoftGround;
  constructor(physics: Physics, area: PlayArea, size = 128) { this.physics = physics; this.area = area; this.soft = new SoftGround(size); }

  /** Height of the highest solid thing below y, Three.js frame. */
  ground(x: number, y: number, z: number, down = 40): number | null {
    let d = this.physics.below({ x, y, z }, down);
    // Between a road and its pavement there can be a gap as wide as a finger or a hand: then the ground beside it counts.
    for (let i = 0; d === null && i < 4; i++) d = this.physics.below({ x: x + BESIDE[i][0], y, z: z + BESIDE[i][1] }, down);
    return d === null ? null : y - d;
  }

  /** Keep a step (metres, data frame) inside the play area. */
  allowed(x: number, y: number, dx: number, dy: number): [number, number] { return this.area.stop(x, y, dx, dy); }

  /** The place itself, or the nearest one inside the border. */
  inside(x: number, y: number): [number, number] { return this.area.snapInside(x, y) as [number, number]; }

  /** Distance to the border of the play area, metres. */
  toEdge(x: number, y: number): number { return -this.area.signed(x, y).d; }
}
