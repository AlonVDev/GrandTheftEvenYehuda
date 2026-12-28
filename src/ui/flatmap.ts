// The big map as a flat drawing, north up.
import type { MapPage } from './bigmap.ts';
import type { Player } from './minimap.ts';
import { type PlanDrawing, CAR, INK, arrow, dot, markColor } from './plandraw.ts';
import { FONT, Names } from './names.ts';
import type { Text } from './text.ts';

const MAX = 6; // pixels per metre
const NAMES = { main: 0.4, all: 0.85, places: 0.3 }; // pixels per metre from which names are written
const CLOSE_UP = 1.4;
const PAN = 700, ZOOM = 1.8; // keys and sticks: pixels and zoom steps per second
/** Lengths the scale bar may show, metres. */
const ROUND = [2000, 1000, 500, 200, 100, 50, 20, 10];

export class FlatMap implements MapPage {
  x = 0; y = 0;
  private scale = 1; private fit = 0.2;
  private w = 1; private h = 1;

  constructor(private readonly text: Text) {}

  resize(w: number, h: number, plan: PlanDrawing) { const b = plan.border; this.w = w; this.h = h; this.fit = 0.94 * Math.min(w / (b.x1 - b.x0), h / (b.y1 - b.y0)); }
  steer(dt: number, x: number, y: number, _turn: number, zoom: number) {
    this.x += (x * PAN * dt) / this.scale; this.y -= (y * PAN * dt) / this.scale;
    if (zoom) this.zoom(ZOOM ** (zoom * dt), this.w / 2, this.h / 2);
  }
  whole(plan: PlanDrawing) { const b = plan.border; this.scale = this.fit; this.x = (b.x0 + b.x1) / 2; this.y = (b.y0 + b.y1) / 2; }
  find(p: Player) { this.x = p.x; this.y = p.y; this.scale = Math.max(this.scale, CLOSE_UP); }
  drag(dx: number, dy: number) { this.x -= dx / this.scale; this.y -= dy / this.scale; }
  pinch(by: number, _twist: number, dx: number, dy: number, px: number, py: number) { this.drag(dx, dy); this.zoom(by, px, py); }

  zoom(by: number, px: number, py: number) {
    const dx = px - this.w / 2, dy = py - this.h / 2, was = this.scale;
    this.scale = Math.max(this.fit * 0.9, Math.min(MAX, this.scale * by));
    this.x += dx / was - dx / this.scale; this.y += dy / was - dy / this.scale;
  }

  pick(px: number, py: number): [number, number] { return [this.x + (px - this.w / 2) / this.scale, this.y + (py - this.h / 2) / this.scale]; }
  place(x: number, y: number): [number, number] { return [(x - this.x) * this.scale + this.w / 2, (y - this.y) * this.scale + this.h / 2]; }

  draw(g: CanvasRenderingContext2D, ratio: number, plan: PlanDrawing, p: Player) {
    const { w, h, scale: s } = this, b = plan.border;
    this.x = Math.max(b.x0, Math.min(b.x1, this.x)); this.y = Math.max(b.y0, Math.min(b.y1, this.y));
    const seen = { x0: this.x - w / 2 / s, y0: this.y - h / 2 / s, x1: this.x + w / 2 / s, y1: this.y + h / 2 / s }, sx = (x: number) => (x - seen.x0) * s, sy = (y: number) => (y - seen.y0) * s;
    g.setTransform(s * ratio, 0, 0, s * ratio, -seen.x0 * s * ratio, -seen.y0 * s * ratio);
    plan.draw(g, seen, s * ratio);
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.names(g, plan, sx, sy);
    for (const m of plan.plan.marks) dot(g, sx(m.x), sy(m.y), Math.max(3, Math.min(6, s * 9)), markColor(m.kind));
    if (!p.driving) dot(g, sx(p.car[0]), sy(p.car[1]), 6, CAR);
    const px = Math.max(16, Math.min(w - 16, sx(p.x))), py = Math.max(16, Math.min(h - 16, sy(p.y)));
    g.fillStyle = '#1a73e82e'; g.beginPath(); g.arc(px, py, 26, 0, 7); g.fill();
    arrow(g, px, py, Math.PI - p.heading, 1.2, '#fff', '#1a73e8');
    this.scaleBar(g);
    return false;
  }

  private names(g: CanvasRenderingContext2D, plan: PlanDrawing, sx: (x: number) => number, sy: (y: number) => number) {
    const s = this.scale, names = new Names(g, this.w, this.h);
    if (s > NAMES.places) {
      for (const m of plan.plan.marks) names.keep(sx(m.x), sy(m.y), 7, 5);
      for (const m of plan.plan.marks) names.write(m.name, sx(m.x), sy(m.y) - 17, 13, true);
    }
    if (s <= NAMES.main) return;
    const size = s > 1.6 ? 13 : 11;
    for (const main of [true, false]) {
      if (!main && s <= NAMES.all) break;
      for (const l of plan.names) if (l.main === main) names.write(l.text, sx(l.x), sy(l.y), size, main, l.angle);
    }
  }

  private scaleBar(g: CanvasRenderingContext2D) {
    const s = this.scale, t = this.text;
    const m = ROUND.find((d) => d * s <= 180) ?? 5, long = m * s, y = this.h - 74;
    g.fillStyle = '#ffffffd9'; g.beginPath(); g.roundRect(16, y, long + 20, 28, 6); g.fill();
    g.fillStyle = INK; g.fillRect(26, y + 19, long, 3);
    g.font = `600 12px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillText(m >= 1000 ? `${m / 1000} ${t.get('km')}` : `${Math.round(m)} ${t.get('metres')}`, 28, y + 14);
  }
}
