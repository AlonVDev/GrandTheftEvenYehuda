// A square of the drawn map, drawn once and again only when the middle has moved away.
import type { PlanDrawing } from './plandraw.ts';

export class Sheet {
  readonly canvas = document.createElement('canvas');
  x = NaN; y = NaN;

  /** `px`: pixels per metre. */
  constructor(readonly metres: number, private readonly px: number) { this.canvas.width = this.canvas.height = Math.round(metres * px); }

  /** Makes sure that everything within `far` metres of a place lies on the sheet. True when it was drawn again. */
  cover(plan: PlanDrawing, x: number, y: number, far: number): boolean {
    const r = this.metres / 2;
    if (Math.max(Math.abs(x - this.x), Math.abs(y - this.y)) + far < r) return false;
    const g = this.canvas.getContext('2d', { alpha: false })!, k = this.px;
    this.x = x; this.y = y;
    g.setTransform(k, 0, 0, k, (r - x) * k, (r - y) * k);
    plan.draw(g, { x0: x - r, y0: y - r, x1: x + r, y1: y + r }, k);
    return true;
  }
}
