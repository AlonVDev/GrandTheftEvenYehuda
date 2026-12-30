// The drawing: pan, zoom, and only the blocks of each layer that are on the screen.
import { type Block, type Box, type GameSquares, type Kind, type Photos, type Ranking, blocks, boxOf, meets, ranking, trace, type Town, unpack, type Waiting, waiting } from './data.ts';
import { tileCorner } from './geo.ts';
import { Pictures } from './pictures.ts';

/** Line widths and dot sizes are in screen pixels; `metres` is the size of a dot once that is bigger. */
const LOOK: Record<string, { fill?: string; line?: string; width?: number; metres?: number }> = {
  plots: { fill: '#6d8f5a40', line: '#9dc083', width: 0.8 },
  sidewalks: { fill: '#8d867b' },
  streets: { fill: '#c9cdd1' },
  buildings: { fill: '#e8d3ac', line: '#5b4a2e', width: 0.6 },
  measured: { line: '#ff6f91', width: 1.4 },
  walls: { line: '#d98b4a', width: 1.1 },
  trees: { fill: '#4fae5c', metres: 3 },
  crossings: { fill: '#ffffff', metres: 3 },
  objects: { fill: '#c79bff', metres: 1.2 },
};
export const COLOUR: Record<string, string> = { photos: '#2a7fb8', street_names: '#f2efe9', squares: '#ffd84d', ...Object.fromEntries(Object.entries(LOOK).map(([k, v]) => [k, v.line && !v.fill ? v.line : v.fill!.slice(0, 7)])) };
/** Photos still to come: the sooner, the brighter. */
export const TURN = ['#f7a23b', '#f0653a', '#a84f38', '#66413a', '#3b3439'];
/** Photos to correct the map from: the more important, the stronger. The last one is for finished photos. */
export const RANK = ['#ffd21f', '#3db8ff', '#b06bd6', '#6f7a86', '#37d67a'];
const OUTSIDE = '#12181d', INSIDE = '#1f2a2f', MISSING = '#ffffff24', BORDER = '#f0a93b', PICKED = '#ffffff';
/** Fine layers are left out while a dot or a wall would be smaller than this many pixels per metre. */
const FINE = 0.12, SMALLEST_DOT = 1.4, OVER_PHOTOS = 0.28, FADE_FROM = 0.5, MAX_SCALE = 24;
/** A photo's place in the order is written on it from this many pixels. */
const ROOM = 26;
/** From this many pixels a photo is there to be looked at, so its colour gets thin. */
const CLOSE_BY = 70;
/** When a full drawing takes longer than SLOW ms, moving shows the last one shifted, and the full one follows after REST ms. */
const SLOW = 20, REST = 140;

export class View {
  readonly waiting: Waiting;
  readonly ranking: Ranking;
  readonly layers: { id: string; kind: Kind; blocks: Block[] }[];
  readonly on = new Set(['street_names', 'rank', 'photos', 'queue', 'sidewalks', 'streets', 'buildings']);
  picked: { photo: [number, number] | null; square: [number, number] | null } = { photo: null, square: null };
  squares: GameSquares | null = null;
  /** Space the panel covers, in screen pixels: the town is fitted beside it. */
  cover = { left: 0, right: 0, bottom: 0 };
  /** Drawn over the map's own layers, in metres; px is the size of a screen pixel. */
  readonly over: ((ctx: CanvasRenderingContext2D, seen: Box, px: number) => void)[] = [];
  private readonly ctx: CanvasRenderingContext2D;
  private readonly border = new Path2D();
  private readonly borderBox: Box;
  private x = 0; private y = 0; private scale = 0.2; private least = 0.05;
  private drawing = false;
  private readonly pictures: Pictures;
  private readonly last = document.createElement('canvas');
  private lastAt = { x: 0, y: 0, scale: 1, cost: 0 };
  private resting = 0;

  constructor(readonly canvas: HTMLCanvasElement, readonly town: Town, readonly photos: Photos) {
    this.ctx = canvas.getContext('2d')!;
    this.pictures = new Pictures(photos, () => this.redraw());
    this.waiting = waiting(town.queue, photos);
    this.ranking = ranking(town.rank, photos);
    const ring = unpack(town.border);
    trace(this.border, ring, true);
    this.borderBox = boxOf(ring);
    this.layers = town.layers.map((l) => ({ id: l.id, kind: l.kind, blocks: blocks(l) }));
  }

  fit() {
    const [x0, y0, x1, y1] = this.borderBox, { left, right, bottom } = this.cover, w = innerWidth - left - right, h = innerHeight - bottom;
    this.scale = Math.min(w / (x1 - x0), h / (y1 - y0)) * 0.92;
    this.least = this.scale / 2;
    this.x = (x0 + x1) / 2 - (left - right) / 2 / this.scale;
    this.y = (y0 + y1) / 2 - bottom / 2 / this.scale;
    this.redraw();
  }

  toMap(px: number, py: number): [number, number] { return [this.x + (px - innerWidth / 2) / this.scale, this.y - (py - innerHeight / 2) / this.scale]; }

  toScreen(x: number, y: number): [number, number] { return [(x - this.x) * this.scale + innerWidth / 2, (this.y - y) * this.scale + innerHeight / 2]; }

  /** Bring a place to the middle of what the panel leaves free, close enough to see the houses. */
  goTo(x: number, y: number) { this.show([x, y, x, y], Math.max(this.scale, 2)); }

  /** Fit a part of the map into what the panel leaves free, at most this close. */
  show([x0, y0, x1, y1]: Box, closest: number) {
    const { left, right, bottom } = this.cover, w = innerWidth - left - right, h = innerHeight - bottom;
    this.scale = Math.max(this.least, Math.min(closest, (w / (x1 - x0)) * 0.75, (h / (y1 - y0)) * 0.75));
    this.x = (x0 + x1) / 2 - (left - right) / 2 / this.scale;
    this.y = (y0 + y1) / 2 - bottom / 2 / this.scale;
    this.redraw();
  }

  move(dx: number, dy: number) {
    const [x0, y0, x1, y1] = this.borderBox;
    this.x = Math.max(x0, Math.min(x1, this.x - dx / this.scale));
    this.y = Math.max(y0, Math.min(y1, this.y + dy / this.scale));
    this.redraw();
  }

  /** Zoom while the point under the finger or mouse stays where it is. */
  zoom(by: number, px = innerWidth / 2, py = innerHeight / 2) {
    const a = this.toMap(px, py);
    this.scale = Math.max(this.least, Math.min(MAX_SCALE, this.scale * by));
    const b = this.toMap(px, py);
    this.x += a[0] - b[0]; this.y += a[1] - b[1];
    this.redraw();
  }

  redraw() {
    if (this.drawing) return;
    this.drawing = true;
    requestAnimationFrame(() => {
      this.drawing = false;
      const { last, lastAt: a, canvas } = this, moved = a.x !== this.x || a.y !== this.y || a.scale !== this.scale;
      if (a.cost < SLOW || !moved || last.width !== Math.round(innerWidth * this.dpr) || last.height !== Math.round(innerHeight * this.dpr)) { this.drawFull(); return; }
      const by = this.scale / a.scale, w = canvas.width, h = canvas.height;
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.fillStyle = OUTSIDE;
      this.ctx.fillRect(0, 0, w, h);
      this.ctx.drawImage(last, w / 2 + (a.x - this.x) * this.scale * this.dpr - (w * by) / 2, h / 2 - (a.y - this.y) * this.scale * this.dpr - (h * by) / 2, w * by, h * by);
      clearTimeout(this.resting);
      this.resting = window.setTimeout(() => this.drawFull(), REST);
    });
  }

  private get dpr() { return Math.min(devicePixelRatio, 2); }

  private drawFull() {
    const { last, canvas } = this, from = performance.now();
    clearTimeout(this.resting);
    this.draw();
    last.width = canvas.width; last.height = canvas.height;
    last.getContext('2d')!.drawImage(canvas, 0, 0);
    this.lastAt = { x: this.x, y: this.y, scale: this.scale, cost: performance.now() - from };
  }

  private draw() {
    const { ctx, canvas, dpr } = this, w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr), s = this.scale, px = 1 / s;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = OUTSIDE;
    ctx.fillRect(0, 0, w, h);
    ctx.setTransform(s * dpr, 0, 0, -s * dpr, w / 2 - this.x * s * dpr, h / 2 + this.y * s * dpr);
    const [left, top] = this.toMap(0, 0), [right, low] = this.toMap(innerWidth, innerHeight), seen: Box = [left, low, right, top];
    ctx.fillStyle = INSIDE;
    ctx.fill(this.border);
    let overPhotos = false;
    if (this.on.has('queue')) this.drawQueue(seen);
    if (this.on.has('photos')) { this.drawPhotos(seen, px); overPhotos = this.pictures.draw(ctx, seen, px / dpr) && s > FADE_FROM; }
    ctx.save();
    ctx.clip(this.border);
    for (const l of this.layers) {
      if (!this.on.has(l.id)) continue;
      const look = LOOK[l.id], fine = s < FINE;
      ctx.fillStyle = look.fill ?? ''; ctx.strokeStyle = (overPhotos && look.fill?.slice(0, 7)) || (look.line ?? ''); ctx.lineWidth = (look.width ?? 1) * px * Math.min(1, s * 2);
      const r = Math.max((look.metres ?? 1), SMALLEST_DOT * px * Math.min(1, s * 3));
      for (const b of l.blocks) {
        if (!meets(b.box, seen)) continue;
        if (l.kind === 'dot') for (let i = 0; i < b.dots.length; i += 2) ctx.fillRect(b.dots[i] - r / 2, b.dots[i + 1] - r / 2, r, r);
        if (look.fill && l.kind === 'area') { ctx.globalAlpha = overPhotos ? OVER_PHOTOS : 1; ctx.fill(b.path, 'evenodd'); ctx.globalAlpha = 1; }
        if ((look.line || overPhotos) && l.kind !== 'dot' && !(fine && look.fill)) ctx.stroke(b.path);
      }
    }
    ctx.restore();
    if (this.on.has('rank')) this.drawRank(seen, px);
    if (this.on.has('squares') && this.squares) {
      const { size, tiles } = this.squares;
      ctx.fillStyle = COLOUR.squares + '1c'; ctx.strokeStyle = COLOUR.squares; ctx.lineWidth = px;
      for (const [i, j] of tiles) { ctx.fillRect(i * size, j * size, size, size); ctx.strokeRect(i * size, j * size, size, size); }
    }
    ctx.strokeStyle = BORDER; ctx.lineWidth = 3 * px; ctx.lineJoin = 'round';
    ctx.stroke(this.border);
    this.drawPicked(px);
    for (const draw of this.over) draw(ctx, seen, px);
  }

  private photoBox(i: number, j: number, wide = 1): Box {
    const { x0, y0, zoom } = this.photos, a = tileCorner(x0 + i, y0 + j, zoom), b = tileCorner(x0 + i + wide, y0 + j + 1, zoom);
    return [a[0], b[1], b[0], a[1]];
  }

  private drawQueue(seen: Box) {
    TURN.forEach((colour, g) => { this.squaresPath(this.waiting.group, g, seen); this.ctx.fillStyle = colour; this.ctx.fill(); });
  }

  /** Saved photos in the colour of their group, and the place in the order once a square has room for it. */
  private drawRank(seen: Box, px: number) {
    const { ctx, ranking: { group, place, done } } = this, w = this.photos.rows[0].length;
    const shown = group.map((g, i) => (done[i] ? RANK.length - 1 : place[i] >= 0 ? g : -1));
    const one = this.photoBox(0, 0), wide = (one[2] - one[0]) / px, strength = wide < CLOSE_BY ? '90' : '24';
    RANK.forEach((colour, g) => { this.squaresPath(shown, g, seen); ctx.fillStyle = colour + strength; ctx.fill(); });
    if (wide < ROOM) return;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.font = `700 ${Math.min(18, wide / 3)}px system-ui`;
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#000000b0'; ctx.lineWidth = 3;
    place.forEach((p, i) => {
      if (p < 0) return;
      const b = this.photoBox(i % w, Math.floor(i / w));
      if (!meets(b, seen)) return;
      ctx.save();
      ctx.translate((b[0] + b[2]) / 2, (b[1] + b[3]) / 2); ctx.scale(px, -px); // text the right way up: the map's y points north
      ctx.strokeText(String(p + 1), 0, 0); ctx.fillText(String(p + 1), 0, 0);
      ctx.restore();
    });
    ctx.restore();
  }

  /** The photos of one group as a path, joined along each row. */
  private squaresPath(group: Int8Array, g: number, seen: Box) {
    const { ctx, photos: { rows } } = this, w = rows[0].length;
    ctx.beginPath();
    for (let j = 0; j < rows.length; j++) for (let i = 0; i < w; i++) {
      if (group[j * w + i] !== g) continue;
      let n = 1;
      while (i + n < w && group[j * w + i + n] === g) n++;
      const b = this.photoBox(i, j, n);
      if (meets(b, seen)) ctx.rect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
      i += n;
    }
  }

  private drawPhotos(seen: Box, px: number) {
    const { ctx, photos: { rows } } = this, n = rows[0].length;
    ctx.fillStyle = COLOUR.photos;
    ctx.beginPath();
    rows.forEach((row, j) => {
      for (const run of row.matchAll(/1+/g)) { const b = this.photoBox(run.index, j, run[0].length); if (meets(b, seen)) ctx.rect(b[0], b[1], b[2] - b[0], b[3] - b[1]); }
    });
    ctx.fill();
    // The grid of all photos: every line once a square is 7 pixels wide, otherwise only the outer frame.
    const step = (this.photoBox(0, 0)[2] - this.photoBox(0, 0)[0]) / px >= 7 ? 1 : 0;
    ctx.strokeStyle = MISSING; ctx.lineWidth = px;
    ctx.beginPath();
    for (let i = 0; i <= n; i += step || n) { const a = this.photoBox(i, 0), b = this.photoBox(i, rows.length); ctx.moveTo(a[0], a[3]); ctx.lineTo(b[0], b[3]); }
    for (let j = 0; j <= rows.length; j += step || rows.length) { const a = this.photoBox(0, j), b = this.photoBox(n, j); ctx.moveTo(a[0], a[3]); ctx.lineTo(b[0], b[3]); }
    ctx.stroke();
  }

  private drawPicked(px: number) {
    const { ctx, picked } = this;
    ctx.strokeStyle = PICKED; ctx.lineWidth = 2 * px;
    if (picked.photo) { const b = this.photoBox(...picked.photo); ctx.strokeRect(b[0], b[1], b[2] - b[0], b[3] - b[1]); }
    if (picked.square && this.squares && this.on.has('squares')) { const { size } = this.squares; ctx.setLineDash([5 * px, 4 * px]); ctx.strokeRect(picked.square[0] * size, picked.square[1] * size, size, size); ctx.setLineDash([]); }
  }

  /** How many things of a layer touch the picked photo's square. */
  count(id: string): number {
    if (!this.picked.photo) return 0;
    const at = this.photoBox(...this.picked.photo);
    let n = 0;
    for (const b of this.layers.find((l) => l.id === id)!.blocks) if (meets(b.box, at)) for (const box of b.boxes) if (meets(box, at)) n++;
    return n;
  }
}
