// Furniture of the shops that are only in the mall: gym, bookshop, office and the foyer of a cinema.
import { bookcase } from './chabad.ts';
import { books } from '../home/parts.ts';
import type { Piece } from '../home/pieces.ts';
import { BLACK, LEG, RUBBER, S, STEEL } from '../home/stuff.ts';
import { luck, wood } from './goods.ts';

const GREY = S('#3a3d41', undefined, 0.35), PAD = S('#232427', 'leather', 0.2), SCREEN = S('#16324a', undefined, 0.6, 0.5), RED = S('#a8322c', undefined, 0.35), CHROME = S('#c4c7c9', 'metal', 0.6);

export const treadmill = (): Piece => ({ w: 0.85, d: 1.85, h: 1.45, make(q) {
  q.box(0, 0.06, 0.95, 0.78, 0.13, 1.7, GREY); q.box(0, 0.19, 1, 0.52, 0.012, 1.5, RUBBER, 'tlrf'); q.soft(0, 0.06, 0.22, 0.76, 0.26, 0.4, 0.05, BLACK, 0, 0);
  for (const s of [-1, 1]) { q.box(s * 0.35, 0.19, 1, 0.1, 0.03, 1.5, STEEL, 'tlrf'); q.tube([[s * 0.37, 0.15, 0.32], [s * 0.37, 1.1, 0.14], [s * 0.35, 1.12, 0.3], [s * 0.35, 0.98, 0.72]], 0.026, GREY); }
  q.soft(0, 1.05, 0.14, 0.74, 0.34, 0.07, 0.03, BLACK, -0.25, 0); q.quad([[-0.24, 1.14, 0.19], [0.24, 1.14, 0.19], [0.24, 1.33, 0.14], [-0.24, 1.33, 0.14]], [0, 0.25, 0.97], SCREEN); q.box(0, 0.96, 0.3, 0.7, 0.03, 0.04, GREY);
} });
export const bike = (): Piece => ({ w: 0.6, d: 1.15, h: 1.3, make(q) {
  for (const z of [0.15, 1]) q.box(0, 0, z, 0.55, 0.07, 0.09, BLACK); q.tube([[0, 0.05, 0.15], [0, 0.4, 0.3], [0, 1.1, 0.22]], 0.04, GREY); q.tube([[0, 0.05, 1], [0, 0.45, 0.75], [0, 0.86, 0.85]], 0.035, GREY); q.tube([[0, 0.38, 0.3], [0, 0.42, 0.78]], 0.045, GREY);
  q.turned(0, 0.15, 0.3, [[0.01, 0], [0.01, 0.01]], GREY); q.soft(0, 0.86, 0.86, 0.22, 0.07, 0.27, 0.03, PAD); q.tube([[-0.22, 1.15, 0.42], [-0.2, 1.12, 0.22], [0.2, 1.12, 0.22], [0.22, 1.15, 0.42]], 0.016, RUBBER); q.box(0, 1.14, 0.2, 0.26, 0.18, 0.03, BLACK); q.box(0, 1.16, 0.217, 0.22, 0.13, 0.004, SCREEN, 'f');
  q.box(0, 0.18, 0.34, 0.09, 0.42, 0.5, RED); for (const s of [-1, 1]) q.box(s * 0.13, 0.3 + s * 0.1, 0.6, 0.1, 0.02, 0.07, RUBBER);
} });
/** A tower of weights pulled with a cable, and the seat before it. */
export const tower = (c = '#a8322c'): Piece => ({ w: 1.1, d: 1.6, h: 2.15, make(q) {
  for (const s of [-1, 1]) q.box(s * 0.42, 0, 0.18, 0.07, 2.12, 0.09, GREY); q.box(0, 2.06, 0.35, 0.92, 0.09, 0.5, GREY); q.box(0, 0, 0.8, 0.12, 0.08, 1.5, GREY); q.box(0, 0, 0.2, 0.95, 0.07, 0.3, GREY);
  for (let i = 0; i < (q.fine ? 12 : 4); i++) { const h = q.fine ? 0.055 : 0.17; q.box(0, 0.1 + i * (h + 0.005), 0.18, 0.56, h, 0.16, i % 3 === 2 ? S('#6a6d70', undefined, 0.3) : BLACK, 'lrtfk'); } for (const s of [-1, 1]) q.tube([[s * 0.18, 0.08, 0.18], [s * 0.18, 2.06, 0.18]], 0.012, CHROME);
  q.soft(0, 0.46, 1, 0.34, 0.09, 0.42, 0.035, S(c, 'leather', 0.2)); q.box(0, 0.06, 1, 0.07, 0.4, 0.07, GREY); q.tube([[0, 2.06, 0.55], [0, 1.78, 0.62]], 0.006, BLACK); q.tube([[-0.5, 1.66, 0.66], [-0.3, 1.78, 0.62], [0.3, 1.78, 0.62], [0.5, 1.66, 0.66]], 0.016, CHROME);
} });
export const benchPress = (): Piece => ({ w: 1.9, d: 1.5, h: 1.25, make(q) {
  q.soft(0, 0.4, 0.95, 0.3, 0.09, 1.1, 0.035, PAD); for (const z of [0.5, 1.35]) { q.box(0, 0, z, 0.5, 0.05, 0.07, GREY); q.box(0, 0.04, z, 0.07, 0.38, 0.07, GREY); } for (const s of [-1, 1]) { q.box(s * 0.5, 0, 0.3, 0.07, 1.1, 0.07, GREY); q.box(s * 0.5, 0, 0.45, 0.07, 0.05, 0.6, GREY); }
  q.tube([[-0.94, 1.06, 0.36], [0.94, 1.06, 0.36]], 0.014, CHROME); for (const s of [-1, 1]) for (const [x, r] of [[0.72, 0.21], [0.78, 0.21], [0.84, 0.14]] as const) plate(q, s * x, 1.06, 0.36, r, 0.045);
} });
/** A weight on a bar: a flat wheel that stands upright. */
const plate = (q: Parameters<Piece['make']>[0], x: number, y: number, z: number, r: number, t: number) => { const n = q.fine ? 16 : 8, at = (i: number, s: number): [number, number, number] => { const g = (i / n) * Math.PI * 2; return [x + (s * t) / 2, y + Math.sin(g) * r, z + Math.cos(g) * r]; }; for (let i = 0; i < n; i++) { const g = ((i + 0.5) / n) * Math.PI * 2; q.quad([at(i, -1), at(i, 1), at(i + 1, 1), at(i + 1, -1)], [0, Math.sin(g), Math.cos(g)], BLACK); for (const s of [-1, 1]) q.quad([[x + (s * t) / 2, y, z], at(i, s), at(i + 1, s)], [s, 0, 0], RUBBER); } };
export const dumbbells = (w: number): Piece => ({ w, d: 0.55, h: 1.05, make(q) {
  for (const s of [-1, 1]) q.box(s * (w / 2 - 0.05), 0, 0.27, 0.07, 1, 0.5, GREY); for (let j = 0; j < 3; j++) { const y = 0.22 + j * 0.34; q.box(0, y, 0.3 - j * 0.05, w - 0.12, 0.03, 0.34, GREY); const n = Math.floor((w - 0.2) / (q.fine ? 0.19 : 0.38)); for (let i = 0; i < n; i++) { const x = (i + 0.5 - n / 2) * ((w - 0.2) / n), r = 0.045 + (2 - j) * 0.016; for (const e of [-1, 1]) q.turned(x, y + 0.03, 0.3 - j * 0.05 + e * 0.1, [[r, 0], [r, r * 1.9]], BLACK, 1, 0.55); q.box(x, y + 0.03 + r * 0.8, 0.3 - j * 0.05, 0.028, 0.028, 0.16, CHROME, 'lrt'); } }
} });
export const mirror = (w: number, h = 2): Piece => ({ w, d: 0.03, h, make(q) { q.box(0, 0, 0.012, w, h, 0.02, S('#9fb0b6', undefined, 0.96), 'flrt'); const n = Math.max(1, Math.round(w / 1.4)); for (let i = 1; i < n; i++) q.box((i / n - 0.5) * w, 0, 0.024, 0.006, h, 0.003, BLACK, 'f'); } });
export const mats = (w: number, d: number): Piece => ({ w, d, h: 0.03, make(q) { const n = Math.max(1, Math.round(w / 0.7)); for (let i = 0; i < n; i++) q.box((i + 0.5 - n / 2) * (w / n), 0, d / 2, w / n - 0.12, 0.018, d, S(['#3a5f86', '#6d6f73', '#8a3a36'][i % 3], 'linen'), 'tlrfk'); } });

/** A table of books lying in piles, covers up. */
export const bookTable = (w: number, d = 0.9): Piece => ({ w, d, h: 0.95, make(q) {
  const r = luck(Math.round(w * 733)), m = wood('#9a7048'), C = ['#b8432f', '#2f5d86', '#e3c65a', '#3f7a58', '#efe9dc', '#7a4a86', '#d8783a', '#2a2d33']; q.box(0, 0.72, d / 2, w, 0.04, d, m); q.legs(w - 0.08, d - 0.08, d / 2, 0.72, 0.06, m); q.box(0, 0.2, d / 2, w - 0.1, 0.03, d - 0.1, m);
  const nx = Math.floor(w / 0.24), nz = Math.floor(d / 0.3); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const k = 1 + Math.floor(r() * 4), x = (i + 0.5 - nx / 2) * (w / nx), z = (j + 0.5) * (d / nz); for (let n = 0; n < (q.fine ? k : 1); n++) { const c = C[Math.floor(r() * 8)], t = q.fine ? 0.026 : 0.026 * k; q.box(x + (r() - 0.5) * 0.015, 0.76 + n * 0.028, z, 0.15, t, 0.22, S(c, undefined, 0.3)); } if (q.fine) { const y = 0.7605 + k * 0.028; q.quad([[x - 0.05, y, z - 0.02], [x + 0.05, y, z - 0.02], [x + 0.05, y, z - 0.07], [x - 0.05, y, z - 0.07]], [0, 1, 0], S('#f4efe2')); } }
} });
/** A low shelf with picture books standing face out. */
export const kidsShelf = (w: number): Piece => ({ w, d: 0.36, h: 1.15, make(q) { const r = luck(Math.round(w * 389)), m = S('#e6dcc8', undefined, 0.15), C = ['#e4572e', '#29a0b1', '#f2c14e', '#76b041', '#a25fa8', '#f4f1e8']; for (const s of [-1, 1]) q.box(s * (w / 2 - 0.015), 0, 0.17, 0.03, 1.15, 0.34, m); for (let j = 0; j < 3; j++) { const y = 0.1 + j * 0.34; q.box(0, y, 0.2, w, 0.02, 0.28, m); q.box(0, y + 0.02, 0.33, w, 0.05, 0.015, m); const n = Math.floor(w / 0.24); for (let i = 0; i < n; i++) q.box((i + 0.5 - n / 2) * (w / n), y + 0.025, 0.26 - j * 0.03, 0.19, 0.25, 0.02, S(C[Math.floor(r() * 6)], undefined, 0.3)); } } });
export { bookcase };

/** A cupboard with files. */
export const files = (w: number): Piece => ({ w, d: 0.42, h: 2, make(q) { const r = luck(Math.round(w * 613)), m = S('#d9d5cb', undefined, 0.2); q.box(0, 0, 0.2, w, 0.8, 0.4, m); for (const s of [-1, 1]) { q.box(s * 0.02, 0.35, 0.405, 0.012, 0.12, 0.012, STEEL); q.box(s * (w / 2 - 0.012), 0.8, 0.2, 0.024, 1.2, 0.38, m); } q.box(0, 0.8, 0.012, w, 1.2, 0.02, m, 'f'); for (let j = 0; j < 4; j++) { q.box(0, 0.8 + j * 0.393, 0.2, w, 0.02, 0.38, m); if (j < 3) books(q, r, -w / 2 + 0.04, 0.82 + j * 0.393, 0.3, w - 0.08, 0.32, 0.26); } } });

/** The counter of a cinema: popcorn in a lit case, cups, the till. */
export const popcorn = (w: number): Piece => ({ w, d: 0.8, h: 1.75, make(q) {
  const body = S('#5b2026', undefined, 0.35), top = S('#2a2624', 'marble', 0.5), r = luck(77); q.box(0, 0, 0.4, w, 1, 0.74, body); q.box(0, 1, 0.4, w + 0.04, 0.045, 0.8, top); for (let i = 0; i < Math.round(w / 0.4); i++) q.box(-w / 2 + 0.2 + i * 0.4, 0.1, 0.775, 0.3, 0.78, 0.012, S('#7a2c30', undefined, 0.4), 'f'); q.box(0, 0.06, 0.78, w, 0.02, 0.01, S('#ffb45e', undefined, 0, 1.5), 'f');
  // The case with popcorn.
  const x = -w / 2 + 0.55; for (const a of [-1, 1]) for (const b of [-1, 1]) q.box(x + a * 0.4, 1.045, 0.38 + b * 0.24, 0.03, 0.66, 0.03, RED); q.box(x, 1.7, 0.38, 0.86, 0.09, 0.56, RED); q.box(x, 1.69, 0.38, 0.7, 0.008, 0.4, S('#fff0cc', undefined, 0, 1.8), 'bx'); q.box(x, 1.045, 0.38, 0.8, 0.05, 0.5, STEEL);
  for (let i = 0; i < (q.fine ? 90 : 18); i++) { const k = q.fine ? 0.045 : 0.1; q.soft(x + (r() - 0.5) * 0.7, 1.09 + r() * r() * 0.2, 0.38 + (r() - 0.5) * 0.4, k, k, k, k * 0.45, S(r() < 0.3 ? '#f0cf76' : '#f6ecc9'), 0, 0); }
  // Paper tubs with stripes, and cups.
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { q.round(x + 0.62 + i * 0.13, 1.045 + j * 0.09, 0.3, 0.04, 0.15, i % 2 ? RED : S('#f2ede0'), 0.055); }
  q.box(w / 2 - 0.4, 1.045, 0.42, 0.34, 0.22, 0.05, BLACK); q.box(w / 2 - 0.4, 1.06, 0.394, 0.3, 0.18, 0.004, SCREEN, 'k');
} });
/** A high round table with two stools. */
export const highTable = (): Piece => ({ w: 1.5, d: 0.7, h: 1.08, make(q) { q.round(0, 0, 0.35, 0.24, 0.02, LEG); q.round(0, 0.02, 0.35, 0.03, 1.02, LEG); q.round(0, 1.04, 0.35, 0.32, 0.035, wood('#6a4630')); for (const s of [-1, 1]) { q.round(s * 0.55, 0, 0.35, 0.18, 0.02, LEG); q.round(s * 0.55, 0.02, 0.35, 0.022, 0.68, LEG); q.soft(s * 0.55, 0.7, 0.35, 0.34, 0.08, 0.34, 0.035, S('#8a3a2c', 'leather', 0.2)); } } });
/** A double door to a hall where a film is on. */
export const screenDoor = (): Piece => ({ w: 1.7, d: 0.08, h: 2.3, make(q) { const m = S('#4a1c20', 'leather', 0.2); q.box(0, 0, 0.02, 1.7, 2.3, 0.05, BLACK); for (const s of [-1, 1]) { q.soft(s * 0.4, 0.04, 0.05, 0.76, 2.16, 0.06, 0.02, m, 0, 0); q.box(s * 0.08, 0.95, 0.1, 0.03, 0.3, 0.03, STEEL); q.round(s * 0.4, 1.55, 0.075, 0.1, 0.012, S('#1a1c1e', undefined, 0.6)); } q.box(0, 2.16, 0.055, 0.3, 0.1, 0.02, S('#3fae62', undefined, 0, 1.2), 'f'); } });
