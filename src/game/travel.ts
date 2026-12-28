// Getting from one place to another at once, and landing after a flight: waits for the town there, then finds a free spot.
import type { Heights } from '../world/heights.ts';
import type { Physics } from '../world/physics.ts';
import type { World } from '../world/query.ts';
import type { Car } from './car.ts';
import type { Person } from './person.ts';
import { TRAVEL } from './config.ts';

/** The part of the town that is there: ask for it round a place (data frame), and whether all of it has come. */
export interface Loading { around(x: number, y: number): void; readonly complete: boolean }

/** Places round a point, nearest first: how a free spot is looked for. */
export function* around(x: number, z: number, step: number, reach: number): Generator<[number, number]> {
  for (let i = 0; ; i++) {
    const r = step * Math.sqrt(i), a = i * 2.39996;
    if (r > reach) return;
    yield [x + Math.cos(a) * r, z + Math.sin(a) * r];
  }
}

export class Travel {
  private to: { x: number; z: number; /** Landing from this height: what lies straight below will do. */ from?: number } | null = null;

  private readonly physics: Physics;
  private readonly world: World;
  private readonly town: Loading;
  private readonly land: Heights;
  private readonly me: Person;
  private readonly now: () => Car;

  constructor(physics: Physics, world: World, town: Loading, land: Heights, me: Person, now: () => Car) { this.physics = physics; this.world = world; this.town = town; this.land = land; this.me = me; this.now = now; }

  private get car() { return this.now(); }

  /** The game waits while the town at the new place is loading. */
  get busy() { return this.to !== null; }
  get at() { return this.to; }

  /** Three.js frame. A place beyond the border becomes the nearest one inside it. */
  go(x: number, z: number, from?: number) { const [ix, iy] = this.world.inside(x, -z); this.to = { x: ix, z: -iy, from }; this.town.around(ix, iy); }

  /** True in the moment of arriving. */
  step(): boolean {
    const t = this.to;
    if (!t || !this.town.complete) return false;
    this.physics.world.step(); // new walls can be asked about only after a step
    this.to = null;
    const drive = this.car.driven, wide = drive ? TRAVEL.car : TRAVEL.person, below = t.from === undefined ? null : this.top(t.x, t.z);
    let spot: [number, number, number] = [t.x, below ?? this.land.at(t.x, t.z) + 1, t.z];
    if (below === null || below > t.from! + 0.5) for (const [x, z] of around(t.x, t.z, 1.2, TRAVEL.reach)) { const y = this.free(x, z, wide); if (y !== null) { spot = [x, y, z]; break; } }
    if (drive) this.car.place(...spot); else this.me.place(spot[0], spot[1] + 0.05, spot[2]);
    return true;
  }

  private top(x: number, z: number) { return this.world.ground(x, TRAVEL.sky, z, TRAVEL.sky + 50); }

  /** Height of the ground when it is open to the sky and nothing stands within `wide` metres. */
  private free(x: number, z: number, wide: number): number | null {
    if (this.world.toEdge(x, -z) < wide) return null;
    const y = this.top(x, z);
    if (y === null || Math.abs(y - this.land.at(x, z)) > TRAVEL.level) return null;
    for (let i = 0; i < 8; i++) for (const up of [0.6, 1.4]) {
      const a = (i * Math.PI) / 4;
      if (this.physics.ray({ x, y: y + up, z }, { x: Math.cos(a), y: 0, z: Math.sin(a) }, wide, this.car.driven ? this.car.rigid : this.me.rigid) !== null) return null;
    }
    return y;
  }
}
