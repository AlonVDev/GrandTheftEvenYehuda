// Links between the game and the data map (/map): each opens the other at one satellite tile, in the tab that already
// shows it when there is one. The tile stands after the # so that an open page moves there without loading again.
import { lonLatToTile, tileCorner, toLonLat } from './geo.ts';

export type Tile = readonly [x: number, y: number];
/** Zoom of the saved satellite photos: tiles of about 32 m. */
const ZOOM = 20;
/** Names of the two tabs. */
export const TAB = { game: 'gtey-game', map: 'gtey-map' } as const;

/** The tile a place lies in, map metres (y north). */
export function tileAt(x: number, y: number): Tile { const [tx, ty] = lonLatToTile(...toLonLat(x, y), ZOOM); return [Math.floor(tx), Math.floor(ty)]; }
/** Corners of a tile in map metres, from the north-west on clockwise. */
export const tileRing = ([x, y]: Tile) => [tileCorner(x, y, ZOOM), tileCorner(x + 1, y, ZOOM), tileCorner(x + 1, y + 1, ZOOM), tileCorner(x, y + 1, ZOOM)];
export const tileMiddle = ([x, y]: Tile) => tileCorner(x + 0.5, y + 0.5, ZOOM);

const hash = (t: Tile) => `#tile=${t.join('/')}`;
export const gameLink = (base: string, t: Tile) => base + hash(t);
export const mapLink = (base: string, t: Tile) => `${base}map/${hash(t)}`;

export function readTile(text: string): Tile | null {
  const m = text.match(/^#tile=(\d{1,7})\/(\d{1,7})$/), t = m && ([Number(m[1]), Number(m[2])] as const);
  return t && Math.max(...t) < 2 ** ZOOM ? t : null;
}

/** The tile this page was sent to. It is taken out of the address, so the same tile can be sent again. */
export function takeTile(): Tile | null {
  const t = readTile(location.hash);
  if (t) history.replaceState(null, '', location.pathname + location.search);
  return t;
}
