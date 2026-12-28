// The small map in the corner, in 3D or flat. It turns with the camera, the player stays at the same place in it.
import { type PlanDrawing, CAR, arrow, dot, markColor } from './plandraw.ts';
import type { Settings } from './settings.ts';
import { Sheet } from './sheet.ts';
import type { Eye, TownModel } from './townmodel.ts';

/** What the maps show of the game. Drawing frame: x east, y south; headings as in the game. */
export interface Player { x: number; y: number; heading: number; yaw: number; driving: boolean; car: [number, number] }

/** Flat: CSS pixels per metre, as in White City; the player stands LOW of the way down the picture. */
const FLAT = { foot: 1.9 / 2, drive: 1.25 / 2, low: 0.6 };
/** 3D: metres from the eye to the middle of the picture, its tilt, and how far ahead of the player that middle lies, per metre of distance. */
const MODEL = { foot: 150, drive: 230, pitch: 0.72, ahead: 0.13 };
const EDGE = 8;

export class MiniMap {
  private readonly g: CanvasRenderingContext2D;
  /** The drawn map round the player: a small one for the flat map, a wide one that lies under the houses in 3D. */
  private readonly flat = new Sheet(460, 2);
  private readonly wide = new Sheet(900, 1.4);
  private readonly eye: Eye = { x: 0, y: 0, distance: MODEL.foot, yaw: 0, pitch: MODEL.pitch };
  private shown = '';
  /** 0 on foot, 1 driving, and between while it changes. */
  private drive = 0;
  private w = 0; private h = 0; private ratio = 1;
  private frame = new DOMRect();
  private tick = 0;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly plan: PlanDrawing, private readonly model: TownModel, private readonly settings: Settings) {
    this.g = canvas.getContext('2d')!;
    const resize = () => this.resize();
    new ResizeObserver(resize).observe(canvas); addEventListener('resize', resize);
    this.resize();
  }

  private resize() {
    this.ratio = Math.min(2, devicePixelRatio); this.w = this.canvas.clientWidth; this.h = this.canvas.clientHeight; this.frame = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.round(this.w * this.ratio); this.canvas.height = Math.round(this.h * this.ratio);
    this.shown = '';
  }

  /** Called every frame; draws only when something moved. */
  update(p: Player) {
    if (!this.w) return;
    const want = p.driving ? 1 : 0, model = this.settings.get('mini3d');
    this.drive += (want - this.drive) * 0.12;
    if (Math.abs(this.drive - want) < 0.01) this.drive = want;
    if (model && this.tick++ % this.model.every) return;
    const state = `${model} ${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.heading.toFixed(2)} ${p.yaw.toFixed(2)} ${this.drive.toFixed(2)} ${p.car[0].toFixed(0)} ${p.car[1].toFixed(0)}`;
    if (state === this.shown) return;
    this.shown = state;
    this.canvas.parentElement!.classList.toggle('model', model);
    this.g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    if (model) this.draw3D(p); else { this.model.hideMini(); this.drawFlat(p); }
  }

  private draw3D(p: Player) {
    const e = this.eye;
    e.distance = MODEL.foot + (MODEL.drive - MODEL.foot) * this.drive; e.yaw = p.yaw;
    const ahead = e.distance * MODEL.ahead;
    e.x = p.x - Math.sin(p.yaw) * ahead; e.y = p.y - Math.cos(p.yaw) * ahead;
    if (this.wide.cover(this.plan, p.x, p.y, 300)) this.model.setSheet(this.wide.canvas, this.wide.x, this.wide.y, this.wide.metres);
    this.model.drawMini(e, this.frame);
    this.g.clearRect(0, 0, this.w, this.h);
    this.blips(p, (x, y) => this.model.mini.project(x, y, 6));
    const at = this.model.mini.project(p.x, p.y, 1);
    if (at) arrow(this.g, at[0], at[1], Math.PI - p.heading + p.yaw, 0.55, '#10262e', '#fff', 0.8);
  }

  private drawFlat(p: Player) {
    const g = this.g, s = FLAT.foot + (FLAT.drive - FLAT.foot) * this.drive, r = this.ratio, cx = this.w / 2, cy = this.h * FLAT.low, c = Math.cos(p.yaw), q = Math.sin(p.yaw), m = this.flat.metres;
    this.flat.cover(this.plan, p.x, p.y, Math.hypot(cx, cy) / s);
    g.setTransform(r, 0, 0, r, cx * r, cy * r);
    g.rotate(p.yaw); g.scale(s, s);
    g.drawImage(this.flat.canvas, this.flat.x - m / 2 - p.x, this.flat.y - m / 2 - p.y, m, m);
    g.setTransform(r, 0, 0, r, 0, 0);
    const at: [number, number] = [0, 0];
    this.blips(p, (x, y) => { const dx = (x - p.x) * s, dy = (y - p.y) * s; at[0] = dx * c - dy * q + cx; at[1] = dx * q + dy * c + cy; return at; });
    arrow(g, cx, cy, Math.PI - p.heading + p.yaw, 0.55, '#10262e', '#fff');
  }

  /** Named places, and the car, which stays at the edge when it is further away. */
  private blips(p: Player, place: (x: number, y: number) => readonly [number, number] | null) {
    const blip = (x: number, y: number, color: string, size: number, keep: boolean) => {
      const at = place(x, y);
      if (!at) return;
      const [px, py] = at, out = px < EDGE || py < EDGE || px > this.w - EDGE || py > this.h - EDGE;
      if (!out || keep) dot(this.g, Math.max(EDGE, Math.min(this.w - EDGE, px)), Math.max(EDGE, Math.min(this.h - EDGE, py)), size, color);
    };
    for (const m of this.plan.plan.marks) blip(m.x, m.y, markColor(m.kind), 2.6, false);
    if (!p.driving) blip(p.car[0], p.car[1], CAR, 3.6, true);
  }
}
