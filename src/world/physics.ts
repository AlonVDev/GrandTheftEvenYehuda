// Rapier world: solid triangles of the loaded tiles, lamp posts and trunks as cylinders.
import type * as Rapier from '@dimforge/rapier3d';
import type { BuiltTile } from './build/tile.ts';

export type RapierModule = typeof Rapier;
export const STEP = 1 / 60;

export class Physics {
  readonly world: Rapier.World;
  private readonly tiles = new Map<string, Rapier.Collider[]>();

  constructor(readonly R: RapierModule) {
    this.world = new R.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = STEP;
  }

  static async create(): Promise<Physics> { return new Physics(await import('@dimforge/rapier3d')); }

  /** The work of taking in a tile, in parts small enough for one frame each. */
  addTile(t: BuiltTile): (() => void)[] {
    const list: Rapier.Collider[] = [];
    this.tiles.set(t.key, list);
    return [...t.solid.map((s) => () => { list.push(this.mesh(s.pos, s.idx)); }), () => this.posts(t, list)];
  }

  private posts(t: BuiltTile, list: Rapier.Collider[]) {
    for (let i = 0; i < t.posts.length; i += 5) {
      const [x, y, z, r, h] = t.posts.subarray(i, i + 5);
      list.push(this.world.createCollider(this.R.ColliderDesc.cylinder(h / 2, r).setTranslation(x, y + h / 2, z)));
    }
  }

  /** A lamp or a sign that was knocked over is no longer in the way. */
  fell(x: number, z: number) {
    for (const list of this.tiles.values()) for (let i = list.length - 1; i >= 0; i--) {
      const c = list[i], p = c.translation();
      if (Math.abs(p.x - x) < 0.05 && Math.abs(p.z - z) < 0.05 && c.shape.type === this.R.ShapeType.Cylinder) { list.splice(i, 1); this.world.removeCollider(c, false); return; }
    }
  }

  dropTile(key: string) { for (const c of this.tiles.get(key) ?? []) this.world.removeCollider(c, false); this.tiles.delete(key); }

  mesh(pos: Float32Array, idx: Uint32Array): Rapier.Collider {
    return this.world.createCollider(this.R.ColliderDesc.trimesh(pos, idx).setFriction(0.9));
  }

  /** Distance straight down to the town itself: people and cars don't count. */
  below(from: { x: number; y: number; z: number }, max: number): number | null {
    return this.world.castRay(new this.R.Ray(from, { x: 0, y: -1, z: 0 }), max, true, this.R.QueryFilterFlags.ONLY_FIXED)?.timeOfImpact ?? null;
  }

  /** First solid thing along a ray, in metres, or null. */
  ray(from: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, max: number, skip?: Rapier.RigidBody): number | null {
    return this.world.castRay(new this.R.Ray(from, dir), max, true, undefined, undefined, undefined, skip)?.timeOfImpact ?? null;
  }
}
