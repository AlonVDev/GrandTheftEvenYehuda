// Street names on the /map page, from the game's own drawn map, and the found place with its pin.
import { Names } from '../ui/names.ts';
import { type Label, pin, streetNames } from '../ui/plandraw.ts';
import { type XY, closestOnSegment, pointInRing } from '../world/geom.ts';
import type { Plan } from '../world/plan.ts';
import { type Box, trace } from './data.ts';
import type { Hit, Street } from './find.ts';
import type { View } from './view.ts';

/** Pixels per metre from which all streets are named; main streets always are. */
const ALL = 0.7, FOUND = '#1a73e8', RIM = '#ffffff';
/** A house belongs to a number plate on its wall or this close to it, metres. */
const AT_HOUSE = 2;

export class TownNames {
  readonly streets: Street[];
  /** What was searched for and picked. */
  found: Hit | null = null;
  private readonly labels: Label[];
  private readonly houses: XY[][];

  constructor(plan: Plan, view: View) {
    const ring = pairs(plan.border);
    this.labels = streetNames(plan.roads, (x, y) => pointInRing(x, y, ring));
    const by = new Map<string, number[][]>();
    // The drawn map counts y to the south, this page to the north.
    for (const r of plan.roads) if (r.name) by.set(r.name, [...(by.get(r.name) ?? []), [...r.line].map((v, i) => (i % 2 ? -v : v))]);
    this.streets = [...by].map(([name, lines]) => ({ name, lines }));
    this.houses = plan.houses.map((h) => pairs(h).map(([x, y]) => [x, -y]));
    view.over.push((ctx, _seen, px) => this.draw(ctx, view, px));
  }

  /** What has to be on the screen for a found thing. */
  box({ at: [x, y], lines }: Hit): Box {
    const all = lines?.flat() ?? [x, y], xs = all.filter((_, i) => !(i % 2)), ys = all.filter((_, i) => i % 2);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }

  private draw(ctx: CanvasRenderingContext2D, view: View, px: number) {
    const scale = 1 / px, ratio = ctx.getTransform().a * px, { found } = this;
    ctx.save();
    if (found) this.outline(ctx, found, px);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const names = new Names(ctx, innerWidth, innerHeight), tip = found && view.toScreen(...found.at);
    if (tip && !found.lines) names.keep(tip[0], tip[1] - 20, 14, 22);
    if (view.on.has('street_names')) {
      const size = scale > 1.6 ? 14 : 12;
      for (const main of scale > ALL ? [true, false] : [true]) for (const l of this.labels) if (l.main === main) names.write(l.text, ...view.toScreen(l.x, -l.y), size, main, l.angle);
    }
    if (tip && !found.lines) pin(ctx, ...tip);
    ctx.restore();
  }

  /** The found street, or the house the number is on. */
  private outline(ctx: CanvasRenderingContext2D, { at, lines, kind }: Hit, px: number) {
    const path = new Path2D(), house = kind === 'house' ? this.houseAt(...at) : null;
    for (const l of lines ?? []) trace(path, l, false);
    if (house) trace(path, house.flat(), true);
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const [colour, width] of [[RIM, 6], [FOUND, 3.5]] as const) { ctx.strokeStyle = colour; ctx.lineWidth = width * px; ctx.stroke(path); }
  }

  private houseAt(x: number, y: number): XY[] | null {
    const away = (r: XY[]) => (pointInRing(x, y, r) ? 0 : Math.min(...r.map((p, i) => closestOnSegment(x, y, p, r[(i + 1) % r.length]).d2)));
    let best: XY[] | null = null, least = AT_HOUSE ** 2;
    for (const r of this.houses) { if (Math.abs(r[0][0] - x) > 150 || Math.abs(r[0][1] - y) > 150) continue; const d = away(r); if (d < least) { least = d; best = r; } }
    return best;
  }
}

function pairs(p: ArrayLike<number>): XY[] {
  const out: XY[] = [];
  for (let i = 0; i < p.length; i += 2) out.push([p[i], p[i + 1]]);
  return out;
}
