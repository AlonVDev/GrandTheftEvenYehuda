// What stands in shops: shelves and fridges full of goods, show cases, tills. Drawn in code like the furniture of houses; no real brand is on anything.
import { rgb, shade } from '../build/mesh.ts';
import type { Maker } from '../home/maker.ts';
import type { Stuff } from '../home/paint.ts';
import { handle, sink } from '../home/parts.ts';
import type { Piece } from '../home/pieces.ts';
import { BLACK, LEG, S, STEEL, TOP, WHITE } from '../home/stuff.ts';

export const luck = (n: number) => () => (n = (n * 16807) % 2147483647) / 2147483647;
export const wood = (c: string, tone = 1): Stuff => ({ c: shade(rgb(c), tone), look: 'wood', gloss: 0.15 });
const mix = (...c: string[]) => c.map((q) => S(q, undefined, 0.25));
/** Colours of what lies on a shelf. */
const PACK = {
  food: mix('#c8402f', '#e0a63a', '#2f6b4a', '#f0ead8', '#3a5f9a', '#8c3b52', '#d9772e', '#6a8f4c'), drinks: mix('#b8342c', '#e58a2a', '#3f8c55', '#2c5f9e', '#e9e5da', '#5b3a24', '#d9c34a'), milk: mix('#f4f4f0', '#e8eef4', '#cfe0ee', '#f2e6c8', '#dfe8da'),
  clean: mix('#3a8ec2', '#e7e36a', '#e9edf0', '#56a86b', '#d06aa0', '#7a5fb0'), care: mix('#f2f2f0', '#d8e6ea', '#e7c8cf', '#8fb7b2', '#efe3cc', '#9a86b8'), toys: mix('#e2483a', '#f2b632', '#3a86d0', '#55ad5a', '#e87fb0', '#7c5cc0', '#f4f0e6'),
  pets: mix('#b5713a', '#3f7f5c', '#d7b25a', '#34597f', '#a83c34', '#ece4d2'), tech: mix('#2a2c30', '#e9eaec', '#4a4e55', '#c9ccd0', '#35506e'), wine: mix('#2d3b26', '#4a1f24', '#c9b46a', '#3a2a1c', '#7d8f6a'), jars: mix('#a5522c', '#c99a3a', '#5c6e35', '#8a2f2a', '#d8c9a2'),
} as const;
export type Pack = keyof typeof PACK;
const TALL: Partial<Record<Pack, 1>> = { drinks: 1, wine: 1, clean: 1, care: 1, milk: 1 };
const WARE = S('#e6e7e5', undefined, 0.2), TAG = S('#f4f1e2');

/** One row of goods from x0 to x1, its front at z; `to`: 1 looks out along z, -1 the other way. */
function row(q: Maker, r: () => number, x0: number, x1: number, y: number, z: number, high: number, deep: number, what: Pack, to = 1) {
  const c = PACK[what], tall = TALL[what]; let x = x0;
  while (x < x1 - 0.05) {
    // A kind of thing stands a few times beside each other.
    const m = c[Math.floor(r() * c.length)], w = Math.min(x1 - x, tall ? 0.065 + r() * 0.05 : 0.09 + r() * 0.13), h = high * (0.55 + r() * 0.35), n = Math.min(Math.floor((x1 - x) / w), q.fine ? 2 + Math.floor(r() * 3) : 99), sides = to > 0 ? 'lrtfx' : 'lrtkx';
    // On a phone the whole group is one block.
    if (!q.fine) { const g = Math.min(x1 - x, w * 4); q.box(x + g / 2, y, z - (to * deep) / 2, g - 0.02, h, deep, m, to > 0 ? 'tfx' : 'tkx'); x += g; continue; }
    for (let i = 0; i < n; i++, x += w) {
      if (r() < 0.04) continue;
      const back = r() * 0.03;
      if (tall) { q.round(x + w / 2, y, z - to * (w / 2 + back), w * 0.44, h * 0.72, m, w * 0.42, true); q.round(x + w / 2, y + h * 0.72, z - to * (w / 2 + back), w * 0.2, h * 0.24, r() > 0.5 ? WHITE : m, w * 0.16); } else { q.box(x + w / 2, y, z - to * (deep / 2 + back), w - 0.006, h, deep, m, sides); q.box(x + w / 2, y + h * 0.3, z - to * (back - 0.0015), w * 0.7, h * 0.32, 0.002, TAG, to > 0 ? 'fx' : 'kx'); }
    }
  }
}
const ends = (q: Maker, w: number, h: number, d: number, z: number, m: Stuff) => { for (const s of [-1, 1]) q.box((s * (w - 0.03)) / 2, 0, z, 0.03, h, d, m); };

/** Shelves against a wall. */
export const shelf = (w: number, what: Pack, h = 2, rows = 5, d = 0.42, m: Stuff = WARE): Piece => ({ w, d, h, make(q) {
  const r = luck(Math.round(w * 977 + h * 31 + what.length * 7 + rows)), f = (h - 0.16) / rows; q.box(0, 0, 0.01, w, h, 0.02, m, 'f'); ends(q, w, h, d, d / 2, m); q.box(0, 0, d / 2, w - 0.06, 0.1, d - 0.02, m, 'f');
  for (let i = 0; i < rows; i++) { const y = 0.1 + i * f; q.box(0, y, d / 2, w - 0.06, 0.025, d - 0.01, m, 'tfb'); q.box(0, y - 0.012, d + 0.002, w - 0.06, 0.036, 0.004, TAG, 'f'); row(q, r, -w / 2 + 0.05, w / 2 - 0.05, y + 0.025, d - 0.03, f - 0.06, d - 0.1, what); }
} });
/** Shelves in the middle of a shop, goods on both sides. */
export const gondola = (w: number, what: Pack, other: Pack = what, h = 1.5): Piece => ({ w, d: 0.9, h, make(q) {
  const r = luck(Math.round(w * 733 + what.length * 13 + other.length)), rows = 4, f = (h - 0.14) / rows; q.box(0, 0, 0.45, w, h, 0.03, WARE, 'fktx'); q.box(0, 0, 0.45, w - 0.02, 0.1, 0.84, WARE, 'fkx'); ends(q, w, h, 0.1, 0.45, WARE);
  for (let i = 0; i < rows; i++) for (const s of [-1, 1]) { const y = 0.1 + i * f, e = i ? 0.36 : 0.42; q.box(0, y, 0.45 + s * (e / 2), w - 0.06, 0.022, e, WARE, 'tfkb'); q.box(0, y - 0.012, 0.45 + s * e, w - 0.06, 0.034, 0.004, TAG, 'fkx'); row(q, r, -w / 2 + 0.05, w / 2 - 0.05, y + 0.022, 0.45 + s * (e - 0.02), f - 0.06, e - 0.08, s > 0 ? what : other, s); }
} });
/** A tall fridge with glass doors, lit inside. */
export const cooler = (w: number, what: Pack = 'drinks'): Piece => ({ w, d: 0.72, h: 2.05, make(q) {
  const r = luck(Math.round(w * 389 + what.length)), m = S('#d3d7d9', 'metal', 0.3), n = Math.max(1, Math.round(w / 0.7)), e = w / n; q.box(0, 0, 0.35, w, 0.16, 0.7, BLACK, 'lrf'); q.box(0, 1.9, 0.35, w, 0.15, 0.7, m, 'lrtbf'); ends(q, w, 1.9, 0.7, 0.35, m); q.box(0, 0.16, 0.02, w - 0.06, 1.74, 0.02, S('#f2f6f8', undefined, 0, 0.35), 'fx');
  for (let i = 0; i < 5; i++) { const y = 0.18 + i * 0.34; q.box(0, y, 0.33, w - 0.06, 0.015, 0.56, S('#dfe5e8', 'metal', 0.2), 'tfb'); row(q, r, -w / 2 + 0.06, w / 2 - 0.06, y + 0.015, 0.58, 0.28, 0.4, what); }
  for (let i = 0; i < n; i++) { const x = -w / 2 + e * (i + 0.5); for (const s of [-1, 1]) q.box(x + s * (e / 2 - 0.02), 0.16, 0.69, 0.035, 1.74, 0.03, LEG, 'lrfk'); q.box(x, 1.86, 0.69, e - 0.06, 0.035, 0.03, LEG, 'bfk'); q.box(x, 0.16, 0.69, e - 0.06, 0.035, 0.03, LEG, 'tfk'); handle(q, x + e / 2 - 0.07, 0.9, 0.705, 0.4, true, STEEL); }
} });
const FRUIT: [string, number][] = [['#d33a2c', 0.036], ['#e8862a', 0.04], ['#5c9440', 0.042], ['#e9c43c', 0.038], ['#6a3554', 0.045], ['#b8622e', 0.05], ['#3f7434', 0.045], ['#e4d9a8', 0.04], ['#c2332e', 0.04], ['#8fb04a', 0.037]];
/** Fruit and vegetables in crates on a stand that rises to the back. */
export const greens = (w: number, tiers = 3): Piece => ({ w, d: 0.5 + tiers * 0.28, h: 0.62 + tiers * 0.16, make(q) {
  const r = luck(Math.round(w * 269 + tiers)), D = 0.5 + tiers * 0.28, n = Math.max(1, Math.round(w / 0.5)), e = w / n, m = wood('#b98f5c');
  for (let j = 0; j < tiers; j++) { const z = D - 0.24 - j * 0.38, y = 0.5 + j * 0.16; q.box(0, 0, z, w, y, 0.38, wood('#6d5238'), j ? 'lrfx' : 'lrfx');
    for (let i = 0; i < n; i++) { const x = -w / 2 + e * (i + 0.5), [c, s] = FRUIT[Math.floor(r() * FRUIT.length)], f = S(c, undefined, 0.2); for (const a of [-1, 1]) { q.box(x + a * (e / 2 - 0.02), y, z, 0.016, 0.12, 0.36, m, 'lrt'); q.box(x, y, z + a * 0.175, e - 0.03, 0.12, 0.014, m, 'tfk'); } q.box(x, y, z, e - 0.05, 0.085, 0.34, { ...f, c: shade(f.c, 0.8) }, 'tx');
      if (!q.fine) q.soft(x, y + 0.04, z, e - 0.06, 0.1, 0.32, 0.04, f, 0, 0);
      // Only the upper half of each is ever seen.
      const a = q.fine ? Math.floor((e - 0.06) / (s * 2.3)) : 0, b = Math.floor(0.33 / (s * 2.3)), t = s * 1.12; for (let g = 0; g < a; g++) for (let h = 0; h < b; h++) q.turned(x + ((g + 0.5) / a - 0.5) * (e - 0.06), y + 0.08 + r() * 0.018, z + ((h + 0.5) / b - 0.5) * 0.32, [[t, 0], [t * 0.72, t * 0.7], [0, t]], { ...f, c: shade(f.c, 0.88 + r() * 0.24) });
      q.box(x, y + 0.12, z + 0.185, 0.14, 0.09, 0.004, TAG, 'fk'); } }
} });
/** What lies in a show case: cakes and bread, salads, meat, fish, pizza. */
export type Dish = 'bread' | 'cake' | 'salad' | 'meat' | 'fish' | 'pizza' | 'falafel' | 'sweet';
const DISH: Record<Dish, string[]> = { bread: ['#b9793a', '#c98f4c', '#a5642c', '#d9ab68'], cake: ['#f0e4cc', '#5a3320', '#d98a94', '#e8c26a', '#8a4a2c'], salad: ['#7fa04a', '#d8553a', '#e6d9b0', '#9a5f86', '#e0a23c', '#5f8a3e'], meat: ['#a83a34', '#c4605a', '#8a2c2a', '#d9a39a'], fish: ['#e8875c', '#c94a42', '#f0dcd0', '#e3b9a2'], pizza: ['#d8642c', '#e2a23e', '#c9482c', '#dcb65a'], falafel: ['#8f5a26', '#e6dcc0', '#c23a34', '#7a9a48', '#e0c860'], sweet: ['#f2b8c6', '#8fd0c4', '#f4e6a8', '#6a3a24', '#e0574a', '#b89ad0'] };
function tray(q: Maker, r: () => number, x: number, y: number, z: number, w: number, d: number, what: Dish) {
  const c = S(DISH[what][Math.floor(r() * DISH[what].length)], undefined, 0.2), tone = () => ({ ...c, c: shade(c.c, 0.85 + r() * 0.3) });
  if (what === 'salad' || what === 'falafel') { q.box(x, y, z, w - 0.03, 0.07, d - 0.02, STEEL, 'lrtfkx'); q.soft(x, y + 0.045, z, w - 0.07, 0.06, d - 0.06, 0.028, tone(), 0, 0); if (q.fine) for (let i = 0; i < 9; i++) q.soft(x + (r() - 0.5) * (w - 0.13), y + 0.08, z + (r() - 0.5) * (d - 0.13), 0.045, 0.035, 0.045, 0.016, tone(), 0, 0); return; }
  q.box(x, y, z, w - 0.02, 0.012, d - 0.02, what === 'fish' || what === 'meat' ? S('#e9eef0', undefined, 0.3) : wood('#9c7a50'), 'lrtfk');
  if (what === 'pizza') { const t = Math.min(w, d) / 2 - 0.02; q.round(x, y + 0.012, z, t, 0.016, S('#d8a258'), t); q.round(x, y + 0.028, z, t * 0.88, 0.004, tone(), t * 0.86); if (q.fine) for (let i = 0; i < 9; i++) { const a = r() * 7, o = r() * t * 0.75; q.round(x + Math.cos(a) * o, y + 0.032, z + Math.sin(a) * o, 0.018, 0.005, S(i % 3 ? '#8a2a20' : '#4a6a2c')); } return; }
  const a = Math.max(1, Math.round(w / (q.fine ? 0.12 : 0.22))), b = Math.max(1, Math.round(d / (q.fine ? 0.13 : 0.26))), g = (w - 0.05) / a, h = (d - 0.05) / b, up = what === 'bread' ? 0.07 : what === 'cake' ? 0.075 : 0.035;
  for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { if (r() < 0.08) continue; const u = x + (i + 0.5 - a / 2) * g, v = z + (j + 0.5 - b / 2) * h; q.soft(u, y + 0.012, v, g * 0.84, up, h * 0.84, what === 'bread' ? 0.033 : 0.012, tone(), 0, 0); if (what === 'cake' && q.fine) q.round(u, y + 0.012 + up, v, 0.012, 0.014, S('#c02a34', undefined, 0.3)); }
}
/** A counter with a show case of glass on it; whoever serves stands behind its back (z = 0). */
export const counter = (w: number, what: Dish, c = '#8a6848', second: Dish = what): Piece => ({ w, d: 0.85, h: 1.3, make(q) {
  const r = luck(Math.round(w * 457 + what.length * 3)), n = Math.max(1, Math.round(w / 0.42)), e = (w - 0.06) / n; q.box(0, 0, 0.42, w - 0.04, 0.1, 0.74, BLACK, 'lrfk'); q.box(0, 0.1, 0.42, w, 0.72, 0.8, c === '#white' ? WHITE : { c: rgb(c), look: 'slats' }, 'lrfk'); q.box(0, 0.82, 0.42, w + 0.02, 0.03, 0.84, TOP);
  for (let i = 0; i < n; i++) { const x = -w / 2 + 0.03 + e * (i + 0.5); tray(q, r, x, 0.85, 0.5, e, 0.6, i % 2 ? second : what); if (q.fine) tray(q, r, x, 1.08, 0.42, e, 0.34, i % 2 ? what : second); }
  // The case: posts, a shelf, a lid with a light. Its panes are left to the eye.
  for (const s of [-1, 1]) for (const z of [0.16, 0.8]) q.box(s * (w / 2 - 0.012), 0.85, z, 0.022, 0.44, 0.022, STEEL, 'lrfk'); q.box(0, 1.07, 0.42, w - 0.04, 0.008, 0.36, S('#cfdadd', undefined, 0.5), 'tbf'); q.box(0, 1.28, 0.48, w, 0.02, 0.68, S('#d5dddf', undefined, 0.55), 'lrtfk'); q.box(0, 1.268, 0.7, w - 0.1, 0.01, 0.05, S('#fff4de', undefined, 0, 1), 'bfx');
} });
/** A till: desk, screen, card reader; `belt` for a supermarket. Whoever serves stands at its back. */
export const till = (w: number, c = '#8a6848', belt = false): Piece => ({ w, d: 0.7, h: 1.02, make(q) {
  q.box(0, 0, 0.35, w - 0.04, 0.08, 0.62, BLACK, 'lrfk'); q.box(0, 0.08, 0.35, w, 0.82, 0.66, c === '#white' ? WHITE : { c: rgb(c), look: 'slats' }, 'lrfk'); q.box(0, 0.9, 0.35, w + 0.03, 0.035, 0.7, TOP);
  const x = w / 2 - 0.3; if (belt) { q.box(-0.25, 0.93, 0.38, w - 0.75, 0.012, 0.44, S('#26282b', 'linen'), 'lrtfk'); row(q, luck(71), -w / 2 + 0.15, 0, 0.942, 0.46, 0.2, 0.12, 'food'); }
  q.box(x, 0.935, 0.24, 0.26, 0.1, 0.3, S('#3a3d42', undefined, 0.2)); q.box(x, 1.035, 0.16, 0.04, 0.1, 0.04, BLACK, 'lrfk'); q.box(x, 1.1, 0.16, 0.34, 0.22, 0.03, BLACK); q.box(x, 1.115, 0.1435, 0.31, 0.19, 0.003, S('#9fc4dc', undefined, 0.3, 0.6), 'kx'); q.box(x - 0.3, 0.935, 0.56, 0.085, 0.05, 0.15, BLACK); q.box(x - 0.3, 0.986, 0.535, 0.06, 0.002, 0.05, S('#b9e0c4', undefined, 0.2, 0.6), 'tx');
} });
/** Panels with the menu over a counter: what it says is too small to read, prices in a second colour. */
export const menu = (w: number, c = '#23262a', light = '#f0e6cf', mark = '#e0a23c'): Piece => ({ w, d: 0.05, h: 0.75, make(q) {
  const n = Math.max(1, Math.round(w / 0.9)), e = w / n, r = luck(Math.round(w * 131)), A = S(light, undefined, 0, 0.5), B = S(mark, undefined, 0, 0.6);
  for (let i = 0; i < n; i++) { const x = -w / 2 + e * (i + 0.5); q.box(x, 0, 0.02, e - 0.03, 0.75, 0.035, S(c, undefined, 0.15)); q.box(x, 0.64, 0.039, e * 0.5, 0.045, 0.002, B, 'fx'); for (let j = 0; j < 8; j++) { const y = 0.56 - j * 0.068, l = e * (0.3 + r() * 0.24); q.box(x + e * 0.42 - l / 2, y, 0.039, l, 0.016, 0.002, A, 'fx'); q.box(x - e * 0.36, y, 0.039, 0.07, 0.018, 0.002, B, 'fx'); } }
} });
/** A working line of steel against a wall: what is on it, one letter for each 0.7 m: g grill, f fryer, s sink, o oven, p pizza oven, w shawarma spit, c coffee machine, b blenders, t top. */
export const line = (what: string): Piece => ({ w: what.length * 0.7, d: 0.72, h: 0.92, make(q) {
  const w = what.length * 0.7, m = S('#c2c6c8', 'metal', 0.35), hot = S('#ff7a2c', undefined, 0, 1.2); q.box(0, 0.05, 0.36, w, 0.05, 0.66, m, 'lrtf'); q.box(0, 0.86, 0.36, w, 0.045, 0.72, m); q.legs(w, 0.7, 0.36, 0.86, 0.045, m); q.box(0, 0.905, 0.012, w, 0.1, 0.02, m, 'tf');
  if (/[gfwo]/.test(what)) { q.box(0, 1.95, 0.4, w, 0.1, 0.8, m, 'lrbf'); q.box(0, 2.05, 0.3, w, 0.35, 0.6, m, 'lrf'); }
  [...what].forEach((t, i) => { const x = -w / 2 + 0.35 + i * 0.7;
    if (t === 'g') { q.box(x, 0.905, 0.38, 0.62, 0.14, 0.58, S('#4a4d50', 'metal', 0.25)); for (let j = 0; j < 9; j++) q.box(x - 0.26 + j * 0.065, 1.045, 0.38, 0.022, 0.014, 0.5, BLACK, 'lrtfk'); q.box(x, 1.046, 0.38, 0.54, 0.002, 0.48, hot, 'tx'); for (const a of [-0.15, 0.02, 0.18]) q.round(x + a, 1.06, 0.42, 0.055, 0.025, S('#6a3a22')); }
    else if (t === 'f') { q.box(x, 0.905, 0.38, 0.62, 0.12, 0.58, m); for (const a of [-1, 1]) { q.box(x + a * 0.15, 1.026, 0.42, 0.24, 0.004, 0.4, S('#c8902c', undefined, 0.8), 'tx'); q.tube([[x + a * 0.15, 1.1, 0.5], [x + a * 0.15, 1.14, 0.76]], 0.009, BLACK); q.box(x + a * 0.15, 1.0, 0.36, 0.19, 0.11, 0.26, m, 'lrfk'); } }
    else if (t === 's') sink(q, x, 0.905, 0.38, 0.5, 0.42);
    else if (t === 'o') { q.box(x, 0.905, 0.36, 0.66, 0.6, 0.62, m); q.box(x, 0.98, 0.672, 0.5, 0.38, 0.004, S('#40261a', undefined, 0.6, 0.35), 'fx'); handle(q, x, 1.42, 0.67, 0.5, false); }
    else if (t === 'p') { q.box(x, 0.905, 0.36, 0.7, 0.78, 0.7, { c: rgb('#a86a4a'), look: 'cladding' }); q.box(x, 1.05, 0.712, 0.5, 0.26, 0.004, S('#1c100a'), 'fx'); q.box(x, 1.06, 0.715, 0.4, 0.07, 0.004, hot, 'fx'); }
    else if (t === 'w') { q.box(x, 0.905, 0.3, 0.5, 0.06, 0.5, m); q.turned(x, 0.98, 0.36, [[0.05, 0], [0.1, 0.05], [0.15, 0.35], [0.17, 0.62], [0.13, 0.72], [0, 0.74]], S('#8f5228', 'cloth', 0.2)); q.round(x, 0.965, 0.36, 0.012, 0.95, STEEL); q.box(x, 0.965, 0.08, 0.34, 0.8, 0.05, S('#3a3b3d', 'metal')); for (let j = 0; j < 4; j++) q.box(x, 1.05 + j * 0.18, 0.107, 0.28, 0.1, 0.004, hot, 'fx'); }
    else if (t === 'c') { q.soft(x, 0.915, 0.32, 0.62, 0.42, 0.46, 0.04, S('#b4b8ba', 'metal', 0.5), 0, 0); q.box(x, 0.965, 0.47, 0.54, 0.16, 0.2, S('#1e2022'), 'lrtbf'); for (const a of [-0.14, 0.14]) { q.round(x + a, 1.1, 0.56, 0.03, 0.05, STEEL); q.tube([[x + a, 1.12, 0.58], [x + a, 1.1, 0.7]], 0.012, BLACK); } for (let j = 0; j < 8; j++) q.turned(x - 0.22 + (j % 4) * 0.14, 1.338, 0.24 + Math.floor(j / 4) * 0.14, [[0.025, 0], [0.04, 0.05], [0.036, 0.05], [0.022, 0.008]], WHITE); }
    else if (t === 'b') for (const a of [-0.2, 0.05, 0.27]) { q.soft(x + a, 0.905, 0.34, 0.17, 0.14, 0.19, 0.025, BLACK, 0, 0); q.round(x + a, 1.045, 0.34, 0.05, 0.2, S(a < 0 ? '#e08a2c' : a < 0.1 ? '#c23c4a' : '#7ca044', undefined, 0.5), 0.07); q.round(x + a, 1.245, 0.34, 0.072, 0.02, BLACK); }
    else for (let j = 0; j < 3; j++) q.round(x - 0.2 + j * 0.2, 0.905, 0.3, 0.07, 0.14, j % 2 ? STEEL : WHITE);
  });
} });
/** A trolley of a supermarket. */
export const cart = (): Piece => ({ w: 0.55, d: 0.95, h: 1, make(q) {
  const m = S('#b9bdc0', 'metal', 0.4); for (const s of [-1, 1]) { q.tube([[s * 0.2, 0.1, 0.1], [s * 0.22, 0.95, 0.06]], 0.012, m); q.tube([[s * 0.2, 0.14, 0.08], [s * 0.18, 0.14, 0.85]], 0.012, m); for (const z of [0.1, 0.85]) q.round(s * 0.19, 0, z, 0.05, 0.1, BLACK); }
  q.tube([[-0.25, 0.97, 0.05], [0.25, 0.97, 0.05]], 0.016, S('#b8342c')); for (let i = 0; i <= (q.fine ? 9 : 4); i++) { const t = i / (q.fine ? 9 : 4); for (const s of [-1, 1]) q.tube([[s * 0.2, 0.42, 0.12 + t * 0.7], [s * 0.25, 0.9 - t * 0.12, 0.08 + t * 0.84]], 0.004, m); q.tube([[-0.2 + t * 0.4, 0.42, 0.82], [-0.25 + t * 0.5, 0.78, 0.92]], 0.004, m); q.tube([[-0.2, 0.42, 0.12 + t * 0.7], [0.2, 0.42, 0.12 + t * 0.7]], 0.004, m); }
  for (const y of [0.42, 0.6, 0.78]) { const o = (y - 0.42) * 0.14; for (const s of [-1, 1]) q.tube([[s * (0.2 + o), y, 0.1], [s * (0.2 + o), y, 0.84 + o]], 0.006, m); q.tube([[-0.2 - o, y, 0.84 + o], [0.2 + o, y, 0.84 + o]], 0.006, m); }
} });
