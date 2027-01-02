// Lays out a shop by what it sells: what stands where, where its people stand, and where one pays.
// What the real rooms look like is not known, so each is a usual shop of its kind. Frame: metres from the middle of the front; v goes in, u along it.
import { type RGB, rgb } from '../build/mesh.ts';
import { PIECES, type Piece, aircon } from '../home/pieces.ts';
import type { Stuff } from '../home/paint.ts';
import { ark, bookcase, shabbat } from './chabad.ts';
import { type Dish, type Pack, cart, cooler, counter, gondola, greens, line, menu, shelf, till, wood } from './goods.ts';
import { benchPress, bike, bookTable, dumbbells, files, highTable, kidsShelf, mats, mirror, popcorn, screenDoor, tower, treadmill } from './leisure.ts';
import { bagWall, bottles, cash, couchBed, desk, figure, flowers, frames, gadgets, ironing, mirrorSeat, pots, rail, sacks, stools, studio, table, tanks, waiting, washBasin, washers } from './service.ts';

/** One entry of data/facts/shoprooms.json. */
export interface ShopRoom { name: string; kind: string; x: number; y: number; nx: number; ny: number; base: number; /** The glass front: from and to along u, and its height. */ f0: number; f1: number; h: number; /** The room. */ from: number; to: number; deep: number }
/** Place of the middle of its back, quarter turns it looks (0 in, 1 along u, 2 to the front, 3 against u), the piece, height it hangs at. */
export type Thing = [number, number, number, Piece, number?];
export interface Layout { things: Thing[]; /** Where somebody serves, and the quarter turns he looks. */ staff: [number, number, number][]; /** In front of it one buys. */ pay: [number, number]; floor: Stuff; walls: RGB; accent: RGB }

const EDGE = 0.22, air: Piece = { w: 0.95, d: 0.24, h: 0.3, make: (q) => aircon(q, 0) };

class Floor {
  readonly things: Thing[] = [];
  readonly l: number; readonly r: number; readonly back: number; readonly mid: number; readonly wide: number;
  constructor(s: ShopRoom) { this.l = s.from + EDGE; this.r = s.to - EDGE; this.back = s.deep - EDGE; this.mid = (this.l + this.r) / 2; this.wide = this.r - this.l; }
  put(u: number, v: number, turn: number, p: Piece, up?: number) { this.things.push(up === undefined ? [u, v, turn, p] : [u, v, turn, p, up]); }
  /** As many pieces of `w` metres as fit along a wall, one beside the other. */
  wall(side: 'l' | 'r' | 'b', from: number, to: number, w: number, make: (i: number, w: number) => Piece, up?: number) {
    const n = Math.floor((to - from) / w + 0.02); if (n < 1) return 0; const e = Math.min(w * 1.25, (to - from) / n);
    for (let i = 0; i < n; i++) { const t = from + ((to - from) * (i + 0.5)) / n, p = make(i, e); if (side === 'b') this.put(t, this.back, 2, p, up); else this.put(side === 'l' ? this.l : this.r, t, side === 'l' ? 1 : 3, p, up); }
    return n;
  }
}

const PALE = { c: rgb('#d9d5cc'), look: 'tiles', gloss: 0.35 } as Stuff, GREY = { c: rgb('#a9a8a4'), look: 'tiles', gloss: 0.3 } as Stuff, DARK = { c: rgb('#6a625a'), look: 'tiles', gloss: 0.3 } as Stuff, boards = (c: string): Stuff => ({ c: rgb(c), look: 'planks', gloss: 0.25 });

/** A counter across the back, room behind it for who serves and for the working line on the wall. */
function served(f: Floor, dish: Dish, second: Dish, working: string, look: { counter: string; menu?: [string, string, string] }): Layout['staff'] {
  // A small corner shop: the counter along the left wall.
  if (f.back < 3.4) { const l = f.back - 0.6; f.put(f.l + 0.62, f.back - l / 2, 1, counter(l - 0.75, dish, look.counter, second)); f.things[0][1] = f.back - (l - 0.75) / 2; f.put(f.l + 0.55, f.back - l + 0.35, 1, till(0.7, look.counter)); if (look.menu) f.put(f.l + 0.01, f.back - l / 2, 1, menu(l - 0.3, ...look.menu), 1.75); return [[f.l + 0.32, f.back - l + 0.4, 1]]; }
  const room = Math.min(1.75, f.back * 0.32), v = f.back - room, n = Math.max(1, Math.floor(f.wide / 0.7)), row = working.padEnd(n, 't').slice(0, n), gap = 0.8, w = Math.max(1.1, f.wide - gap), t = Math.min(1, w * 0.36), c = w - t - 0.04;
  f.put(f.mid, f.back, 2, line(row)); if (look.menu) f.put(f.mid, f.back - 0.02, 2, menu(Math.min(f.wide - 0.4, 3.6), ...look.menu), /[gfwo]/.test(row) ? 2.42 - 0.35 : 1.75);
  // Counter against the left wall, the till at its end, and a way through on the right.
  f.put(f.l + c / 2, v, 2, counter(c, dish, look.counter, second)); f.put(f.l + c + 0.04 + t / 2, v - 0.08, 2, till(t, look.counter));
  return [[f.l + c + t / 2, v + 0.42, 2]];
}
/** Tables in rows between the door and the counter. */
function tables(f: Floor, from: number, to: number, top: string, seat: string) {
  const rows = Math.floor((to - from) / 2); for (let i = 0; i < rows; i++) { const v = from + 0.1 + i * ((to - from) / rows); for (const s of [-1, 1]) { const edge = s < 0 ? f.l : f.r, free = Math.abs(edge) - 0.62; if (free < 0.75) continue; const big = free > 1.35; f.put(edge - s * (big ? 0.68 : 0.42), v, 0, table(big ? 4 : 2, top, seat)); } }
}

export function layout(s: ShopRoom): Layout {
  const f = new Floor(s), k = s.kind, out: Layout = { things: f.things, staff: [], pay: [0, 2], floor: PALE, walls: rgb('#dedad0'), accent: rgb('#d8cdbb') }, B = f.back;
  const pays = (v: number) => { const a = out.staff[0]; out.pay = !a ? [0, v] : a[2] === 1 ? [a[0] + 1.75, a[1]] : [a[0], v]; };
  const market = (left: Pack[], right: Pack[], rows: [Pack, Pack][]) => {
    // Shelves on both walls, rows between them, fridges at the back, tills beside the door.
    f.wall('l', 2.1, B - 0.1, 1.2, (i, w) => shelf(w, left[i % left.length])); f.wall('r', 0.5, B - 0.9, 1.2, (i, w) => shelf(w, right[i % right.length])); f.wall('b', f.l + 0.5, f.r - 0.1, 1.4, (i, w) => cooler(w, i % 2 ? 'milk' : 'drinks'));
    const a = f.l + 0.55, b = f.r - 0.55, n = Math.floor((b - a - 1.05) / 2), long = B - 0.8 - 1.2 - 2.9; if (long > 1) for (let i = 0; i < n; i++) { const u = a + ((b - a) * (i + 0.5)) / n, m = Math.max(1, Math.round(long / 1.4)); for (let j = 0; j < m; j++) { const [x, y] = rows[(i + j) % rows.length]; f.put(u - 0.45, 2.9 + (long * (j + 0.5)) / m, 1, gondola(long / m, x, y)); } }
    // The till to the left of the door looks along the front.
    const u = f.l < -2.2 ? -1.55 : f.l + 1.0; f.put(u - 0.35, 1.25, 1, till(1.5, '#white', true)); out.staff = [[u - 0.72, 1.45, 1]]; out.pay = [u + 0.65, 1.4];
  };
  switch (k) {
    case 'super': market(['food', 'jars', 'food', 'wine'], ['clean', 'care', 'food'], [['food', 'jars'], ['drinks', 'food'], ['clean', 'food']]); if (f.r > 1.6) f.put(f.r - 0.75, 0.28, 0, cart()); if (f.r > 2.3) f.put(f.r - 1.35, 0.28, 0, cart()); out.floor = PALE; break;
    case 'greens': { out.floor = GREY; f.wall('l', 2.1, B - 1, 1.5, (_, w) => greens(w)); f.wall('r', f.r > 2.4 ? 0.5 : 2.1, B - 1, 1.5, (_, w) => greens(w)); f.wall('b', f.l + 1, f.r - 1, 1.4, (i, w) => (i % 2 ? cooler(w, 'milk') : shelf(w, 'jars')));
      if (f.wide > 6) for (let v = 3; v < B - 2.6; v += 2) for (const o of [-1, 1]) f.put(f.mid, v, o > 0 ? 1 : 3, greens(1.8, 2)); const u = f.l < -2.2 ? -1.55 : f.l + 1; f.put(u - 0.35, 1.25, 1, till(1.3, '#8a6848')); out.staff = [[u - 0.72, 1.35, 1]]; out.pay = [u + 0.65, 1.3]; break; }
    case 'pharm': { out.floor = { ...PALE, c: rgb('#e6e6e2') }; out.accent = rgb('#3a7fb5'); f.wall('l', 1, B - 1.6, 1.2, (i, w) => shelf(w, i % 2 ? 'clean' : 'care')); f.wall('r', 0.6, B - 1.6, 1.2, (_, w) => shelf(w, 'care')); f.wall('b', f.l, f.r, 1.2, (i, w) => shelf(w, i % 2 ? 'care' : 'food', 2.1, 7, 0.3));
      const n = Math.floor((f.wide - 2.1) / 2), long = Math.min(3.4, B - 5.6); if (long > 0.9) for (let i = 0; i < n; i++) f.put(f.l + 1 + ((f.wide - 2) * (i + 0.5)) / n - 0.45, 2.4 + long / 2, 1, gondola(long, 'care', i % 2 ? 'clean' : 'care')); f.put(f.mid, B - 1.35, 2, till(Math.min(3.4, f.wide - 1.6), '#white')); out.staff = [[f.mid, B - 0.92, 2], [f.mid + 0.9, B - 0.92, 2]]; pays(B - 2.6); break; }
    case 'cafe': case 'juice': case 'sweets': { const j = k === 'juice', w = k === 'sweets'; out.floor = boards('#a8845c'); out.walls = rgb(j ? '#d9dcc8' : w ? '#e6d2d4' : '#dcd2c0'); out.accent = rgb(j ? '#7c9c4a' : w ? '#d592a2' : '#5b6b5a');
      out.staff = served(f, w ? 'sweet' : j ? 'salad' : 'cake', w ? 'cake' : 'bread', j ? 'bbsb' : 'ccso', { counter: j ? '#7c9c4a' : w ? '#c98a98' : '#6b4c34', menu: ['#2a2622', '#f0e6cf', '#e0a23c'] }); pays(B - 3.2); tables(f, 0.5, B - 3.6, '#b08a5e', w ? '#c98a98' : '#4a5a4c'); if (f.l < -1.9) f.put(f.l + 0.05, 0.9, 1, PIECES.plant); break; }
    case 'bakery': out.floor = { ...DARK, c: rgb('#b49a7c') }; out.walls = rgb('#e0d4bd'); out.staff = served(f, 'bread', 'cake', 'oosct', { counter: '#8a5c38', menu: ['#3a2a20', '#f4e6c8', '#e8b04a'] }); pays(B - 3.2); f.wall('l', 1.2, B - 3, 1.2, (_, w) => bread(w)); tables({ ...f, l: 0, put: f.put.bind(f) } as unknown as Floor, 0.5, B - 3.6, '#b98f5e', '#7a5a3c'); break;
    case 'deli': case 'meat': { const m = k === 'meat'; out.floor = GREY; out.accent = rgb(m ? '#8a2f2a' : '#5c7a4a'); out.staff = served(f, m ? 'meat' : 'salad', m ? 'meat' : 'fish', m ? 'ggsft' : 'ofst', { counter: m ? '#4a2f26' : '#6a5a42', menu: ['#23262a', '#f0e6cf', '#d8553a'] }); pays(B - 3.2); if (m) tables(f, 0.5, B - 3.6, '#6a4630', '#3a2a24'); else { f.wall('l', 1, B - 3, 1.2, (i, w) => (i % 2 ? shelf(w, 'jars') : cooler(w, 'milk'))); f.wall('r', 1, B - 3, 1.2, (i, w) => shelf(w, i % 2 ? 'food' : 'wine')); } break; }
    case 'rest': case 'grill': case 'pizza': case 'falafel': case 'burger': case 'sushi': { const T: Record<string, [Dish, Dish, string, string, string, string]> = { rest: ['salad', 'meat', 'ogfs', '#6b4c34', '#8a5f3e', '#3a3d40'], grill: ['salad', 'meat', 'wgfs', '#9a3a2a', '#9a7048', '#8a2f26'], pizza: ['pizza', 'salad', 'ppst', '#8a3a28', '#b58a5a', '#a8442e'], falafel: ['falafel', 'salad', 'ffst', '#4f7a3c', '#c9a878', '#4f7a3c'], burger: ['salad', 'falafel', 'ggfs', '#2a2c30', '#7a5436', '#26282b'], sushi: ['fish', 'fish', 'tsft', '#2a2624', '#3a2c24', '#1f2022'] }, [a, b, l, c, top, seat] = T[k];
      out.floor = k === 'sushi' ? DARK : k === 'rest' ? boards('#8f6a48') : GREY; out.walls = rgb(k === 'sushi' ? '#cfc5b2' : '#ddd5c4'); out.accent = rgb(c); out.staff = served(f, a, b, l, { counter: c, menu: ['#1f2124', '#f4ead2', k === 'falafel' ? '#8fc05a' : '#e8a03a'] }); pays(B - 3.2); tables(f, 0.5, B - 3.6, top, seat); if (B > 4) f.put(f.r, B - 2.9, 3, cooler(0.7)); break; }
    case 'bar': { out.floor = boards('#5f432e'); out.walls = rgb('#4a3f3a'); out.accent = rgb('#3a2c28'); const w = f.wide - 0.9; f.put(f.l + w / 2, B, 2, bottles(w), 0.9); f.put(f.l + w / 2, B - 0.02, 2, line('t'.repeat(Math.max(1, Math.floor(w / 0.7))))); f.put(f.l + w / 2, B - 1.5, 2, till(w, '#5a3c28')); f.put(f.l + w / 2, B - 2.45, 0, stools(Math.floor(w / 0.65))); out.staff = [[f.l + w / 2, B - 1.05, 2]]; out.pay = [f.l + w - 0.2, B - 2.9]; tables(f, 0.4, B - 3.4, '#4a3324', '#2a2422'); break; }
    case 'barber': out.floor = GREY; out.accent = rgb('#2f3336'); f.wall('l', 1.7, B - 1.5, 1.25, () => mirrorSeat()); f.wall('r', 2.6, B - 1.2, 1.25, () => mirrorSeat()); if (B < 5) { f.wall('b', f.l, f.r - 0.8, 1.2, () => mirrorSeat()); f.put(f.r - 0.38, B, 2, washBasin()); } else for (let u = f.l + 0.5; u < f.r - 0.4; u += 0.9) f.put(u, B, 2, washBasin()); if (f.r > 1.2) f.put(f.r, 1.6, 3, waiting(2, '#3a3d42')); f.put(f.l + 1.15, 0.25, 0, till(1.1, '#3a3d42')); out.staff = [[f.l + 1.15, B < 5 ? 1.35 : 2.35, B < 5 ? 1 : 3]]; out.pay = [0.3, B < 5 ? 1.5 : 2.2]; break;
    case 'laundry': out.floor = PALE; out.accent = rgb('#3f8ab0'); f.wall('l', 1.9, B - 0.2, 1.56, () => washers(2)); f.wall('b', f.l + 1, f.r - 0.3, 1.5, (_, w) => rail(w, true)); f.put(f.r - 0.05, B - 1.9, 3, ironing()); f.wall('r', 1.9, B - 2.7, 1.3, (_, w) => rail(w, true)); f.put(0.25, 3, 2, till(1.5, '#3f8ab0')); out.staff = [[0.25, 3.45, 2]]; out.pay = [0.25, 1.75]; break;
    case 'fashion': case 'bags': { const b = k === 'bags'; out.floor = boards('#c2a37c'); out.accent = rgb('#c9b6a2'); f.wall('l', 1, B - 1, 1.5, (i, w) => (b || i % 2 ? bagWall(w) : rail(w))); f.wall('r', 1, B - 1, 1.5, (i, w) => (b && i % 2 === 0 ? bagWall(w) : rail(w, false, 1.05))); for (const [u, c, l] of [[s.f0 + 0.35, '#b84a44', '#2f3d52'], [s.f1 - 0.35, '#e6dccb', '#6a7a5c']] as const) if (Math.abs(u) > 0.85) f.put(u, 0.3, 0, figure(c, l)); if (B > 4.6) f.put(f.mid, 2.6, 0, b ? shoeTable() : foldTable()); f.put(f.mid, B - 1, 2, till(1.5, '#b99a78')); out.staff = [[f.mid, B - 0.5, 2]]; pays(B - 2.2); f.wall('b', f.l + 0.2, f.r - 0.2, 1.6, (_, w) => frames(w, 1), 1.4); break; }
    case 'photo': out.floor = GREY; out.accent = rgb('#4a4f55'); if (B < 5) f.put(f.l + 0.9, B, 2, studio(1.7, 2.1)); else f.put(f.mid, B, 2, studio(Math.min(3.2, f.wide - 0.2))); f.wall('l', 0.8, B - 3, 1, (_, w) => frames(w, 3), 0.8); f.put(f.r - 0.05, 1.55, 3, till(1.3, '#3a3d42')); out.staff = [[f.r - 0.3, 1.55, 3]]; f.things[f.things.length - 1][0] = f.r - 0.55; out.pay = [Math.max(-0.2, f.r - 1.9), 1.55]; f.wall('r', 0.9, 2.3, 1.2, (_, w) => frames(w, 2), 1.3); break;
    case 'florist': out.floor = GREY; out.accent = rgb('#7f9a68'); f.wall('l', 0.8, B - 1, 1.3, (_, w) => flowers(w)); f.wall('r', 0.9, B - 1.9, 1.3, (i, w) => (i % 2 ? shelf(w, 'toys') : pots(w))); f.wall('b', f.l + 0.1, f.r - 0.1, 1.3, (i, w) => (i % 2 ? shelf(w, 'toys') : pots(w))); f.put(f.mid + 0.3, B - 1.05, 2, till(1.6, '#8a6848')); out.staff = [[f.mid + 0.3, B - 0.6, 2]]; pays(B - 2.3); break;
    case 'toys': case 'tech': { const t = k === 'tech'; out.floor = t ? GREY : boards('#b5956c'); out.accent = rgb(t ? '#3a4a5c' : '#e0a24a'); f.wall('l', 0.9, B - 0.9, 1.2, (i, w) => shelf(w, t ? (i % 2 ? 'tech' : 'food') : i % 3 === 2 ? 'clean' : 'toys')); f.wall('r', 0.9, B - 0.9, 1.2, (_, w) => shelf(w, t ? 'tech' : 'toys')); f.wall('b', f.l + 0.4, f.r - 0.4, 1.2, (_, w) => shelf(w, t ? 'tech' : 'jars')); if (f.wide > 4.4) f.put(f.mid - (t ? 0 : 0.45), t ? 2.4 : 3, t ? 0 : 1, t ? gadgets(1.8) : gondola(1.9, 'toys', 'care')); f.put(f.mid, B - 1.25, 2, till(1.6, t ? '#2f3338' : '#a87a48')); out.staff = [[f.mid, B - 0.8, 2]]; pays(B - 2.5); break; }
    case 'pets': out.floor = GREY; out.accent = rgb('#5a8a5c'); f.wall('l', 1, B - 1, 1.25, (i, w) => (i % 2 ? sacks(w, 6) : shelf(w, 'pets'))); f.wall('r', 1, B - 1.2, 1.25, (_, w) => shelf(w, 'pets')); f.wall('b', f.l + 1, f.r - 1, 1.6, (_, w) => tanks(w)); if (f.wide > 6) for (const o of [-1, 1]) f.put(o * f.wide * 0.19 + f.mid - 0.45, 3.75, 1, gondola(2, 'pets', 'pets')); f.put(f.l + 1.35 > -0.9 ? f.r - 1.05 : -1.6, 0.9, 0, till(1.3, '#5a8a5c')); { const u = f.things[f.things.length - 1][0]; out.staff = [[u, 0.5, 0]]; out.pay = [u, 2.15]; } break;
    case 'gym': {
      // The running machines look out through the glass, towers and weights behind them, mirrors on the back wall; whoever welcomes one sits beside the door.
      out.floor = { c: rgb('#4a4c4f'), look: 'linen' }; out.walls = rgb('#56585c'); out.accent = rgb('#2c2e31'); for (let u = 2.1, i = 0; u < f.r - 0.5; u += 1.02, i++) f.put(u, 0.5, 0, i > 8 ? bike() : treadmill());
      f.wall('b', f.l + 0.2, f.r - 0.2, 2.4, (_, w) => mirror(w - 0.04), 0.25); f.wall('b', 1.5, 7.5, 1.9, (_, w) => dumbbells(w)); f.put(f.r, 4.5, 3, tower()); f.put(f.r, 6, 3, tower('#2c4a78')); f.put(f.r, 7.5, 3, tower());
      for (let i = 0; i < 4; i++) f.put(2.9 + i * 2.4, 4.1, 0, i % 2 ? benchPress() : tower('#2b2d30')); f.put(f.r - 3.8, B - 2.2, 0, mats(3.4, 1.7)); f.put(f.l, B - 1.2, 1, tower()); f.put(f.l, B - 2.7, 1, tower('#2c4a78'));
      f.put(f.l + 1.1, 2.9, 2, till(1.8, '#26282b')); out.staff = [[f.l + 1.1, 3.4, 2], [6.2, 6.7, 0]]; out.pay = [f.l + 1.3, 1.6]; f.put(f.l + 0.3, 0.3, 0, PIECES.plant); break; }
    case 'books': out.floor = boards('#a8845c'); out.walls = rgb('#e6dcc8'); out.accent = rgb('#3a6a52'); f.wall('l', 1.3, B - 0.1, 1.1, (_, w) => bookcase(w)); f.wall('r', 2.1, B - 0.1, 1.1, (_, w) => bookcase(w)); f.wall('b', f.l + 0.45, f.r - 0.45, 1, (_, w) => bookcase(w)); f.put(f.r, 1.35, 3, kidsShelf(1.1));
      f.put(f.mid - 0.1, 1.55, 0, bookTable(Math.min(1.3, f.wide - 1.9))); f.put(f.mid + 0.1, B - 1.3, 2, till(1.2, '#8a6848')); out.staff = [[f.mid + 0.1, B - 0.75, 2]]; out.pay = [f.mid + 0.1, B - 2.35]; break;
    case 'office': out.floor = { ...PALE, c: rgb('#c9c6be') }; out.walls = rgb('#e9e6dd'); out.accent = rgb('#4f6f78'); f.put(f.mid, B - 0.6, 2, desk(Math.min(1.5, f.wide - 0.9), '#a88058', 1)); out.staff = [[f.mid, B - 0.95, 2]]; out.pay = [f.mid, Math.max(0.9, B - 3.2)]; f.wall('b', f.l, f.r, 1, (_, w) => files(w)); f.put(f.r, B - 3.1, 3, waiting(2, '#4f6f78')); f.wall('l', 1, B - 2.6, 1.2, (_, w) => frames(w, 2), 1.2); break;
    case 'cinema': { const w = Math.min(4.2, f.wide * 0.45); out.floor = { c: rgb('#6a3a2c'), look: 'linen' }; out.walls = rgb('#c9783f'); out.accent = rgb('#8a3c26'); f.put(f.l + w / 2 + 0.6, B - 1.5, 2, popcorn(w)); f.put(f.l + w / 2 + 0.6, B, 2, shelf(w, 'drinks', 1.9)); out.staff = [[f.l + w + 0.1, B - 0.95, 2], [f.l + 1.8, B - 0.95, 2]]; out.pay = [f.l + w + 0.1, B - 2.9];
      f.put(f.r, B - 1.4, 3, screenDoor()); f.put(f.r, B - 3.8, 3, screenDoor()); f.put(f.r - 1.5, B, 2, screenDoor()); for (const [u, v] of [[-4.9, 1], [-2.4, 1], [-3.7, 3.1]]) f.put(u, v, 0, highTable()); f.put(f.l, 3.6, 1, waiting(4, '#8a3c26')); f.put(f.l + 0.3, 0.35, 0, PIECES.plant); break; }
    case 'chabad': { out.floor = boards('#a8845c'); out.walls = rgb('#e8e2d2'); out.accent = rgb('#22306e'); f.wall('l', 1.5, B - 0.4, 1.3, (_, w) => bookcase(w)); f.wall('r', 1.5, B - 0.4, 1.3, (_, w) => bookcase(w)); f.put(f.mid, B, 2, ark()); const long = Math.min(2.6, B - 3.2); f.put(f.mid - 0.9, 1.75 + long / 2, 1, shabbat(long)); out.pay = [f.mid, B - 1]; break; }
    case 'bank': out.floor = { ...PALE, look: 'marble', gloss: 0.5 }; out.accent = rgb('#2c4a78'); for (let u = f.l + 1.1, i = 0; u < f.r - 0.8; u += 2.2, i++) { f.put(u, B - 0.15, 2, desk(1.5)); out.staff.push([u, B - 0.45, 2]); if (i > 1) break; } pays(B - 2.6); f.put(f.l + 0.02, 1.6, 1, cash()); f.put(f.l + 0.02, 2.5, 1, cash()); f.put(f.r, 2.2, 3, waiting(3, '#2c4a78')); break;
    case 'clinic': out.floor = { ...PALE, c: rgb('#cdd3d4') }; out.accent = rgb('#6fa8b0'); f.put(f.mid, B - 2.9 > 2.6 ? B - 2.9 : B - 1.2, 2, till(Math.min(2.6, f.wide - 2), '#white')); { const v = f.things[0][1]; out.staff = [[f.mid, v + 0.45, 2]]; pays(v - 1.25); } f.wall('l', 1, B - 3.2, 1.7, () => waiting(3)); f.wall('r', 1, B - 3.2, 1.7, () => waiting(3)); f.put(f.l + 1.05, B, 2, couchBed()); f.put(f.r - 0.8, B - 0.1, 2, shelf(1.2, 'care')); f.put(f.l + 0.35, 0.3, 0, PIECES.plant); break;
    default: out.staff = served(f, 'salad', 'bread', 'ts', { counter: '#8a6848' }); pays(B - 3.2);
  }
  f.put(f.l, Math.min(B - 1, 1.2), 1, air, Math.min(s.h, 2.6) - 0.35);
  return out;
}

/** Bread in baskets on the wall. */
const bread = (w: number): Piece => ({ w, d: 0.5, h: 1.9, make(q) { const m = wood('#8a6038'), n = Math.max(1, Math.round(w / 0.55)); q.box(0, 0, 0.012, w, 1.9, 0.02, wood('#a87c4e'), 'fx'); for (const s of [-1, 1]) q.box(s * (w / 2 - 0.015), 0, 0.25, 0.03, 1.9, 0.5, m); for (let j = 0; j < 4; j++) { const y = 0.3 + j * 0.4; q.box(0, y, 0.25, w, 0.025, 0.48, m); for (let i = 0; i < n; i++) { const x = (i + 0.5 - n / 2) * (w / n); q.box(x, y + 0.025, 0.27, w / n - 0.05, 0.09, 0.4, { c: rgb('#b39468'), look: 'wicker' }, 'lrfk'); const k = q.fine ? 4 : 2; for (let a = 0; a < k; a++) q.soft(x + (a + 0.5 - k / 2) * ((w / n - 0.1) / k), y + 0.08, 0.27, (w / n - 0.12) / k, 0.1, 0.34, 0.045, { c: rgb(['#b9793a', '#c98f4c', '#8f5a2c', '#d9ab68'][(i + j) % 4]) }, 0, 0.01); } } } });
const foldTable = (): Piece => ({ w: 1.5, d: 0.8, h: 0.95, make(q) { q.box(0, 0.76, 0.4, 1.5, 0.04, 0.8, wood('#b48c60')); q.legs(1.4, 0.7, 0.4, 0.76, 0.05, wood('#8a6440')); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < (q.fine ? 4 : 1); k++) q.soft(-0.54 + i * 0.36, 0.8 + k * 0.035, 0.22 + j * 0.36, 0.28, q.fine ? 0.036 : 0.14, 0.27, 0.015, { c: rgb(['#2f3d52', '#e6dccb', '#b84a44', '#8a9fb0', '#6a7a5c'][(i + j * 2 + k) % 5]), look: 'cloth' }, 0, 0); } });
const shoeTable = (): Piece => ({ w: 1.3, d: 0.7, h: 0.9, make(q) { bagWall(1.3, 0.9).make(q, null as never); } });
