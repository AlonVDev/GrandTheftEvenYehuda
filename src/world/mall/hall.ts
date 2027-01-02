// The middle hall of the mall: floor with its pictures in tiles, columns, galleries, the yellow wall and the glass roof. After Amit's video IMG_0649.
import type { XY } from '../geom.ts';
import { C, M, type Site, across, straight } from './site.ts';
import { S } from '../home/stuff.ts';

/** Floors of the corridors outside the square of the hall. */
export const ARMS: XY[][] = [
  [[-17.6, -9.81], [-10.66, -9.81], [-10.66, -7.78], [-17.6, -7.78]],
  // The way in: one open space between the street doors and the corner of the hall.
  [[-11.55, 7.1], [-10.66, 7.1], [-10.66, 10.66], [-11.55, 10.66]],
  [[-16.1, 7.1], [-11.55, 7.1], [-11.55, 18.2], [-16.1, 18.2]],
  [[-16.1, 7.1], [-16.1, 18.2], [-16.74, 18.2], [-17.68, 19.63], [-21.9, 16.95], [-21.9, 13.2]],
  [[10.66, -10.66], [12.2, -10.66], [12.2, -5.2], [10.66, -1.6]],
  [[-10.07, -10.32], [-5.5, -11.9], [-5.5, -10.66], [-10.66, -10.66]],
];

const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export function floor(s: Site) {
  const R = M.open + 0.3;
  s.ring(R, M.wall, 0, C.tile, true, across); for (const a of ARMS) s.flat(a, 0, C.tile, true, across);
  // From outside in: black and cream blocks, red-brown, cream, triangles, red-brown.
  const b0 = R - 0.58, n = 42, w = (2 * R) / n;
  for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) { const t = -R + w * i, e = (x: number, r: number) => Math.max(-r, Math.min(r, x)); s.flat([s.side(k, b0, e(t, b0)), s.side(k, R, t), s.side(k, R, t + w), s.side(k, b0, e(t + w, b0))], 0, i % 2 ? C.pale : C.stripe); }
  s.ring(4.75, b0, 0, C.brick, true, straight); s.ring(4.3, 4.75, 0, C.tile, true, straight); s.ring(1.95, 3.55, 0, C.brick, true, straight); s.ring(1.6, 1.95, 0, C.tile, true, straight);
  const a = 3.55, b = 4.3, m = 7;
  for (let k = 0; k < 4; k++) { for (let i = 0; i < m; i++) { const t = -a + (2 * a * i) / m, e = (2 * a) / m; s.flat([s.side(k, a, t), s.side(k, b, t + e / 2), s.side(k, a, t + e)], 0, C.sage); const l = i ? t - e / 2 : -b; s.flat([s.side(k, a, t), s.side(k, b, l), s.side(k, b, t + e / 2)], 0, C.sand); } s.flat([s.side(k, a, a), s.side(k, b, a - a / m), s.side(k, b, b)], 0, C.sand); }
  // The picture in the middle: broken tiles in a dark ground round a flower.
  const r = random(41), dark = S('#3a2c27', undefined, 0.15), red = S('#7a4534', undefined, 0.4), white = S('#e9e4d8', undefined, 0.4), N = s.fine ? 15 : 9, cell = 3.2 / N; s.rect(-1.6, -1.6, 1.6, 1.6, 0, dark);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const u = -1.6 + cell * (i + 0.5), v = -1.6 + cell * (j + 0.5); if (Math.max(Math.abs(u), Math.abs(v)) < 0.78) continue;
    const k = 3 + Math.floor(r() * 3), turn = r() * 7, pale = r() < 0.22, size = cell * (pale ? 0.34 : 0.52); s.flat(Array.from({ length: k }, (_, q) => { const g = turn + ((q + r() * 0.5) / k) * Math.PI * 2, d = size * (0.75 + r() * 0.35); return [Math.max(-1.58, Math.min(1.58, u + Math.cos(g) * d)), Math.max(-1.58, Math.min(1.58, v + Math.sin(g) * d))] as XY; }), 0.006, pale ? white : red, true, undefined, 9);
  }
  s.rect(-0.78, -0.78, 0.78, 0.78, 0.008, S('#d5d6cc', undefined, 0.4));
  const lead = S('#5f4038', undefined, 0.3), rose = S('#cdb2a6', undefined, 0.4), sea = S('#54808a', undefined, 0.4);
  const petal = (g: number, a0: number, a1: number, wide: number, z: number, c: typeof lead) => { const at = (x: number, y: number): XY => [Math.cos(g) * x - Math.sin(g) * y, Math.sin(g) * x + Math.cos(g) * y], l = a1 - a0; s.flat([at(a0, 0), at(a0 + l * 0.3, -wide * 0.8), at(a0 + l * 0.55, -wide), at(a0 + l * 0.8, -wide * 0.6), at(a1, 0), at(a0 + l * 0.8, wide * 0.6), at(a0 + l * 0.55, wide), at(a0 + l * 0.3, wide * 0.8)], z, c, true, undefined, 9); };
  for (let i = 0; i < 8; i++) { const g = (i / 8) * Math.PI * 2; petal(g, 0.1, 0.7, 0.16, 0.012 + (i % 2) * 0.004, lead); petal(g, 0.15, 0.655, 0.125, 0.014 + (i % 2) * 0.004, rose); petal(g + Math.PI / 8, 0.05, 0.33, 0.07, 0.022, lead); petal(g + Math.PI / 8, 0.08, 0.3, 0.05, 0.024, S('#bcc9c2', undefined, 0.4)); }
  s.flat(Array.from({ length: 8 }, (_, i) => [Math.cos(i * 0.785) * 0.1, Math.sin(i * 0.785) * 0.1] as XY), 0.027, sea, true, undefined, 9);
  // What one stands on: one level sheet under the whole mall.
  s.body.quad([-23, -20, 0], [18, -20, 0], [18, 20, 0], [-23, 20, 0]);
}

/** The hanging grid of a ceiling: thin blades with square holes, in the square frame between half widths a and b. */
function grid(s: Site, a: number, b: number, z: number, cell: number) {
  const n = Math.round((2 * b) / cell), blade = (r: number, t0: number, t1: number, turn: boolean) => { const long = Math.max(1, Math.ceil((t1 - t0) / 4)); for (let i = 0; i < long; i++) { const p = t0 + ((t1 - t0) * i) / long, q = t0 + ((t1 - t0) * (i + 1)) / long; if (turn) s.block(p, r - 0.007, z, q, r + 0.007, z + 0.06, C.grid, 'kfbx'); else s.block(r - 0.007, p, z, r + 0.007, q, z + 0.06, C.grid, 'lrbx'); } };
  for (let i = 1; i < n; i++) { const r = -b + i * cell; for (const turn of [false, true]) if (Math.abs(r) > a) blade(r, -b, b, turn); else { blade(r, -b, -a, turn); blade(r, a, b, turn); } }
}

export function ceilings(s: Site, lamps: readonly { room: number; u: number; v: number; z: number }[]) {
  const a = 7.2, b = 9.8, z = M.low;
  s.ring(M.open, a, z, C.white, false); s.ring(b, M.wall, z, C.white, false); for (const p of ARMS) s.flat(p, z, C.white, false); s.ring(a, b, z + 0.3, C.dark, false);
  for (let k = 0; k < 4; k++) { s.wall(s.side(k, a, a), s.side(k, a, -a), z, z + 0.3, C.white, false); s.wall(s.side(k, b, -b), s.side(k, b, b), z, z + 0.3, C.white, false); }
  s.flat([[-15.4, 9.2], [-12.9, 9.2], [-12.9, 15.6], [-15.4, 13.8]], z - 0.004, C.slab, false);
  grid(s, a, b, z + 0.01, s.fine ? 0.13 : 0.26);
  for (const [u0, v0, u1, v1] of [[-22.3, 7.1, 18, 19.7], [-17.6, -9.81, -10.66, -7.78]]) s.body.quad([u0, v0, z], [u1, v0, z], [u1, v1, z], [u0, v1, z]);
  for (let k = 0; k < 4; k++) { const p = [s.side(k, M.open, -M.open), s.side(k, M.wall, -M.wall), s.side(k, M.wall, M.wall), s.side(k, M.open, M.open)] as const; for (const h of [z, M.one]) s.body.quad([...p[0], h], [...p[1], h], [...p[2], h], [...p[3], h]); }
  for (const l of lamps) if (!l.room) { s.q.stand({ u: l.u, v: l.v, nu: 0, nv: 1 }, l.z); const n = s.fine ? 14 : 8; disc(s, l.u, l.v, l.z - 0.012, 0.13, n, C.white); disc(s, l.u, l.v, l.z - 0.016, 0.1, n, C.glow); }
  // Air comes out of slotted plates.
  for (const [u, v] of [[7.2, 8.5], [-8.5, 2.5], [-3, 8.5], [8.5, -4], [-4, -8.5]]) { s.block(u - 0.3, v - 0.3, z - 0.02, u + 0.3, v + 0.3, z + 0.02, C.white, 'lrkfbx'); for (let i = 0; i < 6; i++) s.block(u - 0.24, v - 0.22 + i * 0.08, z - 0.026, u + 0.24, v - 0.18 + i * 0.08, z - 0.019, C.dark, 'bx'); }
}
export function disc(s: Site, u: number, v: number, z: number, r: number, n: number, m: typeof C.glow, up = false) { s.flat(Array.from({ length: n }, (_, i) => { const g = (i / n) * Math.PI * 2; return [u + Math.cos(g) * r, v + Math.sin(g) * r] as XY; }), z, m, up, undefined, 9); }

/** The edge of a floor seen from the hall: three steps, a white band with plates, the parapet with its row of teeth. `k`: side of the hall. */
function edge(s: Site, k: number, z: number, top: number) {
  const face = (r: number, z0: number, z1: number, m: typeof C.glow) => s.wall(s.side(k, r, -r), s.side(k, r, r), z0, z1, m, false), under = (r0: number, r1: number, h: number) => s.flat([s.side(k, r0, -r0), s.side(k, r1, -r1), s.side(k, r1, r1), s.side(k, r0, r0)], h, C.cream, false), O = M.open;
  face(O, z, z + 0.1, C.cream); under(O - 0.1, O, z + 0.1); face(O - 0.1, z + 0.1, z + 0.2, C.cream); under(O - 0.2, O - 0.1, z + 0.2); face(O - 0.2, z + 0.2, z + 0.3, C.cream); under(O - 0.3, O - 0.2, z + 0.3); face(O - 0.3, z + 0.3, z + 0.72, C.white);
  for (const t of [-3.6, -0.6, 2.4]) { const [u, v] = s.side(k, O - 0.3, t), [nu, nv] = s.side(k, -1, 0); s.q.stand({ u, v, nu, nv }, z + 0.4); s.q.box(0, 0, 0.012, 0.8, 0.22, 0.02, C.grid, 'lrtbf'); for (let i = 0; i < 4; i++) s.q.box(0, 0.03 + i * 0.045, 0.024, 0.74, 0.022, 0.006, C.dark, 'f'); }
  s.flat([s.side(k, O - 0.3, -O + 0.3), s.side(k, O - 0.12, -O + 0.12), s.side(k, O - 0.12, O - 0.12), s.side(k, O - 0.3, O - 0.3)], z + 0.72, C.white); face(O - 0.12, z + 0.72, top, C.cream); teeth(s, k, O - 0.14, top - 0.34);
  s.flat([s.side(k, O - 0.12, -O), s.side(k, O + 0.1, -O), s.side(k, O + 0.1, O), s.side(k, O - 0.12, O)], top, C.cream); s.wall(s.side(k, O + 0.1, O), s.side(k, O + 0.1, -O), top - 1, top, C.cream, false);
  s.body.quad([...s.side(k, O, -O), z], [...s.side(k, O, O), z], [...s.side(k, O, O), top], [...s.side(k, O, -O), top]);
}
function teeth(s: Site, k: number, r: number, z: number) { const w = 0.34, n = Math.floor((2 * r) / w), [nu, nv] = s.side(k, -1, 0); for (let i = 0; i < n; i++) { const t = -r + ((2 * r) * i) / n, e = (2 * r) / n, p = (x: number, h: number) => [...s.side(k, r, x), h] as const; s.paint.face([p(t, z + 0.15), p(t + e, z + 0.15), p(t + e / 2, z)], C.tooth, undefined, [nu, nv, 0]); } }

export function galleries(s: Site) {
  const O = M.open;
  for (const k of [0, 1, 2]) {
    edge(s, k, M.low, 4.8); edge(s, k, M.two - 0.65, 8.15);
    for (const [floorAt, roof] of [[M.one, M.two - 0.65], [M.two, M.high]] as const) {
      s.flat([s.side(k, O, -O), s.side(k, M.wall, -M.wall), s.side(k, M.wall, M.wall), s.side(k, O, O)], floorAt, C.tile, true, across);
      if (roof < M.high) { s.flat([s.side(k, O, -O), s.side(k, M.wall, -M.wall), s.side(k, M.wall, M.wall), s.side(k, O, O)], roof, C.slab, false); }
      // Shut shops behind the galleries: dark glass between piers. Only to look at; what is there is a guess.
      const n = 6, w = (2 * M.wall) / n; for (let i = 0; i < n; i++) { const t = -M.wall + i * w, at = (x: number, r = M.wall) => s.side(k, r, x); s.wall(at(t), at(t + 0.45), floorAt, roof, C.cream, false); s.wall(at(t + 0.45), at(t + w), floorAt, floorAt + 2.3, C.smoke, false); s.wall(at(t + 0.45), at(t + w), floorAt + 2.3, roof, C.cream, false); const [nu, nv] = s.side(k, -1, 0); for (let j = 0; j < 3; j++) { const [u, v] = at(t + 0.5 + (j * (w - 0.55)) / 2, M.wall - 0.02); s.q.stand({ u, v, nu, nv }, floorAt); s.q.box(0, 0, 0, 0.06, 2.3, 0.05, C.frame, 'lrf'); } }
    }
  }
  // The yellow wall over the gym, with the window of the cinema left open (cinema.ts closes it with glass).
  const v = -O, W = (u0: number, u1: number, z0: number, z1: number, m = C.wall) => s.wall([u0, v], [u1, v], z0, z1, m, false);
  for (let i = 0; i < 3; i++) s.block(-O, v, M.low + i * 0.1, O, v + 0.1 * (i + 1), M.low + (i + 1) * 0.1, C.cream, 'kbt');
  W(-O, O, M.low + 0.3, M.one); W(-O, -0.95, M.one, 6.2); W(5.45, O, M.one, 6.2); W(-O, O, 6.2, 8.9); teeth(s, 3, O - 0.02, 8.4); s.flat([[-O, v], [O, v], [O, v - 1.2], [-O, v - 1.2]], 8.9, C.cream); s.wall([-M.wall, -M.wall], [M.wall, -M.wall], M.two, M.high, C.cream, false);
  s.rect(-M.wall, -M.wall, M.wall, v, 8.85, C.cream);
}

export function columns(s: Site) {
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    const u = x * M.open, v = y * M.open, q = s.stand(u, v, 0, 1, 1.5, 1.5, 0.46), n = s.fine ? 36 : 24; s.body.box(u, v, 0.33, 0.33, 1, 0, 0, M.high);
    q.round(0, 0.4, 0, 0.34, M.high - 0.4, C.yellow, 0.34, false); q.round(0, 1.42, 0, 0.35, 0.07, C.grid, 0.35, false);
    // The round seat: upright black and cream stripes under a red-brown top.
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, r = 0.82, c = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)]; q.quad([[c[0] * r, 0, c[1] * r], [c[2] * r, 0, c[3] * r], [c[2] * r, 0.4, c[3] * r], [c[0] * r, 0.4, c[1] * r]], [Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)], i % 2 ? C.pale : C.stripe); }
    q.turned(0, 0.4, 0, [[0.82, 0], [0.87, 0.015], [0.87, 0.05], [0.84, 0.065], [0.34, 0.066]], S('#7c3a2a', undefined, 0.45));
    // Brackets where the floors meet the column.
    for (const z of [3.3, M.two - 0.35]) { s.block(u - 0.42, v - 0.42, z, u + 0.42, v + 0.42, z + 0.42, C.yellow); s.block(u - 0.52, v - 0.52, z + 0.42, u + 0.52, v + 0.52, z + 0.5, C.cream); }
  }
}

export function roof(s: Site) {
  const H = M.high, grey = S('#74747a', 'slats');
  // Grey battens round a pale frame, then three steps the colour of mint up to the glass.
  s.ring(5.75, M.wall, H, grey, false, (q) => [q[0] * 2, q[1] * 2]); s.ring(5, 5.75, H - 0.02, C.white, false); for (let k = 0; k < 4; k++) s.wall(s.side(k, 5.75, 5.75), s.side(k, 5.75, -5.75), H - 0.02, H, C.white, false);
  for (let i = 0; i < 3; i++) { const r = 5 - i * 0.2, z = H - 0.02 + i * 0.2; for (let k = 0; k < 4; k++) s.wall(s.side(k, r, -r), s.side(k, r, r), z, z + 0.22, C.mint, false); s.ring(r - 0.2, r, z + 0.2, C.mint, false); }
  const B = M.sky, F = M.foot, T = M.top, bar = S('#e9ebe8', undefined, 0.3), q = s.q; q.stand({ u: 0, v: 0, nu: 0, nv: -1 }, 0);
  const at = (k: number, t: number, h: number): [number, number, number] => { const r = B * (1 - h), [u, v] = s.side(k, r, t * r); return [u, F + (T - F) * h, -v]; };
  for (let k = 0; k < 4; k++) {
    q.tube([at(k, -1, 0), at(k, -1, 1)], 0.06, bar); q.tube([at(k, -1, 0), at(k, 1, 0)], 0.07, bar);
    for (const h of [0.25, 0.5, 0.75]) q.tube([at(k, -1, h), at(k, 1, h)], 0.028, bar);
    for (let i = -3; i <= 3; i++) { const t = i / 4, end = 1 - Math.abs(t); if (end < 0.1) continue; const foot = at(k, t, 0), [u, v] = s.side(k, B * (1 - end) + 0.001, t * B); q.tube([foot, [u, F + (T - F) * end, -v]], 0.028, bar); }
    const p = (t: number, h: number) => { const [x, y, z] = at(k, t, h); return [x, -z, y + 0.05] as const; }; s.pane(p(-1, 0), p(1, 0), p(1, 0.5), p(-1, 0.5)); s.pane(p(-1, 0.5), p(1, 0.5), p(1, 1), p(-1, 1));
  }
  q.turned(0, T - 0.16, 0, [[0.05, 0], [0.2, 0.08], [0.2, 0.14], [0, 0.2]], bar);
  // Five lamps hang on a cross of bars.
  const rod = C.steel, y = 9; q.tube([[-1.5, y + 0.3, 0], [1.5, y + 0.3, 0]], 0.03, rod); q.tube([[0, y + 0.3, -1.5], [0, y + 0.3, 1.5]], 0.03, rod); q.tube([[0, y + 0.3, 0], [0, T - 0.1, 0]], 0.02, rod);
  for (const [u, v] of [[-1.5, 0], [1.5, 0], [0, -1.5], [0, 1.5], [0, 0]]) { q.turned(u, y + 0.02, v, [[0.2, 0], [0.19, 0.08], [0.09, 0.2], [0.07, 0.3]], rod); q.turned(u, y - 0.08, v, [[0, 0], [0.12, 0.03], [0.17, 0.11]], S('#fff6e4', undefined, 0, 1.8)); }
}
