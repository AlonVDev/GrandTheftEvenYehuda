// The big map in 3D: where it looks from, and the names and blips over the picture of the town.
import type { MapPage } from './bigmap.ts';
import type { Player } from './minimap.ts';
import { type PlanDrawing, CAR, arrow, dot, markColor } from './plandraw.ts';
import { Names } from './names.ts';
import { Sheet } from './sheet.ts';
import type { Eye, TownModel } from './townmodel.ts';

const START = { distance: 520, pitch: 0.95 }, NEAR = 30, TILT = [0.42, 1.55] as const;
const PAN = 0.9, ZOOM = 1.8, TURN = 1.6; // keys and sticks per second: share of the picture, zoom steps, radians
const HALF = Math.tan(Math.PI / 8); // half the angle of view
/** Metres of distance up to which names are written. */
const NAMES = { places: 2600, main: 2200, all: 850 };
/** The drawn map of the whole town, pixels per metre; the sharp one round the middle, pixels wide. */
const TOWN_PX = 0.6, SHEET_PX = 1600, SQUARES = [500, 1000, 2000];

export class ModelMap implements MapPage {
  private readonly eye: Eye = { x: 0, y: 0, yaw: 0, ...START };
  private readonly sheets = SQUARES.map((m) => new Sheet(m, SHEET_PX / m));
  private far = 6000;
  private h = 1;
  private laid = false;

  constructor(private readonly model: TownModel) {}
  get x() { return this.eye.x; } set x(v) { this.eye.x = v; }
  get y() { return this.eye.y; } set y(v) { this.eye.y = v; }

  resize(w: number, h: number, plan: PlanDrawing) { const b = plan.border; this.h = h; this.far = Math.max((b.y1 - b.y0) / 2 / HALF, (b.x1 - b.x0) / 2 / HALF / (w / h)) * 1.14; }
  steer(dt: number, x: number, y: number, turn: number, zoom: number) {
    const k = PAN * this.h * dt; this.move(-x * k, y * k); this.eye.yaw -= turn * TURN * dt;
    if (zoom) this.eye.distance = this.limit(this.eye.distance / ZOOM ** (zoom * dt));
  }
  whole(plan: PlanDrawing) { const b = plan.border; Object.assign(this.eye, { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, yaw: 0, pitch: 1.3, distance: this.far }); }
  find(p: Player) { Object.assign(this.eye, { x: p.x, y: p.y, pitch: START.pitch, distance: Math.min(this.eye.distance, START.distance) }); }
  north() { this.eye.yaw = 0; }

  /** The land follows the finger. */
  private move(dx: number, dy: number) {
    const e = this.eye, m = (2 * e.distance * HALF) / this.h, side = dx * m, ahead = (dy * m) / Math.max(0.35, Math.sin(e.pitch));
    e.x -= Math.cos(e.yaw) * side + Math.sin(e.yaw) * ahead; e.y += Math.sin(e.yaw) * side - Math.cos(e.yaw) * ahead;
  }
  private tilt(by: number) { this.eye.pitch = Math.max(TILT[0], Math.min(TILT[1], this.eye.pitch + by)); }
  private limit(d: number) { return Math.max(NEAR, Math.min(this.far, d)); }

  drag(dx: number, dy: number, turning: boolean) { if (turning) { this.eye.yaw -= dx * 0.006; this.tilt(dy * 0.005); } else this.move(dx, dy); }
  pinch(by: number, twist: number, dx: number, dy: number, px: number, py: number) { this.zoom(by, px, py); this.eye.yaw += twist; this.move(dx, 0); this.tilt(dy * 0.008); }

  zoom(by: number, px: number, py: number) {
    const e = this.eye, d = this.limit(e.distance / by), under = this.pick(px, py);
    if (under) { const k = 1 - d / e.distance; e.x += (under[0] - e.x) * k; e.y += (under[1] - e.y) * k; }
    e.distance = d;
  }

  pick(px: number, py: number) { return this.model.big.pick(px, py); }
  place(x: number, y: number) { return this.model.big.project(x, y); }

  draw(g: CanvasRenderingContext2D, ratio: number, plan: PlanDrawing, p: Player) {
    const e = this.eye, b = plan.border, d = e.distance, w = innerWidth, h = innerHeight;
    e.x = Math.max(b.x0, Math.min(b.x1, e.x)); e.y = Math.max(b.y0, Math.min(b.y1, e.y));
    if (!this.laid) { this.laid = true; this.town(plan); }
    const sheet = this.sheets.find((s) => s.metres > d * 1.5);
    if (sheet) { sheet.cover(plan, e.x, e.y, sheet.metres * 0.3); this.model.setSheet(sheet.canvas, sheet.x, sheet.y, sheet.metres); }
    const loading = this.model.drawBig(e), at = this.model.big;
    g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, w, h);
    const names = new Names(g, w, h);
    if (d < NAMES.places) for (const m of plan.plan.marks) {
      const q = at.project(m.x, m.y, 9);
      if (!q) continue;
      dot(g, q[0], q[1], d < 900 ? 6 : 4, markColor(m.kind)); names.keep(q[0], q[1], 7, 5);
    }
    if (d < NAMES.places) for (const m of plan.plan.marks) { const q = at.project(m.x, m.y, 9); if (q) names.write(m.name, q[0], q[1] - 17, 13, true); }
    for (const main of [true, false]) if (d < (main ? NAMES.main : NAMES.all)) for (const l of plan.names) if (l.main === main) { const q = at.project(l.x, l.y, 1); if (q) names.write(l.text, q[0], q[1], main ? 13 : 12, main); }
    if (!p.driving) { const q = at.project(p.car[0], p.car[1], 1); if (q) dot(g, q[0], q[1], 6, CAR); }
    const q = at.project(p.x, p.y, 1);
    if (q) {
      const x = q[0], y = q[1];
      g.fillStyle = '#1a73e82e'; g.beginPath(); g.ellipse(x, y, 26, 26 * Math.sin(e.pitch), 0, 0, 7); g.fill();
      arrow(g, x, y, Math.PI - p.heading + e.yaw, 1.2, '#fff', '#1a73e8', Math.max(0.6, Math.sin(e.pitch)));
    }
    return loading;
  }

  private town(plan: PlanDrawing) {
    const b = plan.border, c = document.createElement('canvas'), m = 220, box = { x0: b.x0 - m, y0: b.y0 - m, x1: b.x1 + m, y1: b.y1 + m }, k = TOWN_PX;
    c.width = Math.round((box.x1 - box.x0) * k); c.height = Math.round((box.y1 - box.y0) * k);
    const g = c.getContext('2d', { alpha: false })!;
    g.setTransform(k, 0, 0, k, -box.x0 * k, -box.y0 * k); plan.draw(g, box, k);
    this.model.setTown(c, box.x0, box.y0, box.x1, box.y1);
  }
}
