// The furniture of living rooms, bedrooms and studies. Every piece is drawn in code; sizes are those of ordinary shops, in metres.
import { type RGB, rgb, shade } from '../build/mesh.ts';
import type { Maker } from './maker.ts';
import type { Stuff } from './paint.ts';
import type { Style } from './shell.ts';

export interface Kit { st: Style; cloth: RGB; second: RGB; leg: Stuff; rnd: () => number }
export interface Piece { w: number; d: number; h: number; /** Metres of free floor it needs in front. */ front?: number; make: (q: Maker, k: Kit) => void }

export const S = (css: string, look?: Stuff['look'], gloss = 0, glow = 0): Stuff => ({ c: rgb(css), look, gloss, glow });
export const WHITE = S('#f2f1ec', undefined, 0.15), STEEL = S('#b9bcbd', undefined, 0.45), BLACK = S('#1c1d1f', undefined, 0.3), GLASS = S('#1a2126', undefined, 0.7), PORCELAIN = S('#f5f6f4', undefined, 0.5), LAMP = S('#fff0d6', undefined, 0, 0.9);
const LEAF = ['#4e6b3a', '#5f7d45', '#3f5a33', '#6d8a4f'].map((c) => S(c));
export const woodOf = (k: Kit, tone = 1): Stuff => ({ c: shade(k.st.wood, tone), look: 'wood', gloss: 0.15 });
const cloth = (c: RGB, tone = 1): Stuff => ({ c: shade(c, tone), look: 'cloth' });
/** A cell of the sheet with pictures, books and screens: 4 columns, 4 rows. */
const cell = (i: number, w = 1, h = 1): [number, number][] => { const x = (i % 4) / 4, y = 1 - (Math.floor(i / 4) + 1) / 4, a = 0.004; return [[x + a, y + a], [x + w / 4 - a, y + a], [x + w / 4 - a, y + h / 4 - a], [x + a, y + h / 4 - a]]; };

export function plant(q: Maker, k: Kit, x: number, z: number, h: number, y = 0) {
  const r = h * 0.17; q.round(x, y, z, r * 0.8, h * 0.26, S(['#c9b8a0', '#e8e4da', '#6b6f70', '#b0603f'][Math.floor(k.rnd() * 4)]), r); q.round(x, y + h * 0.24, z, r * 0.9, 0.01, S('#3b2c20'));
  const n = q.fine ? 13 : 7; for (let i = 0; i < n; i++) { const a = i * 2.4 + k.rnd(), t = i / n; q.leaf(x, y + h * (0.27 + 0.12 * t), z, Math.cos(a), Math.sin(a), h * (0.3 - 0.12 * t), h * 0.075, h * (0.2 + 0.5 * t), LEAF[i % 4]); }
}
function books(q: Maker, k: Kit, x: number, y: number, z: number, w: number, h: number) { const c = 8 + Math.floor(k.rnd() * 3); q.quad([[x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z]], [0, 0, 1], S('#ffffff', 'print'), cell(c)); q.box(x, y, z - 0.09, w, h, 0.17, S('#8b7a68'), 'lrt'); }
export function picture(q: Maker, k: Kit, x: number, y: number, w: number, h: number) { const i = Math.floor(k.rnd() * 8); q.box(x, y, 0.015, w, h, 0.03, k.rnd() > 0.5 ? S('#2c2c2d') : woodOf(k), 'lrtbf'); q.quad([[x - w / 2 + 0.03, y + 0.03, 0.032], [x + w / 2 - 0.03, y + 0.03, 0.032], [x + w / 2 - 0.03, y + h - 0.03, 0.032], [x - w / 2 + 0.03, y + h - 0.03, 0.032]], [0, 0, 1], S('#ffffff', 'print'), cell(i)); }
function vase(q: Maker, k: Kit, x: number, y: number, z: number, h: number) { const m = S(['#7d8f8a', '#d9cdb8', '#a55c3f', '#34495a'][Math.floor(k.rnd() * 4)], undefined, 0.35); q.round(x, y, z, h * 0.2, h * 0.5, m, h * 0.3, false); q.round(x, y + h * 0.5, z, h * 0.3, h * 0.35, m, h * 0.1, false); q.round(x, y + h * 0.85, z, h * 0.1, h * 0.15, m, h * 0.14); }
/** Doors or drawers on a front, with thin gaps and handles. */
export function fronts(q: Maker, x: number, y: number, z: number, w: number, h: number, cols: number, rows: number, m: Stuff, knob: Stuff | null = STEEL) {
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const a = w / cols, b = h / rows, cx = x - w / 2 + a * (i + 0.5), cy = y + b * j; q.box(cx, cy + 0.004, z + 0.009, a - 0.008, b - 0.008, 0.018, m, 'lrtbf'); if (knob) { if (rows > 1) q.box(cx, cy + b - 0.07, z + 0.028, Math.min(0.16, a * 0.4), 0.012, 0.02, knob); else q.box(cx + (i % 2 ? -1 : 1) * (a / 2 - 0.05), cy + (h > 1.2 ? 0.95 - Math.min(0.2, y) : h * 0.55), z + 0.028, 0.012, 0.18, 0.02, knob); } }
}

const sofa = (w: number): Piece => ({ w, d: 0.95, h: 0.84, front: 0.7, make(q, k) {
  const c = cloth(k.cloth), n = Math.round((w - 0.4) / 0.75), a = (w - 0.4) / n;
  q.legs(w - 0.1, 0.8, 0.48, 0.12, 0.05, k.leg); q.soft(0, 0.11, 0.48, w, 0.22, 0.92, 0.05, c);
  for (const s of [-1, 1]) q.soft(s * (w / 2 - 0.1), 0.2, 0.48, 0.2, 0.42, 0.92, 0.07, c);
  q.soft(0, 0.25, 0.13, w - 0.3, 0.55, 0.24, 0.08, c);
  for (let i = 0; i < n; i++) { const x = -w / 2 + 0.2 + a * (i + 0.5); q.soft(x, 0.31, 0.57, a - 0.012, 0.17, 0.68, 0.06, cloth(k.cloth, 1.06)); q.soft(x, 0.44, 0.3, a - 0.03, 0.42, 0.2, 0.09, cloth(k.cloth, 1.04), 0.22); }
  if (q.fine) { q.soft(-w / 2 + 0.42, 0.48, 0.5, 0.42, 0.4, 0.15, 0.07, cloth(k.second), 0.45); q.soft(w / 2 - 0.45, 0.48, 0.5, 0.4, 0.38, 0.14, 0.07, cloth(k.second, 0.7), 0.4); }
} });
const seat = (q: Maker, k: Kit, x: number, z: number, turn: 1 | -1, m: Stuff = woodOf(k)) => { q.legs(0.42, 0.42, z, 0.44, 0.035, k.leg, x); q.soft(x, 0.43, z, 0.44, 0.06, 0.44, 0.025, m.look === 'cloth' ? m : cloth(k.second, 0.9)); for (const s of [-1, 1]) q.box(x + s * 0.19, 0.44, z - turn * 0.2, 0.03, 0.42, 0.03, k.leg); q.soft(x, 0.62, z - turn * 0.2, 0.42, 0.26, 0.04, 0.02, m); };

export const PIECES = {
  sofa3: sofa(2.3), sofa2: sofa(1.7),
  armchair: { w: 0.85, d: 0.85, h: 0.85, front: 0.5, make(q, k) { const c = cloth(k.second); q.legs(0.7, 0.7, 0.43, 0.16, 0.045, k.leg); q.soft(0, 0.15, 0.43, 0.8, 0.18, 0.8, 0.06, c); q.soft(0, 0.3, 0.5, 0.56, 0.16, 0.62, 0.07, cloth(k.second, 1.08)); q.soft(0, 0.3, 0.15, 0.8, 0.55, 0.2, 0.08, c, 0.12); for (const s of [-1, 1]) q.soft(s * 0.35, 0.28, 0.45, 0.13, 0.3, 0.74, 0.06, c); } },
  coffee: { w: 1.15, d: 0.62, h: 0.4, make(q, k) { q.legs(1.1, 0.58, 0.31, 0.36, 0.045, k.leg); q.box(0, 0.36, 0.31, 1.15, 0.035, 0.62, woodOf(k)); q.box(0, 0.14, 0.31, 1.0, 0.02, 0.5, woodOf(k, 0.85)); q.box(-0.25, 0.395, 0.3, 0.28, 0.03, 0.2, S('#5b7486')); q.box(-0.24, 0.425, 0.3, 0.24, 0.025, 0.18, S('#d8cdb9')); vase(q, k, 0.3, 0.395, 0.32, 0.24); } },
  tv: { w: 2.0, d: 0.42, h: 1.6, front: 0.9, make(q, k) {
    const m = k.rnd() > 0.5 ? WHITE : woodOf(k); q.box(0, 0.12, 0.2, 2.0, 0.36, 0.4, woodOf(k)); fronts(q, 0, 0.13, 0.4, 1.96, 0.34, 4, 1, m, null); q.legs(1.9, 0.36, 0.2, 0.12, 0.05, k.leg);
    q.box(0, 0.72, 0.05, 1.45, 0.83, 0.045, BLACK); q.quad([[-0.71, 0.735, 0.074], [0.71, 0.735, 0.074], [0.71, 1.535, 0.074], [-0.71, 1.535, 0.074]], [0, 0, 1], GLASS); vase(q, k, -0.8, 0.48, 0.2, 0.3); q.box(0.75, 0.48, 0.2, 0.26, 0.05, 0.2, BLACK); q.box(0, 0.48, 0.24, 0.9, 0.06, 0.09, BLACK); } },
  shelf: { w: 0.95, d: 0.32, h: 2.0, front: 0.5, make(q, k) {
    const m = k.rnd() > 0.4 ? woodOf(k) : WHITE; for (const s of [-1, 1]) q.box(s * 0.46, 0, 0.16, 0.025, 2.0, 0.32, m); q.box(0, 0, 0.01, 0.93, 2.0, 0.015, m, 'f'); for (let i = 0; i < 6; i++) q.box(0, i ? i * 0.385 + 0.05 : 0.06, 0.16, 0.9, 0.024, 0.31, m, 'tbf');
    for (let i = 0; i < 5; i++) { const y = i ? i * 0.385 + 0.074 : 0.084, t = k.rnd(); if (t < 0.75) books(q, k, -0.16, y, 0.23, 0.56, 0.25); if (t > 0.6) vase(q, k, 0.28, y, 0.17, 0.22); else if (t > 0.3) q.box(0.28, y, 0.18, 0.24, 0.2, 0.2, cloth(k.second)); else plant(q, k, 0.28, 0.17, 0.25, y); } } },
  console: { w: 1.1, d: 0.34, h: 0.85, front: 0.6, make(q, k) { q.box(0, 0.8, 0.17, 1.1, 0.035, 0.34, woodOf(k)); q.legs(1.06, 0.3, 0.17, 0.8, 0.035, k.leg); q.box(0, 0.6, 0.17, 1.0, 0.18, 0.3, woodOf(k, 0.92)); fronts(q, 0, 0.61, 0.32, 0.98, 0.16, 2, 1, woodOf(k), null); vase(q, k, -0.35, 0.835, 0.17, 0.3); q.box(0.3, 0.835, 0.18, 0.2, 0.03, 0.16, S('#8c6b52')); q.round(0.3, 0.865, 0.18, 0.05, 0.03, STEEL, 0.07); } },
  shoes: { w: 0.9, d: 0.3, h: 1.0, front: 0.6, make(q) { q.box(0, 0.05, 0.14, 0.9, 0.93, 0.28, WHITE); fronts(q, 0, 0.07, 0.28, 0.88, 0.9, 1, 3, WHITE); q.box(0, 0.98, 0.15, 0.92, 0.02, 0.3, S('#c9a77c', 'wood')); q.box(0, 0, 0.13, 0.86, 0.05, 0.24, S('#a8a49a')); } },
  hooks: { w: 0.9, d: 0.25, h: 1.9, make(q, k) { q.box(0, 1.6, 0.012, 0.9, 0.12, 0.024, woodOf(k)); for (let i = 0; i < 5; i++) q.box(-0.36 + i * 0.18, 1.63, 0.05, 0.015, 0.03, 0.07, k.leg); for (const [x, y, r, c] of [[-0.36, 0.82, 0.12, cloth(k.cloth, 0.7)], [0, 1.0, 0.1, cloth(k.second)]] as const) { q.round(x, y, 0.13, r, 0.5, c, r * 0.85); q.round(x, y + 0.5, 0.13, r * 0.85, 1.12 - y, c, 0.025, false); } q.soft(0.36, 1.14, 0.09, 0.28, 0.24, 0.11, 0.04, S('#6d4a33', 'cloth')); q.box(0.36, 1.36, 0.09, 0.02, 0.26, 0.012, S('#6d4a33')); } },
  dining: { w: 1.7, d: 1.95, h: 0.76, make(q, k) { q.legs(1.6, 0.85, 0.975, 0.72, 0.06, k.leg); q.box(0, 0.72, 0.975, 1.7, 0.04, 0.95, woodOf(k)); for (const x of [-0.45, 0.45]) { seat(q, k, x, 0.36, 1); seat(q, k, x, 1.59, -1); } q.round(0, 0.76, 0.975, 0.1, 0.05, S('#d9cdb8', undefined, 0.3), 0.17, false); q.round(0, 0.765, 0.975, 0.09, 0.02, S('#a3682f'), 0.14); for (const [x, z, c] of [[-0.05, 0.94, '#c2412f'], [0.05, 0.99, '#d99a2b'], [0, 1.03, '#7fa03a']] as const) q.soft(x, 0.78, z, 0.08, 0.08, 0.08, 0.04, S(c, undefined, 0.2)); } },
  table2: { w: 0.8, d: 1.7, h: 0.76, make(q, k) { q.round(0, 0, 0.85, 0.24, 0.02, k.leg); q.round(0, 0, 0.85, 0.035, 0.73, k.leg); q.round(0, 0.72, 0.85, 0.42, 0.035, woodOf(k)); seat(q, k, 0, 0.32, 1); seat(q, k, 0, 1.38, -1); vase(q, k, 0, 0.755, 0.85, 0.2); } },
  double: { w: 2.75, d: 2.12, h: 1.1, front: 0.55, make(q, k) {
    const head = k.rnd() > 0.4 ? cloth(k.second, 0.85) : woodOf(k); q.soft(0, 0.1, 0.05, 1.72, 1.0, 0.09, 0.03, head); q.box(0, 0.08, 1.1, 1.66, 0.24, 2.0, head); q.legs(1.6, 1.9, 1.1, 0.08, 0.06, k.leg);
    q.soft(0, 0.3, 1.1, 1.62, 0.24, 1.98, 0.06, S('#f1eee7', 'cloth')); q.soft(0, 0.36, 1.36, 1.72, 0.23, 1.5, 0.08, cloth(k.cloth, 1.15)); q.soft(0, 0.44, 1.8, 1.73, 0.18, 0.55, 0.06, cloth(k.second)); for (const s of [-1, 1]) { q.soft(s * 0.4, 0.5, 0.36, 0.68, 0.16, 0.44, 0.07, S('#f6f4ef', 'cloth'), 0.45); if (q.fine) q.soft(s * 0.36, 0.53, 0.54, 0.46, 0.14, 0.34, 0.06, cloth(k.second), 0.6);
      q.box(s * 1.12, 0.1, 0.21, 0.46, 0.4, 0.4, woodOf(k)); fronts(q, s * 1.12, 0.12, 0.41, 0.44, 0.36, 1, 2, woodOf(k, 1.05), null); q.legs(0.44, 0.38, 0.21, 0.1, 0.03, k.leg, s * 1.12); q.round(s * 1.12, 0.5, 0.18, 0.07, 0.02, k.leg); q.round(s * 1.12, 0.52, 0.18, 0.012, 0.18, k.leg); q.round(s * 1.12, 0.67, 0.18, 0.13, 0.17, S('#f3e6cd', 'cloth', 0, 0.45), 0.09); } } },
  single: { w: 1.0, d: 2.05, h: 0.9, front: 0.5, make(q, k) { q.box(0, 0.1, 1.03, 0.98, 0.22, 2.0, woodOf(k)); q.box(0, 0.1, 0.03, 0.98, 0.8, 0.05, woodOf(k)); q.legs(0.95, 1.95, 1.03, 0.1, 0.05, k.leg); q.soft(0, 0.3, 1.04, 0.92, 0.2, 1.94, 0.05, S('#f1eee7', 'cloth')); q.soft(0, 0.34, 1.3, 0.97, 0.2, 1.4, 0.07, cloth(k.cloth, 1.2)); q.soft(0, 0.48, 0.32, 0.62, 0.14, 0.4, 0.06, S('#f6f4ef', 'cloth'), 0.3); q.soft(0.1, 0.52, 0.7, 0.36, 0.3, 0.13, 0.06, cloth(k.second), 0.5); } },
  wardrobe: { w: 1.8, d: 0.6, h: 2.3, front: 0.65, make(q, k) { const m = k.rnd() > 0.5 ? WHITE : woodOf(k, 1.1); q.box(0, 0.06, 0.29, 1.8, 2.24, 0.58, m, 'lrtfk'); q.box(0, 0, 0.27, 1.74, 0.06, 0.52, S('#77716a')); fronts(q, 0, 0.07, 0.58, 1.78, 2.22, 4, 1, m); } },
  dresser: { w: 1.15, d: 0.46, h: 0.82, front: 0.6, make(q, k) { q.box(0, 0.12, 0.22, 1.15, 0.7, 0.44, woodOf(k)); q.legs(1.1, 0.4, 0.22, 0.12, 0.04, k.leg); fronts(q, 0, 0.13, 0.44, 1.12, 0.67, 2, 3, woodOf(k, 1.08)); q.round(0.3, 0.82, 0.2, 0.05, 0.14, S('#d5c6b0', undefined, 0.3), 0.03); q.box(-0.2, 0.82, 0.2, 0.3, 0.08, 0.2, cloth(k.second)); } },
  desk: { w: 1.35, d: 1.25, h: 1.2, make(q, k) {
    q.box(0, 0.71, 0.32, 1.35, 0.03, 0.64, woodOf(k)); q.legs(1.3, 0.6, 0.32, 0.71, 0.04, k.leg); q.box(0.45, 0.25, 0.32, 0.4, 0.45, 0.5, WHITE); fronts(q, 0.45, 0.26, 0.57, 0.38, 0.43, 1, 3, WHITE);
    q.box(-0.1, 0.74, 0.18, 0.24, 0.015, 0.18, BLACK); q.box(-0.1, 0.75, 0.15, 0.04, 0.14, 0.03, BLACK); q.box(-0.1, 0.84, 0.17, 0.6, 0.36, 0.03, BLACK); q.quad([[-0.385, 0.855, 0.187], [0.185, 0.855, 0.187], [0.185, 1.185, 0.187], [-0.385, 1.185, 0.187]], [0, 0, 1], S('#ffffff', 'print', 0.1, 0.12), cell(11)); q.box(-0.12, 0.74, 0.44, 0.42, 0.015, 0.13, BLACK); q.round(0.5, 0.74, 0.2, 0.035, 0.09, S('#c9543f'));
    q.round(-0.1, 0.04, 0.9, 0.26, 0.03, BLACK, 0.05); q.round(-0.1, 0.06, 0.9, 0.025, 0.36, STEEL); q.soft(-0.1, 0.42, 0.9, 0.48, 0.09, 0.46, 0.04, S('#2f3236', 'cloth')); q.soft(-0.1, 0.58, 1.13, 0.44, 0.52, 0.07, 0.03, S('#2f3236', 'cloth')); } },
  toys: { w: 1.0, d: 0.4, h: 0.8, front: 0.5, make(q, k) { q.box(0, 0, 0.01, 1.0, 0.8, 0.015, WHITE, 'f'); for (let i = 0; i < 4; i++) q.box(-0.49 + i * 0.327, 0, 0.2, 0.02, 0.8, 0.4, WHITE); for (let i = 0; i < 3; i++) q.box(0, i * 0.39, 0.2, 1.0, 0.02, 0.4, WHITE); ['#e2a33b', '#5aa0b8', '#d2604f', '#86ae5a', '#e2a33b', '#9a7fb8'].forEach((c, i) => { if (k.rnd() > 0.15) q.box(-0.327 + (i % 3) * 0.327, 0.02 + Math.floor(i / 3) * 0.39, 0.2, 0.28, 0.22, 0.34, S(c, 'cloth')); }); q.soft(-0.25, 0.8, 0.2, 0.2, 0.24, 0.18, 0.09, S('#b58a5e', 'cloth')); q.soft(-0.25, 1.0, 0.2, 0.15, 0.15, 0.14, 0.07, S('#b58a5e', 'cloth')); q.soft(0.25, 0.8, 0.2, 0.2, 0.2, 0.2, 0.1, S('#d2604f')); } },
  plant: { w: 0.7, d: 0.7, h: 1.35, make(q, k) { plant(q, k, 0, 0.35, 1.35); } },
  lamp: { w: 0.4, d: 0.4, h: 1.6, make(q, k) { q.round(0, 0, 0.2, 0.14, 0.025, k.leg); q.round(0, 0.02, 0.2, 0.013, 1.35, k.leg); q.round(0, 1.3, 0.2, 0.2, 0.28, S('#f3e6cd', 'cloth', 0, 0.5), 0.15, false); } },
} satisfies Record<string, Piece>;
export type PieceName = keyof typeof PIECES;

export function rug(q: Maker, k: Kit, w: number, d: number) { const c = k.rnd() > 0.5 ? S('#e5dccb', 'rug') : { ...cloth(k.second, 1.1), look: 'rug' as const }; q.box(0, 0.002, 0, w, 0.012, d, c, 'lrtfk'); }
/** Two cloths beside a window, and the rod they hang from. Middle of the window at x = 0. */
export function curtains(q: Maker, k: Kit, w: number, top: number) {
  const n = q.fine ? 7 : 4, c = cloth(k.cloth, 1.25); q.box(0, top, 0.07, w + 0.9, 0.022, 0.022, k.leg);
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const a = 0.4 / n, x = s * (w / 2 + 0.02 + a * (i + 0.5)), z = 0.055 + (i % 2) * 0.05, z2 = 0.055 + ((i + 1) % 2) * 0.05, nx = (z - z2) / a, l = Math.hypot(nx, 1); for (const f of [1, -1]) q.quad([[x - a / 2, 0.03, z], [x + a / 2, 0.03, z2], [x + a / 2, top, z2], [x - a / 2, top, z]], [(nx / l) * f, 0, f / l], c); }
}
export function aircon(q: Maker, y: number) { q.soft(0, y, 0.11, 0.9, 0.29, 0.21, 0.05, WHITE); q.box(0, y + 0.025, 0.2, 0.78, 0.03, 0.03, S('#6c7072')); }
export function ceilingLamp(q: Maker, k: Kit, y: number, kind: number) {
  if (kind === 0) { q.round(0, y - 0.09, 0, 0.17, 0.09, LAMP, 0.2); q.round(0, y - 0.095, 0, 0.0, 0.005, LAMP, 0.17, false); return; }
  q.round(0, y - 0.75, 0, 0.006, 0.75, k.leg, 0.006, false); q.round(0, y - 0.95, 0, 0.21, 0.2, { ...cloth(k.second, 0.8), glow: 0.12 }, 0.06); q.soft(0, y - 0.97, 0, 0.11, 0.11, 0.11, 0.055, LAMP);
}
