// What a car can knock over: lamps, signs, bins, benches. Never houses or their walls: those copy real ones and stay as they are.
import * as THREE from 'three';
import type { PropField } from '../render/propfield.ts';
import type { Physics } from '../world/physics.ts';
import type { Car } from './car.ts';
import type { Debris } from './debris.ts';

/** Half its width and its height in metres, kilograms, metres per second at which it gives way, share of the speed it costs the car. */
type Loose = [number, number, number, number, number];
const LAMP: Loose = [0.14, 6, 110, 5, 0.18], SIGN: Loose = [0.06, 2.3, 14, 1.5, 0.04], BIN: Loose = [0.3, 0.95, 18, 1, 0.04], BENCH: Loose = [0.65, 0.8, 55, 2.5, 0.12];
export const LOOSE_THINGS: Record<string, Loose> = {
  lamp_green: LAMP, lamp_modern: LAMP, lamp_median: LAMP, traffic_light: [0.1, 3.4, 60, 4, 0.12], sign_yield: SIGN, sign_stop: SIGN, sign_round: SIGN, crossing_pole: SIGN,
  bin_walk: BIN, park_bin: BIN, bin_240: BIN, trash_bag: [0.3, 0.5, 6, 0.8, 0.01], bench_wood: BENCH, bench_green: BENCH, hydrant: [0.15, 0.7, 40, 4, 0.12], hoop_rail: [0.4, 0.9, 20, 3, 0.07],
};

export class Street {
  private readonly at = new THREE.Vector3();
  private readonly inv = new THREE.Quaternion();
  constructor(private readonly field: PropField, private readonly physics: Physics, private readonly debris: Debris) {}

  /** Before a step of the world: whatever this car is about to hit hard enough gives way. */
  check(c: Car, dt: number) {
    const v = c.velocity, fast = Math.hypot(v.x, v.z);
    if (fast < 0.8) return;
    const bb = c.shape.bb, reach = fast * dt * 2 + 0.12;
    this.inv.copy(c.turn).invert();
    this.field.near(LOOSE_THINGS, c.position.x, c.position.z, bb[5] + 1.5, (name, list, i) => {
      const [half, high, mass, from, cost] = LOOSE_THINGS[name];
      this.at.set(list[i], list[i + 1], list[i + 2]).sub(c.position).applyQuaternion(this.inv);
      const { x, y, z } = this.at;
      if (x < bb[0] - half - reach || x > bb[3] + half + reach || z < bb[2] - half - reach || z > bb[5] + half + reach || Math.abs(y) > 1.2 || fast < from) return;
      // Only what lies ahead of the way it moves.
      if ((list[i] - c.position.x) * v.x + (list[i + 2] - c.position.z) * v.z < 0) return;
      const look = this.field.take(name, list, i);
      if (!look) return;
      this.physics.fell(look.position.x, look.position.z);
      const push = new THREE.Vector3(v.x * 0.75, 0.6 + fast * 0.09, v.z * 0.75), spin = new THREE.Vector3(v.z, 0, -v.x).multiplyScalar(high > 2 ? 0.16 : 0.5);
      this.debris.add(look, new THREE.Vector3(half * 2, high, half * 1.4), new THREE.Vector3(0, high / 2, 0), mass, push, spin);
      c.struck(this.at.set(list[i], c.position.y + Math.min(0.6, high / 2), list[i + 2]).copy(look.position).setY(c.position.y + Math.min(0.6, high / 2)), cost, half * 2);
    });
  }
}
