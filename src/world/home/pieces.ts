// The furniture of living rooms, bedrooms and studies. Every piece is drawn in code; sizes are those of ordinary shops, in metres.
import { type RGB, shade } from '../build/mesh.ts';
import type { Maker } from './maker.ts';
import type { Stuff } from './paint.ts';
import { bedding, books, bowl, cell, couch, diner, easy, fronts, headboard, keys, monitor, mug, plant, swivel, vase } from './parts.ts';
import type { Style } from './shell.ts';
import { BLACK, GLASS, LAMP, RUBBER, S, SPINES, STEEL, WHITE, cloth, of } from './stuff.ts';

export interface Kit { st: Style; cloth: RGB; second: RGB; leg: Stuff; rnd: () => number }
export interface Piece { w: number; d: number; h: number; /** Metres of free floor it needs in front. */ front?: number; make: (q: Maker, k: Kit) => void }

export const woodOf = (k: Kit, tone = 1): Stuff => ({ c: shade(k.st.wood, tone), look: 'wood', gloss: 0.15 });
const SHADE = S('#f3e6cd', 'linen', 0, 0.5);

export function picture(q: Maker, k: Kit, x: number, y: number, w: number, h: number) {
  const i = Math.floor(k.rnd() * 8), m = k.rnd() > 0.5 ? S('#2c2c2d', undefined, 0.15) : woodOf(k), t = 0.022, mount = Math.min(w, h) * 0.12;
  for (const s of [-1, 1]) { q.box(x + s * (w / 2 - t / 2), y, 0.016, t, h, 0.032, m, 'lrtbf'); q.box(x, y + (s > 0 ? h - t : 0), 0.0155, w - t * 2, t, 0.031, m, 'tbf'); }
  // A white mount round the print, set back in the frame.
  q.box(x, y + t, 0.01, w - t * 2, h - t * 2, 0.02, S('#f4f1ea'), 'fx');
  const a = w / 2 - t - mount, b = y + t + mount, c = y + h - t - mount; q.quad([[x - a, b, 0.0212], [x + a, b, 0.0212], [x + a, c, 0.0212], [x - a, c, 0.0212]], [0, 0, 1], S('#ffffff', 'print', 0.12), cell(i));
}
/** A flat television on its stand, or, without one, on the wall. */
export function television(q: Maker, y: number, w: number, z = 0.05, foot = false) {
  const h = w * 0.565; q.box(0, y, z, w, h, 0.03, BLACK); q.box(0, y + 0.02, z - 0.02, w * 0.5, h * 0.6, 0.03, BLACK, 'lrtb'); q.box(0, y + 0.012, z + 0.0155, w - 0.016, h - 0.022, 0.001, GLASS, 'fx'); q.box(w / 2 - 0.05, y + 0.004, z + 0.0156, 0.012, 0.003, 0.001, S('#c23a30', undefined, 0, 0.6), 'fx');
  if (foot) for (const s of [-1, 1]) q.tube([[s * w * 0.36, y + 0.02, z], [s * w * 0.4, y - 0.06, z + 0.12]], 0.008, BLACK), q.tube([[s * w * 0.36, y + 0.02, z], [s * w * 0.4, y - 0.06, z - 0.03]], 0.008, BLACK);
}
/** A lamp that stands on something: foot, stem, shade and bulb. */
function tableLamp(q: Maker, k: Kit, x: number, y: number, z: number) { q.turned(x, y, z, [[0.06, 0], [0.065, 0.01], [0.035, 0.03], [0.05, 0.08], [0.045, 0.13], [0.012, 0.17], [0.01, 0.2]], k.rnd() > 0.5 ? S('#d9cdb8', undefined, 0.35) : S('#5f7378', undefined, 0.35)); q.round(x, y + 0.19, z, 0.13, 0.16, SHADE, 0.09, false); q.soft(x, y + 0.2, z, 0.06, 0.09, 0.06, 0.03, LAMP); }
/** Bedside table: a drawer above, an open shelf with a book below. */
function bedside(q: Maker, k: Kit, x: number, m: Stuff, w = 0.46) {
  for (const s of [-1, 1]) q.box(x + s * (w / 2 - 0.01), 0.1, 0.21, 0.02, 0.4, 0.4, m); for (const y of [0.1, 0.3, 0.485]) q.box(x, y, 0.21, w, 0.02, 0.4, m); q.box(x, 0.12, 0.015, w - 0.03, 0.37, 0.01, m, 'fx'); fronts(q, x, 0.32, 0.395, w - 0.045, 0.165, 1, 1, m, null); q.turned(x, 0.4, 0.42, [[0.012, 0], [0.012, 0.015], [0, 0.02]], STEEL);
  q.legs(w - 0.02, 0.38, 0.21, 0.1, 0.03, k.leg, x); q.box(x - 0.05, 0.121, 0.24, 0.17, 0.03, 0.24, SPINES[Math.floor(k.rnd() * 12)]); tableLamp(q, k, x, 0.505, 0.17); q.box(x + 0.02, 0.505, 0.34, 0.12, 0.018, 0.09, SPINES[Math.floor(k.rnd() * 12)]);
}

const sofa = (w: number): Piece => ({ w, d: 0.95, h: 0.84, front: 0.7, make(q, k) { const look = k.rnd() > 0.78 ? 'leather' : k.rnd() > 0.5 ? 'linen' : 'cloth', shine = look === 'leather' ? 0.14 : 0; couch(q, 0, w, of(k.cloth, look, 1, shine), of(k.cloth, look, 1.06, shine), of(k.second, 'knit'), 'lr', k.leg); } });
const bowed = (m: Stuff, k: Kit): Stuff => (k.rnd() > 0.5 ? m : cloth(k.second, 0.95));

export const PIECES = {
  sofa3: sofa(2.3), sofa2: sofa(1.7),
  armchair: { w: 0.85, d: 0.85, h: 0.85, front: 0.5, make(q, k) { const look = k.rnd() > 0.6 ? 'knit' : 'linen'; easy(q, of(k.second, look), of(k.second, look, 1.06), woodOf(k, 0.9)); } },
  coffee: { w: 1.15, d: 0.62, h: 0.4, make(q, k) {
    for (const a of [-1, 1]) for (const b of [-1, 1]) q.tube([[a * 0.49, 0.36, 0.31 + b * 0.22], [a * 0.54, 0, 0.31 + b * 0.27]], 0.022, k.leg, 0.013); q.soft(0, 0.355, 0.31, 1.15, 0.036, 0.62, 0.016, woodOf(k), 0, 0); q.box(0, 0.15, 0.31, 0.96, 0.016, 0.44, woodOf(k, 0.85));
    q.box(-0.27, 0.392, 0.32, 0.3, 0.022, 0.21, S('#3f5866', undefined, 0.2)); q.box(-0.26, 0.414, 0.315, 0.25, 0.018, 0.18, S('#d8cdb9', undefined, 0.15)); q.box(0.05, 0.392, 0.45, 0.045, 0.017, 0.16, BLACK); mug(q, 0.03, 0.391, 0.2, '#e2ddd2'); vase(q, k.rnd, 0.33, 0.391, 0.33, 0.2); books(q, k.rnd, -0.3, 0.166, 0.4, 0.24, 0.02, 0.16);
  } },
  tv: { w: 2.0, d: 0.42, h: 1.6, front: 0.9, make(q, k) {
    const m = k.rnd() > 0.5 ? WHITE : woodOf(k, 1.05); q.box(0, 0.12, 0.2, 2.0, 0.36, 0.4, woodOf(k)); fronts(q, 0, 0.135, 0.4, 1.97, 0.33, 4, 1, m, null); for (let i = 0; i < 4; i++) q.box(-0.74 + i * 0.4925, 0.449, 0.419, 0.12, 0.012, 0.004, BLACK, 'fx'); q.legs(1.9, 0.36, 0.2, 0.12, 0.045, k.leg);
    television(q, 0.72, 1.45); vase(q, k.rnd, -0.85, 0.48, 0.2, 0.26); q.box(0.77, 0.48, 0.2, 0.26, 0.045, 0.2, BLACK); q.box(0.68, 0.5, 0.3005, 0.03, 0.006, 0.001, S('#7fd0ff', undefined, 0, 0.5), 'fx'); q.soft(0, 0.48, 0.25, 0.9, 0.065, 0.09, 0.028, S('#2a2b2e', 'linen'), 0, 0); books(q, k.rnd, -0.66, 0.48, 0.28, 0.16, 0.2);
  } },
  shelf: { w: 0.95, d: 0.32, h: 2.0, front: 0.5, make(q, k) {
    const m = k.rnd() > 0.4 ? woodOf(k) : WHITE; for (const s of [-1, 1]) q.box(s * 0.46, 0, 0.16, 0.025, 2.0, 0.32, m); q.box(0, 0, 0.01, 0.93, 2.0, 0.015, m, 'fx'); for (let i = 0; i < 6; i++) q.box(0, i ? i * 0.385 + 0.05 : 0.06, 0.16, 0.9, 0.024, 0.31, m, 'tbf');
    for (let i = 0; i < 5; i++) { const y = i ? i * 0.385 + 0.074 : 0.084, t = k.rnd(); if (t < 0.75) books(q, k.rnd, -0.44, y, 0.27, 0.56, 0.27, 0.19); else picture(q, k, -0.2, y, 0.22, 0.28); if (t > 0.6) vase(q, k.rnd, 0.29, y, 0.17, 0.2); else if (t > 0.3) crate(q, 0.29, y, 0.17, 0.26, 0.2, 0.24); else plant(q, k.rnd, 0.29, 0.17, 0.25, y); }
  } },
  console: { w: 1.1, d: 0.34, h: 0.85, front: 0.6, make(q, k) {
    q.box(0, 0.8, 0.17, 1.1, 0.03, 0.34, woodOf(k)); for (const a of [-1, 1]) for (const b of [-1, 1]) q.tube([[a * 0.48, 0.62, 0.17 + b * 0.12], [a * 0.51, 0, 0.17 + b * 0.14]], 0.018, k.leg, 0.011); q.box(0, 0.62, 0.17, 1.02, 0.18, 0.3, woodOf(k, 0.92)); fronts(q, 0, 0.628, 0.32, 1.0, 0.165, 2, 1, woodOf(k), null); for (const s of [-1, 1]) q.turned(s * 0.25, 0.7, 0.34, [[0.013, 0], [0.013, 0.014], [0, 0.02]], STEEL);
    tableLamp(q, k, -0.38, 0.83, 0.16); bowl(q, 0.12, 0.83, 0.18, 0.09, S('#6d7f80', undefined, 0.35), false); q.tube([[0.1, 0.86, 0.17], [0.15, 0.862, 0.2]], 0.006, STEEL); picture(q, k, 0.4, 0.83, 0.16, 0.21);
  } },
  shoes: { w: 0.9, d: 0.3, h: 1.0, front: 0.6, make(q) { q.box(0, 0.05, 0.14, 0.9, 0.93, 0.28, WHITE); fronts(q, 0, 0.07, 0.28, 0.88, 0.9, 1, 3, WHITE); q.box(0, 0.98, 0.15, 0.92, 0.024, 0.3, S('#c9a77c', 'wood', 0.12)); q.box(0, 0, 0.13, 0.86, 0.05, 0.24, S('#a8a49a')); bowl(q, 0.25, 1.004, 0.15, 0.08, S('#8c9a92', undefined, 0.3), false); } },
  hooks: { w: 0.9, d: 0.25, h: 1.9, make(q, k) {
    q.box(0, 1.6, 0.012, 0.9, 0.1, 0.022, woodOf(k)); for (let i = 0; i < 5; i++) { const x = -0.36 + i * 0.18; q.tube([[x, 1.665, 0.02], [x, 1.655, 0.06], [x, 1.68, 0.085]], 0.007, STEEL); q.tube([[x, 1.635, 0.02], [x, 1.61, 0.045], [x, 1.625, 0.06]], 0.006, STEEL); }
    coat(q, -0.36, 1.64, 0.84, cloth(k.cloth, 0.65)); coat(q, -0.05, 1.64, 0.96, of(k.second, 'linen')); q.soft(0.33, 1.05, 0.1, 0.32, 0.26, 0.11, 0.045, S('#7d5a40', 'leather', 0.15), 0, 0.01); q.tube([[0.21, 1.29, 0.1], [0.25, 1.52, 0.08], [0.36, 1.62, 0.07], [0.42, 1.5, 0.08], [0.45, 1.29, 0.1]], 0.009, S('#6a4a34', 'leather', 0.12));
  } },
  dining: { w: 1.7, d: 1.95, h: 0.76, make(q, k) {
    const m = woodOf(k), seat = bowed(woodOf(k, 1.05), k); q.soft(0, 0.722, 0.975, 1.7, 0.038, 0.95, 0.014, m, 0, 0); q.box(0, 0.65, 0.975, 1.44, 0.075, 0.7, woodOf(k, 0.92), 'lrfk'); for (const a of [-1, 1]) for (const b of [-1, 1]) q.tube([[a * 0.7, 0.72, 0.975 + b * 0.34], [a * 0.76, 0, 0.975 + b * 0.4]], 0.034, woodOf(k, 0.92), 0.02);
    for (const x of [-0.42, 0.42]) { diner(q, x, 0.36, 0, 1, woodOf(k, 0.85), seat); diner(q, x, 1.59, 0, -1, woodOf(k, 0.85), seat); } if (q.fine) q.box(0, 0.76, 0.975, 1.3, 0.003, 0.32, of(k.second, 'linen', 1.15), 'lrtfkx'); bowl(q, 0, 0.763, 0.975); mug(q, 0.5, 0.76, 0.75, '#e2ddd2');
  } },
  table2: { w: 0.8, d: 1.7, h: 0.76, make(q, k) { q.turned(0, 0, 0.85, [[0.25, 0], [0.25, 0.012], [0.05, 0.05], [0.032, 0.12], [0.032, 0.68], [0.1, 0.72]], k.leg); q.turned(0, 0.72, 0.85, [[0.4, 0], [0.42, 0.01], [0.42, 0.026], [0.41, 0.035], [0, 0.035]], woodOf(k)); const seat = bowed(woodOf(k), k); diner(q, 0, 0.32, 0, 1, k.leg, seat); diner(q, 0, 1.38, 0, -1, k.leg, seat); vase(q, k.rnd, 0, 0.755, 0.85, 0.18, true); } },
  double: { w: 2.75, d: 2.12, h: 1.1, front: 0.55, make(q, k) {
    const head = k.rnd() > 0.4 ? of(k.second, 'linen', 0.85) : woodOf(k); headboard(q, 0, 1.72, 1.1, head); q.box(0, 0.1, 1.1, 1.66, 0.2, 2.0, head); q.legs(1.6, 1.9, 1.1, 0.1, 0.05, k.leg); bedding(q, 0, 1.66, 1.98, of(k.cloth, 'bedding', 1.12), k.rnd() > 0.35 ? of(k.second, 'knit') : null);
    for (const s of [-1, 1]) bedside(q, k, s * 1.12, woodOf(k));
  } },
  single: { w: 1.0, d: 2.05, h: 0.9, front: 0.5, make(q, k) { q.box(0, 0.1, 1.03, 0.98, 0.2, 2.0, woodOf(k)); headboard(q, 0, 0.98, 0.9, woodOf(k)); q.legs(0.95, 1.95, 1.03, 0.1, 0.05, k.leg); bedding(q, 0, 0.95, 1.92, of(k.cloth, 'bedding', 1.15), of(k.second, 'knit')); } },
  wardrobe: { w: 1.8, d: 0.6, h: 2.3, front: 0.65, make(q, k) { const paint = k.rnd() > 0.5, m = paint ? WHITE : woodOf(k, 1.1); q.box(0, 0.06, 0.29, 1.8, 2.24, 0.58, m, 'lrtfkx'); q.box(0, 0, 0.27, 1.74, 0.06, 0.52, S('#77716a')); fronts(q, 0, 0.07, 0.58, 1.78, 2.2, 4, 1, m, STEEL, paint && k.rnd() > 0.4); q.box(0, 2.27, 0.3, 1.82, 0.03, 0.62, m); } },
  dresser: { w: 1.15, d: 0.46, h: 0.82, front: 0.6, make(q, k) { q.box(0, 0.12, 0.22, 1.13, 0.68, 0.44, woodOf(k)); q.box(0, 0.8, 0.225, 1.15, 0.022, 0.46, woodOf(k)); q.legs(1.1, 0.4, 0.22, 0.12, 0.04, k.leg); fronts(q, 0, 0.13, 0.44, 1.11, 0.66, 2, 3, woodOf(k, 1.08)); tableLamp(q, k, 0.38, 0.822, 0.2); picture(q, k, -0.36, 0.822, 0.18, 0.24); q.soft(-0.05, 0.822, 0.24, 0.22, 0.07, 0.15, 0.015, of(k.second, 'leather'), 0, 0); } },
  desk: { w: 1.35, d: 1.25, h: 1.2, make(q, k) {
    q.box(0, 0.71, 0.32, 1.35, 0.028, 0.64, woodOf(k)); q.legs(1.3, 0.6, 0.32, 0.71, 0.04, k.leg); q.box(0.45, 0.2, 0.32, 0.4, 0.5, 0.5, WHITE); fronts(q, 0.45, 0.21, 0.57, 0.39, 0.48, 1, 3, WHITE);
    monitor(q, -0.1, 0.738, 0.18); keys(q, -0.12, 0.738, 0.46); q.tube([[0.52, 0.738, 0.14], [0.5, 1.0, 0.1], [0.44, 1.12, 0.22]], 0.009, k.leg); q.round(0.43, 1.06, 0.24, 0.07, 0.08, k.leg, 0.03); q.soft(0.43, 1.05, 0.24, 0.07, 0.03, 0.07, 0.014, LAMP); pens(q, 0.33, 0.738, 0.2); books(q, k.rnd, -0.64, 0.738, 0.24, 0.13, 0.22); swivel(q, -0.1, 0.86, of(k.second, 'knit', 0.55));
  } },
  toys: { w: 1.0, d: 0.4, h: 0.8, front: 0.5, make(q, k) {
    q.box(0, 0, 0.01, 1.0, 0.8, 0.015, WHITE, 'fx'); for (let i = 0; i < 4; i++) q.box(-0.49 + i * 0.327, 0, 0.2, 0.02, 0.8, 0.4, WHITE); for (let i = 0; i < 3; i++) q.box(0, i * 0.39, 0.2, 1.0, 0.02, 0.4, WHITE);
    ['#e2a33b', '#5aa0b8', '#d2604f', '#86ae5a', '#e2a33b', '#9a7fb8'].forEach((c, i) => { const x = -0.327 + (i % 3) * 0.327, y = 0.02 + Math.floor(i / 3) * 0.39; if (k.rnd() > 0.2) crate(q, x, y, 0.2, 0.28, 0.22, 0.34, S(c, 'linen')); else books(q, k.rnd, x - 0.14, y, 0.36, 0.26, 0.26, 0.2); });
    bear(q, -0.25, 0.8, 0.2, S('#b58a5e', 'knit')); q.turned(0.24, 0.8, 0.2, [[0, 0], [0.07, 0.03], [0.1, 0.1], [0.07, 0.17], [0, 0.2]], S('#d2604f', undefined, 0.25)); for (let i = 0; i < 3; i++) q.box(0.02 - i * 0.004, 0.8 + i * 0.055, 0.24, 0.054, 0.054, 0.054, S(['#5aa0b8', '#e2a33b', '#86ae5a'][i], undefined, 0.15));
  } },
  plant: { w: 0.7, d: 0.7, h: 1.35, make(q, k) { plant(q, k.rnd, 0, 0.35, 1.35); } },
  lamp: { w: 0.4, d: 0.4, h: 1.6, make(q, k) { q.turned(0, 0, 0.2, [[0.145, 0], [0.145, 0.014], [0.03, 0.028], [0.012, 0.06]], k.leg); q.round(0, 0.02, 0.2, 0.011, 1.4, k.leg); q.round(0, 1.3, 0.2, 0.2, 0.28, SHADE, 0.15, false); q.soft(0, 1.36, 0.2, 0.07, 0.12, 0.07, 0.034, LAMP); q.tube([[0.05, 1.34, 0.2], [0.05, 1.2, 0.2]], 0.002, STEEL); } },
} satisfies Record<string, Piece>;
export type PieceName = keyof typeof PIECES;

/** A coat on a hook: shoulders, body, two sleeves. */
function coat(q: Maker, x: number, top: number, low: number, m: Stuff) { const h = top - low; q.turned(x, low, 0.11, [[0.17, 0], [0.155, h * 0.4], [0.15, h * 0.68], [0.12, h * 0.86], [0.045, h * 0.95], [0.02, h]], m, 1, 0.45); for (const s of [-1, 1]) q.tube([[x + s * 0.1, top - h * 0.16, 0.11], [x + s * 0.165, top - h * 0.5, 0.12], [x + s * 0.16, top - h * 0.78, 0.13]], 0.045, m, 0.036); }
/** A box or basket with a grip, for shelves. */
export function crate(q: Maker, x: number, y: number, z: number, w: number, h: number, d: number, m: Stuff = S('#b39468', 'wicker')) { q.box(x, y, z, w, h, d, m); q.box(x, y + h * 0.7, z + d / 2 + 0.001, w * 0.3, 0.022, 0.003, RUBBER, 'fx'); q.box(x, y + h - 0.012, z, w + 0.008, 0.016, d + 0.008, m); }
function bear(q: Maker, x: number, y: number, z: number, m: Stuff) { q.soft(x, y, z, 0.17, 0.19, 0.15, 0.07, m); q.soft(x, y + 0.16, z + 0.01, 0.14, 0.13, 0.13, 0.06, m); q.soft(x, y + 0.18, z + 0.075, 0.06, 0.05, 0.04, 0.02, S('#e0c9a4', 'knit')); for (const s of [-1, 1]) { q.soft(x + s * 0.055, y + 0.26, z, 0.05, 0.05, 0.03, 0.015, m); q.soft(x + s * 0.09, y + 0.08, z + 0.04, 0.06, 0.06, 0.13, 0.028, m); q.soft(x + s * 0.06, y, z + 0.1, 0.07, 0.07, 0.14, 0.032, m); q.soft(x + s * 0.028, y + 0.235, z + 0.07, 0.013, 0.013, 0.01, 0.005, BLACK); } }
export function pens(q: Maker, x: number, y: number, z: number) { q.turned(x, y, z, [[0.034, 0], [0.036, 0.095], [0.032, 0.095]], S('#5b6a70', 'metal', 0.3)); for (let i = 0; i < 4; i++) q.tube([[x + Math.cos(i * 1.6) * 0.012, y + 0.02, z + Math.sin(i * 1.6) * 0.012], [x + Math.cos(i * 1.6) * 0.03, y + 0.15 + (i % 2) * 0.012, z + Math.sin(i * 1.6) * 0.03]], 0.0038, S(['#c9543f', '#2f4d7a', '#d9b23a', '#33363b'][i], undefined, 0.2)); }

/** A rug lies a finger high, with fringes at its short ends. */
export function rug(q: Maker, k: Kit, w: number, d: number) { const c = k.rnd() > 0.5 ? S('#e5dccb', 'rug') : of(k.second, 'rug', 1.1); q.box(0, 0.002, 0, w, 0.014, d, c, 'lrtfk'); fringe(q, w, d, 0); }
export function fringe(q: Maker, w: number, d: number, z: number) { if (!q.fine) return; const n = Math.round(d / 0.05), m = S('#e9e2d3', 'linen'); for (const s of [-1, 1]) for (let i = 0; i < n; i++) q.box(s * (w / 2 + 0.03), 0.002, z - d / 2 + ((i + 0.5) / n) * d, 0.06, 0.004, 0.022, m, 'tx'); }
/** Two cloths beside a window, and the rod they hang from. Middle of the window at x = 0. */
export function curtains(q: Maker, k: Kit, w: number, top: number) {
  const n = q.fine ? 36 : 8, m = of(k.cloth, 'linen', 1.25), wide = 0.42, half = w / 2 + 0.45; q.tube([[-half, top + 0.02, 0.08], [half, top + 0.02, 0.08]], 0.011, k.leg);
  for (const s of [-1, 1]) {
    q.turned(s * half, top + 0.002, 0.08, [[0, 0], [0.018, 0.008], [0.018, 0.028], [0, 0.036]], k.leg);
    // Folds that open out a little towards the floor.
    const at = (i: number, low: boolean): [number, number] => { const t = i / n, a = t * Math.PI * 9; return [s * (w / 2 + 0.02 + wide * t * (low ? 1.08 : 1)), 0.08 + Math.sin(a) * (low ? 0.036 : 0.026) + (low ? 0.008 * Math.sin(a * 0.37) : 0)]; };
    for (const f of [1, -1]) { const rows = [true, false].map((low) => Array.from({ length: n + 1 }, (_, i) => { const p = at(i, low), a = at(Math.max(0, i - 1), low), b = at(Math.min(n, i + 1), low), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), g = Math.sign(dx) * f; return q.paint.corner(q.at(p[0], low ? 0.02 : top + 0.015, p[1]), q.way((-dz / l) * g, 0, (dx / l) * g), m, i * 0.02, low ? 0 : top); })); for (let i = 0; i < n; i++) q.side(s * f > 0, rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i]); }
  }
}
export function aircon(q: Maker, y: number) { q.soft(0, y, 0.11, 0.9, 0.29, 0.21, 0.05, WHITE, 0, 0); q.box(0, y + 0.022, 0.2, 0.8, 0.03, 0.035, S('#5c6062')); for (let i = 0; i < 2; i++) q.box(0, y + 0.03 + i * 0.012, 0.217, 0.78, 0.004, 0.01, WHITE, 'tbfx'); if (q.fine) for (let i = 0; i < 9; i++) q.box(0, y + 0.291, 0.04 + i * 0.016, 0.8, 0.002, 0.006, S('#8d9193'), 'tx'); q.box(0.36, y + 0.1, 0.2155, 0.012, 0.006, 0.002, S('#7fe0a0', undefined, 0, 0.7), 'fx'); }
export function ceilingLamp(q: Maker, k: Kit, y: number, kind: number) {
  if (kind === 0) { q.turned(0, y - 0.1, 0, [[0, 0], [0.09, 0.006], [0.16, 0.03], [0.185, 0.07]], LAMP); q.turned(0, y - 0.035, 0, [[0.185, 0], [0.2, 0.004], [0.2, 0.035]], STEEL); return; }
  q.turned(0, y - 0.03, 0, [[0.05, 0], [0.055, 0.03]], k.leg); q.round(0, y - 0.75, 0, 0.004, 0.73, k.leg, 0.004, false); const m = of(k.second, 'metal', 0.8, 0.2); q.turned(0, y - 0.96, 0, [[0.215, 0], [0.2, 0.05], [0.14, 0.13], [0.06, 0.19], [0.03, 0.23], [0.012, 0.25]], m); q.turned(0, y - 0.955, 0, [[0, 0.18], [0.06, 0.18], [0.135, 0.125], [0.21, 0]].reverse() as [number, number][], { ...LAMP, glow: 0.4 }); q.soft(0, y - 0.95, 0, 0.1, 0.12, 0.1, 0.05, LAMP);
}
