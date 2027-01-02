// Street lamps made in code, as the town has them: a slim green pole with a long bent arm, and a turquoise one with a ball hanging from a hook.
// Their light is in lamps.ts. Frame of a lamp: y up, the arm reaches along z over the road.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type P = [number, number, number];
/** One colour for a whole part, in the form the other models have. */
export function painted(g: THREE.BufferGeometry, css: string): THREE.BufferGeometry {
  const c = new THREE.Color(css), n = g.getAttribute('position').count, col = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r * 255, c.g * 255, c.b * 255], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3, true)); g.deleteAttribute('uv');
  return g;
}
const tube = (r0: number, r1: number, y0: number, y1: number, sides: number) => new THREE.CylinderGeometry(r1, r0, y1 - y0, sides, 1, true).translate(0, (y0 + y1) / 2, 0);
const bent = (points: P[], r: number, steps: number, sides: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), steps, r, sides);

/** A round steel pole, 7.4 m, whose end bends over the road with a flat oval head. */
function slim(fine: boolean): THREE.BufferGeometry {
  const green = '#1d4438', s = fine ? 12 : 5, head = new THREE.SphereGeometry(1, fine ? 14 : 7, fine ? 8 : 4);
  const parts = [painted(tube(0.075, 0.05, 0, 6.6, s), green), painted(bent([[0, 6.6, 0], [0, 7.1, 0.1], [0, 7.38, 0.5], [0, 7.44, 1.25]], 0.036, fine ? 12 : 4, fine ? 8 : 4), green),
    painted(head.clone().scale(0.13, 0.075, 0.3).translate(0, 7.44, 1.5), '#8f938d'), painted(head.scale(0.1, 0.05, 0.22).translate(0, 7.4, 1.53), '#e6e2d2')];
  if (fine) parts.push(painted(tube(0.1, 0.1, 0, 1.1, 12), green), painted(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 12).translate(0, 0.015, 0), green), painted(new THREE.BoxGeometry(0.09, 0.3, 0.02).translate(0, 0.75, 0.098), '#17382e'));
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
}

/** A turquoise pole, 4.7 m, with a hook like a shepherd's staff; the ball hangs in a small dome. */
function teal(fine: boolean): THREE.BufferGeometry {
  const blue = '#3f8f8b', s = fine ? 12 : 5, z = 0.62;
  const parts = [painted(tube(0.06, 0.045, 0, 4.3, s), blue), painted(bent([[0, 4.3, 0], [0, 4.72, 0.06], [0, 4.94, 0.32], [0, 4.86, 0.56], [0, 4.7, z]], 0.03, fine ? 14 : 5, fine ? 8 : 4), blue),
    painted(new THREE.SphereGeometry(0.27, fine ? 16 : 7, fine ? 6 : 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1).translate(0, 4.53, z), blue), painted(new THREE.SphereGeometry(0.19, fine ? 16 : 7, fine ? 10 : 5).translate(0, 4.44, z), '#efeee4')];
  if (fine) {
    parts.push(painted(tube(0.1, 0.085, 0, 0.95, 12), blue), painted(new THREE.CylinderGeometry(0.16, 0.18, 0.06, 12).translate(0, 0.03, 0), blue));
    for (const y of [0.97, 2.4, 4.28]) parts.push(painted(new THREE.TorusGeometry(y < 1 ? 0.088 : 0.062, 0.018, 6, 14).rotateX(Math.PI / 2).translate(0, y, 0), blue));
    parts.push(painted(bent([[0, 4.0, 0.03], [0, 4.12, 0.3], [0, 4.4, 0.34], [0, 4.5, 0.18], [0, 4.38, 0.1]], 0.014, 16, 6), blue));
  }
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
}

/** Near and far version of each. */
export const LAMPPOSTS: Record<string, [THREE.BufferGeometry, THREE.BufferGeometry]> = { lamp_slim: [slim(true), slim(false)], lamp_teal: [teal(true), teal(false)] };
