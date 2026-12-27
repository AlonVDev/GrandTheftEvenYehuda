// The whole town on the full screen. The game stands still while it is open. Drag, pinch, wheel, buttons, keys or gamepad.
import type { Player } from './minimap.ts';
import { type PlanDrawing, CAR, HALO, INK, arrow, dot, markColor } from './plandraw.ts';
import type { Text } from './text.ts';

const MAX = 6; // pixels per metre
const NAMES = { main: 0.4, all: 0.85, places: 0.3 }; // pixels per metre from which names are written
const CLOSE_UP = 1.4;
const FONT = '"Heebo", "Arial Hebrew", system-ui, Arial, sans-serif';
const PAN = 700, ZOOM = 1.8; // keys and sticks: pixels and zoom steps per second
/** Lengths the scale bar may show, metres. */
const ROUND = [2000, 1000, 500, 200, 100, 50, 20, 10];

export class BigMap {
  open = false;
  onClose: () => void = () => {};
  private readonly g: CanvasRenderingContext2D;
  private plan: PlanDrawing | null = null;
  private player: Player | null = null;
  private x = 0; private y = 0; private scale = 1; private fit = 0.2;
  private readonly fingers = new Map<number, [number, number]>();
  private waiting = false;

  constructor(private readonly root: HTMLElement, private readonly canvas: HTMLCanvasElement, private readonly text: Text) {
    this.g = canvas.getContext('2d', { alpha: false })!;
    const button = (id: string, does: () => void) => { root.querySelector<HTMLButtonElement>(`[data-do=${id}]`)!.onclick = does; };
    button('in', () => this.zoom(1.5)); button('out', () => this.zoom(1 / 1.5));
    button('all', () => this.whole()); button('me', () => this.find()); button('close', () => this.close());
    addEventListener('resize', () => { if (this.open) this.resize(); });
    addEventListener('keydown', (e) => { if (this.open && e.code === 'Escape') this.close(); });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX, e.clientY); }, { passive: false });
    canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); this.fingers.set(e.pointerId, [e.clientX, e.clientY]); });
    canvas.addEventListener('pointermove', (e) => this.move(e));
    for (const t of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(t, (e) => this.fingers.delete(e.pointerId));
  }

  set drawing(p: PlanDrawing) { this.plan = p; if (this.open) this.resize(); }

  show(player: Player) {
    this.open = true; this.player = { ...player }; this.root.hidden = false; this.fingers.clear();
    this.resize(); this.find();
  }

  close() { if (!this.open) return; this.open = false; this.root.hidden = true; this.onClose(); }

  /** Keys and sticks: -1..1 each. */
  steer(dt: number, x: number, y: number, zoom: number) {
    if (x || y) { this.x += (x * PAN * dt) / this.scale; this.y -= (y * PAN * dt) / this.scale; this.redraw(); }
    if (zoom) this.zoom(ZOOM ** (zoom * dt));
  }

  private whole() {
    if (!this.plan) return;
    const b = this.plan.border;
    this.scale = this.fit; this.x = (b.x0 + b.x1) / 2; this.y = (b.y0 + b.y1) / 2; this.redraw();
  }

  private find() { if (!this.player) return; this.x = this.player.x; this.y = this.player.y; this.scale = Math.max(this.scale, CLOSE_UP); this.redraw(); }

  private move(e: PointerEvent) {
    const was = this.fingers.get(e.pointerId);
    if (!was) return;
    const other = [...this.fingers].find(([id]) => id !== e.pointerId)?.[1];
    this.fingers.set(e.pointerId, [e.clientX, e.clientY]);
    const share = other ? 0.5 : 1; // two fingers move the map by their middle
    this.x -= ((e.clientX - was[0]) * share) / this.scale; this.y -= ((e.clientY - was[1]) * share) / this.scale;
    if (other) this.zoom(Math.hypot(e.clientX - other[0], e.clientY - other[1]) / Math.max(1, Math.hypot(was[0] - other[0], was[1] - other[1])), (e.clientX + other[0]) / 2, (e.clientY + other[1]) / 2);
    this.redraw();
  }

  private zoom(by: number, px = this.canvas.clientWidth / 2, py = this.canvas.clientHeight / 2) {
    const dx = px - this.canvas.clientWidth / 2, dy = py - this.canvas.clientHeight / 2, was = this.scale;
    this.scale = Math.max(this.fit * 0.9, Math.min(MAX, this.scale * by));
    this.x += dx / was - dx / this.scale; this.y += dy / was - dy / this.scale;
    this.redraw();
  }

  private resize() {
    const r = Math.min(2, devicePixelRatio), w = this.canvas.clientWidth, h = this.canvas.clientHeight, b = this.plan?.border;
    this.canvas.width = w * r; this.canvas.height = h * r;
    if (b) this.fit = 0.94 * Math.min(w / (b.x1 - b.x0), h / (b.y1 - b.y0));
    this.redraw();
  }

  private redraw() {
    if (this.waiting) return;
    this.waiting = true;
    requestAnimationFrame(() => { this.waiting = false; if (this.open) this.draw(); });
  }

  private draw() {
    const g = this.g, r = Math.min(2, devicePixelRatio), w = this.canvas.clientWidth, h = this.canvas.clientHeight, s = this.scale, p = this.player!, plan = this.plan;
    if (!plan) { g.setTransform(r, 0, 0, r, 0, 0); g.fillStyle = '#f2efe9'; g.fillRect(0, 0, w, h); return; }
    const b = plan.border;
    this.x = Math.max(b.x0, Math.min(b.x1, this.x)); this.y = Math.max(b.y0, Math.min(b.y1, this.y));
    const seen = { x0: this.x - w / 2 / s, y0: this.y - h / 2 / s, x1: this.x + w / 2 / s, y1: this.y + h / 2 / s }, sx = (x: number) => (x - seen.x0) * s, sy = (y: number) => (y - seen.y0) * s;
    g.setTransform(s * r, 0, 0, s * r, -seen.x0 * s * r, -seen.y0 * s * r);
    plan.draw(g, seen, s * r);
    g.setTransform(r, 0, 0, r, 0, 0);
    this.names(plan, sx, sy, w, h);
    for (const m of plan.plan.marks) dot(g, sx(m.x), sy(m.y), Math.max(3, Math.min(6, s * 9)), markColor(m.kind));
    if (!p.driving) dot(g, sx(p.car[0]), sy(p.car[1]), 6, CAR);
    const px = Math.max(16, Math.min(w - 16, sx(p.x))), py = Math.max(16, Math.min(h - 16, sy(p.y)));
    g.fillStyle = '#1a73e82e'; g.beginPath(); g.arc(px, py, 26, 0, 7); g.fill();
    arrow(g, px, py, Math.PI - p.heading, 1.2, '#fff', '#1a73e8');
    this.scaleBar(h);
  }

  private names(plan: PlanDrawing, sx: (x: number) => number, sy: (y: number) => number, w: number, h: number) {
    const g = this.g, s = this.scale, taken: [number, number, number, number][] = [];
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 3.5; g.strokeStyle = HALO; g.fillStyle = INK;
    /** Writes a name unless it would lie over one that is there already. */
    const write = (text: string, x: number, y: number, size: number, angle: number) => {
      const half = (text.length * size * 0.55) / 2, a = Math.abs(Math.cos(angle)) * half + size / 2, b = Math.abs(Math.sin(angle)) * half + size / 2;
      if (x < -a || y < -b || x > w + a || y > h + b || taken.some((t) => Math.abs(t[0] - x) < t[2] + a && Math.abs(t[1] - y) < t[3] + b)) return;
      taken.push([x, y, a, b]);
      g.save(); g.translate(x, y); g.rotate(angle); g.strokeText(text, 0, 0); g.fillText(text, 0, 0); g.restore();
    };
    if (s > NAMES.places) for (const m of plan.plan.marks) taken.push([sx(m.x), sy(m.y), 7, 5]);
    g.font = `700 13px ${FONT}`;
    if (s > NAMES.places) for (const m of plan.plan.marks) write(m.name, sx(m.x), sy(m.y) - 17, 13, 0);
    if (s <= NAMES.main) return;
    const size = s > 1.6 ? 13 : 11;
    for (const main of [true, false]) {
      if (!main && s <= NAMES.all) break;
      g.font = `${main ? 700 : 600} ${size}px ${FONT}`;
      for (const l of plan.names) if (l.main === main) write(l.text, sx(l.x), sy(l.y), size, l.angle);
    }
  }

  private scaleBar(h: number) {
    const g = this.g, s = this.scale, t = this.text;
    const m = ROUND.find((d) => d * s <= 180) ?? 5, long = m * s, y = h - 74;
    g.fillStyle = '#ffffffd9'; g.beginPath(); g.roundRect(16, y, long + 20, 28, 6); g.fill();
    g.fillStyle = INK; g.fillRect(26, y + 19, long, 3);
    g.font = `600 12px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillText(m >= 1000 ? `${m / 1000} ${t.get('km')}` : `${Math.round(m)} ${t.get('metres')}`, 28, y + 14);
  }
}
