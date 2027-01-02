// Trees and palms snap at the foot when a car is fast enough for their size, fall over as heavy bodies and lie there for a while; bushes go down under the car, lose leaves and get up again, lower and ragged.
import type * as Rapier from '@dimforge/rapier3d';
import * as THREE from 'three';
import type { Broken } from '../render/broken.ts';
import { lump } from '../render/crumple.ts';
import type { PropField, Taken } from '../render/propfield.ts';
import type { Town } from '../render/town.ts';
import type { Physics } from '../world/physics.ts';
import type { World } from '../world/query.ts';
import type { Car } from './car.ts';
import { type Debris, LOOSE } from './debris.ts';

/** Metres per second for the thinnest tree and what its size adds, the most any needs; share of the speed it costs; kilograms; radians per second at the start; seconds it lies there; metres above the stump where the solid part of the fallen trunk starts, so the car gets past below it. */
const TREE = { from: 5, more: 5.5, most: 16, cost: 0.16, dear: 0.2, dearest: 0.62, mass: 260, tip: 0.9, lies: 80, trunk: 0.24, clear: 1.15 };
/** A bush: from which speed, share of its width that is wood, height under the car and height it gets back to, seconds that takes. */
const BUSH = { from: 1.2, wood: 0.32, left: 0.28, back: 0.62, takes: 1.6, high: 0.55 };

export class Felling {
  private readonly at = new THREE.Vector3();
  private readonly inv = new THREE.Quaternion();
  private trees: Record<string, unknown> | null = null;
  private bushes: Record<string, unknown> = {};
  private coats: Record<string, unknown> = {};
  /** Where falling trees hang on to the ground. */
  private ground: Rapier.RigidBody | null = null;
  /** Trees that fell and bushes driven flat so far. */
  felled = 0;
  pressed = 0;
  /** Bushes that are on their way down or up: their lists, where they stand in them, and how high they were. */
  private springs: { parts: { a: Float32Array; k: number; y: number; high: number }[]; ground: number; t: number }[] = [];
  constructor(private readonly town: Town, private readonly physics: Physics, private readonly world: World, private readonly debris: Debris, private readonly broken: Broken, private readonly scene: THREE.Scene, private readonly dust: (x: number, y: number, z: number, wide: number) => void, private readonly leaves: (x: number, y: number, z: number, wide: number) => void) {}

  private get field(): PropField { return this.town.field; }
  private known() { return Object.keys(this.coats).length > 0; }
  private names(re: RegExp) { return Object.fromEntries(this.field.names(re).map((n) => [n, 1])); }

  /** Before a step of the world: what this car is about to hit hard enough falls. */
  check(c: Car, dt: number) {
    const v = c.velocity, fast = Math.hypot(v.x, v.z);
    if (fast < BUSH.from) return;
    this.trees ??= this.names(/^(tree_|palm_trunk|ey_cypress)/);
    // Garden plants are loaded a little later than the rest.
    if (!this.known()) { this.coats = this.names(/^coat_/); this.bushes = this.names(/^(bush$|plant_(agave|aloe|cycad|fountain|sabra|strelitzia|yucca))/); }
    const air = fast * dt * 2 + 0.1, reach = c.shape.bb[5] + 1.5; this.inv.copy(c.turn).invert();
    if (fast > TREE.from) this.field.near(this.trees, c.position.x, c.position.z, reach, (name, l, i) => {
      const wide = Math.min(1.3, l[i + 4]), need = Math.min(TREE.most, TREE.from + TREE.more * wide ** 1.4) * (1200 / c.spec.mass) ** 0.4;
      if (fast < need || !this.ahead(c, l, i, TREE.trunk * wide, air, 1.6)) return;
      const it = this.field.take(name, l, i); if (it) this.fell(c, name, it, wide, l[i + 5], v.x / fast, v.z / fast, fast);
    });
    this.field.near(this.bushes, c.position.x, c.position.z, reach, (_, l, i) => {
      const half = l[i + 4] * BUSH.wood;
      if (half < 0.08 || !this.ahead(c, l, i, half, air, 2)) return;
      this.press(c, l, i);
    });
  }

  /** Somebody hit a tree: says whether one stands there, and lets some of its leaves go. */
  shake(at: THREE.Vector3): boolean {
    let hit = false; this.trees ??= this.names(/^(tree_|palm_trunk|ey_cypress)/);
    this.field.near(this.trees, at.x, at.z, 1.2, (name, l, i) => {
      if (hit || Math.hypot(l[i] - at.x, l[i + 2] - at.z) > TREE.trunk * Math.min(1.3, l[i + 4]) + 0.35) return;
      hit = true; if (!name.startsWith('palm')) this.leaves(l[i], l[i + 1] + Math.min(4, l[i + 5] * 0.6), l[i + 2], 1.6);
    });
    return hit;
  }

  /** Does it stand in the way of the car, within its width? */
  private ahead(c: Car, l: Float32Array, i: number, half: number, air: number, high: number): boolean {
    const bb = c.shape.bb, { x, y, z } = this.at.set(l[i], l[i + 1], l[i + 2]).sub(c.position).applyQuaternion(this.inv);
    if (x < bb[0] - half - air || x > bb[3] + half + air || z < bb[2] - half - air || z > bb[5] + half + air || Math.abs(y) > high) return false;
    return (l[i] - c.position.x) * c.velocity.x + (l[i + 2] - c.position.z) * c.velocity.z >= 0;
  }

  private fell(c: Car, name: string, it: Taken, wide: number, tall: number, dx: number, dz: number, fast: number) {
    const all = [it]; this.physics.fell(it.x, it.z);
    if (name === 'palm_trunk') this.field.near({ palm_crown: 1 }, it.x, it.z, 0.05, (n, l, i) => { const t = this.field.take(n, l, i); if (t) all.push(t); });
    const look = new THREE.Group(), m = it.matrix.clone(); m.setPosition(0, 0, 0); let high = 3;
    for (const t of all) for (const p of t.parts) {
      // As one placed object, so that leaves keep their colour and the wind.
      const mesh = new THREE.InstancedMesh(p.geometry, p.material, 1); mesh.setMatrixAt(0, m); mesh.setColorAt(0, new THREE.Color(p.tint[0], p.tint[1], p.tint[2]));
      mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; look.add(mesh);
      p.geometry.computeBoundingBox(); high = Math.max(high, p.geometry.boundingBox!.max.y * tall);
    }
    const { R, world } = this.physics, r = TREE.trunk * wide, mass = TREE.mass * wide * wide + 30, k = TREE.tip + fast * 0.03, up = 0.2, long = high * 0.84 - TREE.clear;
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(it.x, it.y + up, it.z).setAngvel({ x: dz * k, y: (Math.random() - 0.5) * 0.4, z: -dx * k }).setLinearDamping(0.1).setAngularDamping(0.25).setCcdEnabled(true));
    world.createCollider(R.ColliderDesc.cylinder(long / 2, Math.max(0.09, r * 0.8)).setTranslation(0, TREE.clear + long / 2, 0).setMass(mass * 0.7).setFriction(0.9).setRestitution(0.05).setCollisionGroups(LOOSE), body);
    // The crown holds the fallen tree a little off the ground.
    world.createCollider(R.ColliderDesc.ball(Math.min(1.1, high * 0.13)).setTranslation(0, high * 0.74, 0).setMass(mass * 0.3).setFriction(1).setRestitution(0.05).setCollisionGroups(LOOSE), body);
    // Torn wood holds its foot in place: it falls the way it was pushed and does not slide back on the car.
    this.ground ??= world.createRigidBody(R.RigidBodyDesc.fixed());
    world.createImpulseJoint(R.JointData.spherical({ x: it.x, y: it.y + up, z: it.z }, { x: 0, y: 0, z: 0 }), this.ground, body, true);
    this.scene.add(look); this.debris.hold(look, body, new THREE.Vector3(), TREE.lies);
    this.stump(it, r); this.felled++;
    this.dust(it.x, it.y + 0.6, it.z, 0.6);
    c.struck(this.at.set(it.x, c.position.y + 0.55, it.z), Math.min(TREE.dearest, TREE.cost + TREE.dear * wide * wide), 0.34);
  }

  /** Splintered wood in the ground where the tree stood. */
  private stump(it: Taken, r: number) {
    const group = this.town.group(it.tile), s = lump(r * 1.9, it.x * 7 + it.z, [0.23, 0.15, 0.085, 0.6]);
    if (!group) return;
    for (let k = 0; k < s.pos.length; k += 3) { s.pos[k] += it.x; s.pos[k + 1] = it.y + (s.pos[k + 1] > 0 ? 0.13 + s.pos[k + 1] * 0.4 : -0.1); s.pos[k + 2] += it.z; }
    this.broken.add(it.tile, group, [{ soup: s, material: this.town.masonry, shadow: true }]);
  }

  private press(c: Car, l: Float32Array, i: number) {
    // Wider one way than the other: it lies flat already.
    if (l[i + 6] !== l[i + 4]) return;
    const x = l[i], z = l[i + 2], y = this.world.ground(x, l[i + 1] + 1, z, 4), high = l[i + 5];
    if (y === null) return;
    this.physics.fell(x, z); this.pressed++;
    const parts: Felling['springs'][0]['parts'] = [], down = (a: Float32Array, k: number) => { parts.push({ a, k, y: a[k + 1], high: a[k + 5] }); a[k + 4] *= 1.15; };
    down(l, i); this.field.near(this.coats, x, z, 0.004, (_, a, k) => { if (a !== l) down(a, k); }); this.springs.push({ parts, ground: y, t: 0 }); this.leaves(x, y + high * 0.5, z, Math.min(1.2, high));
    if (high > BUSH.high) c.struck(this.at.set(x, c.position.y + 0.5, z), Math.min(0.12, 0.03 * high), 0.8, false);
  }

  /** Once a frame: twigs that were bent spring back, as far as they still can. */
  update(dt: number) {
    if (!this.springs.length || dt <= 0) return;
    this.springs = this.springs.filter((b) => {
      b.t += dt; const up = Math.max(0, b.t - 0.45), share = b.t < 0.12 ? 1 - (1 - BUSH.left) * (b.t / 0.12) : b.t < 0.45 ? BUSH.left : BUSH.back - (BUSH.back - BUSH.left) * Math.exp(-up * 4.5) * Math.cos(up * 11);
      // A tile that was taken down keeps its list, and what was taken out of the street lies far below.
      for (const p of b.parts) if (p.a[p.k + 1] > -999) { p.a[p.k + 1] = b.ground + (p.y - b.ground) * share; p.a[p.k + 5] = p.high * share; }
      return b.t < 0.45 + BUSH.takes;
    });
    this.field.refresh();
  }
}
