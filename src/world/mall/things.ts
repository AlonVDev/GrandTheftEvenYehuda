// What stands and hangs in the corridors of the mall, as in Amit's video: trolleys, bins, boards, a booth, doors, the lift.
import type { Maker } from '../home/maker.ts';
import { S } from '../home/stuff.ts';
import { C, M, type Site } from './site.ts';

const WIRE = S('#b9bdbf', 'metal', 0.5), BIN = S('#1f2225', undefined, 0.25), RED = S('#b3322e', undefined, 0.35), BEIGE = S('#cbbb93', undefined, 0.3), STONE = S('#c8ae8c', 'tiles', 0.25);

function trolley(q: Maker, x: number, z: number, child = false) {
  const w = 0.5, l = 0.78, n = q.fine ? 9 : 4, at = (sx: number, y: number, t: number): [number, number, number] => { const k = y > 0.6 ? 1 : 0.86; return [x + sx * (w / 2) * k, y, z + (t - 0.5) * l * k]; };
  for (const y of [0.46, 0.96]) { const p = [at(-1, y, 0), at(1, y, 0), at(1, y, 1), at(-1, y, 1), at(-1, y, 0)]; q.tube(p, 0.008, WIRE); } for (const sx of [-1, 1]) for (let i = 0; i <= n; i++) q.tube([at(sx, 0.46, i / n), at(sx, 0.96, i / n)], 0.003, WIRE); for (const t of [0, 1]) for (let i = 1; i < n; i++) q.tube([at(-1 + (2 * i) / n, 0.46, t), at(-1 + (2 * i) / n, 0.96, t)], 0.003, WIRE);
  for (let i = 0; i <= n; i++) q.tube([at(-1, 0.46, i / n), at(1, 0.46, i / n)], 0.003, WIRE); for (const sx of [-1, 1]) { q.tube([at(sx, 0.46, 0.05), [x + sx * 0.22, 0.14, z - 0.36], [x + sx * 0.24, 0.1, z + 0.4]], 0.011, WIRE); for (const e of [-0.36, 0.4]) q.turned(x + sx * 0.23, 0, z + e, [[0.02, 0.01], [0.055, 0.03], [0.055, 0.08], [0.02, 0.1]], BIN, 0.35, 1); }
  q.tube([[x - 0.27, 1.03, z - 0.45], [x + 0.27, 1.03, z - 0.45]], 0.016, RED); for (const sx of [-1, 1]) q.tube([at(sx, 0.96, 0), [x + sx * 0.25, 1.03, z - 0.45]], 0.008, WIRE); if (child) q.soft(x, 0.52, z - 0.05, 0.36, 0.3, 0.36, 0.06, S('#2f62a8', undefined, 0.3));
}
/** A board on two legs; what it says is a picture (signs.ts). */
function easel(s: Site, u: number, v: number, nu: number, nv: number, c: string) { const q = s.stand(u, v, nu, nv, 0.7, 0.5, 1.15); for (const k of [-1, 1]) { const lean = (y: number): number => k * (0.26 - y * 0.2); q.quad([[-0.32, 0.12, lean(0.12)], [0.32, 0.12, lean(0.12)], [0.32, 1.12, lean(1.12)], [-0.32, 1.12, lean(1.12)]], [0, 0.2, k * 0.98], S(c)); for (const x of [-0.33, 0.33]) q.tube([[x, 0, lean(0)], [x, 1.15, lean(1.15)]], 0.016, S('#e8e8e4', undefined, 0.3)); q.tube([[-0.33, 1.13, lean(1.13)], [0.33, 1.13, lean(1.13)]], 0.016, S('#e8e8e4', undefined, 0.3)); } }
const bin = (s: Site, u: number, v: number) => { const q = s.stand(u, v, 0, 1, 0.42, 0.42, 0.85); q.turned(0, 0, 0, [[0.17, 0], [0.21, 0.78], [0.22, 0.79], [0.22, 0.85], [0.18, 0.86], [0.17, 0.8]], BIN); };
function plant(s: Site, u: number, v: number, pot: string) { const q = s.stand(u, v, 0, 1, 0.45, 0.45, 1); q.turned(0, 0, 0, [[0.14, 0], [0.19, 0.36], [0.17, 0.37], [0.15, 0.32], [0, 0.32]], S(pot, undefined, 0.3)); const n = s.fine ? 22 : 9; for (let i = 0; i < n; i++) { const g = i * 2.4, l = 0.3 + ((i * 7) % 5) * 0.06; q.leaf(0, 0.33, 0, Math.cos(g), Math.sin(g), l, 0.045, 0.35 + ((i * 3) % 4) * 0.13, S(['#47632f', '#587840', '#38522b'][i % 3], undefined, 0.18)); } }

/** A shut door in a wall: where its middle is, and the way it looks. */
function door(s: Site, u: number, v: number, nu: number, nv: number, w: number, h: number, leaf: typeof WIRE, frame: typeof WIRE, bar: 'push' | 'handle' | 'none', leaves = 1) {
  const q = s.q; q.stand({ u, v, nu, nv }, 0); for (const x of [-w / 2 - 0.03, w / 2 + 0.03]) q.box(x, 0, 0.02, 0.06, h + 0.06, 0.09, frame, 'lrtf'); q.box(0, h, 0.02, w, 0.06, 0.09, frame, 'bf');
  for (let i = 0; i < leaves; i++) { const e = w / leaves, x = (i + 0.5) * e - w / 2; q.box(x, 0.01, 0.02, e - 0.012, h - 0.015, 0.04, leaf, 'lrtf'); const k = i ? -1 : 1; if (bar === 'push') { q.tube([[x - e * 0.36, 1.02, 0.04], [x - e * 0.36, 1.02, 0.1], [x + e * 0.36, 1.05, 0.1], [x + e * 0.36, 1.05, 0.04]], 0.014, C.black); } else if (bar === 'handle') { q.box(x + k * (e / 2 - 0.08), 0.98, 0.045, 0.04, 0.14, 0.01, C.black, 'lrtbf'); q.tube([[x + k * (e / 2 - 0.08), 1.05, 0.05], [x + k * (e / 2 - 0.08), 1.05, 0.09], [x + k * (e / 2 - 0.2), 1.05, 0.09]], 0.01, C.black); } }
}
const exitSign = (s: Site, u: number, v: number, nu: number, nv: number, z = 2.62) => { s.q.stand({ u, v, nu, nv }, z); s.q.box(0, 0, 0.04, 0.42, 0.2, 0.05, S('#1f9a63', undefined, 0, 1)); s.q.box(0.03, 0.05, 0.067, 0.14, 0.1, 0.004, S('#eafff4', undefined, 0, 1.3), 'f'); };

export function things(s: Site) {
  // Beside the foot of the stairs, as in the video: trolleys, a heap of white chairs.
  const q = s.stand(-7.1, -4.9, 0.3, 0.95, 1.2, 1, 1); trolley(q, -0.3, 0, true); trolley(q, 0.32, 0.1);
  for (const [u, v, n] of [[-5.2, -5.5, 6], [-4.6, -5.5, 4]]) { const c = s.stand(u, v, 0, 1, 0.55, 0.55, 0.7); for (let i = 0; i < n; i++) { const y = i * 0.07; c.soft(0, 0.4 + y, 0, 0.44, 0.03, 0.42, 0.012, C.pale, 0, 0); c.soft(0, 0.44 + y, -0.2, 0.42, 0.42, 0.03, 0.012, C.pale, -0.12, 0); } c.legs(0.44, 0.44, 0, 0.4, 0.035, C.pale); }
  bin(s, 5.2, 6.9); bin(s, -6.1, 7.6); bin(s, 5.3, -7.1); bin(s, 7.5, 5.3); easel(s, 4.4, -7.2, 0, 1, '#f1ece0'); easel(s, -12.5, -8.25, 0.9, -0.43, '#e39a4c'); easel(s, -7.3, 7.9, -0.5, 0.87, '#2a2e38');
  plant(s, 11.6, -6, '#e9e7e0'); plant(s, -21.4, 13.7, '#7a6a58'); plant(s, -15.4, 17.7, '#e9e7e0');
  // A roll-up banner at the edge of the hall.
  const b = s.stand(5.5, 5.6, -0.6, -0.8, 0.6, 0.3, 1.95); b.box(0, 0, 0, 0.62, 0.07, 0.22, WIRE); b.box(0, 0.07, 0, 0.58, 1.86, 0.012, S('#e6e2f0')); b.box(0, 1.93, 0, 0.62, 0.025, 0.03, WIRE);
  booth(s);
  // North wall: a grey steel door, stone pillars, a recess with the service door.
  const N = M.wall; for (const u of [-1.9, 0.2, 2.3]) s.block(u - 0.25, N - 0.14, 0, u + 0.25, N, M.low, STONE, 'lrf'); door(s, -0.85, N, 0, -1, 1.5, 2.25, S('#8b9294', 'metal', 0.4), C.frame, 'handle', 2); door(s, 1.25, N, 0, -1, 1.1, 2.2, BEIGE, S('#b5a67e'), 'handle'); exitSign(s, -0.85, N, 0, -1);
  // South-west: the corridor to the lift, its plain doors and the door of the fire stairs.
  const W = -17.6; door(s, W, -8.8, 1, 0, 1, 2.1, S('#cdbd92', 'metal', 0.35), S('#9b9d9b', 'metal', 0.4), 'none', 2); s.q.stand({ u: W, v: -8.8, nu: 1, nv: 0 }, 0); s.q.box(0, 2.32, 0.012, 0.75, 0.17, 0.02, C.grid, 'lrtbf'); s.q.box(0, 2.35, 0.024, 0.1, 0.11, 0.006, S('#d8281e', undefined, 0, 1.4), 'f'); s.q.box(0.78, 0.95, 0.012, 0.1, 0.34, 0.02, C.grid, 'lrtbf'); for (const y of [1.05, 1.18]) s.q.box(0.78, y, 0.024, 0.035, 0.035, 0.008, WIRE, 'f');
  door(s, -15.9, -9.81, 0, 1, 1, 2.1, BEIGE, S('#b5a67e'), 'push'); exitSign(s, -15.9, -9.81, 0, 1, 2.35); door(s, -13.6, -9.81, 0, 1, 0.9, 2.1, C.white, C.white, 'handle'); door(s, -13.2, -7.78, 0, -1, 0.9, 2.1, C.white, C.white, 'handle');
  const bag = s.stand(-17.1, -9.35, 0.7, 0.7, 0.5, 0.5, 0.7); bag.turned(0, 0, 0, [[0.16, 0], [0.24, 0.15], [0.22, 0.55], [0.25, 0.62], [0.25, 0.66], [0.2, 0.67], [0, 0.68]], BIN);
  door(s, -10.66, -6.6, 1, 0, 0.95, 2.15, S('#e3e8e8', undefined, 0.45), C.black, 'handle'); s.q.box(-0.75, 1.15, 0.015, 0.08, 0.14, 0.03, C.black, 'lrtbf'); door(s, 6.2, -M.wall + 0.005, 0, 1, 0.01, 0.01, BEIGE, BEIGE, 'none');
  // East: the dark sign on the green wall, its frame.
  s.q.stand({ u: 12.2, v: -7.9, nu: -1, nv: 0 }, 0); s.q.box(0, 0.72, 0.03, 2.5, 1.3, 0.05, C.black);
  // The round sign that stands out from the wall between the laundry and the office.
  s.q.stand({ u: -10.66, v: 0.05, nu: 0, nv: -1 }, 2.25); s.q.turned(0, 0, 0, [[0, 0]], C.white); round(s, -10.66 + 0.5, 0.05);
  // Cameras, sprinklers and a fire hose: small things that make a ceiling real.
  for (const [u, v] of [[-6.8, -10.2], [6.8, 10.2], [10.2, -6.6], [-10.2, 6.6]]) { s.q.stand({ u, v, nu: 0, nv: 1 }, M.low); s.q.turned(0, -0.11, 0, [[0, 0], [0.05, 0.02], [0.06, 0.07], [0.075, 0.08], [0.075, 0.11]], C.white); }
  s.q.stand({ u: 4.2, v: N, nu: 0, nv: -1 }, 0); s.q.box(0, 0.75, 0.1, 0.75, 0.75, 0.2, RED, 'lrtbf'); s.q.turned(0.62, 0.35, 0.12, [[0.07, 0], [0.07, 0.38], [0.03, 0.45], [0.03, 0.5]], RED);
  // A mat behind the street door.
  s.q.stand({ u: -19.1, v: 16.9, nu: 0.548, nv: -0.836 }, 0); s.q.box(0, 0.003, 0, 2.2, 0.01, 1.4, S('#4d4a46', 'rug'), 'tlrfk');
}

/** A disc of a sign on an arm, looking along the corridor. */
function round(s: Site, u: number, v: number) { const n = s.fine ? 28 : 14, r = 0.38, z = 2.5, q = s.q; q.stand({ u, v, nu: 0, nv: 1 }, z); const at = (i: number, k: number): [number, number, number] => { const g = (i / n) * Math.PI * 2; return [Math.cos(g) * r, Math.sin(g) * r, k * 0.03]; }; for (let i = 0; i < n; i++) { const g = ((i + 0.5) / n) * Math.PI * 2; q.quad([at(i, -1), at(i + 1, -1), at(i + 1, 1), at(i, 1)], [Math.cos(g), Math.sin(g), 0], C.white); for (const k of [-1, 1]) q.quad([[0, 0, k * 0.03], at(i, k), at(i + 1, k)], [0, 0, k], S('#e9ded0', undefined, 0.2)); } s.block(u - 0.5, v - 0.015, z + 0.1, u - 0.3, v + 0.015, z + 0.13, C.white); }

/** The booth where one plays the lottery: white and red, glass on three sides. */
function booth(s: Site) {
  const u = -3, v = 9.7, q = s.stand(u, v, 0, -1, 1.7, 1.2, 2.3), white = S('#eceae6', undefined, 0.35); q.box(0, 0, 0, 1.7, 1, 1.2, white); q.box(0, 0.12, 0.605, 1.5, 0.72, 0.01, RED, 'f'); q.box(0, 1, 0.05, 1.8, 0.04, 1.3, S('#3a3d41', undefined, 0.3)); q.box(0, 2.1, 0, 1.78, 0.24, 1.28, RED); for (const x of [-1, 1]) for (const z of [-1, 1]) q.box(x * 0.82, 1.04, z * 0.57, 0.05, 1.06, 0.05, white);
  q.box(0, 1.04, -0.56, 1.6, 1.06, 0.03, white, 'f'); q.box(0, 2.09, 0, 1.3, 0.008, 0.8, C.glow, 'bx'); q.box(0.4, 1.04, 0.1, 0.36, 0.28, 0.05, C.black); for (let i = 0; i < 6; i++) q.box(-0.6 + i * 0.16, 1.1 + (i % 2) * 0.3, -0.53, 0.13, 0.22, 0.01, S(['#f2c14e', '#3a7fb5', '#e4572e', '#76b041'][i % 4], undefined, 0.3), 'f');
  const g = (x0: number, z0: number, x1: number, z1: number) => { const a = q.at(x0, 1.04, z0), b = q.at(x1, 1.04, z1); s.pane(a, b, [b[0], b[1], 2.1], [a[0], a[1], 2.1]); }; g(-0.82, 0.59, 0.82, 0.59); g(-0.84, -0.57, -0.84, 0.57); g(0.84, -0.57, 0.84, 0.57);
}
