// The fronts of the shops round the hall, the plain walls between them, and the rooms behind the fronts.
import type { XY } from '../geom.ts';
import type { Stuff, V } from '../home/paint.ts';
import { S } from '../home/stuff.ts';
import { type ShopRoom, layout } from '../shop/layout.ts';
import { C, M, MALL, type Lamp, type Site, across, ceilingOf, floorOf, inPlan } from './site.ts';

/** Half the open way in, and its height. */
const DOOR = { half: 0.52, high: 2.15 };
type Style = { frame: Stuff; /** What fills the panes beside the door. */ fill: 'clear' | 'film' | 'frost'; /** Every so many metres a post. */ post: number; over?: Stuff; rail?: true; header: Stuff };
const PLAIN: Style = { frame: C.frame, fill: 'clear', post: 1.2, header: C.cream };
const STYLES: Record<string, Style> = {
  gym: { frame: C.black, fill: 'clear', post: 1.3, header: C.cream }, laundry: { frame: S('#9fb4ae', 'metal', 0.5), fill: 'clear', post: 2.5, header: C.white }, office: { ...PLAIN, fill: 'frost', over: C.film }, photo: { frame: C.black, fill: 'clear', post: 1.2, header: C.cream }, books: { frame: C.black, fill: 'clear', post: 1.1, header: C.cream },
  clinic: { frame: S('#8f9597', 'metal', 0.45), fill: 'film', post: 1.1, over: C.frost, rail: true, header: C.cream }, pharm: { ...PLAIN, header: C.white }, barber: { ...PLAIN, frame: C.black, header: C.white }, cinema: { frame: C.white, fill: 'clear', post: 1.6, header: C.wall },
};
const styleOf = (s: ShopRoom): Style => (s.name === 'מרכז דיאליזה' ? { ...STYLES.clinic, fill: 'clear', rail: undefined } : s.kind === 'office' && s.nx < 0 ? { ...STYLES.clinic } : STYLES[s.kind] ?? PLAIN);

/** The front as one sees it from the hall: posts, panes, the way in with its door standing open. */
export function front(s: Site, r: ShopRoom) {
  const y = styleOf(r), z = floorOf(r), q = s.q, [u, v] = inPlan(r, 0, 0), h = r.h, T = 0.06, roofAt = z ? 2.5 : M.low, w = DOOR.half, at = (x: number, k: number): V => [...inPlan(r, x, 0), z + k] as const;
  q.stand({ u, v, nu: r.nx, nv: r.ny }, z);
  const bar = (x0: number, x1: number, y0: number, y1: number) => q.box((x0 + x1) / 2, y0, 0, x1 - x0, y1 - y0, T, y.frame), fill = (x0: number, x1: number, y0: number, y1: number, m?: Stuff) => { if (m) q.box((x0 + x1) / 2, y0, 0, x1 - x0, y1 - y0, 0.02, m, 'fk'); else s.pane(at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)); }, pane = y.fill === 'film' ? C.film : y.fill === 'frost' ? C.frost : undefined;
  bar(r.f0, r.f1, h - T, h); bar(r.f0, -w, 0, 0.08); bar(w, r.f1, 0, 0.08); bar(r.f0, r.f1, DOOR.high, DOOR.high + 0.05);
  for (const [a, b] of [[r.f0, -w], [w, r.f1]]) {
    const n = Math.max(1, Math.round((b - a) / y.post)); for (let i = 0; i <= n; i++) { const x = a + ((b - a - T) * i) / n; bar(x, x + T, 0, h); }
    fill(a, b, 0.08, DOOR.high, pane); fill(a, b, DOOR.high + 0.05, h - T, y.over); if (y.rail) for (const k of [0.34, 0.44]) q.box((a + b) / 2, k, 0.014, b - a, 0.045, 0.008, C.frame, 'f');
    s.body.quad(at(a, 0), at(b, 0), at(b, h), at(a, h));
  }
  fill(-w, w, DOOR.high + 0.05, h - T, y.over); s.body.quad(at(-w, DOOR.high), at(w, DOOR.high), at(w, roofAt), at(-w, roofAt));
  // The leaf stands open against the front.
  const side = Math.abs(r.f1) > Math.abs(r.f0) ? 1 : -1, x = side * (w + 0.5), leaf = (x0: number, x1: number, y0: number, y1: number, m: Stuff = y.frame, d = 0.035) => q.box(x + (x0 + x1) / 2, y0, 0.09, x1 - x0, y1 - y0, d, m);
  leaf(-0.48, 0.48, 0.02, 0.1); leaf(-0.48, 0.48, 2.03, 2.1); leaf(-0.48, -0.42, 0.02, 2.1); leaf(0.42, 0.48, 0.02, 2.1); q.tube([[x + side * 0.36, 0.9, 0.11], [x + side * 0.36, 0.9, 0.16], [x + side * 0.36, 1.25, 0.16], [x + side * 0.36, 1.25, 0.11]], 0.012, C.black); if (pane) leaf(-0.42, 0.42, 0.1, 2.03, pane, 0.012);
  // Wall over the front and to its sides, up to the ceiling of the corridor.
  if (!z) s.wall(inPlan(r, r.to, 0), inPlan(r, r.from, 0), h, M.low, y.header, false);
  for (const [a, b] of [[r.from, r.f0], [r.f1, r.to]]) if (b - a > 0.01) s.wall(inPlan(r, b, 0), inPlan(r, a, 0), 0 + z, z + h, y.header);
  if (z) return; const strip = (d: number): XY => inPlan(r, d, -0.3); s.flat([inPlan(r, r.from, 0), strip(r.from), strip(r.to), inPlan(r, r.to, 0)], 0.006, C.brick, true, across);
}

/** The room behind it: floor, ceiling, walls, lamps and furniture. */
export function room(s: Site, r: ShopRoom, lamps: readonly Lamp[]) {
  const l = layout(r), z = floorOf(r), H = z + ceilingOf(r), P = (u: number, v: number) => inPlan(r, u, v), ring = [P(r.from, 0), P(r.to, 0), P(r.to, r.deep), P(r.from, r.deep)], wall: Stuff = { c: l.walls, look: 'plaster' }, accent: Stuff = { c: l.accent, look: 'plaster' }, dark = r.kind === 'gym';
  s.flat(ring, z + 0.004, l.floor); s.flat(ring, H, dark ? S('#2e3033') : C.white, false); if (z) s.body.quad([...ring[0], z], [...ring[1], z], [...ring[2], z], [...ring[3], z]);
  const own = r.kind === 'laundry' ? S('#c5dccb', 'plaster') : wall;
  if (r.kind === 'gym') { s.wall(ring[1], P(r.to, 1.24), 2.55, H, wall, false); s.wall(P(r.to, 1.24), ring[2], z, H, wall); } else s.wall(ring[1], ring[2], z, H, own);
  s.wall(ring[2], ring[3], z, H, accent); s.wall(ring[3], ring[0], z, H, own); s.wall(ring[0], ring[1], z + r.h, H, own, false); for (const [a, b] of [[r.from, r.f0], [r.f1, r.to]]) if (b - a > 0.01) s.wall(P(a, 0), P(b, 0), z, z + r.h, own, false);
  for (const o of lamps) { s.q.stand({ u: o.u, v: o.v, nu: -r.nx, nv: -r.ny }, H); if (dark) s.q.box(0, -0.05, 0, 2.2, 0.03, 0.05, C.glow, 'lrbfkx'); else if (r.kind === 'cinema') s.q.turned(0, -0.5, 0, [[0.02, 0], [0.17, 0.05], [0.19, 0.16], [0.1, 0.27], [0.01, 0.3], [0.01, 0.5]], S('#ffc98a', undefined, 0, 1.2)); else s.q.box(0, -0.02, 0, 0.6, 0.02, 0.6, C.glow, 'lrbfkx'); }
  const kit = { st: { walls: [l.walls], accent: l.accent, wood: S('#8a6848').c, floor: l.floor, wet: l.floor, kids: l.walls }, cloth: l.accent, second: l.accent, leg: S('#2a2b2d', undefined, 0.2), rnd: () => 0.5 };
  s.paint.throwing = true;
  for (const [a, b, turn, piece, up = 0] of l.things) {
    const g = (turn * Math.PI) / 2, x = Math.sin(g), y = Math.cos(g), nu = -r.ny * x - r.nx * y, nv = r.nx * x - r.ny * y, [u, v] = P(a, b); s.q.stand({ u, v, nu, nv }, z + up); piece.make(s.q, kit);
    if (up > 0.9 || piece.h < 0.1) continue; const mu = u + (nu * piece.d) / 2, mv = v + (nv * piece.d) / 2;
    s.body.box(mu, mv, piece.w / 2 - 0.03, piece.d / 2 - 0.03, -nv, nu, z + up, z + up + piece.h); if (up < 0.1) s.shadows.push([mu, mv, piece.w / 2 + 0.12, piece.d / 2 + 0.12, -nv, nu, z]);
  }
  s.paint.throwing = false;
}

/** The plain walls, in the order in which one passes them with the hall at one's left. */
export function walls(s: Site) {
  const low = (a: XY, b: XY, m: Stuff = C.cream, strip = true) => { s.wall(a, b, 0, M.low, m); const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n: XY = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; if (strip) s.flat([a, b, [b[0] + n[0] * 0.3, b[1] + n[1] * 0.3], [a[0] + n[0] * 0.3, a[1] + n[1] * 0.3]], 0.006, C.brick, true, across); s.q.stand({ u: (a[0] + b[0]) / 2, v: (a[1] + b[1]) / 2, nu: n[0], nv: n[1] }, 0); s.q.box(0, 0.006, 0.008, l, 0.09, 0.016, C.white, 'tf'); };
  low([-17.6, -9.81], [-10.66, -9.81], C.white); low([-10.66, -9.81], [-10.07, -10.32], C.white); covered(s, [-10.07, -10.32], [-5.5, -11.9], C.frost, 4);
  s.pane([-5.5, -11.9, 0.08], [-5.5, -10.66, 0.08], [-5.5, -10.66, 2.49], [-5.5, -11.9, 2.49]); s.body.quad([-5.5, -11.9, 0], [-5.5, -10.66, 0], [-5.5, -10.66, 3], [-5.5, -11.9, 3]); s.wall([-5.5, -11.9], [-5.5, -10.66], 2.55, M.low, C.cream, false);
  for (const v of [-11.9, -11.28]) s.block(-5.53, v, 0, -5.47, v + 0.05, 2.55, C.black); s.block(-5.53, -11.9, 0, -5.47, -10.66, 0.08, C.black); s.block(-5.53, -11.9, 2.49, -5.47, -10.66, 2.55, C.black);
  low([12.2, -10.66], [12.2, -5.2], C.green); low([10.66, -1.6], [10.66, 1.6]);
  // Beside the estate office the white film goes on.
  covered(s, [10.66, 6.2], [9.845, 7.015], C.film, 1); covered(s, [7.015, 9.845], [6.2, 10.66], C.film, 1);
  low([6.2, 10.66], [-4.4, 10.66], C.cream, false); low([-8, 10.66], [-8.2, 10.66], C.white); corner(s); low([-11.55, 14.45], [-11.55, 14.5], C.white); low([-11.55, 18.1], [-11.55, 18.2], C.white); low([-11.55, 18.2], [-16.74, 18.2], C.white); low([-16.74, 18.2], [-17.68, 19.63], C.white, false); low([-21.9, 16.95], [-21.9, 13.2], C.white); low([-21.9, 13.2], [-16.1, 7.1], C.white); low([-16.1, 7.1], [-10.66, 7.1]);
  // Posts beside the street doors, one of them in the brick of the outside.
  s.block(-21.75, 14.9, 0, -21.3, 15.35, M.low, C.red, 'lrkf', true); s.block(-16.3, 17.55, 0, -15.95, 17.9, M.low, C.white, 'lrkf', true);
  low([-10.66, 0.05 + 0.63], [-10.66, -0.5]); low([-10.66, -5], [-10.66, -7.78]); low([-10.66, -7.78], [-17.6, -7.78], C.white); low([-17.6, -7.78], [-17.6, -9.81], S('#ddd5c2', 'tiles', 0.4));
  for (const r of MALL.shops) front(s, r);
}

/** The barber's is the shop at the corner: its dark glass goes round to the side of the way in. */
function corner(s: Site) {
  const u = -11.55, a = 10.66, b = 14.45; s.wall([u, a], [u, b], 0, 2.5, C.smoke); s.wall([u, a], [u, b], 2.5, M.low, C.white, false); s.flat([[u, a], [u, b], [u - 0.3, b], [u - 0.3, a]], 0.006, C.brick, true, across);
  for (let i = 0; i <= 3; i++) { const v = a + ((b - a - 0.06) * i) / 3; s.block(u - 0.05, v, 0, u, v + 0.06, 2.5, C.black, 'lkf'); } for (const z of [0, 1.72, 2.44]) s.block(u - 0.05, a, z, u, b, z + 0.06, C.black, 'ltb');
}

/** A front whose panes are covered from the inside: film or frosted glass in pale frames, with two dark lines. */
function covered(s: Site, a: XY, b: XY, m: Stuff, n: number) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nu = -(b[1] - a[1]) / l, nv = (b[0] - a[0]) / l, q = s.q.stand({ u: (a[0] + b[0]) / 2, v: (a[1] + b[1]) / 2, nu, nv }, 0); void q; const f = S('#a9aeae', 'metal', 0.4), B = (x0: number, x1: number, y0: number, y1: number, d = 0.05) => s.q.box((x0 + x1) / 2, y0, 0.02, x1 - x0, y1 - y0, d, f, 'lrtbf');
  s.wall(a, b, 0, 2.3, m); s.wall(a, b, 2.3, 2.75, C.frost, false); s.wall(a, b, 2.75, M.low, C.cream, false); s.q.stand({ u: (a[0] + b[0]) / 2, v: (a[1] + b[1]) / 2, nu, nv }, 0);
  for (let i = 0; i <= n; i++) { const x = -l / 2 + ((l - 0.05) * i) / n; B(x, x + 0.05, 0, 2.75); } B(-l / 2, l / 2, 0, 0.07); B(-l / 2, l / 2, 2.27, 2.33); B(-l / 2, l / 2, 2.7, 2.75); for (const k of [0.34, 0.46]) B(-l / 2, l / 2, k, k + 0.045, 0.03);
  s.flat([a, b, [b[0] + nu * 0.3, b[1] + nv * 0.3], [a[0] + nu * 0.3, a[1] + nv * 0.3]], 0.006, C.brick, true, across);
}
