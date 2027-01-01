// Rapier world: solid triangles of the loaded tiles, lamp posts and trunks as cylinders.
import type * as Rapier from '@dimforge/rapier3d';
import type { BuiltTile } from './build/tile.ts';
import { type Box, carve } from './cut.ts';

export type RapierModule = typeof Rapier;
export const STEP = 1 / 60;

export class Physics {
  readonly world: Rapier.World;
  private readonly tiles = new Map<string, Rapier.Collider[]>();
  private readonly fixed: Rapier.Collider[] = [];

  constructor(readonly R: RapierModule) {
    this.world = new R.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = STEP;
    // After every step the library looks through all bodies and shapes for pieces torn off soft bodies. The game has none, and it took a tenth of the frame.
    this.world.mapNewSoftBodies = () => {};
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

  /** Take one straight stretch of wall out of a tile, and put solid blocks where it still stands. `spans`: from and to along the wall, metres; `was` are the blocks of an earlier hit. */
  open(key: string, w: { ax: number; ya: number; az: number; bx: number; yb: number; bz: number; high: number }, half: number, spans: [number, number][], was: Rapier.Collider[] | null): Rapier.Collider[] {
    const list = this.tiles.get(key), out: Rapier.Collider[] = [], { R, world } = this, l = Math.hypot(w.bx - w.ax, w.bz - w.az) || 1, dx = (w.bx - w.ax) / l, dz = (w.bz - w.az) / l;
    if (!list) return out;
    if (was) for (const c of was) { const i = list.indexOf(c); if (i >= 0) { list.splice(i, 1); world.removeCollider(c, false); } }
    else for (let i = 0; i < list.length; i++) {
      const c = list[i]; if (c.shape.type !== R.ShapeType.TriMesh) continue;
      const pos = c.vertices(), idx = c.indices(); if (!idx) continue;
      const mine = (v: number) => { const x = pos[v * 3] - w.ax, z = pos[v * 3 + 2] - w.az, s = x * dx + z * dz; return s > -0.02 && s < l + 0.02 && Math.abs(x * dz - z * dx) < half + 0.02; };
      const keep: number[] = []; for (let t = 0; t < idx.length; t += 3) if (!(mine(idx[t]) && mine(idx[t + 1]) && mine(idx[t + 2]))) keep.push(idx[t], idx[t + 1], idx[t + 2]);
      if (keep.length === idx.length) continue;
      world.removeCollider(c, false); list[i] = this.mesh(pos, new Uint32Array(keep));
    }
    for (const [a, b] of spans) {
      if (b - a < 0.15) continue;
      const m = (a + b) / 2, g = w.ya + ((w.yb - w.ya) * m) / l, turn = Math.atan2(-dz, dx) / 2;
      out.push(world.createCollider(R.ColliderDesc.cuboid((b - a) / 2, w.high / 2 + 0.15, half).setTranslation(w.ax + dx * m, g + w.high / 2 - 0.15, w.az + dz * m).setRotation({ x: 0, y: Math.sin(turn), z: 0, w: Math.cos(turn) }).setFriction(0.9)));
    }
    list.push(...out); return out;
  }

  /** Take what is smashed out of a tile: the triangles whose corners all lie `inside`. The ground under it, below `low`, stays. */
  cut(key: string, inside: (x: number, y: number, z: number) => boolean, low = -Infinity) {
    const list = this.tiles.get(key) ?? [], { R, world } = this;
    list.forEach((c, i) => {
      if (c.shape.type !== R.ShapeType.TriMesh) return;
      const pos = c.vertices(), idx = c.indices(), keep: number[] = []; if (!idx) return;
      const mine = (v: number) => inside(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]), y = (v: number) => pos[v * 3 + 1];
      for (let t = 0; t < idx.length; t += 3) if (!(mine(idx[t]) && mine(idx[t + 1]) && mine(idx[t + 2]) && Math.max(y(idx[t]), y(idx[t + 1]), y(idx[t + 2])) > low)) keep.push(idx[t], idx[t + 1], idx[t + 2]);
      if (keep.length === idx.length) return;
      world.removeCollider(c, false); list[i] = this.mesh(pos, new Uint32Array(keep));
    });
  }

  /** What stands in the town for good and belongs to no tile, in blocks of a few metres, so that one of them can be changed quickly. */
  landmark(pos: Float32Array, idx: Uint32Array, size = 9) {
    const cells = new Map<string, number[]>();
    for (let t = 0; t < idx.length; t += 3) { let x = 0, z = 0; for (let i = 0; i < 3; i++) { x += pos[idx[t + i] * 3] / 3; z += pos[idx[t + i] * 3 + 2] / 3; } const k = `${Math.floor(x / size)} ${Math.floor(z / size)}`; let l = cells.get(k); if (!l) cells.set(k, (l = [])); l.push(idx[t], idx[t + 1], idx[t + 2]); }
    for (const l of cells.values()) { const to = new Map<number, number>(), p: number[] = [], own = l.map((v) => { let n = to.get(v); if (n === undefined) { n = to.size; to.set(v, n); p.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); } return n; }); this.fixed.push(this.mesh(new Float32Array(p), new Uint32Array(own))); }
  }

  /** Makes room in the solid town: cuts the boxes out of everything solid in this tile, or in the landmark. Returns what puts it back. */
  carve(key: string | null, boxes: readonly Box[]): () => void {
    const done: { old: Rapier.Collider; now: Rapier.Collider }[] = [];
    for (const c of key === null ? this.fixed : this.tiles.get(key) ?? []) {
      if (c.shape.type !== this.R.ShapeType.TriMesh || !c.isEnabled()) continue;
      const idx = c.indices(), cut = idx && carve(c.vertices(), idx, boxes); if (!cut) continue;
      const now = this.mesh(cut.pos, cut.idx); c.setEnabled(false); done.push({ old: c, now });
    }
    return () => { for (const { old, now } of done) { this.world.removeCollider(now, false); if (old.isValid()) old.setEnabled(true); } };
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
