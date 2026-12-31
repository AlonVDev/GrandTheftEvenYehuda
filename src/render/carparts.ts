// The parts of a car that move, and which triangles of its file belong to each.
import type * as THREE from 'three';
import type { CarPart, CarShape } from './carmodel.ts';

export const PARTS: (CarPart | 'steer')[] = ['boot2', 'fuel', 'box', 'RR', 'RL', 'boot', 'hood', 'FR', 'FL', 'steer'], WHOLE = PARTS.length, STEER = PARTS.indexOf('steer');
export interface Extras extends CarShape { parts?: Record<string, [string, number, number][]>; hinge?: Record<string, number[]>; steerAxis?: [number, number, number]; /** A wheel in the file is only its rim, this large; the tyre is this wide. */ rimR?: number; tireW?: number; ownWheel?: boolean }

/** Which part every triangle of a shape belongs to: 0 for the body, else its place in PARTS plus one. */
export function partsOf(name: string, g: THREE.BufferGeometry, file: Extras): Uint8Array {
  const out = new Uint8Array(g.index!.count / 3);
  if (name.startsWith('steer_')) return out.fill(STEER + 1);
  // A mirror goes with its door and so does the window in it.
  for (const [part, start, count] of file.parts?.[name] ?? []) { const k = PARTS.indexOf(part.replace(/^[mg]/, '') as CarPart); if (k >= 0 && k < STEER && file.hinge?.[PARTS[k]]) out.fill(k + 1, start / 3, (start + count) / 3); }
  return out;
}
