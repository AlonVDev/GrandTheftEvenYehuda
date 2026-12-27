// Keeps the tiles around a point loaded. Fetching and building happen in a worker; this side only hands the results on.
import type { BuiltTile } from './build/tile.ts';
import type { WorldIndex } from './schema.gen.ts';
import type { BuiltFar } from './build/far.ts';
import type { FarRequest, TileRequest } from './worker.ts';

/** Metres a tile may lie beyond the loading distance before it is dropped, so that turning round doesn't load it again. */
const SLACK = 60;

export class Tiles {
  private readonly worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  private readonly wanted = new Set<string>();
  private readonly ready = new Set<string>();
  private readonly queue: BuiltTile[] = [];
  onTile: (t: BuiltTile) => void = () => {};
  onDrop: (key: string) => void = () => {};
  private onFar: (f: BuiltFar) => void = () => {};
  onError: (message: string) => void = () => {};

  constructor(private readonly index: WorldIndex, private readonly base: string, private readonly reach: number) {
    this.worker.onmessage = (e: MessageEvent<{ built?: BuiltTile; far?: BuiltFar; key?: string; error?: string }>) => {
      if (e.data.built) this.queue.push(e.data.built);
      else if (e.data.far) this.onFar(e.data.far);
      else { this.wanted.delete(e.data.key!); this.onError(e.data.error!); }
    };
  }

  /** The distant copy of the whole town: houses in blocks of `block` tiles, ground every `land` metres. */
  far(block: number, land: number): Promise<BuiltFar> {
    this.worker.postMessage({ url: this.url('far'), far: { index: this.index, block, land } } satisfies FarRequest);
    return new Promise((done) => { this.onFar = done; });
  }

  private url(name: string) { return new URL(`${this.base}world/${name}.json`, location.href).href; }

  /** Data frame metres. Call a few times a second; it asks for near tiles and drops far ones. */
  around(x: number, y: number) {
    const s = this.index.size;
    for (const [i, j] of this.index.tiles) {
      const key = `t_${i}_${j}`, d = Math.hypot(Math.max(i * s - x, 0, x - (i + 1) * s), Math.max(j * s - y, 0, y - (j + 1) * s));
      if (d < this.reach && !this.wanted.has(key)) {
        this.wanted.add(key);
        this.worker.postMessage({ key, url: this.url(key), treeKinds: this.index.treeKinds } satisfies TileRequest);
      } else if (d > this.reach + SLACK && this.ready.has(key)) { this.wanted.delete(key); this.ready.delete(key); this.onDrop(key); }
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
