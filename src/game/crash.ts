// Where a blow lands on a car and how wide it is, from the points where the car touches what it ran into.
import type * as Rapier from '@dimforge/rapier3d';
import * as THREE from 'three';
import type { Physics } from '../world/physics.ts';

/** A point of touch in the car's own frame, and how hard it pushes. */
export interface Touch { x: number; y: number; z: number; push: number }
/** A hit in the car's own frame: where, which way the metal goes, how deep and how wide in metres, and a number that makes its folds its own. */
export interface Hit { at: THREE.Vector3; dir: THREE.Vector3; depth: number; width: number; seed: number }
/** What the others hear of a crash. `dir`: which way the metal went, in the world; null when the thing in the way broke. */
export interface Crash<C> { car: C; at: THREE.Vector3; /** Metres per second lost. */ lost: number; other: Rapier.RigidBody | null; dir: THREE.Vector3 | null }
export interface Blow { at: THREE.Vector3; width: number }

/** What one point of touch bends beside itself, metres; and the gap from which two points are two blows. */
const POINT = 0.34, APART = 0.75;
/** Metres of air within which it still counts as touching. */
const NEAR = 0.04;

/** The blows of one crash. A flat wall touches along the whole nose and gives one wide blow; a pole or a corner gives a narrow one just where it stands; two poles give two. */
export function blows(touches: Touch[], dir: { x: number; z: number }, flat: boolean): Blow[] {
  // Along the metal, at right angles to the way it is pushed.
  const along = (t: Touch) => t.x * dir.z - t.z * dir.x, list = touches.filter((t) => t.push > 0).sort((a, b) => along(a) - along(b)), out: Blow[] = [];
  let group: Touch[] = [];
  const close = () => {
    if (!group.length) return;
    // The solver may put the whole weight on one point of a face; the others touch as well.
    const at = new THREE.Vector3(), least = Math.max(...group.map((t) => t.push)) * 0.35; let sum = 0;
    for (const t of group) { const k = t.push + least; at.x += t.x * k; at.y += t.y * k; at.z += t.z * k; sum += k; }
    out.push({ at: at.divideScalar(sum), width: along(group[group.length - 1]) - along(group[0]) + POINT }); group = [];
  };
  for (const t of list) { if (!flat && group.length && along(t) - along(group[group.length - 1]) > APART) close(); group.push(t); }
  close();
  return out;
}

/** Every point where a car touches something that is not the road, and what it touches. `flat`: one face lies against the car. */
export function touches(physics: Physics, body: Rapier.RigidBody): { list: Touch[]; other: Rapier.RigidBody | null; flat: boolean } {
  const { world } = physics, list: Touch[] = []; let other: Rapier.RigidBody | null = null, flat = false;
  for (let i = 0; i < body.numColliders(); i++) {
    const mine = body.collider(i), off = mine.translationWrtParent() ?? { x: 0, y: 0, z: 0 };
    world.contactPairsWith(mine, (o) => world.contactPair(mine, o, (m, flipped) => {
      if (Math.abs(m.normal().y) > 0.7) return;
      let n = 0;
      for (let k = 0; k < m.numContacts(); k++) {
        const p = flipped ? m.localContactPoint2(k) : m.localContactPoint1(k), push = m.contactImpulse(k) + (m.contactDist(k) < NEAR ? 1e-3 : 0);
        if (!p || push <= 0) continue;
        n++; list.push({ x: p.x + off.x, y: p.y + off.y, z: p.z + off.z, push }); other = o.parent();
      }
      if (n > 1) flat = true;
    }));
  }
  return { list, other, flat };
}
