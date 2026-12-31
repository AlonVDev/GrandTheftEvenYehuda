// Draws the town in the style of White City's map: cream land, white streets with a grey edge, yellow main streets, beige houses.
import { type Plan, type XY, pointInRing } from '../world/query.ts';

const LAND = '#f2efe9', EDGE = '#cbc3b6', ROAD = '#ffffff', MAIN = '#fdeaa2', HIGHWAY = '#f8c46c', PATH = '#e3d7c3', HOUSE = '#ddd6cb', HOUSE_EDGE = '#b9afa1', BORDER = '#8a7f70';
export const INK = '#4b4741', HALO = '#ffffffeb', DARK = '#10262e';
const AREA: Record<Plan['areas'][number]['kind'], string> = { field: '#eeefd9', grass: '#e6eed3', school: '#f0e7d8', park: '#cfe6b8', wood: '#b7d79e', cemetery: '#dce3d2', play: '#e4efd2', pitch: '#c6e3b0', water: '#a7cfeb' };
/** Metres: things are kept in squares of this size, so that only the ones on screen are drawn. */
const CELL = 256;
/** Pixels per metre from which footpaths, house outlines and single houses can be seen. */
const FINE = 0.35;

export interface Box { x0: number; y0: number; x1: number; y1: number }
interface Cell extends Box { areas: Map<string, Path2D>; roads: Map<number, Path2D>; foot: Path2D; main: Map<number, Path2D>; highway: Map<number, Path2D>; houses: Path2D }
export interface Label { text: string; x: number; y: number; angle: number; main: boolean }

const meets = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

export function boxOf(p: Float32Array): Box {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (let i = 0; i < p.length; i += 2) { b.x0 = Math.min(b.x0, p[i]!); b.x1 = Math.max(b.x1, p[i]!); b.y0 = Math.min(b.y0, p[i + 1]!); b.y1 = Math.max(b.y1, p[i + 1]!); }
  return b;
}

function trace(path: Path2D, p: Float32Array, closed: boolean) {
  path.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) path.lineTo(p[i]!, p[i + 1]!);
  if (closed) path.closePath();
}

/** Metres a letter takes at the smallest scale at which main streets and other streets are named. */
const LETTER = [8, 4] as const;

/** One name per street and about every 520 m, turned along the street and never upside down. None reaches over the border. */
export function streetNames(roads: Plan['roads'], inside: (x: number, y: number) => boolean = () => true): Label[] {
  const out: Label[] = [];
  for (const r of roads) {
    const p = r.line, part = (i: number) => Math.hypot(p[i + 2]! - p[i]!, p[i + 3]! - p[i + 1]!);
    let length = 0;
    for (let i = 0; i + 3 < p.length; i += 2) length += part(i);
    if (!r.name || length < 70) continue;
    const count = Math.max(1, Math.round(length / 520));
    for (let k = 0; k < count; k++) {
      let left = (length * (k + 0.5)) / count, i = 0;
      while (i + 5 < p.length && left > part(i)) { left -= part(i); i += 2; }
      const f = Math.min(1, left / (part(i) || 1)), dx = p[i + 2]! - p[i]!, dy = p[i + 3]! - p[i + 1]!, x = p[i]! + dx * f, y = p[i + 1]! + dy * f;
      if (out.some((l) => l.text === r.name && Math.hypot(l.x - x, l.y - y) < 260)) continue;
      let angle = Math.atan2(dy, dx);
      if (angle > Math.PI / 2) angle -= Math.PI; else if (angle < -Math.PI / 2) angle += Math.PI;
      const main = r.kind === 'main' || r.kind === 'highway', half = (r.name.length * LETTER[main ? 0 : 1]) / 2, c = Math.cos(angle) * half, s = Math.sin(angle) * half;
      // Flat it is written along the street, in 3D level on the screen.
      if (inside(x + c, y + s) && inside(x - c, y - s) && inside(x + half, y) && inside(x - half, y)) out.push({ text: r.name, x, y, angle, main });
    }
  }
  return out;
}

export class PlanDrawing {
  readonly names: Label[];
  readonly border: Box;
  private readonly cells = new Map<string, Cell>();
  private readonly inside = new Path2D();
  private readonly outside = new Path2D();

  readonly plan: Plan;

  constructor(plan: Plan) {
    this.plan = plan;
    for (const a of plan.areas) { const c = this.cell(a.rings[0]!); for (const r of a.rings) trace(path(c.areas, a.kind), r, true); }
    for (const r of plan.roads) {
      const c = this.cell(r.line, r.w), w = Math.round(r.w);
      if (r.kind === 'foot') { trace(c.foot, r.line, false); continue; }
      trace(path(c.roads, w), r.line, false);
      if (r.kind !== 'street') trace(path(c[r.kind], w), r.line, false);
    }
    for (const h of plan.houses) trace(this.cell(h).houses, h, true);
    const ring: XY[] = [];
    for (let i = 0; i < plan.border.length; i += 2) ring.push([plan.border[i]!, plan.border[i + 1]!]);
    this.names = streetNames(plan.roads, (x, y) => pointInRing(x, y, ring));
    this.border = boxOf(plan.border);
    trace(this.inside, plan.border, true);
    this.outside.addPath(this.inside);
    this.outside.rect(-20000, -20000, 40000, 40000);
  }

  /** The square a shape belongs to, grown to hold all of it. */
  private cell(p: Float32Array, margin = 0): Cell {
    const b = boxOf(p), key = `${Math.floor((b.x0 + b.x1) / 2 / CELL)},${Math.floor((b.y0 + b.y1) / 2 / CELL)}`;
    let c = this.cells.get(key);
    if (!c) this.cells.set(key, (c = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, areas: new Map(), roads: new Map(), foot: new Path2D(), main: new Map(), highway: new Map(), houses: new Path2D() }));
    c.x0 = Math.min(c.x0, b.x0 - margin); c.y0 = Math.min(c.y0, b.y0 - margin); c.x1 = Math.max(c.x1, b.x1 + margin); c.y1 = Math.max(c.y1, b.y1 + margin);
    return c;
  }

  /** `g` must already be set to metres; `scale` is pixels per metre, `seen` the part of the town on the picture. */
  draw(g: CanvasRenderingContext2D, seen: Box, scale: number) {
    const cells = [...this.cells.values()].filter((c) => meets(c, seen)), px = 1 / scale, fine = scale > FINE;
    g.fillStyle = LAND; g.fillRect(seen.x0, seen.y0, seen.x1 - seen.x0, seen.y1 - seen.y0);
    g.lineCap = g.lineJoin = 'round';
    for (const kind in AREA) { g.fillStyle = AREA[kind as keyof typeof AREA]; for (const c of cells) { const p = c.areas.get(kind); if (p) g.fill(p, 'evenodd'); } }
    if (fine) { g.strokeStyle = PATH; g.lineWidth = Math.max(2, px); for (const c of cells) g.stroke(c.foot); }
    const lines = (of: 'roads' | 'main' | 'highway', color: string, width: (w: number) => number) => { g.strokeStyle = color; for (const c of cells) for (const [w, p] of c[of]) { g.lineWidth = width(w); g.stroke(p); } };
    lines('roads', EDGE, (w) => Math.max(w, 1.6 * px) + 2 * px);
    lines('roads', ROAD, (w) => Math.max(w, 1.6 * px));
    lines('main', MAIN, (w) => Math.max(w * 0.7, 1.6 * px));
    lines('highway', HIGHWAY, (w) => Math.max(w * 0.8, 2 * px));
    g.fillStyle = HOUSE; for (const c of cells) g.fill(c.houses);
    if (fine) { g.strokeStyle = HOUSE_EDGE; g.lineWidth = Math.max(0.3, px); for (const c of cells) g.stroke(c.houses); }
    // The ends of roads reach a little over the border.
    g.fillStyle = LAND; g.fill(this.outside, 'evenodd');
    g.strokeStyle = BORDER; g.lineWidth = Math.max(1.2, 2 * px); g.setLineDash([12 * px, 8 * px]); g.stroke(this.inside); g.setLineDash([]);
  }
}

function path<K>(of: Map<K, Path2D>, key: K): Path2D {
  let p = of.get(key);
  if (!p) of.set(key, (p = new Path2D()));
  return p;
}

/** The arrow that shows the player; the angle is clockwise from up. `flat`: how much of its height is left when it lies on a tilted map. */
export function arrow(g: CanvasRenderingContext2D, x: number, y: number, angle: number, size: number, rim: string, fill: string, flat = 1) {
  g.save(); g.translate(x, y); g.scale(1, flat); g.rotate(angle); g.scale(size, size);
  for (const [color, top, side, bottom, notch] of [[rim, -17, 12, 13, 7], [fill, -12, 8, 9, 4]] as const) { g.fillStyle = color; g.beginPath(); g.moveTo(0, top); g.lineTo(side, bottom); g.lineTo(0, notch); g.lineTo(-side, bottom); g.fill(); }
  g.restore();
}

/** The pin of a chosen place; its tip is at x, y. */
/** The outline of a picked square, through its corners on the screen. */
export function square(g: CanvasRenderingContext2D, corners: (readonly [number, number])[]) {
  g.beginPath(); for (const [x, y] of corners) g.lineTo(x, y); g.closePath();
  g.fillStyle = '#f0a93b40'; g.fill(); g.lineJoin = 'round';
  g.strokeStyle = '#10262e'; g.lineWidth = 5; g.stroke(); g.strokeStyle = '#f0a93b'; g.lineWidth = 2.5; g.stroke();
}

export function pin(g: CanvasRenderingContext2D, x: number, y: number) {
  g.fillStyle = '#10262e40'; g.beginPath(); g.ellipse(x, y, 9, 4, 0, 0, 7); g.fill();
  g.fillStyle = '#e5392d'; g.strokeStyle = '#fff'; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - 4, y - 12, x - 13, y - 17, x - 13, y - 28); g.arc(x, y - 28, 13, Math.PI, 0); g.bezierCurveTo(x + 13, y - 17, x + 4, y - 12, x, y); g.fill(); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y - 28, 5, 0, 7); g.fill();
}

export function dot(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  g.fillStyle = DARK; g.beginPath(); g.arc(x, y, r + 1.5, 0, 7); g.fill();
  g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
}

/** Colour of a named place by what it is. */
export function markColor(kind: string): string {
  return { super: '#ffe14a', bakery: '#ff8a6b', pharm: '#5fd08a', clinic: '#5fd08a' }[kind] ?? '#b78cff';
}
export const CAR = '#1fa3a8';
