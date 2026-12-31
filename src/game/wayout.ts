// Where somebody stands who gets out of a car.
import type * as Rapier from '@dimforge/rapier3d';
import * as THREE from 'three';
import type { Physics } from '../world/physics.ts';
import type { World } from '../world/query.ts';

const V = new THREE.Vector3();
/** The first free side of the car: left, right, behind, in front; its roof when it is shut in. `bb`: the car's box. */
export function wayOut(physics: Physics, world: World, body: Rapier.RigidBody, bb: readonly number[], at: THREE.Vector3, turn: THREE.Quaternion): { x: number; y: number; z: number } {
  const wide = bb[3] + 0.7, long = bb[5] + 0.9;
  for (const [sx, sz] of [[wide, 0.2], [-wide, 0.2], [0, -long], [0, long]]) {
    V.set(sx, 0.7, sz).applyQuaternion(turn);
    const from = { x: at.x, y: at.y + 0.9, z: at.z }, d = Math.hypot(V.x, V.z);
    if (physics.ray(from, { x: V.x / d, y: 0, z: V.z / d }, d + 0.4, body) !== null) continue;
    const x = from.x + V.x, z = from.z + V.z, y = world.ground(x, from.y + 1, z, 5);
    if (y !== null) return { x, y: y + 0.05, z };
  }
  return { x: at.x, y: at.y + 1.7, z: at.z };
}
