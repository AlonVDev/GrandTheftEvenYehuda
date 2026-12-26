// Map worker: fetches a tile and builds it away from the drawing thread.
import type { Tile } from './schema.gen.ts';
import { buildTile, transfers } from './build/tile.ts';

export interface TileRequest { key: string; url: string; treeKinds: string[] }

self.onmessage = async (e: MessageEvent<TileRequest>) => {
  const { key, url, treeKinds } = e.data;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    const built = buildTile(key, (await res.json()) as Tile, treeKinds);
    self.postMessage({ built }, { transfer: transfers(built) });
  } catch (err) {
    self.postMessage({ key, error: String(err) });
  }
};
