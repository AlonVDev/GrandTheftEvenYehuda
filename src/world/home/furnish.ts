// Chooses the furniture of each room by what the room is for.
import { type RGB, rgb } from '../build/mesh.ts';
import { FITTINGS, kitchen } from './fittings.ts';
import type { Maker, Spot } from './maker.ts';
import { PIECES, type Kit, type Piece, aircon, curtains, picture, rug } from './pieces.ts';
import { S } from './stuff.ts';
import { type Face, HOME, type Plan } from './plan.ts';
import { Storey } from './room.ts';
import type { Body, Style } from './shell.ts';

const CLOTHS = ['#8d9498', '#a79a88', '#5d6c78', '#b8ab97', '#6f7a68', '#8a6a58', '#c3bbad'].map(rgb), SECONDS = ['#b4683f', '#4f6f78', '#c09a4a', '#7f8f6d', '#8e5b57', '#50607a', '#d2b79a'].map(rgb), BEDS = ['#d9dfe2', '#cdd6cf', '#e3d6cb', '#c9ced8', '#dcd5c5'].map(rgb), KIDS = ['#6fa3bf', '#d98a7a', '#86b07a', '#d9b45a'].map(rgb);
const KITCHENS = ['#f0eee8', 'wood', '#8b9a8f', '#e6e1d5', '#4f5c66', '#d8d2c6'];
/** A soft shadow under a piece: middle, half sizes, direction, height. */
export type Shadow = [number, number, number, number, number, number, number];

export function furnish(p: Plan, seed: number, st: Style, q: Maker, body: Body, shadows: Shadow[]) {
  let n = Math.floor(seed * 2147483000) + 1; const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647, of = <T>(l: readonly T[]) => l[Math.floor(rnd() * l.length)];
  const leg = rnd() > 0.5 ? S('#2a2b2d', undefined, 0.2) : S('#6b4a33', 'wood'), high = p.storey - HOME.slab;
  const main = { cloth: of(CLOTHS), second: of(SECONDS) }, kitchens = of(KITCHENS);
  for (let k = 0; k < p.floors; k++) {
    const g = new Storey(p, k), z = k * p.storey;
    p.rooms.forEach((r, i) => {
      if (r.k !== k || r.use === 'void' || r.use === 'stairs') return;
      q.paint.room = i;
      const kit = (cloth: RGB = main.cloth, second: RGB = main.second): Kit => ({ st, cloth, second, leg, rnd });
      const set = (piece: Piece, s: Spot, c: Kit, solid = true) => { q.stand(s, z); piece.make(q, c); g.take(s, piece.w, piece.d, piece.h); const b = Storey.block(s, piece.w, piece.d); if (solid) body.box(b.u, b.v, b.hu - 0.03, b.hv - 0.03, b.du, b.dv, z, z + Math.min(piece.h, high - 0.02)); shadows.push([b.u, b.v, b.hu + 0.12, b.hv + 0.12, b.du, b.dv, z]); };
      const wall = (piece: Piece, c: Kit, like: (s: Spot, corner: number, f: Face, t: number) => number = (_, corner) => corner) => { const s = g.against(i, piece, like); if (s) set(piece, s, c); return s; };
      const near = (a: { u: number; v: number }) => (s: Spot) => Math.hypot(s.u - a.u, s.v - a.v);
      const long = (_: Spot, corner: number, f: Face) => -f.l * 0.5 - corner * 0.3 + (f.holes.length ? 1 : 0);
      const hang = (w: number, y: number, h: number, draw: () => void, like: (s: Spot, corner: number, f: Face, t: number) => number = long) => { const s = g.against(i, { w, d: 0.05, low: y, h: y + h }, like, true); if (s) { q.stand(s, z); draw(); g.hang(s, w, y, y + h); } };
      const art = (c: Kit, count: number) => { for (let j = 0; j < count; j++) { const w = 0.5 + rnd() * 0.6, h = w * (rnd() > 0.5 ? 0.75 : 1.25); hang(w, 1.35, h, () => picture(q, c, 0, 1.35, w, h), (s, corner, f) => long(s, corner, f) + rnd() * 2);  } };
      const cloths = (c: Kit) => { for (const f of g.faces(i)) for (const h of f.holes) if (h.kind === 'window' && h.w > 0.85 && h.t - h.w / 2 > 0.42 && h.t + h.w / 2 < f.l - 0.42) { q.stand({ u: f.u + f.du * h.t, v: f.v + f.dv * h.t, nu: f.nu, nv: f.nv }, z); curtains(q, c, h.w, Math.min(high - 0.06, h.z1 + 0.14)); } };
      const cool = () => hang(0.95, high - 0.4, 0.3, () => aircon(q, high - 0.42), (_, corner, f) => (f.outer ? 0 : 1) + Math.abs(corner) * 0.1);
      const flat = (s: Spot, w: number, d: number, c: Kit) => { const b = Storey.block({ ...s, u: s.u - (s.nu * d) / 2, v: s.v - (s.nv * d) / 2 }, w, d); if (g.fits(i, b, true)) { q.stand(s, z); rug(q, c, w, d); } };

      const lounge = () => {
        const c = kit(), wide = Math.min(r.u1 - r.u0, r.v1 - r.v0) > 3.4 ? PIECES.sofa3 : PIECES.sofa2, tv = g.against(i, { ...PIECES.tv, front: 1.6 }, (s, corner, f) => long(s, corner, f));
        if (tv) {
          set(PIECES.tv, tv, c);
          // The sofa looks at the television, against the wall behind it if that is near.
          let done = false;
          for (const far of [3.9, 3.5, 3.1, 2.7]) for (const side of [0, 0.4, -0.4]) { if (done) break; const s: Spot = { u: tv.u + tv.nu * far - tv.nv * side, v: tv.v + tv.nv * far + tv.nu * side, nu: -tv.nu, nv: -tv.nv }; if (g.fits(i, Storey.block(s, wide.w, wide.d))) { set(wide, s, c); done = true; const m: Spot = { u: s.u + s.nu * 1.35, v: s.v + s.nv * 1.35, nu: s.nu, nv: s.nv }; flat({ ...m, u: m.u + m.nu * 0.2, v: m.v + m.nv * 0.2 }, 2.5, 1.7, c); if (g.fits(i, Storey.block(m, 1.15, 0.62))) set(PIECES.coffee, m, c); } }
          if (!done) wall(wide, c, near(tv)); wall(PIECES.armchair, c, near(tv));
        } else { const s = wall(wide, c, long); if (s) { const m = { ...s, u: s.u + s.nu * 1.35, v: s.v + s.nv * 1.35 }; if (g.fits(i, Storey.block(m, 1.15, 0.62))) set(PIECES.coffee, m, c); } }
        if (r.area > 14) wall(PIECES.shelf, c); wall(PIECES.plant, c); if (r.area > 11) wall(PIECES.lamp, c); if (r.area > 26) { wall(PIECES.shelf, c); wall(PIECES.dresser, c, long); wall(PIECES.plant, c); }
        art(c, r.area > 18 ? 4 : 2); cloths(c); cool();
      };
      const cook = (most: number) => {
        for (let w = Math.min(most, 4.2); w >= 1.5; w -= 0.3) {
          const s = g.against(i, { w, d: 0.64, h: 0.93, front: 1.1 }, (_, corner, f) => corner - (f.outer ? 0.5 : 0) + f.holes.length * 0.1); if (!s) continue;
          const wins = s.face.holes.filter((h) => h.kind === 'window').map((h): [number, number] => { const a = -(h.t - s.t); return [a - h.w / 2, a + h.w / 2]; });
          set(kitchen(w, wins, kitchens), s, kit()); g.hang(s, w, 0.9, 2.4); break;
        }
      };
      const dine = (c: Kit) => { for (const t of [PIECES.dining, PIECES.table2]) { const s = g.free(i, t); if (s) { flat({ u: s.u + (s.nu * t.d) / 2, v: s.v + (s.nv * t.d) / 2, nu: s.nu, nv: s.nv }, t.w + 0.8, t.d + 0.6, c); set(t, s, c); return true; } } return false; };
      const sleep = (c: Kit, piece: Piece, like = long) => { const s = wall(piece, c, like); if (s) flat({ u: s.u + s.nu * 1.75, v: s.v + s.nv * 1.75, nu: s.nu, nv: s.nv }, piece.w * 0.9, 1.5, c); return s; };

      if (r.use === 'living') { lounge(); if (r.open && r.area > 22 && !p.rooms.some((o) => o.k === k && o.use === 'kitchen' && o.zone === r.zone && o.area > 16)) dine(kit()); }
      else if (r.use === 'kitchen') { cook(r.area > 12 ? 4.2 : 3); if (r.area > 24 && rnd() > 0.35) { const s = g.free(i, FITTINGS.island, 0.9); if (s) set(FITTINGS.island, s, kit()); } if (r.area > 9) dine(kit()); if (r.area > 14) { wall(PIECES.dresser, kit(), long); wall(PIECES.plant, kit()); } art(kit(), 1); }
      else if (r.use === 'master' || r.use === 'bedroom') { const c = kit(of(BEDS), of(SECONDS)); if (r.area > 11) { const s = sleep(c, PIECES.double); if (s) { q.stand(s, z); picture(q, c, 0, 1.4, 1.1, 0.6); g.hang(s, 1.1, 1.4, 2); } } else sleep(c, PIECES.single, (_, corner) => corner); wall(PIECES.wardrobe, c); if (r.area > 13) wall(PIECES.dresser, c, long); if (r.area > 20) { wall(PIECES.armchair, c); wall(PIECES.lamp, c); } if (r.area > 15) wall(PIECES.plant, c); art(c, 1); cloths(c); cool(); }
      else if (r.use === 'kids') { const c = kit(of(KIDS), of(KIDS)); sleep(c, PIECES.single, (_, corner) => corner); if (r.area > 17) sleep(c, PIECES.single, (_, corner) => corner); wall(PIECES.desk, c, (_, corner, f) => corner + (f.outer ? 0 : 1)); wall(PIECES.wardrobe, c); wall(PIECES.toys, c); if (r.area > 14) wall(PIECES.shelf, c); art(c, 2); cloths(c); cool(); }
      else if (r.use === 'study') { const c = kit(); wall(PIECES.desk, c, (_, corner, f) => corner + (f.outer ? 0 : 1)); wall(PIECES.shelf, c); wall(PIECES.shelf, c); wall(PIECES.armchair, c); if (r.area > 14) { wall(PIECES.sofa2, c, long); wall(PIECES.console, c, long); } wall(PIECES.plant, c); art(c, 2); cloths(c); cool(); }
      else if (r.use === 'bath') { const c = kit(of(BEDS), of(SECONDS)); wall(FITTINGS.shower, c); wall(FITTINGS.vanity, c, long); wall(FITTINGS.toilet, c); if (r.area > 7) wall(FITTINGS.bath, c); if (r.area > 6 && rnd() > 0.5) wall(FITTINGS.washer, c); }
      else if (r.use === 'laundry') { const c = kit(); wall(FITTINGS.washer, c); wall(FITTINGS.washer, c); wall(FITTINGS.store, c); wall(FITTINGS.store, c); if (r.area > 9) wall(PIECES.wardrobe, c); }
      else if (r.use === 'hall') { const c = kit(); if (k === 0) { const a = { u: 0, v: 0.5 }; wall(PIECES.shoes, c, near(a)); wall(PIECES.hooks, c, near(a)); } wall(PIECES.console, c, long); if (r.area > 14) wall(PIECES.plant, c); art(c, Math.min(5, 1 + Math.floor(r.area / 5))); }
      else if (r.use === 'studio') { const c = kit(of(BEDS)); cook(1.8); sleep(c, r.area > 18 ? PIECES.double : PIECES.single, (_, corner) => corner); wall(PIECES.table2, c); wall(PIECES.wardrobe, c); wall(PIECES.sofa2, c); art(c, 2); cloths(c); cool(); }
    });
  }
}
