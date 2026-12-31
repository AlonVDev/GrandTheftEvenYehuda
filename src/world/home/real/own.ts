// Furniture made to measure, for the houses whose rooms are known. Drawn in code like the rest; x along the wall, z out into the room.
import { rgb, shade } from '../../build/mesh.ts';
import { stool } from '../fittings.ts';
import type { Stuff } from '../paint.ts';
import { bedding, books, bowl, couch, diner, easy, fronts, handle, headboard, hob, kettle, keys, monitor, mug, oven, sink, swivel, toaster, tools, vase } from '../parts.ts';
import { type Piece, crate, fringe, television } from '../pieces.ts';
import { BLACK, GLASS, LAMP, LEG, S, SPINES, STEEL, TOP, WHITE, of } from '../stuff.ts';

const cloth = (c: string, tone = 1): Stuff => of(rgb(c), 'linen', tone), knit = (c: string, tone = 1): Stuff => of(rgb(c), 'knit', tone), wood = (c: string, tone = 1): Stuff => ({ c: shade(rgb(c), tone), look: 'wood', gloss: 0.15 });
/** The same book in the same place every time: a small run of chance for each piece. */
const luck = (n: number) => () => (n = (n * 16807) % 2147483647) / 2147483647;

/** A corner sofa: the short arm comes out into the room on the side of `arm`. */
export const corner = (w: number, out: number, arm: 1 | -1, c: string): Piece => ({ w, d: out, h: 0.82, make(q) {
  const m = cloth(c), over = cloth(c, 1.07), long = w - 0.98, x = -arm * 0.49, a = arm * (w / 2 - 0.49);
  couch(q, x, long, m, over, null, arm > 0 ? 'l' : 'r');
  // The short side, a long seat without a break, with its own arm and back.
  q.soft(a, 0.11, out / 2, 0.96, 0.19, out - 0.02, 0.04, m, 0, 0); q.soft(a, 0.22, 0.13, 0.94, 0.52, 0.22, 0.08, m, 0.06, 0); q.soft(arm * (w / 2 - 0.11), 0.13, out / 2, 0.21, 0.56, out - 0.02, 0.07, m); q.soft(a - arm * 0.1, 0.29, out / 2 + 0.1, 0.72, 0.18, out - 0.24, 0.056, over); q.soft(a - arm * 0.1, 0.44, 0.31, 0.7, 0.43, 0.2, 0.085, over, 0.24);
  for (const z of [0.12, out - 0.12]) q.turned(a + arm * 0.36, 0, z, [[0.014, 0], [0.024, 0.12]], LEG);
  if (q.fine) { q.soft(a - arm * 0.12, 0.47, 0.5, 0.46, 0.42, 0.13, 0.062, knit('#d9cdb8'), 0.44, 0.03); q.soft(-arm * (w / 2 - 0.45), 0.47, 0.48, 0.44, 0.42, 0.13, 0.062, cloth(c, 1.4), 0.44, 0.03); q.drape(a - arm * 0.08, 0.487, out - 0.62, out - 0.03, 0.66, 0.12, knit('#c9b79a')); }
} });
/** A bed with its head at the wall. */
export const bed = (w: number, c: string, frame: string, second = '#e8e4da'): Piece => ({ w, d: 2.1, h: 0.95, make(q) { headboard(q, 0, w, 0.98, cloth(frame)); q.soft(0, 0.09, 1.08, w - 0.02, 0.2, 2.0, 0.035, cloth(frame), 0, 0); q.legs(w - 0.1, 1.9, 1.08, 0.1, 0.045, LEG); bedding(q, 0, w - 0.04, 1.95, of(rgb(c), 'bedding'), knit(second)); } });
/** A long table with chairs on both sides and at its ends. */
export const feast = (w: number, side: number, c: string, seat: string): Piece => ({ w: w + 0.9, d: 1.95, h: 0.77, make(q) {
  for (const s of [-1, 1]) for (const b of [-1, 1]) q.tube([[s * (w / 2 - 0.2), 0.71, 0.975 + b * 0.3], [s * (w / 2 - 0.12), 0, 0.975 + b * 0.38]], 0.042, wood(c, 0.8), 0.026); q.box(0, 0.64, 0.975, w - 0.34, 0.07, 0.62, wood(c, 0.85), 'lrfk'); q.soft(0, 0.71, 0.975, w, 0.045, 0.98, 0.015, wood(c), 0, 0);
  const f = wood(seat, 0.8), m = of(rgb(seat), 'leather', 1.1, 0.12); for (let i = 0; i < side; i++) { const x = ((i + 0.5) / side - 0.5) * (w - 0.3); diner(q, x, 0.36, 0, 1, f, m); diner(q, x, 1.59, 0, -1, f, m); } for (const s of [-1, 1]) diner(q, s * (w / 2 + 0.2), 0.975, -s, 0, f, m);
  if (q.fine) q.box(0, 0.755, 0.975, w * 0.72, 0.003, 0.34, S('#d9cfbd', 'linen'), 'lrtfkx'); bowl(q, 0.12, 0.758, 0.96, 0.17); vase(q, luck(77), -0.4, 0.758, 1.0, 0.2, true);
} });
/** Closed cupboards from floor to height h. */
export const cupboards = (w: number, h: number, d: number, cols: number, rows: number, c: string, knob: Stuff | null = STEEL): Piece => ({ w, d, h, make(q) { const m = c === '#white' ? WHITE : c.startsWith('#') ? S(c, undefined, 0.12) : wood('#' + c), r = luck(Math.round(w * 971 + h * 37)); q.box(0, 0.06, d / 2 - 0.01, w, h - 0.06, d - 0.02, m, 'lrtk'); q.box(0, 0, d / 2 - 0.03, w - 0.04, 0.06, d - 0.08, S('#6e6963')); fronts(q, 0, 0.07, d - 0.02, w - 0.01, h - 0.08, cols, rows, m, knob); if (h > 0.7 && h < 1) { vase(q, r, -w * 0.3, h, d * 0.45, 0.22); books(q, r, w * 0.12, h, d * 0.62, 0.2, 0.22); } } });
/** A run of kitchen units under a worktop; `what` lists each one: door, drawers, oven, hob over drawers, sink. */
export const units = (w: number, what: string, c: string): Piece => ({ w, d: 0.62, h: 0.92, make(q) {
  const m = c.startsWith('#') ? S(c, undefined, 0.15) : wood('#' + c), n = what.length, e = w / n; q.box(0, 0, 0.27, w, 0.1, 0.5, S('#4a4742')); q.box(0, 0.1, 0.3, w, 0.78, 0.58, m, 'lrkx'); q.box(0, 0.88, 0.31, w + 0.01, 0.04, 0.62, TOP); let free = 0;
  q.quad([[-w / 2, 0.92, 0.008], [w / 2, 0.92, 0.008], [w / 2, 1.42, 0.008], [-w / 2, 1.42, 0.008]], [0, 0, 1], S('#ece9e1', 'small', 0.3));
  [...what].forEach((t, i) => { const x = -w / 2 + e * (i + 0.5);
    if (t === 'o') oven(q, x, 0.115, 0.59, Math.min(0.62, e) - 0.008, 0.75); else fronts(q, x, 0.11, 0.59, e, 0.76, 1, t === 'r' || t === 'h' ? 3 : 1, m);
    if (t === 'h' || t === 'o') hob(q, x, 0.92, 0.32); else if (t === 's') sink(q, x, 0.92, 0.33); else if (q.fine) [kettle, tools, toaster, (p: typeof q, a: number, b: number, z: number) => bowl(p, a, b, z + 0.08, 0.14)][free++ % 4](q, x, 0.92, 0.2);
  });
} });
/** Kitchen cupboards that hang on the wall. */
export const uppers = (w: number, n: number, c: string): Piece => ({ w, d: 0.34, h: 0.68, make(q) { const m = c.startsWith('#') ? S(c, undefined, 0.15) : wood('#' + c), e = w / n; q.box(0, 0, 0.16, w, 0.68, 0.32, m, 'lrtbx'); for (let i = 0; i < n; i++) { const x = -w / 2 + e * (i + 0.5); q.box(x, 0.003, 0.329, e - 0.006, 0.674, 0.018, m, 'lrtbf'); handle(q, x + (i % 2 ? -1 : 1) * (e / 2 - 0.045), 0.14, 0.336, 0.16, true); } q.box(0, -0.006, 0.2, w * 0.9, 0.006, 0.03, S('#fff0d6', undefined, 0, 0.6), 'lrbfx'); } });
/** Two ovens above each other in a tall unit. */
export const ovens = (c: string): Piece => ({ w: 0.62, d: 0.62, h: 2.25, make(q) { const m = wood('#' + c); q.box(0, 0.06, 0.3, 0.62, 2.19, 0.6, m, 'lrtfx'); fronts(q, 0, 0.07, 0.6, 0.61, 0.5, 1, 2, m); fronts(q, 0, 1.72, 0.6, 0.61, 0.52, 1, 1, m); oven(q, 0, 0.6, 0.6, 0.595, 0.59); oven(q, 0, 1.215, 0.6, 0.595, 0.48); } });
/** A fridge with two doors. */
export const fridge = (c = '#c4c7c8'): Piece => ({ w: 0.9, d: 0.72, h: 1.82, make(q) { const m = S(c, 'metal', 0.4); q.box(0, 0.03, 0.31, 0.9, 1.79, 0.6, m, 'lrtk'); q.box(0, 0, 0.32, 0.84, 0.04, 0.56, BLACK, 'lrf'); for (const s of [-1, 1]) { q.box(s * 0.226, 0.04, 0.645, 0.444, 1.77, 0.06, m); handle(q, s * 0.05, 1.05, 0.67, 0.75, true, S('#8d9193', 'metal', 0.5)); } q.box(-0.25, 1.05, 0.676, 0.19, 0.3, 0.002, BLACK, 'fx'); q.box(-0.25, 1.08, 0.6775, 0.14, 0.16, 0.001, S('#0d0f11', undefined, 0.2), 'fx'); } });
/** A worktop one sits at, stools in front. */
export const bar = (w: number, c: string, seat: string, n = 3): Piece => ({ w, d: 1.3, h: 0.94, make(q) { q.box(0, 0, 0.35, w - 0.06, 0.89, 0.6, wood('#' + c)); const k = Math.round(w / 0.5); for (let i = 0; i < k; i++) q.box(((i + 0.5) / k - 0.5) * (w - 0.08), 0.08, 0.656, (w - 0.08) / k - 0.008, 0.78, 0.014, wood('#' + c, 1.05)); q.box(0, 0.89, 0.44, w, 0.045, 0.88, TOP); for (let i = 0; i < n; i++) stool(q, ((i + 0.5) / n - 0.5) * (w - 0.2), 1.08, of(rgb(seat), 'leather', 1.15, 0.14)); bowl(q, w * 0.24, 0.935, 0.4, 0.16); mug(q, -w * 0.2, 0.935, 0.55, '#e2ddd2'); mug(q, -w * 0.27, 0.935, 0.42, '#6f8a8f'); } });
/** Open shelves full of books. */
export const library = (w: number, h: number, d: number, c: string, cols: number, rows: number): Piece => ({ w, d, h, make(q) {
  const m = c === '#f0ece2' ? S(c, undefined, 0.12) : wood(c), e = w / cols, f = (h - 0.08) / rows, r = luck(Math.round(w * 1009 + h * 53)); q.box(0, 0, 0.008, w, h, 0.012, { ...m, c: shade(m.c, 0.75) }, 'fx'); for (let i = 0; i <= cols; i++) q.box(-w / 2 + 0.013 + ((w - 0.026) * i) / cols, 0, d / 2, 0.026, h, d, m); for (let j = 0; j <= rows; j++) q.box(0, 0.05 + f * j, d / 2 - 0.002, w - 0.03, 0.026, d - 0.004, m, 'tbf');
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const x0 = -w / 2 + e * i + 0.032, y = 0.077 + f * j, k = (i * 7 + j * 5) % 7, high = Math.min(0.29, f - 0.06), mid = x0 + e / 2 - 0.03;
    if (k === 4) { vase(q, r, mid - 0.08, y, d / 2, high * 0.7, false); mug(q, mid + 0.1, y, d / 2, '#8c9a92'); } else if (k === 5 && j < rows / 2) crate(q, mid, y, d / 2, e * 0.74, high * 0.8, d * 0.75); else books(q, r, x0, y, d - 0.03, (e - 0.06) * (0.55 + 0.11 * (k % 5)), high, d * 0.66); }
} });
/** A screen on the wall; hangs at the height of its lower edge. */
export const screen = (w: number): Piece => ({ w, d: 0.08, h: w * 0.58, make(q) { television(q, 0, w, 0.05); } });
export const mirror = (w: number, h: number, frame = '#8a7a66'): Piece => ({ w, d: 0.05, h, make(q) { const m = wood(frame), t = 0.035; for (const s of [-1, 1]) { q.box(s * (w / 2 - t / 2), 0, 0.02, t, h, 0.04, m, 'lrtbf'); q.box(0, s > 0 ? h - t : 0, 0.0195, w - t * 2, t, 0.038, m, 'tbf'); } q.box(0, t, 0.018, w - t * 2, h - t * 2, 0.002, S('#a9b6bb', undefined, 1), 'fx'); } });
export const board = (w: number, h: number, c: string, d = 0.02): Piece => ({ w, d, h, make(q) { q.box(0, 0, d / 2, w, h, d, wood(c)); } });
/** Shelves on the wall with models and small things. */
export const ledge = (w: number, c: string, rows = 2): Piece => ({ w, d: 0.22, h: rows * 0.36, make(q) { const r = luck(Math.round(w * 811)); for (let j = 0; j < rows; j++) { const y = j * 0.36 + 0.025; q.box(0, j * 0.36, 0.11, w, 0.025, 0.22, S(c, undefined, 0.15)); if (j % 2) { toy(q, -w * 0.28, y, '#b8362a'); toy(q, 0.02, y, '#d8b23a'); vase(q, r, w * 0.34, y, 0.11, 0.16); } else { books(q, r, -w / 2 + 0.04, y, 0.19, w * 0.42, 0.22, 0.15); toy(q, w * 0.26, y, '#2f5f9a'); } } } });
/** A model car of a hand's length. */
function toy(q: Parameters<Piece['make']>[0], x: number, y: number, c: string) { const m = S(c, undefined, 0.45); q.soft(x, y + 0.012, 0.11, 0.17, 0.034, 0.075, 0.014, m, 0, 0); q.soft(x - 0.008, y + 0.04, 0.11, 0.085, 0.03, 0.062, 0.013, GLASS, 0, 0); for (const a of [-1, 1]) q.tube([[x + a * 0.05, y + 0.016, 0.068], [x + a * 0.05, y + 0.016, 0.152]], 0.016, BLACK); }
/** A desk with one or two screens and a chair on wheels. */
export const work = (w: number, screens: number, c: string, seat: string): Piece => ({ w, d: 1.25, h: 1.2, make(q) {
  q.box(0, 0.71, 0.32, w, 0.032, 0.64, c.startsWith('#1') || c.startsWith('#f') ? S(c, undefined, 0.2) : wood(c)); q.legs(w - 0.05, 0.6, 0.32, 0.71, 0.045, LEG); if (q.fine) q.tube([[-w / 2 + 0.06, 0.6, 0.05], [w / 2 - 0.06, 0.6, 0.05]], 0.012, LEG);
  for (let i = 0; i < screens; i++) monitor(q, (i - (screens - 1) / 2) * 0.62, 0.742, 0.17, 0.6); if (screens) { keys(q, 0, 0.742, 0.47); q.box(0, 0.7425, 0.46, Math.min(0.8, w - 0.3), 0.003, 0.3, S('#24262a', 'linen'), 'lrtfx'); } else { q.box(0, 0.742, 0.34, 0.33, 0.014, 0.23, S('#8f9496', 'metal', 0.35)); q.soft(0, 0.75, 0.215, 0.33, 0.21, 0.01, 0.004, S('#8f9496', 'metal', 0.35), 0.25, 0); }
  mug(q, w / 2 - 0.16, 0.742, 0.42, '#d9d3c6'); books(q, luck(Math.round(w * 577)), -w / 2 + 0.05, 0.742, 0.22, 0.12, 0.21); swivel(q, 0, 0.86, knit(seat));
} });
/** A seat with a steering wheel and a screen, for racing games. */
export const racer = (): Piece => ({ w: 0.75, d: 1.6, h: 1.2, make(q) { for (const s of [-1, 1]) q.box(s * 0.26, 0.05, 0.8, 0.05, 0.05, 1.5, BLACK); q.box(0, 0.05, 0.35, 0.6, 0.6, 0.04, BLACK); q.box(0, 0.8, 0.12, 0.72, 0.42, 0.04, BLACK); q.box(0, 0.815, 0.141, 0.69, 0.39, 0.002, S('#4a6a8c', undefined, 0.3, 0.14), 'f'); q.box(0, 0.1, 0.12, 0.05, 0.7, 0.05, BLACK); q.round(0, 0.66, 0.46, 0.05, 0.03, BLACK); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; q.box(Math.cos(a) * 0.14, 0.7 + Math.sin(a) * 0.14, 0.5, 0.075, 0.075, 0.035, BLACK); } q.soft(0, 0.18, 1.1, 0.5, 0.16, 0.55, 0.06, cloth('#23262c')); q.soft(0, 0.3, 1.4, 0.5, 0.8, 0.13, 0.06, cloth('#23262c'), 0.2); q.soft(0, 0.62, 1.34, 0.2, 0.3, 0.08, 0.03, cloth('#b3262a'), 0.2); } });
export const low = (w: number, d: number, h: number, c: string): Piece => ({ w, d, h, make(q) {
  q.soft(0, h - 0.045, d / 2, w, 0.045, d, 0.016, wood(c), 0, 0); q.legs(w - 0.04, d - 0.04, d / 2, h - 0.045, 0.045, wood(c, 0.8)); q.box(0, h * 0.35, d / 2, w - 0.08, 0.018, d - 0.08, wood(c, 0.9));
  if (w < 0.7) { q.box(0.04, h, d * 0.55, 0.15, 0.03, 0.2, SPINES[1]); q.turned(-w * 0.2, h, d * 0.4, [[0.06, 0], [0.06, 0.01], [0.03, 0.03], [0.045, 0.12], [0.01, 0.16]], S('#d9cdb8', undefined, 0.35)); q.round(-w * 0.2, h + 0.15, d * 0.4, 0.11, 0.14, S('#f3e6cd', 'linen', 0, 0.5), 0.075, false); return; }
  if (d < 0.5) { q.soft(0, h, d / 2, w - 0.06, 0.05, d - 0.04, 0.022, cloth('#b9ab94'), 0, 0.006); return; }
  q.box(w * 0.2, h, d * 0.5, 0.28, 0.022, 0.21, SPINES[1]); q.box(w * 0.2, h + 0.022, d * 0.5, 0.23, 0.018, 0.17, SPINES[4]); bowl(q, -w * 0.18, h, d * 0.48, 0.13, S('#8d9a92', undefined, 0.35), false); mug(q, 0.02, h, d * 0.7, '#e2ddd2'); q.box(-0.02, h, d * 0.25, 0.045, 0.017, 0.16, BLACK);
} });
export const pouf = (w: number, h: number, c: string): Piece => ({ w, d: w, h, make(q) { const r = w / 2; q.turned(0, 0, r, [[r * 0.72, 0], [r * 0.94, h * 0.12], [r, h * 0.4], [r * 0.99, h * 0.62], [r * 0.86, h * 0.88], [r * 0.5, h * 0.99], [0, h]], knit(c)); q.turned(0, h * 0.985, r, [[0.03, 0], [0.02, 0.012], [0, 0.015]], knit(c, 0.8)); } });
export const armchair = (c: string): Piece => ({ w: 0.85, d: 0.85, h: 0.85, make(q) { easy(q, knit(c), knit(c, 1.06), wood('#6b4a33')); } });
export const sofa = (w: number, c: string): Piece => ({ w, d: 0.95, h: 0.82, make(q) { couch(q, 0, w, cloth(c), cloth(c, 1.06), knit('#c9a673')); } });
export const mat = (w: number, d: number, c: string, edge = c): Piece => ({ w, d, h: 0.015, make(q) { q.box(0, 0.002, d / 2, w, 0.013, d, { c: rgb(edge), look: 'rug' }, 'lrtfk'); if (edge !== c) q.box(0, 0.014, d / 2, w - 0.24, 0.003, d - 0.24, { c: rgb(c), look: 'rug' }, 'tx'); if (w > 1.5) fringe(q, w, d, d / 2); } });
export const basket = (c: string, h = 0.4): Piece => ({ w: 0.4, d: 0.4, h, make(q) { q.turned(0, 0, 0.2, [[0.14, 0], [0.155, 0.02], [0.19, h * 0.6], [0.185, h], [0.17, h], [0.17, h * 0.75]], S(c, 'wicker')); q.soft(0, h * 0.6, 0.2, 0.3, 0.1, 0.3, 0.045, cloth('#d8d2c4')); for (const s of [-1, 1]) q.tube([[s * 0.18, h - 0.02, 0.15], [s * 0.2, h + 0.05, 0.2], [s * 0.18, h - 0.02, 0.25]], 0.009, S(c, 'wicker')); } });
/** A lamp that hangs: y of the ceiling. Several small shades on a bar, or one wide shade. */
export const hanging = (drop: number, c: string, n: number, r = 0.12): Piece => ({ w: 0.4, d: 0.4, h: 1, make(q) { const w = (n - 1) * 0.34; if (n > 1) q.box(0, -0.04, 0, w + 0.2, 0.03, 0.06, LEG); else q.turned(0, -0.03, 0, [[0.05, 0], [0.055, 0.03]], LEG);
  for (let i = 0; i < n; i++) { const x = i * 0.34 - w / 2, d = drop + (i % 2) * 0.14, m = n > 1 ? S(c, 'metal', 0.25) : S(c, 'wicker', 0, 0.08); q.round(x, -d, 0, 0.004, d, LEG, 0.004, false); q.turned(x, -d - r, 0, [[r, 0], [r * 0.96, r * 0.16], [r * 0.72, r * 0.55], [r * 0.34, r * 0.9], [r * 0.12, r * 1.15]], m); q.turned(x, -d - r, 0, [[r * 0.3, r * 0.86], [r * 0.7, r * 0.52], [r * 0.95, 0.002]], { ...LAMP, glow: 0.35 }); q.soft(x, -d - r * 0.95, 0, r * 0.7, r * 0.8, r * 0.7, r * 0.34, LAMP); } } });
