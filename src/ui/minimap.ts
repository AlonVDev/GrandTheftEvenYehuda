// The small map in the corner. It turns with the camera, the player stays at the same place in it.
import { type PlanDrawing, CAR, arrow, dot, markColor } from './plandraw.ts';

/** What the maps show of the game. Drawing frame: x east, y south; headings as in the game. */
export interface Player { x: number; y: number; heading: number; yaw: number; driving: boolean; car: [number, number] }

const FOOT = 1.9 / 2, DRIVE = 1.25 / 2; // CSS pixels per metre, as in White City
const LOW = 0.6; // the player stands this far down the picture
/** The town is drawn once onto a larger sheet, and again when the player nears the sheet's end. */
const SHEET = { metres: 460, px: 2 };
const EDGE = 8;

export class MiniMap {
  private readonly g: CanvasRenderingContext2D;
  private readonly sheet = document.createElement('canvas');
  private at: [number, number] = [NaN, NaN];
  private shown = '';
  private scale = FOOT;
  private w = 0; private h = 0; private ratio = 1;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly plan: PlanDrawing) {
    this.g = canvas.getContext('2d', { alpha: false })!;
    this.sheet.width = this.sheet.height = SHEET.metres * SHEET.px;
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  private resize() {
    this.ratio = Math.min(2, devicePixelRatio); this.w = this.canvas.clientWidth; this.h = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.w * this.ratio); this.canvas.height = Math.round(this.h * this.ratio);
    this.shown = '';
  }

  private redrawSheet(x: number, y: number) {
    const g = this.sheet.getContext('2d', { alpha: false })!, r = SHEET.metres / 2;
    this.at = [x, y];
    g.setTransform(SHEET.px, 0, 0, SHEET.px, (r - x) * SHEET.px, (r - y) * SHEET.px);
    this.plan.draw(g, { x0: x - r, y0: y - r, x1: x + r, y1: y + r }, SHEET.px);
  }

  /** Called every frame; draws only when something moved. */
  update(p: Player) {
    if (!this.w) return;
    const want = p.driving ? DRIVE : FOOT;
    this.scale += (want - this.scale) * 0.12;
    if (Math.abs(this.scale - want) < 0.002) this.scale = want;
    const state = `${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.heading.toFixed(2)} ${p.yaw.toFixed(2)} ${this.scale.toFixed(3)} ${p.car[0].toFixed(0)} ${p.car[1].toFixed(0)}`;
    if (state === this.shown) return;
    this.shown = state;
    const far = Math.hypot(this.w / 2, this.h * LOW) / this.scale;
    if (!(Math.hypot(p.x - this.at[0], p.y - this.at[1]) + far < SHEET.metres / 2)) this.redrawSheet(p.x, p.y);
    const g = this.g, s = this.scale, r = this.ratio, cx = this.w / 2, cy = this.h * LOW, c = Math.cos(p.yaw), q = Math.sin(p.yaw);
    g.setTransform(r, 0, 0, r, cx * r, cy * r);
    g.rotate(p.yaw); g.scale(s, s);
    g.drawImage(this.sheet, this.at[0] - SHEET.metres / 2 - p.x, this.at[1] - SHEET.metres / 2 - p.y, SHEET.metres, SHEET.metres);
    g.setTransform(r, 0, 0, r, 0, 0);
    const blip = (x: number, y: number, color: string, size: number, keep: boolean) => {
      const dx = (x - p.x) * s, dy = (y - p.y) * s, px = dx * c - dy * q + cx, py = dx * q + dy * c + cy, out = px < EDGE || py < EDGE || px > this.w - EDGE || py > this.h - EDGE;
      if (out && !keep) return;
      dot(g, Math.max(EDGE, Math.min(this.w - EDGE, px)), Math.max(EDGE, Math.min(this.h - EDGE, py)), size, color);
    };
    for (const m of this.plan.plan.marks) blip(m.x, m.y, markColor(m.kind), 2.6, false);
    if (!p.driving) blip(p.car[0], p.car[1], CAR, 3.6, true);
    arrow(g, cx, cy, Math.PI - p.heading + p.yaw, 0.55, '#10262e', '#fff');
  }
}
