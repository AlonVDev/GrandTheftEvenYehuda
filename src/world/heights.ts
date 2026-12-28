// Height of the bare land anywhere in the town, from the coarse ground of the distant copy. Three.js frame: x east, z south.
import type { FarMesh } from './build/far.ts';

export interface LandArea { x0: number; y0: number; x1: number; y1: number }

export class Heights {
  private readonly y: Float32Array;
  private readonly wide: number;
  private readonly high: number;
  private readonly area: LandArea;
  private readonly step: number;

  constructor(land: readonly FarMesh[], area: LandArea, step: number) {
    this.area = area; this.step = step;
    this.wide = Math.round((area.x1 - area.x0) / step) + 1; this.high = Math.round((area.y1 - area.y0) / step) + 1;
    this.y = new Float32Array(this.wide * this.high).fill(-1e9);
    for (const { pos } of land) for (let k = 0; k < pos.length; k += 3) {
      const i = Math.round((pos[k] - area.x0) / step), j = Math.round((-pos[k + 2] - area.y0) / step);
      // The sheets hang down at their sides: the highest point of a place is the land itself.
      if (i >= 0 && j >= 0 && i < this.wide && j < this.high) this.y[j * this.wide + i] = Math.max(this.y[j * this.wide + i], pos[k + 1]);
    }
  }

  at(x: number, z: number): number {
    const u = Math.max(0, Math.min(this.wide - 1.001, (x - this.area.x0) / this.step)), v = Math.max(0, Math.min(this.high - 1.001, (-z - this.area.y0) / this.step));
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * this.wide + i, y = this.y;
    return (y[k] * (1 - a) + y[k + 1] * a) * (1 - b) + (y[k + this.wide] * (1 - a) + y[k + this.wide + 1] * a) * b;
  }

  /** Where a ray meets the land: metres along it, or null when it passes over. */
  hit(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max = 20000): number | null {
    let t = 0;
    for (let i = 0; i < 400 && t < max; i++) {
      const over = oy + dy * t - this.at(ox + dx * t, oz + dz * t);
      if (over < 0.05) return t;
      if (dy >= 0 && over > 100) return null;
      t += Math.max(0.1, over * 0.6);
    }
    return null;
  }
}
