// Map worker: fetches a tile, or the distant copy of the town, and builds it away from the drawing thread.
import type { FarTown, Tile, WorldIndex } from './schema.gen.ts';
import { buildFar, farTransfers } from './build/far.ts';
import { buildTile, transfers } from './build/tile.ts';

export interface TileRequest { key: string; url: string; treeKinds: string[]; far?: undefined }
export interface FarRequest { far: { index: WorldIndex; block: number; land: number }; url: string }

self.onmessage = async (e: MessageEvent<TileRequest | FarRequest>) => {
  const q = e.data, key = q.far ? '' : q.key;
  try {
    const res = await fetch(q.url);
    if (!res.ok) throw new Error(`${res.status} ${q.url}`);
    if (q.far) {
      const far = buildFar((await res.json()) as FarTown, q.far.index, q.far.block, q.far.land);
      self.postMessage({ far }, { transfer: farTransfers(far) });
      return;
    }
    const built = buildTile(key, (await res.json()) as Tile, q.treeKinds);
    self.postMessage({ built }, { transfer: transfers(built) });
  } catch (err) {
    self.postMessage({ key, error: String(err) });
  }
};
