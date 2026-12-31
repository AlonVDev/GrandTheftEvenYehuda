// What breaks on a car, and when: which blow costs a mirror, a pane, a lamp, a tyre, a bumper or a wheel. It only decides and remembers;
// carmodel.ts takes the parts off. Whatever is lost, the car still drives (Amit).
import type { Bit } from '../render/carbits.ts';

export const BREAK = {
  /** Speed lost in a blow, m/s, from which each thing breaks. */
  mirror: 4, lamp: 5, crack: 6, side: 8, screen: 15, flat: 8.5, bent: 11, hang: 7.5, bumper: 11, wheel: 17,
  /** Metres that a bumper hangs on for before it falls. */
  drag: 45,
  /** Health under which it burns, seconds that it burns. */
  fire: 0.1, burns: 25,
};
export type Tyre = 'whole' | 'flat' | 'bent' | 'off';
export interface Frame { bb: readonly number[]; wheels: Record<'fl' | 'fr' | 'rl' | 'rr', readonly number[]>; tireR: number; eye: readonly number[] }
/** One thing that happens now. */
export type Break = { bit: Bit; how: 'off' | 'craze' | 'burst' | 'hang' } | { wheel: number; how: Exclude<Tyre, 'whole'> } | { lamp: number };
const KEYS = ['fl', 'fr', 'rl', 'rr'] as const, WORSE: Tyre[] = ['whole', 'flat', 'bent', 'off'];

export class Wreck {
  readonly panes = new Map<Bit, 'craze' | 'burst'>();
  readonly off = new Set<Bit>();
  readonly hanging = new Map<Bit, number>();
  readonly wheels: [Tyre, Tyre, Tyre, Tyre] = ['whole', 'whole', 'whole', 'whole'];
  /** Front left, front right, rear left, rear right. */
  readonly lamps: [boolean, boolean, boolean, boolean] = [false, false, false, false];
  /** Seconds it has burned, or null. */
  burning: number | null = null;
  private readonly s: Frame;
  constructor(s: Frame) { this.s = s; }

  /** A blow at a place of the car, `width` metres wide, that cost `lost` m/s. */
  hit(at: { x: number; y: number; z: number }, lost: number, width: number): Break[] {
    const B = BREAK, { bb, wheels: W, tireR, eye } = this.s, out: Break[] = [], front = at.z > bb[5] * 0.55, rear = at.z < bb[2] * 0.55, side = !front && !rear, left = at.x > 0, l = left ? 'L' : 'R', half = width / 2 + 0.25;
    const pane = (bit: Bit, burst: boolean) => { const was = this.panes.get(bit); if (was === 'burst' || (was && !burst)) return; this.panes.set(bit, burst ? 'burst' : 'craze'); out.push({ bit, how: burst ? 'burst' : 'craze' }); };
    const lose = (bit: Bit) => { if (this.off.has(bit)) return; this.off.add(bit); this.hanging.delete(bit); out.push({ bit, how: 'off' }); };
    if (side) {
      if (lost > B.mirror && at.z > eye[2] - 0.1) lose(`mir${left ? 'FL' : 'FR'}`);
      const bits: Bit[] = at.z > eye[2] - 0.6 ? [`gF${l}` as Bit, left ? 'left' : 'right'] : [`gR${l}` as Bit, left ? 'left' : 'right'];
      if (lost > B.crack) for (const b of bits) pane(b, lost > B.side);
      if (lost > B.side + 4) pane(`g${at.z > eye[2] - 0.6 ? 'R' : 'F'}${l}` as Bit, true);
    } else {
      const bumper: Bit = front ? 'bumperF' : 'bumperR', k = front ? 0 : 2;
      if (lost > B.lamp) for (const i of [0, 1]) if (!this.lamps[k + i] && Math.abs(at.x - (i ? bb[0] : bb[3]) * 0.72) < half) { this.lamps[k + i] = true; out.push({ lamp: k + i }); }
      if (lost > B.bumper) lose(bumper); else if (lost > B.hang && !this.off.has(bumper)) { if (this.hanging.has(bumper)) lose(bumper); else { this.hanging.set(bumper, 0); out.push({ bit: bumper, how: 'hang' }); } }
      if (lost > B.crack + 3) pane(front ? 'front' : 'rear', lost > (front ? B.screen : B.side + 3));
      if (lost > B.bumper + 2) { pane('gFL', lost > 16); pane('gFR', lost > 16); }
    }
    // The wheel beside the blow: the tyre goes first, then the axle, and in the end the wheel. One in front and one behind stay on.
    KEYS.forEach((key, i) => {
      const w = W[key], dz = Math.abs(at.z - w[2]), dx = Math.abs(at.x - w[0]), near = side ? left === w[0] > 0 && dz < tireR * 1.2 : front === i < 2 && dx < half * 0.8 && Math.abs(at.x) > 0.3;
      if (!near) return;
      const pair = this.wheels[i ^ 1], how: Tyre = lost > B.wheel && pair !== 'off' ? 'off' : lost > B.bent ? 'bent' : lost > B.flat ? 'flat' : 'whole';
      if (WORSE.indexOf(how) > WORSE.indexOf(this.wheels[i])) { this.wheels[i] = how; out.push({ wheel: i, how: how as Exclude<Tyre, 'whole'> }); }
    });
    return out;
  }

  /** The car is finished, though it goes on: every pane bursts. */
  boom(): Break[] {
    if (this.burning !== null) return [];
    this.burning = 0; const out: Break[] = [];
    for (const bit of ['front', 'rear', 'gFL', 'gFR', 'gRL', 'gRR', 'left', 'right'] as const) if (this.panes.get(bit) !== 'burst') { this.panes.set(bit, 'burst'); out.push({ bit, how: 'burst' }); }
    return out;
  }

  /** A hanging bumper falls after a while of driving. Returns those that fall now. */
  dragged(metres: number): Bit[] {
    const out: Bit[] = [];
    for (const [b, d] of this.hanging) { const n = d + metres; if (n < BREAK.drag) { this.hanging.set(b, n); continue; } this.hanging.delete(b); this.off.add(b); out.push(b); }
    return out;
  }

  get fire() { return this.burning !== null && this.burning < BREAK.burns; }
  /** Share of the tyre's radius that carries the car at this wheel. */
  static radius(t: Tyre) { return t === 'off' ? 0.52 : t === 'whole' ? 1 : t === 'flat' ? 0.86 : 0.9; }
}
