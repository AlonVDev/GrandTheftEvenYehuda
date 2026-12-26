// Keeps the tiles around a point loaded. Fetching and building happen in a worker; this side only hands the results on.
import type { BuiltTile } from './build/tile.ts';
import type { WorldIndex } from './schema.gen.ts';
import type { TileRequest } from './worker.ts';

const LOAD = 420, DROP = 520;

export class Tiles {
  private readonly worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  private readonly wanted = new Set<string>();
  private readonly ready = new Set<string>();
  private readonly queue: BuiltTile[] = [];
  onTile: (t: BuiltTile) => void = () => {};
  onDrop: (key: string) => void = () => {};
  onError: (message: string) => void = () => {};

  constructor(private readonly index: WorldIndex, private readonly base: string) {
    this.worker.onmessage = (e: MessageEvent<{ built?: BuiltTile; key?: string; error?: string }>) => {
      if (e.data.built) this.queue.push(e.data.built);
      else { this.wanted.delete(e.data.key!); this.onError(e.data.error!); }
    };
  }

  /** Data frame metres. Call a few times a second; it asks for near tiles and drops far ones. */
  around(x: number, y: number) {
    const s = this.index.size;
    for (const [i, j] of this.index.tiles) {
      const key = `t_${i}_${j}`, d = Math.hypot(Math.max(i * s - x, 0, x - (i + 1) * s), Math.max(j * s - y, 0, y - (j + 1) * s));
      if (d < LOAD && !this.wanted.has(key)) {
        this.wanted.add(key);
        this.worker.postMessage({ key, url: new URL(`${this.base}world/${key}.json`, location.href).href, treeKinds: this.index.treeKinds } satisfies TileRequest);
      } else if (d > DROP && this.ready.has(key)) { this.wanted.delete(key); this.ready.delete(key); this.onDrop(key); }
    }
  }

  /** Put at most one finished tile into the game per frame, so no frame gets long. */
  step() {
    const t = this.queue.shift();
    if (t) { this.ready.add(t.key); this.onTile(t); }
  }

  get complete() { return this.ready.size > 0 && this.ready.size === this.wanted.size; }
  has(key: string) { return this.ready.has(key); }
}
