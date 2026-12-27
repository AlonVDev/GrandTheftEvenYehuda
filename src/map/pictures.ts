// The satellite photos on the map, where they are served: only what is on the screen, joined ones when zoomed out.
import { type Box, type Photos, meets } from './data.ts';
import { tileCorner } from './geo.ts';

const WIDEST = 15, PIXELS = 256, KEEP = 400, AT_ONCE = 8;
const url = (z: number, x: number, y: number, full: number) => `${import.meta.env.BASE_URL}map/photos/${z}/${x}/${y}.${z === full ? 'jpg' : 'webp'}`;

export class Pictures {
  /** Which tiles exist, per zoom, as "x/y". */
  private readonly exist = new Map<number, Set<string>>();
  private readonly images = new Map<string, HTMLImageElement>();
  private loading = 0;
  private loaded = 0;
  /** The site does not serve the photos: the first answer was an error. */
  private absent = false;

  constructor(private readonly photos: Photos, private readonly redraw: () => void) {
    for (let z = photos.zoom; z >= WIDEST; z--) this.exist.set(z, new Set());
    photos.rows.forEach((row, j) => {
      for (const m of row.matchAll(/1/g)) for (const [z, set] of this.exist) { const by = 2 ** (photos.zoom - z); set.add(`${Math.floor((photos.x0 + m.index) / by)}/${Math.floor((photos.y0 + j) / by)}`); }
    });
  }

  /** Draws in map metres; `px` is the size of one screen pixel in metres. Tells whether any photo was drawn. */
  draw(ctx: CanvasRenderingContext2D, seen: Box, px: number): boolean {
    if (this.absent) return false;
    const { photos } = this, a = tileCorner(photos.x0, photos.y0, photos.zoom), b = tileCorner(photos.x0 + 1, photos.y0, photos.zoom);
    const wanted = photos.zoom - Math.max(0, Math.floor(Math.log2((px * PIXELS) / (b[0] - a[0])) + 0.5)), zoom = Math.max(WIDEST, wanted);
    ctx.save();
    ctx.scale(1, -1);
    // The joined picture stays underneath until the sharper ones have arrived.
    let any = false;
    for (const z of new Set([Math.max(WIDEST, zoom - 2), zoom])) {
      for (const key of this.exist.get(z)!) {
        const [x, y] = key.split('/').map(Number), nw = tileCorner(x, y, z), se = tileCorner(x + 1, y + 1, z);
        if (!meets([nw[0], se[1], se[0], nw[1]], seen)) continue;
        const image = this.image(z, x, y);
        if (image) { any = true; ctx.drawImage(image, nw[0], -nw[1], se[0] - nw[0] + px / 2, nw[1] - se[1] + px / 2); }
      }
    }
    ctx.restore();
    return any;
  }

  private image(z: number, x: number, y: number): HTMLImageElement | null {
    const key = `${z}/${x}/${y}`, old = this.images.get(key);
    if (old) { this.images.delete(key); this.images.set(key, old); return old.complete && old.naturalWidth ? old : null; }
    if (this.loading >= (this.loaded ? AT_ONCE : 1)) return null;
    const image = new Image();
    this.loading++;
    image.onload = () => { this.loading--; this.loaded++; this.redraw(); };
    image.onerror = () => { this.loading--; if (!this.loaded) this.absent = true; this.redraw(); };
    image.src = url(z, x, y, this.photos.zoom);
    this.images.set(key, image);
    if (this.images.size > KEEP) this.images.delete(this.images.keys().next().value!);
    return null;
  }
}
