// Map worker: fetches a tile, or the distant copy of the town, and builds it away from the drawing thread.
import type { FarTown, Tile, WorldIndex } from './schema.gen.ts';
import { buildFar, farTransfers } from './build/far.ts';
import { buildTile, transfers } from './build/tile.ts';
import { buildHome, homeTransfers } from './home/home.ts';
import type { Home } from './home/plan.ts';
import { buildMall, mallTransfers } from './mall/mall.ts';

export interface TileRequest { key: string; url: string; treeKinds: string[]; far?: undefined; home?: undefined }
export interface FarRequest { far: { index: WorldIndex; block: number; land: number }; url: string; home?: undefined }
/** The inside of one house; `fine` for devices that can draw it in full, `shades` for those that draw the shadows of furniture. */
export interface HomeRequest { home: Home; fine: boolean; shades: boolean }

self.onmessage = async (e: MessageEvent<TileRequest | FarRequest | HomeRequest>) => {
  const q = e.data;
  if (q.home) {
    try { const inside = q.home.mall ? buildMall(q.fine, q.shades) : buildHome(q.home, q.fine, q.shades); self.postMessage({ inside }, { transfer: [...homeTransfers(inside), ...(inside.mall ? mallTransfers(inside.mall) : [])] }); } catch (err) { self.postMessage({ closed: q.home.id, error: String(err) }); }
    return;
  }
  const key = q.far ? '' : q.key;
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
