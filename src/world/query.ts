// What the game may ask about the world. Player, cars and camera go through here and never look at meshes or map files.
import type { Physics } from './physics.ts';
import type { PlayArea } from './playarea.ts';
import type { WorldIndex } from './schema.gen.ts';

const MARGIN = 6;

export class World {
  constructor(private readonly physics: Physics, private readonly area: PlayArea, private readonly built: Pick<WorldIndex, 'x0' | 'y0' | 'x1' | 'y1'>) {}

  /** Height of the highest solid thing below y, Three.js frame. */
  ground(x: number, y: number, z: number, down = 40): number | null {
    const d = this.physics.below({ x, y, z }, down);
    return d === null ? null : y - d;
  }

  /** Keep a step (metres, data frame) inside the play area and inside the part of the town that exists now. */
  allowed(x: number, y: number, dx: number, dy: number, dt: number): [number, number] {
    [dx, dy] = this.area.soft(x, y, dx, dy, dt);
    const b = this.built, clamp = (v: number, lo: number, hi: number) => Math.min(hi - MARGIN, Math.max(lo + MARGIN, v));
    return [clamp(x + dx, b.x0, b.x1) - x, clamp(y + dy, b.y0, b.y1) - y];
  }

  /** How close to the edge of the built part, metres (negative once past the margin). */
  toEdge(x: number, y: number): number {
    const b = this.built;
    return Math.min(x - b.x0, b.x1 - x, y - b.y0, b.y1 - y) - MARGIN;
  }
}
