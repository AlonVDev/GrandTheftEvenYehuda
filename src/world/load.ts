// Keeps the tiles around a point loaded. Fetching and building happen in a worker; this side only hands the results on.
import type { BuiltTile } from './build/tile.ts';
import type { WorldIndex } from './schema.gen.ts';
import type { BuiltFar } from './build/far.ts';
import type { BuiltHome } from './home/home.ts';
import type { Home } from './home/plan.ts';
import type { FarRequest, HomeRequest, TileRequest } from './worker.ts';

/** Metres a tile may lie beyond the loading distance before it is dropped, so that turning round doesn't load it again. */
const SLACK = 60;
/** Seconds before a tile that could not be fetched is asked for again, and how often that happens before a start without a town is given up. */
const AGAIN = 2, TRIES = 4;
/** Seconds the rooms of a house may take; they are ready within one, but a new worker has to start first. */
const PATIENCE = 10;

export class Tiles {
  private readonly worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  private readonly wanted = new Set<string>();
  private readonly ready = new Set<string>();
  private readonly queue: BuiltTile[] = [];
  private readonly at: [number, number] = [0, 0];
  private failures = 0;
  /** The town round the start is there. */
  private started = false;
  /** The parts still to do of the tile that is being put into the game. */
  private parts: (() => void)[] = [];
  /** Gives back the work of putting the tile into the game, in parts. */
  onTile: (t: BuiltTile) => (() => void)[] = () => [];
  onDrop: (key: string) => void = () => {};
  /** Rooms have a worker of their own: behind the squares of the map somebody would wait at a shut door. It starts with the game,
   *  so that the first door doesn't wait for it. */
  private rooms: Worker | null = this.decorator();
  private readonly insides = new Map<number, (b: BuiltHome | null) => void>();
  private onFar: (f: BuiltFar) => void = () => {};
  /** Loading before the start failed for good. Later failures are only tried again. */
  onError: (message: string) => void = () => {};

  constructor(private readonly index: WorldIndex, private readonly base: string, private readonly reach: number) {
    this.worker.onmessage = (e: MessageEvent<{ built?: BuiltTile; far?: BuiltFar; key?: string; error?: string }>) => {
      if (e.data.built) this.queue.push(e.data.built);
      else if (e.data.far) this.onFar(e.data.far);
      else this.failed(e.data.key, e.data.error!);
    };
  }

  private failed(key: string | undefined, message: string) {
    if (!this.started && (!key || ++this.failures >= TRIES)) { this.onError(message); return; }
    setTimeout(() => { this.wanted.delete(key!); this.around(...this.at); }, AGAIN * 1000);
  }

  /** The distant copy of the whole town: houses in blocks of `block` tiles, ground every `land` metres. */
  far(block: number, land: number): Promise<BuiltFar> {
    this.worker.postMessage({ url: this.url('far'), far: { index: this.index, block, land } } satisfies FarRequest);
    return new Promise((done) => { this.onFar = done; });
  }

  /** The rooms of a house; null when they could not be made. */
  inside(home: Home, fine: boolean, shades: boolean): Promise<BuiltHome | null> {
    const w = (this.rooms ??= this.decorator());
    w.postMessage({ home, fine, shades } satisfies HomeRequest);
    // A worker can fail to start, or never answer at all: the next house gets a new one, so that no door stays shut for good.
    const late = setTimeout(() => { if (this.rooms === w) this.dismiss(); }, PATIENCE * 1000);
    return new Promise((done) => { this.insides.set(home.id, (b) => { clearTimeout(late); done(b); }); });
  }
  private decorator(): Worker {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ inside?: BuiltHome; closed?: number; error?: string }>) => { const id = e.data.inside?.id ?? e.data.closed!; if (e.data.error) console.error(e.data.error); const done = this.insides.get(id); this.insides.delete(id); done?.(e.data.inside ?? null); };
    w.onerror = () => { if (this.rooms === w) this.dismiss(); };
    return w;
  }
  private dismiss() { this.rooms?.terminate(); this.rooms = null; const all = [...this.insides.values()]; this.insides.clear(); for (const done of all) done(null); }

  /** Everything the worker fetched: the page itself never hears of it. */
  readonly asked = new Set<string>();
  private url(name: string) { const u = new URL(`${this.base}world/${name}.json`, location.href).href; this.asked.add(u); return u; }

  /** Data frame metres. Call a few times a second; it asks for near tiles and drops far ones. */
  around(x: number, y: number) {
    this.at[0] = x; this.at[1] = y;
    const s = this.index.size;
    for (const [i, j] of this.index.tiles) {
      const key = `t_${i}_${j}`, d = Math.hypot(Math.max(i * s - x, 0, x - (i + 1) * s), Math.max(j * s - y, 0, y - (j + 1) * s));
      if (d < this.reach && !this.wanted.has(key)) {
        this.wanted.add(key);
        this.worker.postMessage({ key, url: this.url(key), treeKinds: this.index.treeKinds } satisfies TileRequest);
      } else if (d > this.reach + SLACK && this.ready.has(key)) { this.wanted.delete(key); this.ready.delete(key); this.onDrop(key); }
    }
  }

  /** One part of a finished tile per frame, so no frame gets long; more as long as `ms` allows. */
  step(ms = 0) {
    const until = performance.now() + ms;
    do {
      if (!this.parts.length) {
        const t = this.queue.shift();
        if (!t) return;
        this.parts = [...this.onTile(t), () => { this.ready.add(t.key); this.started ||= this.complete; }];
      }
      this.parts.shift()!();
    } while (performance.now() < until);
  }

  get complete() { return this.ready.size > 0 && this.ready.size === this.wanted.size; }
  /** Is the ground at this place there? Data frame. */
  under(x: number, y: number) { const s = this.index.size; return this.has(`t_${Math.floor(x / s)}_${Math.floor(y / s)}`); }
  has(key: string) { return this.ready.has(key); }
}
