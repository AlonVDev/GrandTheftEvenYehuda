// The finer parts that furniture is put together from: cushions, bedding, chairs, handles, taps, books, and the small things that stand about.
// x along the wall, y up, z out into the room, like the pieces themselves.
import type { Maker } from './maker.ts';
import type { Stuff } from './paint.ts';
import { BLACK, GLASS, LEAVES, LEG, LINEN, PORCELAIN, RUBBER, S, SPINES, STEEL } from './stuff.ts';

type Rnd = () => number;
/** A cell of the sheet with pictures, books and screens: 4 columns, 4 rows. */
export const cell = (i: number, w = 1, h = 1): [number, number][] => { const x = (i % 4) / 4, y = 1 - (Math.floor(i / 4) + 1) / 4, a = 0.004; return [[x + a, y + a], [x + w / 4 - a, y + a], [x + w / 4 - a, y + h / 4 - a], [x + a, y + h / 4 - a]]; };

/** A handle: a bar on two feet, upright or lying. */
export function handle(q: Maker, x: number, y: number, z: number, long: number, up: boolean, m: Stuff = STEEL) {
  const t = 0.011, out = 0.032; q.box(x, up ? y - long / 2 : y - t / 2, z + out, up ? t : long, up ? long : t, 0.009, m);
  if (q.fine) for (const s of [-1, 1]) q.box(x + (up ? 0 : (s * long) / 2.6), y + (up ? (s * long) / 2.6 : 0) - 0.004, z + out / 2, 0.008, 0.008, out, m, 'lrtbx');
}
/** Doors or drawers on a front, with thin gaps and handles; `frame` gives each a raised rim, as on country kitchens. */
export function fronts(q: Maker, x: number, y: number, z: number, w: number, h: number, cols: number, rows: number, m: Stuff, knob: Stuff | null = STEEL, frame = false) {
  const a = w / cols, b = h / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const cx = x - w / 2 + a * (i + 0.5), cy = y + b * j, W = a - 0.006, B = b - 0.006;
    if (frame && q.fine && b > 0.2) {
      const r = 0.055; q.box(cx, cy + 0.003, z + 0.006, W, B, 0.012, m, 'lrtbfx');
      for (const s of [-1, 1]) { q.box(cx + s * (W / 2 - r / 2), cy + 0.003, z + 0.015, r, B, 0.012, m, 'lrtbf'); q.box(cx, cy + 0.003 + (s > 0 ? B - r : 0), z + 0.0148, W - r * 2, r, 0.012, m, 'tbf'); }
    } else q.box(cx, cy + 0.003, z + 0.009, W, B, 0.018, m, 'lrtbf');
    if (!knob) continue;
    if (rows > 1) handle(q, cx, cy + b - 0.055, z + 0.016, Math.min(0.2, a * 0.45), false, knob);
    else handle(q, cx + (i % 2 ? -1 : 1) * (a / 2 - 0.045), h > 1.2 ? Math.max(y + 0.35, 1.05) : cy + (y > 1.2 ? 0.14 : b - 0.16), z + 0.016, h > 1.2 ? 0.34 : 0.16, true, knob);
  }
}

/** A sofa of any width with its back at z = 0: feet, frame, arms, loose cushions, and two for the corner. `arms`: which sides have one. */
export function couch(q: Maker, x: number, w: number, m: Stuff, seat: Stuff, throwing: Stuff | null, arms = 'lr', leg: Stuff = LEG) {
  const l = arms.includes('l') ? 0.19 : 0, r = arms.includes('r') ? 0.19 : 0, from = x - w / 2 + l, wide = w - l - r, n = Math.max(1, Math.round(wide / 0.78)), a = wide / n;
  for (const s of [-1, 1]) for (const z of [0.12, 0.84]) q.turned(x + s * (w / 2 - 0.1), 0, z, [[0.014, 0], [0.024, 0.12]], leg);
  q.soft(x, 0.11, 0.48, w - 0.02, 0.19, 0.92, 0.04, m, 0, 0); q.soft(x, 0.22, 0.13, w - 0.06, 0.52, 0.22, 0.08, m, 0.06, 0);
  if (l) q.soft(x - w / 2 + 0.095, 0.13, 0.48, 0.19, 0.48, 0.94, 0.065, m); if (r) q.soft(x + w / 2 - 0.095, 0.13, 0.48, 0.19, 0.48, 0.94, 0.065, m);
  for (let i = 0; i < n; i++) { const c = from + a * (i + 0.5); q.soft(c, 0.29, 0.58, a - 0.008, 0.18, 0.7, 0.056, seat); q.soft(c, 0.44, 0.31, a - 0.02, 0.43, 0.2, 0.085, seat, 0.24); }
  if (!throwing || !q.fine) return;
  q.soft(from + 0.24, 0.47, 0.47, 0.44, 0.42, 0.13, 0.062, throwing, 0.42, 0.03); q.soft(from + wide - 0.25, 0.47, 0.48, 0.42, 0.4, 0.13, 0.062, { ...throwing, look: 'linen', c: [throwing.c[0] * 0.6 + 0.3, throwing.c[1] * 0.6 + 0.29, throwing.c[2] * 0.6 + 0.27] }, 0.46, 0.03);
}
/** One big chair for one person. */
export function easy(q: Maker, m: Stuff, seat: Stuff, leg: Stuff = LEG) {
  for (const s of [-1, 1]) for (const [z, o] of [[0.12, -0.03], [0.74, 0.03]]) q.tube([[s * 0.31, 0.17, z], [s * 0.34, 0, z + o]], 0.02, leg, 0.011);
  q.soft(0, 0.15, 0.43, 0.78, 0.17, 0.78, 0.05, m, 0, 0); q.soft(0, 0.29, 0.5, 0.55, 0.17, 0.64, 0.06, seat); q.soft(0, 0.28, 0.17, 0.72, 0.58, 0.17, 0.08, m, 0.16); q.soft(0, 0.42, 0.3, 0.5, 0.4, 0.14, 0.065, seat, 0.24);
  for (const s of [-1, 1]) q.soft(s * 0.34, 0.26, 0.45, 0.13, 0.33, 0.74, 0.06, m);
}
/** Mattress, sheet, duvet and pillows on a bed whose head is at z = 0.1; its frame reaches up to y = 0.3. */
export function bedding(q: Maker, x: number, w: number, long: number, duvet: Stuff, throwing: Stuff | null) {
  const two = w > 1.3; q.soft(x, 0.26, 0.1 + long / 2, w - 0.04, 0.24, long, 0.05, LINEN, 0, 0);
  if (q.fine) q.drape(x, 0.535, 0.72, 0.1 + long + 0.01, w, 0.22, duvet); else q.soft(x, 0.33, 1.38, w + 0.04, 0.22, long - 0.6, 0.07, duvet);
  // The end of the duvet is turned back towards the foot.
  q.soft(x, 0.5, 0.8, w + 0.03, 0.06, 0.26, 0.028, LINEN, 0, 0);
  for (const s of two ? [-1, 1] : [0]) { const p = Math.min(0.68, w * 0.62); q.soft(x + s * w * 0.245, 0.49, 0.37, p, 0.15, 0.44, 0.068, LINEN, 0.32, 0.03); if (q.fine) q.soft(x + s * w * 0.235, 0.54, 0.54, p * 0.72, 0.13, 0.34, 0.06, throwing ?? { ...duvet, look: 'linen' }, 0.62, 0.028); }
  if (throwing) { if (q.fine) q.drape(x, 0.552, long - 0.5, long - 0.02, w + 0.015, 0.2, { ...throwing, look: 'knit' }, false); else q.soft(x, 0.43, long - 0.25, w + 0.06, 0.15, 0.5, 0.06, throwing); }
}
/** The head of a bed: upholstered in upright channels, or boards. */
export function headboard(q: Maker, x: number, w: number, high: number, m: Stuff) {
  if (m.look === 'wood') { q.box(x, 0, 0.035, w, high, 0.045, m); if (q.fine) for (const y of [high * 0.62, high * 0.8]) q.box(x, y, 0.06, w - 0.1, 0.012, 0.008, { ...m, c: [m.c[0] * 0.5, m.c[1] * 0.5, m.c[2] * 0.5] }, 'fx'); return; }
  const n = q.fine ? Math.round(w / 0.2) : 1; q.box(x, 0, 0.02, w, high - 0.02, 0.035, m, 'lrtk'); for (let i = 0; i < n; i++) q.soft(x + ((i + 0.5) / n - 0.5) * w, 0.12, 0.06, w / n - 0.002, high - 0.12, 0.085, 0.036, m, 0, 0.006);
}
/** A chair at a table, looking along (dx, dz). */
export function diner(q: Maker, x: number, z: number, dx: number, dz: number, frame: Stuff, seat: Stuff) {
  const at = (a: number, y: number, b: number): [number, number, number] => [x + a * dz + b * dx, y, z - a * dx + b * dz];
  for (const s of [-1, 1]) { q.tube([at(s * 0.17, 0.44, 0.16), at(s * 0.2, 0, 0.2)], 0.018, frame, 0.011); q.tube([at(s * 0.2, 0, -0.23), at(s * 0.18, 0.44, -0.18), at(s * 0.18, 0.66, -0.2), at(s * 0.175, 0.84, -0.245)], 0.015, frame, 0.012); }
  if (q.fine) q.tube([at(-0.18, 0.2, 0.19), at(0.18, 0.2, 0.19)], 0.008, frame);
  q.soft(x, 0.425, z, 0.44, 0.065, 0.43, 0.028, seat, 0, 0.008);
  const n = q.fine ? 5 : 1, bow = (t: number) => -0.232 - 0.03 * (1 - t * t), wood = seat.look === 'wood';
  for (const [y, h] of wood ? [[0.56, 0.055], [0.67, 0.055], [0.78, 0.07]] : [[0.56, 0.29]]) for (let i = 0; i < n; i++) { const c = at(((i + 0.5) / n - 0.5) * 0.4, 0, bow(((i + 0.5) / n - 0.5) * 2)); q.soft(c[0], y, c[2], dx ? 0.035 : 0.4 / n + 0.004, h, dx ? 0.4 / n + 0.004 : 0.035, 0.014, seat, 0, 0); }
}
/** A chair on wheels in front of a desk; its middle at z. */
export function swivel(q: Maker, x: number, z: number, m: Stuff) {
  for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.3, c = Math.cos(a), s = Math.sin(a); q.tube([[x, 0.11, z], [x + c * 0.27, 0.075, z + s * 0.27]], 0.02, BLACK, 0.013); if (q.fine) q.turned(x + c * 0.27, 0, z + s * 0.27, [[0.012, 0], [0.026, 0.012], [0.026, 0.04], [0.012, 0.058]], RUBBER); }
  q.round(x, 0.09, z, 0.028, 0.2, BLACK); q.round(x, 0.27, z, 0.016, 0.14, STEEL); q.box(x, 0.39, z, 0.24, 0.03, 0.26, BLACK);
  q.soft(x, 0.415, z, 0.5, 0.085, 0.48, 0.038, m, 0, 0.012); q.tube([[x, 0.4, z + 0.12], [x, 0.44, z + 0.29], [x, 0.7, z + 0.31]], 0.02, BLACK);
  q.soft(x, 0.56, z + 0.255, 0.46, 0.27, 0.07, 0.034, m, -0.05, 0.01); q.soft(x, 0.8, z + 0.285, 0.42, 0.27, 0.065, 0.032, m, -0.16, 0.008);
  for (const s of [-1, 1]) { q.tube([[x + s * 0.2, 0.42, z + 0.05], [x + s * 0.285, 0.45, z + 0.05], [x + s * 0.285, 0.63, z + 0.04]], 0.013, BLACK); q.soft(x + s * 0.285, 0.63, z + 0.01, 0.07, 0.03, 0.26, 0.014, RUBBER); }
}
/** A screen on its foot. */
export function monitor(q: Maker, x: number, y: number, z: number, w = 0.6) {
  const h = w * 0.58; q.turned(x, y, z, [[0.12, 0], [0.12, 0.008], [0.02, 0.014]], BLACK, 1, 0.75); q.tube([[x, y, z - 0.02], [x, y + 0.2, z - 0.03]], 0.014, BLACK);
  q.box(x, y + 0.11, z, w, h, 0.022, BLACK); q.quad([[x - w / 2 + 0.008, y + 0.122, z + 0.0125], [x + w / 2 - 0.008, y + 0.122, z + 0.0125], [x + w / 2 - 0.008, y + 0.102 + h, z + 0.0125], [x - w / 2 + 0.008, y + 0.102 + h, z + 0.0125]], [0, 0, 1], S('#ffffff', 'print', 0.1, 0.14), cell(11));
}
/** Keyboard with its rows of keys, and a mouse. */
export function keys(q: Maker, x: number, y: number, z: number) {
  q.box(x, y, z, 0.42, 0.012, 0.135, BLACK); if (q.fine) for (let j = 0; j < 4; j++) q.box(x, y + 0.012, z - 0.045 + j * 0.03, 0.4, 0.005, 0.022, S('#3a3c40', undefined, 0.15), 'lrtfx'); q.soft(x + 0.29, y, z, 0.06, 0.03, 0.1, 0.014, BLACK);
}

/** A tap with a bent neck; the water falls `out` metres in front of it. */
export function tap(q: Maker, x: number, y: number, z: number, high = 0.27, out = 0.17) {
  const n = q.fine ? 7 : 3, r = out / 2, pts: [number, number, number][] = [[x, y, z], [x, y + high - r, z]]; for (let i = 1; i <= n; i++) { const a = (i / n) * Math.PI; pts.push([x, y + high - r + Math.sin(a) * r, z + r - Math.cos(a) * r]); } pts.push([x, y + high - r - 0.03, z + out]);
  q.turned(x, y, z, [[0.027, 0], [0.027, 0.012], [0.015, 0.02]], STEEL); q.tube(pts, 0.0115, STEEL); q.tube([[x + 0.012, y + 0.06, z], [x + 0.075, y + 0.085, z + 0.012]], 0.007, STEEL);
}
/** A sink of steel let into a worktop at height y. */
export function sink(q: Maker, x: number, y: number, z: number, w = 0.56, d = 0.42) {
  q.box(x, y - 0.004, z, w, 0.01, d, STEEL, 'lrtf'); const dark = S('#7b8284', 'metal', 0.35), W = w / 2 - 0.035, D = d / 2 - 0.035; q.box(x, y + 0.0065, z, W * 2, 0.001, D * 2, dark, 't');
  // A darker floor and the lit far side make it look deep.
  q.box(x, y + 0.0078, z + 0.012, W * 2 - 0.05, 0.0005, D * 2 - 0.06, S('#5a6163', 'metal', 0.3), 't'); q.round(x, y + 0.0084, z + 0.01, 0.026, 0.002, S('#2c3032', undefined, 0.4)); tap(q, x, y, z - d / 2 + 0.01);
}
/** Glass with four rings, controls and one pot on it. */
export function hob(q: Maker, x: number, y: number, z: number, pot = true) {
  q.box(x, y, z, 0.57, 0.007, 0.5, GLASS); const ring = S('#55585b', undefined, 0.3); for (const [a, b, r] of [[-0.14, -0.12, 0.1], [0.14, -0.12, 0.075], [-0.14, 0.11, 0.075], [0.14, 0.11, 0.095]]) q.turned(x + a, y + 0.007, z + b, [[r + 0.004, 0], [r + 0.003, 0.0012], [r - 0.003, 0.0012], [r - 0.004, 0]], ring);
  if (pot) saucepan(q, x - 0.14, y + 0.008, z - 0.12);
}
export function saucepan(q: Maker, x: number, y: number, z: number, m: Stuff = STEEL) {
  q.turned(x, y, z, [[0.09, 0], [0.1, 0.008], [0.1, 0.11], [0.105, 0.115], [0.1, 0.12], [0.07, 0.134], [0.016, 0.14], [0.012, 0.152], [0.02, 0.166], [0, 0.172]], m); for (const s of [-1, 1]) q.tube([[x + s * 0.1, y + 0.085, z - 0.03], [x + s * 0.135, y + 0.09, z], [x + s * 0.1, y + 0.085, z + 0.03]], 0.006, m);
}
/** The front of an oven: glass, a window, a bar to pull and a row of knobs. */
export function oven(q: Maker, x: number, y: number, z: number, w: number, h: number) {
  q.box(x, y, z + 0.011, w, h, 0.022, BLACK, 'lrtbf'); q.box(x, y + 0.07, z + 0.0225, w * 0.8, h - 0.27, 0.002, GLASS, 'f'); q.box(x, y + h * 0.42, z + 0.0238, w * 0.72, 0.004, 0.001, S('#8d9193', undefined, 0.3), 'f'); handle(q, x, y + h - 0.15, z + 0.018, w * 0.82, false);
  q.box(x, y + h - 0.085, z + 0.0235, 0.11, 0.04, 0.002, S('#8fd0c8', undefined, 0.2, 0.35), 'f'); if (q.fine) for (const s of [-1, 1]) q.tube([[x + s * w * 0.32, y + h - 0.065, z + 0.02], [x + s * w * 0.32, y + h - 0.065, z + 0.045]], 0.019, STEEL, 0.016), q.soft(x + s * w * 0.32, y + h - 0.08, z + 0.045, 0.03, 0.03, 0.008, 0.004, STEEL);
}
export function kettle(q: Maker, x: number, y: number, z: number) { q.turned(x, y, z, [[0.075, 0], [0.08, 0.015], [0.074, 0.03], [0.068, 0.14], [0.055, 0.19], [0.02, 0.205], [0.012, 0.225], [0, 0.228]], STEEL); q.tube([[x + 0.055, y + 0.185, z], [x + 0.125, y + 0.18, z], [x + 0.13, y + 0.08, z], [x + 0.075, y + 0.04, z]], 0.01, BLACK); q.tube([[x - 0.06, y + 0.15, z], [x - 0.105, y + 0.185, z]], 0.018, STEEL, 0.01); }
export function toaster(q: Maker, x: number, y: number, z: number, m: Stuff = STEEL) { q.soft(x, y + 0.008, z, 0.29, 0.19, 0.17, 0.035, m, 0, 0); for (const s of [-1, 1]) q.box(x, y + 0.196, z + s * 0.03, 0.2, 0.004, 0.022, BLACK, 'tx'); q.box(x + 0.148, y + 0.11, z, 0.02, 0.016, 0.04, BLACK); }
/** Spoons in a jar, and knives in their block. */
export function tools(q: Maker, x: number, y: number, z: number) {
  q.turned(x, y, z, [[0.045, 0], [0.052, 0.01], [0.052, 0.13], [0.047, 0.13]], S('#d9d3c6', undefined, 0.35)); for (let i = 0; i < 4; i++) { const a = i * 1.7; q.tube([[x + Math.cos(a) * 0.02, y + 0.05, z + Math.sin(a) * 0.02], [x + Math.cos(a) * 0.05, y + 0.27 + (i % 2) * 0.03, z + Math.sin(a) * 0.045]], 0.006, i % 2 ? STEEL : S('#a9794c', 'wood'), 0.009); }
  q.box(x + 0.14, y, z, 0.09, 0.2, 0.13, S('#8a5f3c', 'wood', 0.1)); for (let i = 0; i < 4; i++) q.box(x + 0.115 + (i % 2) * 0.05, y + 0.2, z - 0.03 + Math.floor(i / 2) * 0.055, 0.017, 0.075, 0.024, BLACK);
}
const FRUIT = ['#b8362a', '#d9822b', '#8fa33a', '#d8b23a', '#c4532f'].map((c) => S(c, undefined, 0.2));
export function bowl(q: Maker, x: number, y: number, z: number, r = 0.16, m: Stuff = S('#d8d0c0', undefined, 0.3), fruit = true) {
  q.turned(x, y, z, [[r * 0.4, 0], [r * 0.45, 0.008], [r * 0.8, r * 0.28], [r, r * 0.55], [r * 0.96, r * 0.55], [r * 0.7, r * 0.26], [0, r * 0.1]], m);
  if (fruit) for (let i = 0; i < 6; i++) { const a = i * 1.257, o = i < 5 ? r * 0.5 : 0, s = r * 0.27; q.turned(x + Math.cos(a) * o, y + (i < 5 ? r * 0.33 : r * 0.62), z + Math.sin(a) * o, [[0, 0], [s * 0.7, s * 0.25], [s, s * 0.9], [s * 0.72, s * 1.6], [s * 0.15, s * 1.75]], FRUIT[i % 5]); }
}
/** A place laid at a table. */
export function place(q: Maker, x: number, y: number, z: number, m: Stuff = PORCELAIN) { q.turned(x, y, z, [[0.07, 0], [0.08, 0.004], [0.13, 0.016], [0.128, 0.019], [0.08, 0.009], [0, 0.007]], m); }
export function mug(q: Maker, x: number, y: number, z: number, c = '#c9543f') { const m = S(c, undefined, 0.35); q.turned(x, y, z, [[0.032, 0], [0.038, 0.006], [0.039, 0.09], [0.035, 0.09], [0.034, 0.07], [0, 0.068]], m); q.tube([[x + 0.036, y + 0.075, z], [x + 0.064, y + 0.07, z], [x + 0.064, y + 0.03, z], [x + 0.036, y + 0.022, z]], 0.005, m); }
const GLAZE = ['#7d8f8a', '#d9cdb8', '#a55c3f', '#34495a', '#e9e5dc'];
export function vase(q: Maker, r: Rnd, x: number, y: number, z: number, h: number, stems = r() > 0.45) {
  q.turned(x, y, z, [[h * 0.16, 0], [h * 0.2, h * 0.03], [h * 0.3, h * 0.32], [h * 0.27, h * 0.55], [h * 0.12, h * 0.8], [h * 0.1, h * 0.92], [h * 0.14, h], [h * 0.1, h * 0.98]], S(GLAZE[Math.floor(r() * 5)], undefined, 0.35));
  if (stems && q.fine) for (let i = 0; i < 4; i++) { const a = i * 1.6 + r(), c = Math.cos(a), s = Math.sin(a), o = h * 0.3; q.tube([[x, y + h * 0.9, z], [x + c * o * 0.4, y + h * 1.4, z + s * o * 0.4], [x + c * o, y + h * (1.7 + r() * 0.3), z + s * o]], 0.0025, LEAVES[2]); for (let j = 0; j < 3; j++) q.leaf(x + c * o * (0.4 + j * 0.25), y + h * (1.35 + j * 0.17), z + s * o * (0.4 + j * 0.25), c + (j - 1) * 0.8, s, h * 0.24, h * 0.055, h * 0.1, LEAVES[(i + j) % 4]); }
}
export function plant(q: Maker, r: Rnd, x: number, z: number, h: number, y = 0) {
  const k = h * 0.17, basket = r() > 0.6; q.turned(x, y, z, [[k * 0.72, 0], [k * 0.78, h * 0.01], [k, h * 0.25], [k * 1.05, h * 0.262], [k * 0.96, h * 0.265], [k * 0.94, h * 0.235], [0, h * 0.235]], basket ? S('#b08d5c', 'wicker') : S(['#c9b8a0', '#e8e4da', '#6b6f70', '#b0603f'][Math.floor(r() * 4)], undefined, 0.12));
  const n = q.fine ? 20 : 8, stem = h > 0.6;
  for (let i = 0; i < n; i++) { const a = i * 2.4 + r() * 0.5, t = i / n, c = Math.cos(a), s = Math.sin(a), from = h * (0.25 + (stem ? 0.42 * t : 0.04)); if (stem && q.fine) q.tube([[x, h * 0.24 + y, z], [x + c * 0.02, y + from, z + s * 0.02]], 0.005, LEAVES[2]); q.leaf(x + c * 0.015, y + from, z + s * 0.015, c, s, h * (0.36 - 0.14 * t), h * (0.075 - 0.02 * t), h * (0.1 + 0.26 * t), LEAVES[i % 4]); }
}
/** Books side by side from x0, `w` metres of them; some lean, some lie. The backs look out at z. */
export function books(q: Maker, r: Rnd, x0: number, y: number, z: number, w: number, high: number, deep = 0.17) {
  if (!q.fine) { q.quad([[x0, y, z], [x0 + w, y, z], [x0 + w, y + high, z], [x0, y + high, z]], [0, 0, 1], S('#ffffff', 'print'), cell(8 + Math.floor(r() * 3))); q.box(x0 + w / 2, y, z - deep / 2, w, high, deep - 0.01, S('#8b7a68'), 'lrt'); return; }
  let x = x0; const gold = S('#c9b27a', undefined, 0.2);
  while (x < x0 + w - 0.02) {
    if (r() > 0.93 && x + 0.2 < x0 + w) { for (let j = 0, u = y; j < 3; j++) { const t = 0.02 + r() * 0.018; q.box(x + 0.1, u, z - deep / 2 - r() * 0.02, 0.17 + r() * 0.03, t, deep - 0.02, SPINES[Math.floor(r() * 12)], 'lrtfx'); u += t; } x += 0.215; continue; }
    const t = 0.016 + r() * r() * 0.04, h = high * (0.72 + r() * 0.28), back = r() * 0.018, c = SPINES[Math.floor(r() * 12)]; q.box(x + t / 2, y, z - deep / 2 - back, t - 0.0015, h, deep, c, 'lrtfx');
    if (t > 0.026) for (const v of [0.14, 0.8]) q.box(x + t / 2, y + h * v, z - back + 0.0006, t - 0.006, 0.006, 0.0005, gold, 'fx'); x += t;
  }
}
/** Light switches beside doors, and sockets low on the walls. */
export function plates(q: Maker, x: number, y: number, double = false) { const w = double ? 0.15 : 0.085; q.box(x, y, 0.005, w, 0.085, 0.01, S('#f4f3ee', undefined, 0.25), 'lrtbf'); for (const s of double ? [-1, 1] : [0]) q.box(x + s * 0.035, y + 0.018, 0.0115, 0.048, 0.05, 0.004, S('#fbfaf6', undefined, 0.3), 'lrtbfx'); }
