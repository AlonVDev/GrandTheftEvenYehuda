// Lumps of masonry on the ground beside a hole in a wall or a house; a few fly.
import * as THREE from 'three';
import { type Broken, type Piece, shape } from '../render/broken.ts';
import { lump } from '../render/crumple.ts';
import type { World } from '../world/query.ts';
import type { Debris } from './debris.ts';

/** Where masonry fell: the middle of the hole at the foot of the wall, the direction the lumps go (dx, dz), half the width of the hole, the height of the wall and the colour of the lumps. */
export interface Fall { x: number; y: number; z: number; dx: number; dz: number; half: number; high: number; tone: number[] }

export function rubble(tile: { key: string; group: THREE.Group }, f: Fall, material: THREE.Material, world: World, broken: Broken, debris: Debris, phone: boolean): Piece[] {
  const R = Math.random, all: Piece[] = [], spot = () => [(R() - 0.5) * 2.1 * f.half, 0.25 + R() ** 1.6 * (0.8 + f.high)];
  for (let i = 0, n = Math.round(f.high * (phone ? 9 : 24)) + 4; i < n; i++) {
    const size = 0.07 + R() ** 2 * 0.24, [s, far] = spot(), px = f.x - f.dz * s + f.dx * far, pz = f.z + f.dx * s + f.dz * far, py = world.ground(px, f.y + 1, pz, 3);
    if (py === null) continue;
    const shade = 0.8 + R() * 0.4, p = lump(size, R() * 1000, [...f.tone.map((c) => c * shade), 0.6]);
    for (let k = 0; k < p.pos.length; k += 3) { p.pos[k] += px; p.pos[k + 1] += py + size * 0.3; p.pos[k + 2] += pz; }
    all.push({ soup: p, material, shadow: true });
  }
  broken.add(tile.key, tile.group, all);
  for (let i = 0; i < (phone ? 3 : 6); i++) {
    const size = 0.14 + R() * 0.16, [s] = spot(), mesh = new THREE.Mesh(shape([lump(size, R() * 1000, [...f.tone, 0.6])]), material), v = 2 + R() * 4;
    mesh.castShadow = mesh.receiveShadow = true; mesh.position.set(f.x - f.dz * s + f.dx * 0.3, f.y + 0.25 + R() * f.high * 0.7, f.z + f.dx * s + f.dz * 0.3); mesh.userData.own = true;
    debris.add(mesh, new THREE.Vector3(size, size * 0.8, size), new THREE.Vector3(), 9, new THREE.Vector3(f.dx * v + (R() - 0.5) * 2, 1 + R() * 2, f.dz * v + (R() - 0.5) * 2), new THREE.Vector3(R() * 8, R() * 4, R() * 8));
  }
  return all;
}
