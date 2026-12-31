// Garden plants: White City's bushes and modelled plants, each with the kind and colour of its row in data/facts/plants.json.
import type { Tile } from '../schema.gen.ts';
import ROWS from '../../../data/facts/plants.json' with { type: 'json' };
import type { Items } from './mesh.ts';
import { bytes } from './mesh.ts';

export interface PlantRow { kind: string; leaf: number[]; flower: number[]; /** Part of the flowers that is open. */ share: number; /** Cell of the plant picture with the leaves. */ cell: number; /** Usual width and height of a bush; the others are modelled plants. */ bush?: number[]; /** Cell and corners of the flower in the plant picture. */ head?: number[] }
export const PLANT_ROWS = ROWS as PlantRow[];
/** Bytes per plant in the map file, and the size one step stands for. */
const RECORD = 10, SIZE = 0.03;

/** A bush this high is a thing you bump into: metres, the share of its width that is wood, and how high that goes. */
const WOODY = { from: 1, wood: 0.25, high: 1.6 };
const STIFF = new Set(['agave', 'cycad', 'sabra', 'yucca']);

/** `posts`: solid round things, see BuiltTile. */
export function plants(t: Tile, items: Items, posts: number[]) {
  const raw = bytes(t.plants), v = new DataView(raw.buffer);
  for (let o = 0; o < raw.length; o += RECORD) {
    const at = (k: number) => v.getInt16(o + k * 2, true) / 100, row = raw[o + 9], r = PLANT_ROWS[row];
    const x = t.x0 + at(0), y = t.y0 + at(1), z = at(2), turn = (raw[o + 6] / 256) * 2 * Math.PI, w = raw[o + 7] * SIZE, h = raw[o + 8] * SIZE;
    // The colour of the placed object carries the number of its row.
    const put = (model: string, up: number) => items.put(model, x, y, z + up, turn, w, h, w, 0, [row, 0, 0]);
    if (h >= WOODY.from && (r.bush || STIFF.has(r.kind))) posts.push(x, z, -y, WOODY.wood * w, Math.min(WOODY.high, h));
    if (!r.bush) { put('plant_' + r.kind, -0.01); continue; }
    // A tall bush stands on its foot, not half in the ground.
    const [bw, bh] = r.bush, up = (bh - 1) * 0.35 * (h / bh) + 0.1 * (w / bw) + (r.kind === 'bougainvillea' ? (0.9 * w) / bw : 0);
    put('bush', up); put('coat_' + r.kind, up);
  }
}
