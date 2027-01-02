// The steel stairs of the hall: up along its west side, round a landing at the corner, along the yellow wall to the doors of the cinema.
import { C, M, type Site } from './site.ts';
import { S } from '../home/stuff.ts';

/** First flight and second flight: risers, metres each tread is deep, width; where it runs; the end of the upper landing. */
export const STAIRS = { first: 14, second: 10, tread: 0.29, wide: 1.5, u: -5.75, v: -6.2, end: 1.0 };

export function stairs(s: Site) {
  const { first, second, tread, wide, u: u0, v: v0, end } = STAIRS, n = first + second, rise = M.one / n, mid = first * rise, u1 = u0 + wide, v1 = v0 + wide, start = v1 + (first - 1) * tread, last = u1 + (second - 1) * tread, step = S('#55514e', undefined, 0.3), edge = S('#b9852c'), side = C.steel, rail = C.steel, H = 1.0;
  const nose = (u: number, v: number, z: number, along: boolean) => (along ? s.block(u + 0.02, v - 0.055, z, u + wide - 0.02, v - 0.005, z + 0.006, edge, 'tkx') : s.block(u + 0.005, v + 0.02, z, u + 0.055, v + wide - 0.02, z + 0.006, edge, 'tlx'));
  for (let i = 0; i < first; i++) { const v = start - i * tread, z = (i + 1) * rise, back = i === first - 1; s.block(u0, back ? v - 0.02 : v - tread, z - rise, u1, v, z, step, back ? 'k' : 'ktb'); nose(u0, v, z, true); }
  s.block(u0, v0, mid - 0.16, u1, v1, mid, step);
  for (let i = 0; i < second; i++) { const u = u1 + i * tread, z = mid + (i + 1) * rise, back = i === second - 1; s.block(u, v0, z - rise, back ? u + 0.02 : u + tread, v1, z, step, back ? 'l' : 'ltb'); nose(u, v0, z, false); }
  s.block(last, v0, M.one - 0.16, end, v1, M.one, step);
  // Beams at both sides of the flights, and what one walks on: slopes.
  const beam = (a: [number, number, number], b: [number, number, number]) => { const q = s.q; q.stand({ u: 0, v: 0, nu: 0, nv: -1 }, 0); const t = 0.03, flat = Math.abs(a[0] - b[0]) < 0.01, o = flat ? [t, 0] : [0, t]; for (const k of [-1, 1]) { const p = (w: readonly number[], z: number): [number, number, number] => [w[0] + o[0] * k, w[2] + z, -(w[1] + o[1] * k)]; q.quad([p(a, -0.24), p(b, -0.24), p(b, 0.06), p(a, 0.06)], [o[0] ? k : 0, 0, o[1] ? -k : 0], side); } q.quad([[a[0] - o[0], a[2] - 0.24, -a[1] + o[1]], [a[0] + o[0], a[2] - 0.24, -a[1] - o[1]], [b[0] + o[0], b[2] - 0.24, -b[1] - o[1]], [b[0] - o[0], b[2] - 0.24, -b[1] + o[1]]], [0, -1, 0], side); q.quad([[a[0] - o[0], a[2] + 0.06, -a[1] + o[1]], [a[0] + o[0], a[2] + 0.06, -a[1] - o[1]], [b[0] + o[0], b[2] + 0.06, -b[1] - o[1]], [b[0] - o[0], b[2] + 0.06, -b[1] + o[1]]], [0, 1, 0], side); };
  const foot = start + tread; for (const u of [u0, u1]) beam([u, foot, 0.02], [u, v1, mid]); for (const v of [v0, v1]) beam([u1, v, mid], [last, v, M.one]);
  s.body.quad([u0, foot, 0], [u1, foot, 0], [u1, v1, mid], [u0, v1, mid]); s.body.quad([u0, v0, mid], [u1, v0, mid], [u1, v1, mid], [u0, v1, mid]); s.body.quad([u1, v0, mid], [u1, v1, mid], [last, v1, M.one], [last, v0, M.one]); s.body.quad([last, v0 - 0.4, M.one], [end, v0 - 0.4, M.one], [end, v1, M.one], [last, v1, M.one]);
  // Railings: round handrail, thin bars.
  const fence = (pts: [number, number, number][], curl = false) => {
    const q = s.q; q.stand({ u: 0, v: 0, nu: 0, nv: -1 }, 0); const top = pts.map(([u, v, z]) => [u, z + H, -v] as [number, number, number]); if (curl) { const [u, , v] = top[0]; top.unshift([u, 0.72, v - 0.24], [u, 0.66, v - 0.16], [u, 0.74, v - 0.3], [u, 0.9, v - 0.2]); top.splice(0, 2); } q.tube(top, 0.026, rail); q.tube(pts.map(([u, v, z]) => [u, z + 0.14, -v] as const), 0.012, rail);
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(l / (s.fine ? 0.13 : 0.3))); for (let j = 0; j <= k; j++) { const t = j / k, u = a[0] + (b[0] - a[0]) * t, v = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t, r = j % 8 ? 0.006 : 0.016; s.block(u - r, v - r, z, u + r, v + r, z + H, rail, 'lrkfx'); } s.body.quad([a[0], a[1], a[2]], [b[0], b[1], b[2]], [b[0], b[1], b[2] + H], [a[0], a[1], a[2] + H]); }
  };
  fence([[u0, foot - 0.1, 0.05], [u0, v1, mid], [u0, v0, mid], [u1, v0, mid]], true); fence([[u1, foot - 0.1, 0.05], [u1, v1, mid]], true); fence([[u1, v1, mid], [last, v1, M.one], [end, v1, M.one], [end, v0, M.one]]);
  // Posts under the landings; the one at the top carries the banners of the films.
  const post = (u: number, v: number, z: number, w = 0.12) => { s.block(u - w, v - w, 0, u + w, v + w, z, C.steel, 'lrkf', true); };
  post(u0 + 0.15, v0 + 0.15, mid - 0.16, 0.08); post(u1 - 0.1, v1 - 0.1, mid - 0.16, 0.08); post(end - 0.2, v1 + 0.02, M.one + 1.4, 0.15);
}
