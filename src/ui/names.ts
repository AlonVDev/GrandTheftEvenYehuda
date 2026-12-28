// Writes names on a map, never one over another.
import { HALO, INK } from './plandraw.ts';

export const FONT = '"Heebo", "Arial Hebrew", system-ui, Arial, sans-serif';

export class Names {
  private readonly taken: [number, number, number, number][] = [];

  constructor(private readonly g: CanvasRenderingContext2D, private readonly w: number, private readonly h: number) {
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  }

  /** Keep names away from here: middle, half width and half height. */
  keep(x: number, y: number, a: number, b: number) { this.taken.push([x, y, a, b]); }

  write(text: string, x: number, y: number, size: number, bold: boolean, angle = 0) {
    const g = this.g, half = (text.length * size * 0.55) / 2, a = Math.abs(Math.cos(angle)) * half + size / 2, b = Math.abs(Math.sin(angle)) * half + size / 2;
    if (x < -a || y < -b || x > this.w + a || y > this.h + b || this.taken.some((t) => Math.abs(t[0] - x) < t[2] + a && Math.abs(t[1] - y) < t[3] + b)) return;
    this.keep(x, y, a, b);
    g.strokeStyle = HALO; g.fillStyle = INK; g.lineWidth = 3.5;
    g.font = `${bold ? 700 : 600} ${size}px ${FONT}`;
    g.save(); g.translate(x, y); g.rotate(angle); g.strokeText(text, 0, 0); g.fillText(text, 0, 0); g.restore();
  }
}
