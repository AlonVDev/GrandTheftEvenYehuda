// What is fixed in place: kitchens and bathrooms.
import { rgb } from '../build/mesh.ts';
import type { Maker } from './maker.ts';
import { bowl, fronts, handle, hob, kettle, oven, plant, sink, tap, toaster, tools } from './parts.ts';
import { crate, type Piece, woodOf } from './pieces.ts';
import { BLACK, GLASS, PORCELAIN, RUBBER, S, STEEL, WHITE, of } from './stuff.ts';

const TILE = S('#e6e4dd', 'small', 0.3), MARBLE = S('#e9e6e0', 'marble', 0.45), MIRROR = S('#a9b6bb', undefined, 1), SOAP = ['#7ba3a8', '#d9c9a8', '#c98a7a', '#e8e6df'].map((c) => S(c, undefined, 0.3));

/** A towel over a rail on the wall: middle, height of the rail, width. */
export function towel(q: Maker, x: number, y: number, w: number, m = S('#d9cbb4', 'knit')) { q.tube([[x - w / 2 - 0.05, y, 0.01], [x - w / 2 - 0.05, y, 0.06], [x + w / 2 + 0.05, y, 0.06], [x + w / 2 + 0.05, y, 0.01]], 0.008, STEEL); q.soft(x, y - 0.5, 0.078, w, 0.52, 0.02, 0.009, m, 0, 0); q.soft(x, y - 0.36, 0.042, w, 0.38, 0.018, 0.008, m, 0, 0); q.box(x, y - 0.42, 0.0885, w - 0.01, 0.04, 0.002, { ...m, c: [m.c[0] * 0.75, m.c[1] * 0.75, m.c[2] * 0.75] }, 'fx'); }
export function bottle(q: Maker, x: number, y: number, z: number, h: number, i: number) { q.turned(x, y, z, [[h * 0.17, 0], [h * 0.19, h * 0.04], [h * 0.19, h * 0.62], [h * 0.07, h * 0.74], [h * 0.07, h * 0.84]], SOAP[i % 4]); q.box(x, y + h * 0.84, z + 0.008, 0.014, h * 0.1, 0.034, BLACK, 'lrtbfkx'); }

/** A kitchen of a given length along a wall. `windows`: from and to along it where nothing may hang. */
export function kitchen(w: number, windows: [number, number][], tone: string): Piece {
  return { w, d: 0.64, h: 0.93, front: 0.95, make(q, k) {
    const m = tone === 'wood' ? woodOf(k) : S(tone, undefined, 0.15), frame = tone !== 'wood' && k.st.wood[0] > 0.2, a = -w / 2, tall = w > 2.6, start = tall ? a + 0.76 : a, long = w / 2 - start, mid = (start + w / 2) / 2;
    if (tall) cooler(q, a + 0.375, 0.73);
    q.box(mid, 0, 0.27, long, 0.1, 0.5, S('#4a4742')); q.box(mid, 0.1, 0.3, long, 0.78, 0.58, m, 'lrkx'); q.box(mid, 0.88, 0.315, long + 0.01, 0.036, 0.63, MARBLE);
    const n = Math.max(1, Math.round(long / 0.6)), at = start + (long * (n > 3 ? n - 1.5 : n - 0.5)) / n, basin = start + long * (n > 3 ? 0.36 : 0.25);
    for (let i = 0; i < n; i++) { const x = start + (long * (i + 0.5)) / n, c = long / n; if (Math.abs(x - at) < 0.05) oven(q, x, 0.115, 0.59, c - 0.008, 0.75); else fronts(q, x, 0.11, 0.59, c, 0.76, 1, i % 3 === 1 ? 3 : 1, m, STEEL, frame); }
    hob(q, at, 0.916, 0.32); sink(q, basin, 0.916, 0.33); bottle(q, basin + 0.24, 0.916, 0.12, 0.19, 1);
    q.quad([[start, 0.916, 0.012], [w / 2, 0.916, 0.012], [w / 2, 1.08, 0.012], [start, 1.08, 0.012]], [0, 0, 1], TILE);
    if (n > 2) { kettle(q, start + 0.2, 0.916, 0.24); tools(q, w / 2 - 0.24, 0.916, 0.16); } if (n > 4) { toaster(q, start + 0.52, 0.916, 0.2); bowl(q, basin + 0.62, 0.916, 0.32, 0.13); }
    // Cupboards above, and tiles behind, wherever there is no window.
    for (let i = 0; i < n; i++) {
      const c = long / n, x0 = start + c * i, x = x0 + c / 2; if (windows.some(([p, r]) => p < x0 + c + 0.05 && r > x0 - 0.05)) continue;
      q.quad([[x0, 1.08, 0.012], [x0 + c, 1.08, 0.012], [x0 + c, 1.45, 0.012], [x0, 1.45, 0.012]], [0, 0, 1], TILE);
      if (Math.abs(x - at) < 0.05) { hood(q, x, 1.55, c - 0.02); continue; }
      q.box(x, 1.45, 0.165, c, 0.75, 0.33, m, 'lrtbkx'); fronts(q, x, 1.45, 0.33, c, 0.75, 1, 1, m, STEEL, frame); q.box(x, 1.444, 0.2, c * 0.8, 0.006, 0.03, S('#fff0d6', undefined, 0, 0.6), 'lrbfx');
    }
  } };
}
/** The hood over a hob: a flat box with its filter and lamps, and the pipe above. */
function hood(q: Maker, x: number, y: number, w: number) { q.box(x, y, 0.23, w, 0.055, 0.46, STEEL); q.box(x, y - 0.001, 0.23, w - 0.08, 0.001, 0.36, S('#7d8284', 'metal', 0.3), 'bx'); for (const s of [-1, 1]) q.box(x + s * w * 0.3, y - 0.004, 0.38, 0.05, 0.003, 0.05, S('#fff0d6', undefined, 0, 0.9), 'bx'); q.box(x, y + 0.055, 0.14, 0.26, 0.62, 0.24, STEEL, 'lrf'); }
/** A tall fridge with the freezer below. */
function cooler(q: Maker, x: number, w: number) { q.box(x, 0.03, 0.31, w - 0.01, 1.85, 0.6, STEEL, 'lrtk'); for (const [y, h] of [[0.04, 0.62], [0.67, 1.2]]) { q.box(x, y, 0.635, w - 0.012, h, 0.05, STEEL); handle(q, x - w / 2 + 0.06, y + (h < 1 ? h - 0.25 : 0.32), 0.655, 0.4, true, S('#8d9193', 'metal', 0.5)); } q.box(x, 0, 0.3, w - 0.06, 0.035, 0.5, BLACK, 'lrf'); q.box(x + 0.12, 1.5, 0.6605, 0.07, 0.09, 0.001, S('#e6d27a'), 'fx'); q.box(x + 0.02, 1.42, 0.6606, 0.09, 0.12, 0.001, S('#f4f2ec'), 'fx'); }

export const FITTINGS = {
  island: { w: 1.8, d: 1.35, h: 0.93, make(q, k) { q.box(0, 0, 0.4, 1.7, 0.88, 0.66, woodOf(k), 'lrfk'); for (let i = 0; i < 3; i++) q.box(-0.565 + i * 0.565, 0.08, 0.734, 0.55, 0.76, 0.014, woodOf(k, 1.04)); q.box(0, 0.88, 0.48, 1.8, 0.045, 0.95, MARBLE); for (const x of [-0.5, 0.05, 0.6]) stool(q, x, 1.12, of(k.second, 'leather', 1, 0.12)); plant(q, k.rnd, -0.6, 0.35, 0.36, 0.925); bowl(q, 0.35, 0.925, 0.42, 0.17); } },
  toilet: { w: 0.42, d: 0.68, h: 0.95, front: 0.55, make(q) {
    q.box(0, 0, 0.07, 0.52, 1.12, 0.14, TILE); q.box(0, 1.12, 0.07, 0.54, 0.02, 0.15, MARBLE);
    // The bowl from the lathe, pressed into an oval, hangs from the wall.
    q.turned(0, 0.1, 0.42, [[0.06, 0], [0.1, 0.02], [0.14, 0.12], [0.18, 0.24], [0.185, 0.3], [0.16, 0.305]], PORCELAIN, 1, 1.35); q.soft(0, 0.14, 0.24, 0.3, 0.26, 0.2, 0.07, PORCELAIN, 0, 0); q.turned(0, 0.402, 0.42, [[0.18, 0], [0.19, 0.01], [0.188, 0.028], [0.17, 0.036], [0, 0.04]], WHITE, 1, 1.32);
    q.box(0, 0.9, 0.145, 0.24, 0.15, 0.01, STEEL); for (const s of [-1, 1]) q.box(s * 0.05, 0.915, 0.151, 0.085, 0.12, 0.006, STEEL); q.tube([[0.34, 0.72, 0.01], [0.34, 0.72, 0.07], [0.44, 0.72, 0.07]], 0.007, STEEL); q.tube([[0.35, 0.72, 0.07], [0.45, 0.72, 0.07]], 0.052, S('#f6f4ef', 'linen'));
    q.turned(-0.33, 0, 0.12, [[0.05, 0], [0.055, 0.01], [0.055, 0.13], [0.04, 0.14]], WHITE); q.tube([[-0.33, 0.12, 0.12], [-0.33, 0.38, 0.12]], 0.007, STEEL);
  } },
  vanity: { w: 0.95, d: 0.48, h: 0.86, front: 0.6, make(q, k) {
    q.box(0, 0.35, 0.23, 0.93, 0.42, 0.44, woodOf(k)); fronts(q, 0, 0.36, 0.45, 0.91, 0.4, 1, 2, woodOf(k, 1.08)); q.box(0, 0.77, 0.24, 0.95, 0.03, 0.48, MARBLE);
    q.turned(0, 0.8, 0.26, [[0.13, 0], [0.19, 0.03], [0.22, 0.11], [0.212, 0.115], [0.18, 0.04], [0.1, 0.018], [0, 0.015]], PORCELAIN, 1, 0.78); tap(q, 0, 0.8, 0.055, 0.29, 0.15);
    q.box(0, 1.12, 0.012, 0.8, 0.93, 0.024, MIRROR); q.box(0, 2.07, 0.05, 0.5, 0.035, 0.07, S('#fff6e6', undefined, 0, 0.7)); q.box(0, 2.075, 0.012, 0.12, 0.05, 0.03, STEEL);
    bottle(q, 0.34, 0.8, 0.14, 0.17, 0); bottle(q, 0.4, 0.8, 0.22, 0.13, 2); q.turned(-0.35, 0.8, 0.15, [[0.03, 0], [0.034, 0.1], [0.03, 0.1]], S('#cfd6d4', undefined, 0.4)); for (let i = 0; i < 2; i++) q.tube([[-0.35, 0.82, 0.15], [-0.33 - i * 0.045, 0.98, 0.15 + i * 0.01]], 0.004, SOAP[i], 0.006); towel(q, -0.68, 1.45, 0.34, of(k.second, 'knit'));
  } },
  shower: { w: 0.95, d: 0.95, h: 2.05, front: 0.4, make(q) {
    q.box(0, 0, 0.475, 0.95, 0.045, 0.95, PORCELAIN); q.turned(0, 0.045, 0.475, [[0.055, 0], [0.05, 0.004], [0, 0.004]], STEEL);
    q.tube([[0, 1.0, 0.05], [0, 2.1, 0.05], [0, 2.16, 0.1], [0, 2.16, 0.36], [0, 2.11, 0.38]], 0.011, STEEL); q.turned(0, 2.08, 0.38, [[0, 0], [0.13, 0.002], [0.13, 0.012], [0.02, 0.03]], STEEL); q.tube([[-0.13, 1.05, 0.055], [0.13, 1.05, 0.055]], 0.022, STEEL);
    q.tube([[0.06, 1.05, 0.06], [0.1, 0.7, 0.11], [0.16, 0.95, 0.12], [0.12, 1.45, 0.08]], 0.006, STEEL); q.tube([[0.12, 1.42, 0.07], [0.12, 1.58, 0.1]], 0.014, STEEL, 0.034); q.box(-0.3, 1.1, 0.06, 0.24, 0.012, 0.1, STEEL); for (let i = 0; i < 3; i++) bottle(q, -0.38 + i * 0.075, 1.112, 0.06, 0.2 - i * 0.03, i);
    for (const s of [-1, 1]) q.box(s * 0.465, 0.045, 0.935, 0.025, 1.98, 0.025, STEEL); q.box(0, 2.0, 0.935, 0.95, 0.025, 0.025, STEEL); for (const s of [-1, 1]) q.box(s * 0.465, 2.0, 0.475, 0.025, 0.025, 0.95, STEEL); handle(q, 0.3, 1.1, 0.935, 0.3, true);
  } },
  bath: { w: 1.7, d: 0.76, h: 0.58, front: 0.5, make(q) {
    q.box(0, 0, 0.38, 1.7, 0.5, 0.74, WHITE, 'lrfk'); q.soft(0, 0.46, 0.05, 1.72, 0.11, 0.1, 0.04, PORCELAIN); q.soft(0, 0.46, 0.71, 1.72, 0.11, 0.1, 0.04, PORCELAIN); for (const s of [-1, 1]) q.soft(s * 0.8, 0.46, 0.38, 0.12, 0.11, 0.76, 0.04, PORCELAIN);
    q.box(0, 0.12, 0.38, 1.5, 0.01, 0.56, PORCELAIN, 't'); for (const [z, n] of [[0.1, 1], [0.66, -1]] as const) q.quad([[-0.75, 0.13, z], [0.75, 0.13, z], [0.75, 0.52, z], [-0.75, 0.52, z]], [0, 0, n], PORCELAIN); for (const s of [-1, 1]) q.quad([[s * 0.75, 0.13, 0.1], [s * 0.75, 0.13, 0.66], [s * 0.75, 0.52, 0.66], [s * 0.75, 0.52, 0.1]], [-s, 0, 0], PORCELAIN);
    tap(q, 0.6, 0.56, 0.05, 0.2, 0.16); q.turned(0.5, 0.13, 0.38, [[0.03, 0], [0.028, 0.003], [0, 0.003]], STEEL); for (let i = 0; i < 3; i++) bottle(q, -0.78 + i * 0.06, 0.565, 0.06, 0.18 - i * 0.02, i + 1); if (q.fine) q.drape(-0.3, 0.575, 0.67, 0.765, 0.4, 0.3, S('#e9e2d2', 'knit'));
  } },
  washer: { w: 0.62, d: 0.62, h: 0.86, front: 0.7, make(q) {
    q.box(0, 0.02, 0.3, 0.6, 0.84, 0.58, WHITE); for (const s of [-1, 1]) q.round(s * 0.24, 0, 0.52, 0.025, 0.022, BLACK); const n = q.fine ? 24 : 10, disc = (r: number, z: number, m: typeof STEEL, y = 0.42) => { const p: [number, number, number][] = []; for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; p.push([Math.cos(t) * r, y + Math.sin(t) * r, z]); } q.quad(p, [0, 0, 1], m); };
    const ring = Array.from({ length: n + 1 }, (_, i): [number, number, number] => [Math.cos((i / n) * Math.PI * 2) * 0.19, 0.42 + Math.sin((i / n) * Math.PI * 2) * 0.19, 0.6]); q.tube(ring, 0.022, STEEL); disc(0.175, 0.602, GLASS); q.box(0.2, 0.39, 0.625, 0.03, 0.07, 0.02, RUBBER);
    q.box(0, 0.745, 0.592, 0.585, 0.095, 0.008, S('#dfe1e0', undefined, 0.2)); q.tube([[0.1, 0.792, 0.594], [0.1, 0.792, 0.625]], 0.03, STEEL, 0.026); q.box(0.2, 0.775, 0.597, 0.1, 0.035, 0.002, S('#8fd0c8', undefined, 0.2, 0.3), 'fx'); q.box(-0.2, 0.765, 0.598, 0.15, 0.06, 0.006, WHITE);
  } },
  store: { w: 0.9, d: 0.4, h: 2.0, front: 0.5, make(q, k) { for (const s of [-1, 1]) q.box(s * 0.44, 0, 0.2, 0.025, 2.0, 0.4, WHITE); for (let i = 0; i < 5; i++) { q.box(0, 0.08 + i * 0.47, 0.2, 0.86, 0.022, 0.39, WHITE); if (i === 4) continue; const y = 0.102 + i * 0.47; crate(q, -0.21, y, 0.2, 0.36, 0.24, 0.33, i % 2 ? undefined : S('#c8b799', 'linen')); for (let j = 0; j < 3 + (i % 2); j++) q.soft(0.2, y + j * 0.066, 0.2, 0.34 - j * 0.006, 0.065, 0.28, 0.03, j % 2 ? of(k.second, 'knit') : { c: rgb('#efece4'), look: 'knit' }, 0, 0); } } },
} satisfies Record<string, Piece>;

/** A stool at a high worktop: round foot, foot ring, seat with a low back. */
export function stool(q: Maker, x: number, z: number, m: typeof STEEL) {
  q.turned(x, 0, z, [[0.195, 0], [0.195, 0.01], [0.05, 0.022], [0.026, 0.04]], STEEL); q.round(x, 0.03, z, 0.024, 0.58, STEEL); const n = q.fine ? 14 : 6; q.tube(Array.from({ length: n + 1 }, (_, i): [number, number, number] => [x + Math.cos((i / n) * Math.PI * 2) * 0.13, 0.26, z + Math.sin((i / n) * Math.PI * 2) * 0.13]), 0.008, STEEL); q.tube([[x, 0.26, z], [x + 0.13, 0.26, z]], 0.007, STEEL);
  q.soft(x, 0.615, z, 0.39, 0.075, 0.38, 0.034, m, 0, 0.01); q.tube([[x - 0.13, 0.64, z + 0.15], [x - 0.13, 0.76, z + 0.195]], 0.01, STEEL); q.tube([[x + 0.13, 0.64, z + 0.15], [x + 0.13, 0.76, z + 0.195]], 0.01, STEEL); q.soft(x, 0.72, z + 0.19, 0.37, 0.18, 0.045, 0.021, m, -0.1, 0.006);
}
