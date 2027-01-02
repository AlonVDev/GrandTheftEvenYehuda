// The Chabad house on HaMeyasdim: a room to learn, pray and eat together. Nothing is sold here. What the real room looks like is not known.
import { books, diner } from '../home/parts.ts';
import type { Piece } from '../home/pieces.ts';
import { LEG, LINEN, S, STEEL } from '../home/stuff.ts';
import { luck, wood } from './goods.ts';

const GOLD = S('#c9a24a', 'metal', 0.5), VELVET = S('#22306e', 'cloth'), WINE = S('#5a1626', undefined, 0.6);

/** Holy books from the floor to above one's head. */
export const bookcase = (w: number): Piece => ({ w, d: 0.34, h: 2.2, make(q) {
  const r = luck(Math.round(w * 977)), m = wood('#7a5234'); q.box(0, 0, 0.012, w, 2.2, 0.02, wood('#6a4429'), 'fx');
  for (const s of [-1, 1]) q.box(s * (w / 2 - 0.015), 0, 0.17, 0.03, 2.2, 0.32, m);
  for (let i = 0; i < 7; i++) { const y = i < 6 ? 0.06 + i * 0.35 : 2.17; q.box(0, y, 0.17, w - 0.06, 0.025, 0.31, m); if (i < 6) books(q, r, -w / 2 + 0.05, y + 0.025, 0.28, w - 0.1, 0.27, 0.2); }
} });

/** The ark: pillars, a velvet curtain with a gold hem and the two tablets above it. */
export const ark = (w = 1.5): Piece => ({ w, d: 0.55, h: 2.4, make(q) {
  const m = wood('#8a5c38'), dark = wood('#6a4429'); q.box(0, 0, 0.27, w, 0.16, 0.54, dark); q.box(0, 0.16, 0.2, w - 0.1, 1.84, 0.38, m); q.box(0, 2, 0.25, w, 0.12, 0.48, dark);
  for (const s of [-1, 1]) q.turned(s * (w / 2 - 0.12), 0.16, 0.44, [[0.085, 0], [0.085, 0.07], [0.06, 0.1], [0.055, 1.72], [0.085, 1.77], [0.085, 1.84]], m);
  const wide = w - 0.5, folds = q.fine ? 9 : 5; for (let i = 0; i < folds; i++) q.soft((i + 0.5 - folds / 2) * (wide / folds), 0.24, 0.41, wide / folds + 0.012, 1.7, 0.05, 0.02, VELVET, 0, 0);
  q.box(0, 0.3, 0.445, wide, 0.05, 0.006, GOLD); q.box(0, 1.72, 0.445, wide, 0.03, 0.006, GOLD); q.tube([[-w / 2 + 0.2, 1.95, 0.45], [w / 2 - 0.2, 1.95, 0.45]], 0.014, GOLD);
  for (const s of [-1, 1]) { q.box(s * 0.095, 2.12, 0.3, 0.17, 0.2, 0.05, S('#e6dfcf', undefined, 0.2)); q.turned(s * 0.095, 2.28, 0.3, [[0.085, 0], [0.08, 0.05], [0.05, 0.09], [0, 0.11]], S('#e6dfcf', undefined, 0.2), 1, 0.3); }
} });

/** A long table with a white cloth, laid for Shabbat: two candles, wine and bread under its cover. Chairs on both sides. */
export const shabbat = (w: number): Piece => ({ w, d: 1.8, h: 0.78, make(q) {
  q.box(0, 0.72, 0.9, w, 0.03, 0.8, wood('#8a6440')); q.legs(w - 0.15, 0.7, 0.9, 0.72, 0.05, wood('#7a5234')); q.soft(0, 0.5, 0.9, w + 0.02, 0.262, 0.84, 0.012, LINEN, 0, 0);
  const n = Math.max(2, Math.floor(w / 0.6)); for (let i = 0; i < n; i++) { const x = (i + 0.5 - n / 2) * (w / n); diner(q, x, 0.3, 0, 1, LEG, S('#3a3d40', 'leather', 0.15)); diner(q, x, 1.5, 0, -1, LEG, S('#3a3d40', 'leather', 0.15)); }
  for (const s of [-1, 1]) { q.turned(0.2 + s * 0.09, 0.762, 0.9, [[0.05, 0], [0.045, 0.02], [0.014, 0.04], [0.014, 0.16], [0.028, 0.19]], STEEL); q.round(0.2 + s * 0.09, 0.95, 0.9, 0.011, 0.11, S('#f4efe2')); q.round(0.2 + s * 0.09, 1.065, 0.9, 0.006, 0.022, S('#ffc864', undefined, 0, 3)); }
  q.turned(-0.15, 0.762, 0.85, [[0.03, 0], [0.008, 0.02], [0.008, 0.07], [0.034, 0.09], [0.038, 0.15], [0.03, 0.15], [0, 0.13]], STEEL); q.turned(-0.28, 0.762, 0.98, [[0.037, 0], [0.037, 0.19], [0.013, 0.24], [0.013, 0.3], [0, 0.3]], WINE);
  q.soft(-0.58, 0.762, 0.9, 0.36, 0.09, 0.24, 0.04, S('#f2ecdc', 'linen')); q.box(-0.58, 0.852, 0.9, 0.24, 0.002, 0.012, GOLD);
} });
