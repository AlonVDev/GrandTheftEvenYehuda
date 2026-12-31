// Furniture made to measure, for the houses whose rooms are known. Drawn in code like the rest; x along the wall, z out into the room.
import { rgb, shade } from '../../build/mesh.ts';
import type { Stuff } from '../paint.ts';
import { BLACK, GLASS, type Piece, S, STEEL, WHITE, fronts } from '../pieces.ts';

const cloth = (c: string, tone = 1): Stuff => ({ c: shade(rgb(c), tone), look: 'cloth' }), wood = (c: string, tone = 1): Stuff => ({ c: shade(rgb(c), tone), look: 'wood', gloss: 0.15 });
const LEG = S('#26272a', undefined, 0.2), TOP = S('#dcd8d0', 'marble', 0.4), SPINES = ['#8b3b34', '#33506b', '#d9c38c', '#47705a', '#ece8df', '#6b5a7a', '#c57f45'].map((c) => S(c));

/** A corner sofa: the short arm comes out into the room on the side of `arm`. */
export const corner = (w: number, out: number, arm: 1 | -1, c: string): Piece => ({ w, d: out, h: 0.82, make(q) {
  const a = arm * (w / 2 - 0.48), m = cloth(c), over = cloth(c, 1.08), n = Math.round((w - 1.1) / 0.8), e = (w - 1.1) / n;
  q.soft(0, 0.08, 0.5, w, 0.24, 0.96, 0.05, m); q.soft(a, 0.08, out / 2 + 0.02, 0.96, 0.24, out, 0.05, m); q.soft(0, 0.24, 0.13, w - 0.1, 0.54, 0.24, 0.09, m); q.soft(arm * (w / 2 - 0.12), 0.24, out / 2, 0.24, 0.5, out - 0.1, 0.09, m); q.soft(-arm * (w / 2 - 0.1), 0.2, 0.48, 0.2, 0.4, 0.92, 0.07, m);
  for (let i = 0; i < n; i++) { const x = -arm * (w / 2 - 0.22 - e * (i + 0.5)); q.soft(x, 0.3, 0.6, e - 0.015, 0.17, 0.72, 0.06, over); q.soft(x, 0.43, 0.32, e - 0.04, 0.4, 0.2, 0.09, over, 0.2); }
  q.soft(a - arm * 0.1, 0.3, out / 2 + 0.2, 0.74, 0.17, out - 0.45, 0.06, over); if (q.fine) q.soft(a, 0.47, 0.42, 0.5, 0.4, 0.16, 0.08, cloth(c, 1.35), 0.35);
} });
/** A bed with its head at the wall. */
export const bed = (w: number, c: string, frame: string, second = '#e8e4da'): Piece => ({ w, d: 2.1, h: 0.95, make(q) {
  q.soft(0, 0.08, 0.05, w, 0.9, 0.09, 0.03, cloth(frame)); q.soft(0, 0.08, 1.08, w - 0.02, 0.24, 2.0, 0.04, cloth(frame)); q.soft(0, 0.28, 1.08, w - 0.08, 0.22, 1.94, 0.06, S('#f1eee7', 'cloth')); q.soft(0, 0.34, 1.35, w, 0.2, 1.42, 0.07, cloth(c)); q.soft(0, 0.42, 1.8, w + 0.01, 0.15, 0.5, 0.06, cloth(second));
  const n = w > 1.3 ? [-1, 1] : [0]; for (const s of n) q.soft(s * w * 0.24, 0.46, 0.34, Math.min(0.66, w * 0.6), 0.15, 0.42, 0.07, S('#f6f4ef', 'cloth'), 0.4);
} });
const chair = (c: string, seat = c): Piece => ({ w: 0.46, d: 0.5, h: 0.85, make(q) { q.legs(0.42, 0.42, 0.25, 0.44, 0.035, wood(c, 0.8)); q.soft(0, 0.43, 0.25, 0.45, 0.06, 0.45, 0.025, cloth(seat)); for (const s of [-1, 1]) q.box(s * 0.19, 0.44, 0.04, 0.035, 0.44, 0.035, wood(c, 0.8)); for (const y of [0.56, 0.68, 0.8]) q.box(0, y, 0.035, 0.36, 0.06, 0.02, wood(c)); } });
export { chair };
/** A long table with chairs on both sides and at its ends. */
export const feast = (w: number, side: number, c: string, seat: string): Piece => ({ w: w + 0.9, d: 1.95, h: 0.77, make(q) {
  for (const s of [-1, 1]) q.box(s * (w / 2 - 0.25), 0, 0.975, 0.1, 0.72, 0.7, wood(c, 0.8)); q.box(0, 0.71, 0.975, w, 0.055, 0.98, wood(c));
  const at = (x: number, z: number, dx: number, dz: number) => { q.legs(0.42, 0.42, z, 0.44, 0.035, wood(seat, 0.75), x); q.soft(x, 0.43, z, 0.45, 0.06, 0.45, 0.025, cloth(seat)); q.soft(x - dx * 0.2, 0.5, z - dz * 0.2, dx ? 0.05 : 0.43, 0.38, dz ? 0.05 : 0.43, 0.02, cloth(seat, 0.9)); };
  for (let i = 0; i < side; i++) { const x = ((i + 0.5) / side - 0.5) * (w - 0.3); at(x, 0.36, 0, 1); at(x, 1.59, 0, -1); } for (const s of [-1, 1]) at(s * (w / 2 + 0.2), 0.975, -s, 0);
  q.round(0.1, 0.765, 0.95, 0.09, 0.06, S('#e4ddcf', undefined, 0.3), 0.17, false); q.round(-0.35, 0.765, 1.05, 0.05, 0.16, S('#8fa07a', undefined, 0.3), 0.035);
} });
/** Closed cupboards from floor to height h. */
export const cupboards = (w: number, h: number, d: number, cols: number, rows: number, c: string, knob: Stuff | null = STEEL): Piece => ({ w, d, h, make(q) { const m = c === '#white' ? WHITE : c.startsWith('#') ? S(c, undefined, 0.12) : wood('#' + c); q.box(0, 0.06, d / 2 - 0.01, w, h - 0.06, d - 0.02, m, 'lrtk'); q.box(0, 0, d / 2 - 0.03, w - 0.04, 0.06, d - 0.08, S('#6e6963')); fronts(q, 0, 0.07, d - 0.02, w - 0.01, h - 0.08, cols, rows, m, knob); } });
/** A run of kitchen units under a worktop; `what` lists each one: door, drawers, oven, hob over drawers, sink. */
export const units = (w: number, what: string, c: string): Piece => ({ w, d: 0.62, h: 0.92, make(q) {
  const m = c.startsWith('#') ? S(c, undefined, 0.15) : wood('#' + c), n = what.length, e = w / n; q.box(0, 0, 0.27, w, 0.1, 0.5, S('#4a4742')); q.box(0, 0.1, 0.3, w, 0.78, 0.58, m, 'lrk'); q.box(0, 0.88, 0.31, w + 0.01, 0.04, 0.62, TOP);
  [...what].forEach((t, i) => { const x = -w / 2 + e * (i + 0.5);
    if (t === 'o') { q.box(x, 0.12, 0.6, e - 0.01, 0.74, 0.02, BLACK); q.box(x, 0.68, 0.625, e * 0.8, 0.02, 0.03, STEEL); } else fronts(q, x, 0.11, 0.59, e, 0.76, 1, t === 'r' || t === 'h' ? 3 : 1, m);
    if (t === 'h' || t === 'o') { q.box(x, 0.92, 0.32, 0.56, 0.008, 0.5, BLACK); for (const a of [-0.14, 0.14]) for (const b of [0.2, 0.44]) q.round(x + a, 0.928, b, 0.085, 0.003, S('#3a3b3d', undefined, 0.2)); }
    if (t === 's') { q.box(x, 0.918, 0.33, 0.56, 0.012, 0.42, STEEL, 'lrtf'); q.box(x, 0.931, 0.33, 0.49, 0.001, 0.35, S('#6f7577', undefined, 0.4), 't'); q.box(x, 0.92, 0.09, 0.03, 0.28, 0.03, STEEL); q.box(x, 1.18, 0.18, 0.022, 0.02, 0.18, STEEL); }
    if (t === 'd' && i % 2 === 0) q.round(x, 0.92, 0.18, 0.05, 0.18, SPINES[i % 7], 0.045);
  });
} });
/** Kitchen cupboards that hang on the wall. */
export const uppers = (w: number, n: number, c: string): Piece => ({ w, d: 0.34, h: 0.68, make(q) { const m = c.startsWith('#') ? S(c, undefined, 0.15) : wood('#' + c); q.box(0, 0, 0.16, w, 0.68, 0.32, m, 'lrtb'); fronts(q, 0, 0, 0.32, w, 0.68, n, 1, m); } });
/** Two ovens above each other in a tall unit. */
export const ovens = (c: string): Piece => ({ w: 0.62, d: 0.62, h: 2.25, make(q) { const m = wood('#' + c); q.box(0, 0.06, 0.3, 0.62, 2.19, 0.6, m, 'lrtf'); fronts(q, 0, 0.07, 0.6, 0.61, 0.5, 1, 2, m); fronts(q, 0, 1.72, 0.6, 0.61, 0.52, 1, 1, m); for (const [y, h] of [[0.6, 0.58], [1.22, 0.44]]) { q.box(0, y, 0.61, 0.59, h, 0.03, BLACK); q.box(0, y + 0.06, 0.627, 0.46, h - 0.18, 0.002, GLASS, 'f'); q.box(0, y + h - 0.08, 0.645, 0.46, 0.02, 0.03, STEEL); } } });
/** A fridge with two doors. */
export const fridge = (c = '#c4c7c8'): Piece => ({ w: 0.9, d: 0.72, h: 1.82, make(q) { q.box(0, 0.03, 0.34, 0.9, 1.79, 0.66, S(c, undefined, 0.4)); q.box(0, 0.04, 0.672, 0.008, 1.77, 0.006, BLACK); for (const s of [-1, 1]) q.box(s * 0.05, 0.75, 0.695, 0.02, 0.6, 0.03, S('#8d9193', undefined, 0.5)); } });
/** A worktop one sits at, stools in front. */
export const bar = (w: number, c: string, stool: string, n = 3): Piece => ({ w, d: 1.3, h: 0.94, make(q) { q.box(0, 0, 0.35, w - 0.06, 0.89, 0.6, wood('#' + c)); q.box(0, 0.89, 0.44, w, 0.05, 0.88, TOP); for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * (w - 0.2); q.round(x, 0, 1.08, 0.18, 0.015, LEG); q.round(x, 0, 1.08, 0.022, 0.64, LEG); q.soft(x, 0.63, 1.08, 0.38, 0.07, 0.38, 0.03, cloth(stool)); q.soft(x, 0.72, 1.26, 0.36, 0.2, 0.04, 0.02, cloth(stool)); } } });
/** Open shelves full of books. */
export const library = (w: number, h: number, d: number, c: string, cols: number, rows: number): Piece => ({ w, d, h, make(q) {
  const m = wood(c), e = w / cols, f = (h - 0.08) / rows; q.box(0, 0, 0.008, w, h, 0.012, wood(c, 0.7), 'f'); for (let i = 0; i <= cols; i++) q.box(-w / 2 + e * i * 0.995 + 0.008, 0, d / 2, 0.028, h, d, m); for (let j = 0; j <= rows; j++) q.box(0, 0.05 + f * j, d / 2, w, 0.028, d, m);
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const x0 = -w / 2 + e * i + 0.05, y = 0.08 + f * j, k = (i * 7 + j * 5) % 6; if (k === 4) { q.round(x0 + e / 2, y, d / 2, 0.06, f * 0.55, S('#c9b28f', undefined, 0.3), 0.04); continue; } if (k === 5) { q.box(x0 + e / 2 - 0.05, y, d / 2, e * 0.7, f * 0.6, d * 0.7, cloth('#a9a08f')); continue; }
    const step = q.fine ? 0.045 : 0.12; for (let x = x0, b = 0; x < x0 + e * (0.55 + k * 0.1) - 0.05; x += step, b++) q.box(x, y, d * 0.55, step - 0.004, f * (0.6 + ((b * 5 + i) % 4) * 0.07), d * 0.65, SPINES[(b + i * 2 + j) % 7], 'lrtf'); }
} });
/** A screen on the wall; hangs at the height of its lower edge. */
export const screen = (w: number): Piece => ({ w, d: 0.08, h: w * 0.58, make(q) { q.box(0, 0, 0.04, w, w * 0.57, 0.045, BLACK); q.box(0, 0.015, 0.0635, w - 0.03, w * 0.57 - 0.03, 0.001, GLASS, 'f'); } });
export const mirror = (w: number, h: number, frame = '#8a7a66'): Piece => ({ w, d: 0.05, h, make(q) { q.box(0, 0, 0.015, w, h, 0.03, S(frame, 'wood')); q.box(0, 0.03, 0.032, w - 0.06, h - 0.06, 0.002, S('#a9b6bb', undefined, 1), 'f'); } });
export const board = (w: number, h: number, c: string, d = 0.02): Piece => ({ w, d, h, make(q) { q.box(0, 0, d / 2, w, h, d, wood(c)); } });
/** Shelves on the wall with models and small things. */
export const ledge = (w: number, c: string, rows = 2): Piece => ({ w, d: 0.22, h: rows * 0.36, make(q) { for (let j = 0; j < rows; j++) { q.box(0, j * 0.36, 0.11, w, 0.025, 0.22, S(c, undefined, 0.15)); const n = Math.round(w / 0.3); for (let i = 0; i < n; i++) q.soft(((i + 0.5) / n - 0.5) * w, j * 0.36 + 0.025, 0.11, 0.14 + (i % 3) * 0.03, 0.07 + ((i * 3 + j) % 3) * 0.05, 0.1, 0.02, SPINES[(i + j * 3) % 7]); } } });
/** A desk with one or two screens and a chair on wheels. */
export const work = (w: number, screens: number, c: string, seat: string): Piece => ({ w, d: 1.25, h: 1.2, make(q) {
  q.box(0, 0.71, 0.32, w, 0.035, 0.64, c.startsWith('#1') || c.startsWith('#f') ? S(c, undefined, 0.2) : wood(c)); q.legs(w - 0.05, 0.6, 0.32, 0.71, 0.045, LEG);
  for (let i = 0; i < screens; i++) { const x = (i - (screens - 1) / 2) * 0.64; q.box(x, 0.745, 0.16, 0.22, 0.012, 0.16, BLACK); q.box(x, 0.75, 0.14, 0.04, 0.14, 0.03, BLACK); q.box(x, 0.86, 0.16, 0.6, 0.35, 0.03, BLACK); q.box(x, 0.872, 0.176, 0.57, 0.325, 0.002, S('#46627c', undefined, 0.3, 0.12), 'f'); }
  q.box(0, 0.745, 0.45, 0.42, 0.015, 0.13, BLACK); q.round(0, 0.04, 0.92, 0.26, 0.03, BLACK, 0.05); q.round(0, 0.06, 0.92, 0.025, 0.36, STEEL); q.soft(0, 0.42, 0.92, 0.5, 0.1, 0.48, 0.04, cloth(seat)); q.soft(0, 0.56, 1.16, 0.48, 0.62, 0.08, 0.04, cloth(seat));
} });
/** A seat with a steering wheel and a screen, for racing games. */
export const racer = (): Piece => ({ w: 0.75, d: 1.6, h: 1.2, make(q) { for (const s of [-1, 1]) q.box(s * 0.26, 0.05, 0.8, 0.05, 0.05, 1.5, BLACK); q.box(0, 0.05, 0.35, 0.6, 0.6, 0.04, BLACK); q.box(0, 0.8, 0.12, 0.72, 0.42, 0.04, BLACK); q.box(0, 0.815, 0.141, 0.69, 0.39, 0.002, S('#4a6a8c', undefined, 0.3, 0.14), 'f'); q.box(0, 0.1, 0.12, 0.05, 0.7, 0.05, BLACK); q.round(0, 0.66, 0.46, 0.05, 0.03, BLACK); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; q.box(Math.cos(a) * 0.14, 0.7 + Math.sin(a) * 0.14, 0.5, 0.075, 0.075, 0.035, BLACK); } q.soft(0, 0.18, 1.1, 0.5, 0.16, 0.55, 0.06, cloth('#23262c')); q.soft(0, 0.3, 1.4, 0.5, 0.8, 0.13, 0.06, cloth('#23262c'), 0.2); q.soft(0, 0.62, 1.34, 0.2, 0.3, 0.08, 0.03, cloth('#b3262a'), 0.2); } });
export const low = (w: number, d: number, h: number, c: string): Piece => ({ w, d, h, make(q) { q.box(0, h - 0.06, d / 2, w, 0.06, d, wood(c)); q.legs(w - 0.04, d - 0.04, d / 2, h - 0.06, 0.06, wood(c, 0.8)); q.box(0, h * 0.35, d / 2, w - 0.1, 0.02, d - 0.1, wood(c, 0.9)); q.box(w * 0.2, h, d * 0.55, 0.26, 0.03, 0.2, S('#d8cdb9')); q.round(-w * 0.2, h, d * 0.45, 0.06, 0.08, S('#8d9a92', undefined, 0.3), 0.09); } });
export const pouf = (w: number, h: number, c: string): Piece => ({ w, d: w, h, make(q) { q.soft(0, 0, w / 2, w, h, w, Math.min(w, h) * 0.32, cloth(c)); } });
export const armchair = (c: string): Piece => ({ w: 0.85, d: 0.85, h: 0.85, make(q) { q.legs(0.7, 0.7, 0.43, 0.16, 0.045, LEG); q.soft(0, 0.15, 0.43, 0.8, 0.18, 0.8, 0.06, cloth(c)); q.soft(0, 0.3, 0.5, 0.56, 0.16, 0.62, 0.07, cloth(c, 1.08)); q.soft(0, 0.3, 0.15, 0.8, 0.55, 0.2, 0.08, cloth(c), 0.12); for (const s of [-1, 1]) q.soft(s * 0.35, 0.28, 0.45, 0.13, 0.3, 0.74, 0.06, cloth(c)); } });
export const sofa = (w: number, c: string): Piece => ({ w, d: 0.95, h: 0.82, make(q) { const n = Math.round((w - 0.4) / 0.8), a = (w - 0.4) / n; q.legs(w - 0.1, 0.8, 0.48, 0.12, 0.05, LEG); q.soft(0, 0.11, 0.48, w, 0.22, 0.92, 0.05, cloth(c)); q.soft(0, 0.25, 0.13, w - 0.3, 0.55, 0.24, 0.08, cloth(c)); for (const s of [-1, 1]) q.soft(s * (w / 2 - 0.1), 0.2, 0.48, 0.2, 0.42, 0.92, 0.07, cloth(c)); for (let i = 0; i < n; i++) { const x = -w / 2 + 0.2 + a * (i + 0.5); q.soft(x, 0.31, 0.57, a - 0.012, 0.17, 0.68, 0.06, cloth(c, 1.07)); q.soft(x, 0.44, 0.3, a - 0.03, 0.4, 0.2, 0.09, cloth(c, 1.05), 0.22); } } });
export const mat = (w: number, d: number, c: string, edge = c): Piece => ({ w, d, h: 0.015, make(q) { q.box(0, 0.002, d / 2, w, 0.01, d, { c: rgb(edge), look: 'rug' }, 'lrtfk'); if (edge !== c) q.box(0, 0.011, d / 2, w - 0.24, 0.004, d - 0.24, { c: rgb(c), look: 'rug' }, 't'); } });
export const basket = (c: string, h = 0.4): Piece => ({ w: 0.4, d: 0.4, h, make(q) { q.round(0, 0, 0.2, 0.15, h, cloth(c), 0.19, false); q.round(0, h * 0.7, 0.2, 0.17, 0.02, cloth('#d8d2c4')); } });
/** A lamp that hangs: y of the ceiling. Several small shades on a bar, or one wide shade. */
export const hanging = (drop: number, c: string, n: number, r = 0.12): Piece => ({ w: 0.4, d: 0.4, h: 1, make(q) { const w = (n - 1) * 0.34; if (n > 1) q.box(0, -0.04, 0, w + 0.2, 0.03, 0.06, LEG); for (let i = 0; i < n; i++) { const x = i * 0.34 - w / 2, d = drop + (i % 2) * 0.14; q.round(x, -d, 0, 0.006, d, LEG, 0.006, false); q.round(x, -d - r * 1.1, 0, r, r * 1.1, { ...cloth(c), glow: 0.15 }, r * 0.4, false); q.soft(x, -d - r * 1.1, 0, r * 0.8, r * 0.8, r * 0.8, r * 0.4, S('#fff0d6', undefined, 0, 0.9)); } } });
