// Real depth on every car, whatever file it comes from: pressed number plates in a holder, mirrors sunk in their frame, rubber round the panes.
// Everything is worked out from the shape of the car when it is loaded, so nothing is downloaded for it.
import * as THREE from 'three';
import { BITS } from './carbits.ts';
import { packed } from './carshapes.ts';

type P = [number, number];
type Rgb = readonly [number, number, number];
/** One step of a relief, from the outside in: an outline, how high it lies, and what the slope up to it is made of. */
interface Step { at: P[]; z: number; c: Rgb; rough: number; metal: number }
export interface Soup { pos: number[]; nrm: number[]; col: number[]; srf: number[] }
interface Piece { g: THREE.BufferGeometry; part: Uint8Array; bit: Uint8Array }

const BLACK: Rgb = [0.014, 0.014, 0.015], YELLOW: Rgb = [0.81, 0.54, 0.012], BLUE: Rgb = [0.008, 0.045, 0.3], WHITE: Rgb = [0.8, 0.8, 0.8], STEEL: Rgb = [0.5, 0.51, 0.53];

/** Steps that lie in one another, and the last one closed. Every outline has as many points as the first, anticlockwise. */
function relief(out: Soup, steps: readonly Step[], closed = true) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const face = (q: [P, number][], s: Step) => {
    a.set(...q[0][0], q[0][1]); b.set(...q[1][0], q[1][1]).sub(a); c.set(...q[2][0], q[2][1]).sub(a); b.cross(c); if (b.lengthSq() < 1e-16) return; b.normalize();
    for (const [[x, y], z] of q) { out.pos.push(x, y, z); out.nrm.push(b.x, b.y, b.z); out.col.push(...s.c); out.srf.push(s.rough, s.metal); }
  };
  for (let k = 1; k < steps.length; k++) { const s = steps[k - 1], t = steps[k], n = s.at.length; for (let i = 0; i < n; i++) { const j = (i + 1) % n; face([[s.at[i], s.z], [s.at[j], s.z], [t.at[j], t.z]], t); face([[s.at[i], s.z], [t.at[j], t.z], [t.at[i], t.z]], t); } }
  if (!closed) return; const end = steps[steps.length - 1], n = end.at.length; for (let i = 1; i < n - 1; i++) face([[end.at[0], end.z], [end.at[i], end.z], [end.at[i + 1], end.z]], end);
}
/** A board with round corners. */
function board(x: number, y: number, w: number, h: number, r: number): P[] {
  const out: P[] = [], q = Math.min(r, w, h); for (let k = 0; k < 4; k++) for (let i = 0; i <= 3; i++) { const a = (k + i / 3) * Math.PI / 2, cx = k === 0 || k === 3 ? w - q : q - w, cy = k < 2 ? h - q : q - h; out.push([x + cx + Math.cos(a) * q, y + cy + Math.sin(a) * q]); } return out;
}

/** A plate without a number, half as wide and half as high as given, metres: a holder, pressed sheet with a bead round its edge, the blue field, two screws. */
export function plate(w: number, h: number): Soup {
  const out: Soup = { pos: [], nrm: [], col: [], srf: [] }, mm = 0.001, yes = (i: number, z: number, c = YELLOW): Step => ({ at: board(0, 0, w - i * mm, h - i * mm, 0.009), z: z * mm, c, rough: 0.34, metal: 0 }), hold = (i: number, z: number): Step => ({ at: board(0, 0, w + i * mm, h + i * mm, 0.011), z: z * mm, c: BLACK, rough: 0.6, metal: 0 });
  relief(out, [hold(8, -14), hold(8, 2), hold(6.5, 4), hold(1.5, 4), hold(0.5, 1.5), yes(0.8, 1.5), yes(0.8, 2.6), yes(3, 3), yes(4, 4.6), yes(6.5, 4.6), yes(7.5, 3)]);
  const wide = Math.min(0.021, w * 0.09), left = -w + 0.0095 + wide, flat = (x: number, y: number, a: number, b: number, z0: number, z1: number, c: Rgb, r = 0.001) => relief(out, [{ at: board(x, y, a, b, r), z: z0 * mm, c, rough: 0.34, metal: 0 }, { at: board(x, y, a - 0.0006, b - 0.0006, r), z: z1 * mm, c, rough: 0.34, metal: 0 }]);
  flat(left, 0, wide, h - 0.0095, 3, 3.5, BLUE, 0.003);
  // The country's letters, I and L.
  const low = -h + 0.019; for (const [x, y, a, b] of [[-0.006, 0, 0.0016, 0.0062], [0.0012, 0, 0.0016, 0.0062], [0.0045, -0.0046, 0.0032, 0.0016]]) flat(left + x, low + y, a, b, 3.5, 4.3, WHITE, 0.0004);
  for (const x of [-0.45, 0.45]) { const ring = (r: number): P[] => Array.from({ length: 12 }, (_, i) => [x * w + Math.cos(i * Math.PI / 6) * r, h * 0.55 + Math.sin(i * Math.PI / 6) * r]), s = (r: number, z: number, c = STEEL): Step => ({ at: ring(r), z: z * mm, c, rough: 0.28, metal: 0.9 }); relief(out, [s(0.0062, 3), s(0.0062, 3.8), s(0.0042, 5.6), s(0.0019, 6), s(0.0019, 4.4, BLACK)]); }
  return out;
}

const shape = (s: Soup) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(s.nrm, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(s.col, 3)); g.setAttribute('surf', packed(s.srf)); g.setIndex(Array.from({ length: s.pos.length / 3 }, (_, i) => i)); return g; };
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), M = new THREE.Matrix4();
/** The corners of a triangle into A, B and C, its area times its direction into `n`. */
function corners(g: THREE.BufferGeometry, t: number, n: THREE.Vector3) { const p = g.getAttribute('position'), i = g.index!; A.fromBufferAttribute(p, i.getX(t * 3)); B.fromBufferAttribute(p, i.getX(t * 3 + 1)); C.fromBufferAttribute(p, i.getX(t * 3 + 2)); return n.copy(B).sub(A).cross(X.copy(C).sub(A)).multiplyScalar(0.5); }
/** Axes of a flat thing that faces `n`: x to the right of who looks at it, y up. */
function axes(n: THREE.Vector3) { Z.copy(n).normalize(); X.set(0, 1, 0).cross(Z).normalize(); Y.copy(Z).cross(X); return M.makeBasis(X, Y, Z); }

/** Israel's long plate, half its width and height, metres. */
const LONG = { w: 0.26, h: 0.055 };
/** How far a long plate has to stand in front of a small one's place so that the body round it does not cut it, or null where it has no room: too much in the way, or hardly anything behind it. Its ends may reach over the opening of a grille. */
function room(body: readonly Piece[], to: number, at: THREE.Vector3): number | null {
  const cell = 0.02, nx = 26, ny = 6, { far } = outline(body, to, at.x - LONG.w, at.y - LONG.h, cell, nx, ny, -Infinity, Infinity), z = at.z * to; let most = -Infinity, held = 0;
  for (const f of far) { if (f > z - 0.09) held++; most = Math.max(most, f - z); }
  return most > 0.022 || held < far.length * 0.5 ? null : Math.max(0, most + 0.004);
}

/** The plates of a file, flat sheets, made into pressed ones in the same place: long ones, as cars have here, where `body` leaves the room, or else of the size in the file. */
export function pressed(q: Piece, body: readonly Piece[]): Piece {
  const g = q.g, part: number[] = [], bit: number[] = [], all: Soup = { pos: [], nrm: [], col: [], srf: [] }, n = new THREE.Vector3(), sum = new THREE.Vector3(), v = new THREE.Vector3();
  for (const to of [1, -1]) {
    const pts: THREE.Vector3[] = []; let one = 0; sum.set(0, 0, 0);
    for (let t = 0; t < g.index!.count / 3; t++) { corners(g, t, n); if (A.z * to <= 0) continue; one = t; if (n.z * to > 0) sum.add(n); pts.push(A.clone(), B.clone(), C.clone()); }
    if (!pts.length || sum.lengthSq() < 1e-10) continue;
    const turn = axes(sum).clone(), back = turn.clone().invert(), box = new THREE.Box3().setFromPoints(pts.map((p) => p.applyMatrix4(back))), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()); if (size.x < 0.1 || size.y < 0.05) continue;
    const free = size.x / size.y > 3.5 ? null : room(body, to, v.copy(mid).setZ(box.max.z).applyMatrix4(turn)), s = free === null ? plate(size.x / 2, size.y / 2) : plate(LONG.w, LONG.h); if (free) box.max.z += free;
    for (let i = 0; i < s.pos.length; i += 3) { v.set(s.pos[i] + mid.x, s.pos[i + 1] + mid.y, s.pos[i + 2] + box.max.z).applyMatrix4(turn).toArray(s.pos, i); v.set(s.nrm[i], s.nrm[i + 1], s.nrm[i + 2]).transformDirection(turn).toArray(s.nrm, i); }
    for (const k of ['pos', 'nrm', 'col', 'srf'] as const) for (const x of s[k]) all[k].push(x);
    for (let i = 0; i < s.pos.length / 9; i++) { part.push(q.part[one]); bit.push(q.bit[one]); }
  }
  return part.length ? { g: shape(all), part: Uint8Array.from(part), bit: Uint8Array.from(bit) } : q;
}

/** The car seen from behind (-1) or from in front (1), on a grid of square cells: how far towards you it reaches, and the piece and triangle there. `from` and `till` along that way bound what counts. */
function outline(pieces: readonly Piece[], to: number, x0: number, y0: number, cell: number, nx: number, ny: number, from: number, till: number, both = false) {
  const far = new Float32Array(nx * ny).fill(-Infinity), who = new Int32Array(nx * ny).fill(-1), tri = new Int32Array(nx * ny), flat = new Float32Array(nx * ny), n = new THREE.Vector3();
  pieces.forEach((q, k) => {
    for (let t = 0; t < q.part.length; t++) {
      corners(q.g, t, n); if (both ? Math.abs(n.z) < 1e-9 : n.z * to <= 0) continue;
      const a0 = Math.max(0, Math.ceil((Math.min(A.x, B.x, C.x) - x0) / cell - 0.5)), a1 = Math.min(nx - 1, Math.floor((Math.max(A.x, B.x, C.x) - x0) / cell - 0.5)), b0 = Math.max(0, Math.ceil((Math.min(A.y, B.y, C.y) - y0) / cell - 0.5)), b1 = Math.min(ny - 1, Math.floor((Math.max(A.y, B.y, C.y) - y0) / cell - 0.5));
      for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) {
        const x = x0 + (i + 0.5) * cell, y = y0 + (j + 0.5) * cell, a = (B.x - A.x) * (y - A.y) - (B.y - A.y) * (x - A.x), b = (C.x - B.x) * (y - B.y) - (C.y - B.y) * (x - B.x), c = (A.x - C.x) * (y - C.y) - (A.y - C.y) * (x - C.x); if (!((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0))) continue;
        const z = (A.z - (n.x * (x - A.x) + n.y * (y - A.y)) / n.z) * to, o = j * nx + i; if (z > far[o] && z >= from && z <= till) { far[o] = z; who[o] = k; tri[o] = t; flat[o] = Math.abs(n.z) / n.length(); }
      }
    }
  });
  return { far, who, tri, flat };
}

/** A grille whose opening has a floor in the colour of the body: that floor is cut out of the body and a black sheet hangs deep behind the bars. Only the upper opening counts, not the intake under it. */
export function backing(bars: Piece, body: readonly Piece[], fine: boolean): Piece {
  const cell = 0.004, nx = 225, ny = 125, x0 = -0.45, y0 = 0.45, step = fine ? 3 : 9, rows = fine ? 4 : 2, deep = 0.045, net = outline([bars], 1, x0, y0, cell, nx, ny, 0, Infinity).far, s: Soup = { pos: [], nrm: [], col: [], srf: [] };
  let ends: ([number, number, number] | null)[] = [];
  // Twice, for a second layer may lie right under the first.
  for (let turn = 0; turn < 2; turn++) {
    const { far, who, tri } = outline(body, 1, x0, y0, cell, nx, ny, 0, Infinity), cells = new Map<number, [number, number]>();
    if (!turn) ends = Array.from({ length: nx }, (_, i) => { let lo = -1, hi = -1, front = -Infinity; for (let j = ny - 1; j >= 0 && (hi < 0 || lo - j < 15); j--) if (net[j * nx + i] > far[j * nx + i] - (fine ? 0 : 0.012)) { if (hi < 0) hi = j; lo = j; front = Math.max(front, net[j * nx + i]); } return hi > lo ? [lo, hi, front] : null; });
    for (let o = 0; o < nx * ny; o++) if (who[o] >= 0) { const e = ends[o % nx], j = Math.floor(o / nx), id = who[o] * 1e7 + tri[o], c = cells.get(id) ?? [0, 0]; c[e && j >= e[0] && j <= e[1] && far[o] < e[2] + (fine ? 0 : 0.006) ? 0 : 1]++; cells.set(id, c); }
    body.forEach((q, k) => { const index = q.g.index!.array; for (const [id, [inside, outside]] of cells) if (Math.floor(id / 1e7) === k && inside > outside) { const t = id % 1e7; index[t * 3 + 1] = index[t * 3 + 2] = index[t * 3]; } });
  }
  const at = (i: number, k: number) => { const [lo, hi, front] = ends[i]!; return [x0 + (i + 0.5) * cell, y0 + (lo - 2 + ((hi - lo + 4) * k) / rows + 0.5) * cell, front - deep]; };
  for (let i = 0; i + step < nx; i += step) if (ends[i] && ends[i + step]) for (let k = 0; k < rows; k++) { const q = [at(i, k), at(i + step, k), at(i + step, k + 1), at(i, k + 1)]; for (const e of [0, 1, 2, 0, 2, 3]) { s.pos.push(...q[e]); s.nrm.push(0, 0, 1); s.col.push(...BLACK); s.srf.push(0.9, 0); } }
  const n = s.pos.length / 9; return { g: shape(s), part: new Uint8Array(n).fill(bars.part[0]), bit: new Uint8Array(n).fill(bars.bit[0]) };
}

/** Plates for a file that has none: where the nose and the tail are flattest, in the middle between the bumper's foot and the lamps. */
export function missing(pieces: readonly Piece[], high: number): Piece[] {
  const out: Piece[] = [], n = new THREE.Vector3(), { w: W, h: H } = LONG, cell = 0.02, nx = 31, ny = 50, low = 0.16;
  for (const to of [1, -1]) {
    const { far } = outline(pieces, to, -0.3 - cell / 2, low - cell / 2, cell, nx, ny, 0, Infinity), s: Soup = { pos: [], nrm: [], col: [], srf: [] };
    let best = 0.16, spot: [number, number, number] | null = null;
    for (let j = 3; j < ny - 3 && j * cell + low < high * 0.62; j++) {
      let most = -Infinity, least = Infinity, up = -Infinity, down = -Infinity; for (let b = -3; b <= 3; b++) for (let i = 2; i < nx - 2; i++) { const z = far[(j + b) * nx + i]; if (z === -Infinity) { least = z; continue; } most = Math.max(most, z); least = Math.min(least, z); if (b > 0) up = Math.max(up, z); if (b < 0) down = Math.max(down, z); }
      const bad = most - least + Math.abs(j * cell + low - high * 0.4) * 0.12; if (bad < best) { best = bad; spot = [j * cell + low, most, Math.max(-0.05, Math.min(0.05, (up - down) / 2))]; }
    }
    if (!spot) continue;
    const [y, z, lean] = spot, p = plate(W, H); for (let i = 0; i < p.pos.length; i += 3) { s.pos.push(p.pos[i] * to, y + p.pos[i + 1], to * (z + 0.006 + p.pos[i + 2] + (p.pos[i + 1] / H) * lean)); n.set(p.nrm[i] * to, p.nrm[i + 1] - (p.nrm[i + 2] * lean) / H, p.nrm[i + 2] * to).normalize(); s.nrm.push(n.x, n.y, n.z); }
    s.col = p.col; s.srf = p.srf; out.push({ g: shape(s), part: new Uint8Array(s.pos.length / 9), bit: new Uint8Array(s.pos.length / 9) });
  }
  return out;
}

/** The outline round points, anticlockwise. */
function hull(pts: P[]): P[] {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (l: P[]) => { const o: P[] = []; for (const p of l) { while (o.length > 1) { const [a, b] = [o[o.length - 2], o[o.length - 1]]; if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 1e-9) break; o.pop(); } o.push(p); } o.pop(); return o; };
  return [...half(s), ...half(s.reverse())];
}
/** An outline in `n` even steps, its corners a little round. */
function even(o: P[], n: number): P[] {
  const d = o.map((p, i) => Math.hypot(o[(i + 1) % o.length][0] - p[0], o[(i + 1) % o.length][1] - p[1])), all = d.reduce((a, b) => a + b, 0), out: P[] = []; let i = 0, gone = 0;
  for (let k = 0; k < n; k++) { const at = (k / n) * all; while (gone + d[i] < at) gone += d[i++]; const t = (at - gone) / (d[i] || 1), a = o[i], b = o[(i + 1) % o.length]; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  return out.map((p, k) => { const a = out[(k + n - 1) % n], b = out[(k + 1) % n]; return [(a[0] + b[0] + 2 * p[0]) / 4, (a[1] + b[1] + 2 * p[1]) / 4]; });
}

export interface Mirrors { frames: Piece[]; glass: Piece[]; /** The middle of the left and the right glass, and how much wider than high it is. */ at: ([THREE.Vector3, number] | null)[] }
/** Mirror glass, sunk in a frame, on the back of each mirror's housing. It goes with its door and breaks off with its mirror. `eye`: the driver's; `half`: half the car's width. */
export function mirrors(pieces: readonly Piece[], eye: readonly number[], half: number): Mirrors {
  const out: Mirrors = { frames: [], glass: [], at: [null, null] }, v = new THREE.Vector3(), cell = 0.006, nx = 84, ny = 110;
  for (const side of ['mirFL', 'mirFR'] as const) {
    const bit = BITS.indexOf(side) + 1, way = side === 'mirFL' ? 1 : -1, x0 = way > 0 ? half - 0.42 : -half - 0.084, y0 = eye[1] - 0.46, look = (both: boolean) => outline(pieces, -1, x0, y0, cell, nx, ny, -eye[2] - 1.6, -eye[2] + 0.3, both);
    // The arm of a mirror and the edge of a door are thinner than its back: what is left without a seam of two cells is the middle of it.
    let mine: number[] = [], best = 0, { far, who, tri, flat } = look(false);
    // A housing that is an empty shell has no back to speak of: it is found at the second, looser look.
    for (const [square, step] of [[0.5, 0.035], [0.12, 0.07]]) {
      if (mine.length) break; if (step > 0.05) ({ far, who, tri, flat } = look(true));
      const done = new Uint8Array(nx * ny), named1 = (c: number) => who[c] >= 0 && pieces[who[c]].bit[tri[c]] === bit, ok = (c: number, d: number) => d >= 0 && d < far.length && who[d] >= 0 && (flat[d] > square || named1(d)) && Math.abs(far[d] - far[c]) < step, next = (c: number) => [c % nx > 0 ? c - 1 : c, c % nx < nx - 1 ? c + 1 : c, c - nx, c + nx];
      let heart = new Uint8Array(nx * ny).map((_, c) => +ok(c, c)); for (let k = 0; k < 2; k++) heart = heart.map((h, c) => +(h && next(c).every((d) => heart[d] && ok(c, d))));
      // What hangs together there and has the size of a mirror; the one that the file calls a mirror, or else the largest that stands free at the height of the eyes.
      for (let o = 0; o < far.length; o++) {
        if (done[o] || !heart[o]) continue;
        const list = [o]; done[o] = 1; for (let k = 0; k < list.length; k++) for (const d of next(list[k])) if (heart[d] && !done[d] && ok(list[k], d)) { done[d] = 1; list.push(d); }
        let edge = list; for (let k = 0; k < 2; k++) { const more: number[] = []; for (const c of edge) for (const d of next(c)) if (!done[d] && ok(c, d)) { done[d] = 1; more.push(d); } list.push(...more); edge = more; }
        const I = list.map((c) => c % nx), J = list.map((c) => Math.floor(c / nx)), wide = (Math.max(...I) - Math.min(...I) + 1) * cell, high = (Math.max(...J) - Math.min(...J) + 1) * cell, names = list.filter(named1).length, score = list.length + names * 50, inner = way > 0 ? Math.min(...I) < 2 : Math.max(...I) > nx - 3, mean = J.reduce((a, b) => a + b, 0) / J.length;
        if (!names && (inner || Math.min(...J) < 2 || mean < 24)) continue;
        if (wide < 0.065 || high < 0.045 || wide > 0.34 || high > 0.5 || list.length * cell * cell < wide * high * 0.45) continue;
        if (score > best) { best = score; mine = list; }
      }
    }
    if (!mine.length) continue;
    // The plane that lies best on it.
    const at3 = (c: number): [number, number, number] => [x0 + ((c % nx) + 0.5) * cell, y0 + (Math.floor(c / nx) + 0.5) * cell, -far[c]], m = [0, 0, 0]; for (const c of mine) at3(c).forEach((x, i) => { m[i] += x / mine.length; });
    let xx = 1e-6, yy = 1e-6, xy = 0, xz = 0, yz = 0; for (const c of mine) { const [x, y, z] = at3(c), a = x - m[0], b = y - m[1], d = z - m[2]; xx += a * a; yy += b * b; xy += a * b; xz += a * d; yz += b * d; }
    const det = xx * yy - xy * xy, hold = (x: number) => Math.max(-0.4, Math.min(0.4, x)), turn = axes(v.set(hold((xz * yy - yz * xy) / det), hold((yz * xx - xz * xy) / det), -1)).clone(), back = turn.clone().invert(), votes = new Map<number, number>(); let top = -Infinity, named = false;
    const pts = mine.map((c): P => { const q = pieces[who[c]], t = tri[c]; votes.set(q.part[t], (votes.get(q.part[t]) ?? 0) + 1); named ||= q.bit[t] === bit; v.set(...at3(c)).applyMatrix4(back); top = Math.max(top, v.z); return [v.x, v.y]; }), part = [...votes].sort((a, b) => b[1] - a[1])[0][0];
    const o = even(hull(pts), 32), mid = [0, 1].map((e) => o.reduce((a, p) => a + p[e], 0) / o.length), w = Math.max(...o.map((p) => p[0])) - Math.min(...o.map((p) => p[0])), h = Math.max(...o.map((p) => p[1])) - Math.min(...o.map((p) => p[1]));
    const glassAt = top + 0.0034, ring = (mm: number): P[] => o.map(([x, y]) => [mid[0] + (x - mid[0]) * (1 - mm / 500 / w), mid[1] + (y - mid[1]) * (1 - mm / 500 / h)]), at = (mm: number, z: number, c = BLACK, rough = 0.5, metal = 0): Step => ({ at: ring(mm), z: top + z / 1000, c, rough, metal }), frame: Soup = { pos: [], nrm: [], col: [], srf: [] };
    // The frame stands out round the glass; the edge of the glass is ground at a slant.
    relief(frame, [at(1, -22), at(1, 9), at(2.5, 11), at(5, 11), at(7, 9), at(7.5, 1.5), at(8, 2.2, [0.42, 0.46, 0.48], 0.1, 1), at(11, 3.4, [0.6, 0.65, 0.68], 0.03, 1), at(11.1, 3.4, [0.6, 0.65, 0.68], 0.03, 1)].slice(0, -1), false);
    const pane: Soup = { pos: [], nrm: [], col: [], srf: [] }; relief(pane, [at(11, 3.4)]);
    // The left half of the picture belongs to the left mirror; it is the wrong way round, as mirrors are.
    const uv: number[] = []; for (let i = 0; i < pane.pos.length; i += 3) uv.push((way > 0 ? 0 : 0.5) + 0.5 * (0.5 - (pane.pos[i] - mid[0]) / w), 0.5 + (pane.pos[i + 1] - mid[1]) / h);
    for (const s of [frame, pane]) for (let i = 0; i < s.pos.length; i += 3) { v.set(s.pos[i], s.pos[i + 1], s.pos[i + 2]).applyMatrix4(turn).toArray(s.pos, i); v.set(s.nrm[i], s.nrm[i + 1], s.nrm[i + 2]).transformDirection(turn).toArray(s.nrm, i); }
    for (const [s, to] of [[frame, out.frames], [pane, out.glass]] as const) { const many = s.pos.length / 9; to.push({ g: shape(s), part: new Uint8Array(many).fill(part), bit: new Uint8Array(many).fill(named ? bit : 0) }); }
    out.glass[out.glass.length - 1].g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); out.at[way > 0 ? 0 : 1] = [v.set(mid[0], mid[1], glassAt).applyMatrix4(turn).clone(), w / h];
  }
  return out;
}

/** The rubber: millimetres from the edge of the glass inwards, and above it. Two lips, and between them the slot (its steps are SLOT) that a window goes down into. */
const SLOT = [3, 4, 5], RUBBER: P[] = [[-6, -1], [-5.5, 6], [-2.5, 9], [1, 8.5], [2, 1], [5, 1], [5.6, 5], [9, 4], [11, 0.3], [10.5, -7], [-3, -8]], THIN: P[] = [[-4, -1], [0, 5], [8, 4], [10, -0.5]];
/** Rubber round every pane. It stays when the glass has gone and moves with its door. `fine`: round, and to be seen from inside as well. */
export function seals(pieces: readonly Piece[], middle: THREE.Vector3, fine: boolean): Piece | null {
  const s: Soup = { pos: [], nrm: [], col: [], srf: [] }, parts: number[] = [], n = new THREE.Vector3(), key = (v: THREE.Vector3) => `${Math.round(v.x * 1500)},${Math.round(v.y * 1500)},${Math.round(v.z * 1500)}`, form = fine ? RUBBER : THIN;
  interface Edge { a: string; b: string; n: THREE.Vector3; into: THREE.Vector3; part: number; many: number }
  const edges = new Map<string, Edge>(), at = new Map<string, THREE.Vector3>();
  for (const q of pieces) for (let t = 0; t < q.part.length; t++) {
    corners(q.g, t, n); const size = n.length(); if (size < 1e-7) continue; n.divideScalar(size);
    // The side of a pane that looks inwards has an edge of its own.
    if (n.dot(X.copy(A).sub(middle)) < 0) continue;
    const c = [A.clone(), B.clone(), C.clone()], k = c.map(key), heart = A.clone().add(B).add(C).divideScalar(3); c.forEach((v, i) => at.set(k[i], v));
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3, id = k[i] < k[j] ? k[i] + '|' + k[j] : k[j] + '|' + k[i], e = edges.get(id); if (e) { e.many++; continue; } const along = c[j].clone().sub(c[i]), into = n.clone().cross(along); if (into.dot(heart.clone().sub(c[i])) < 0) into.negate(); edges.set(id, { a: k[i], b: k[j], n: n.clone(), into: into.normalize(), part: q.part[t], many: 1 }); }
  }
  const rim = [...edges.values()].filter((e) => e.many === 1 && e.a !== e.b), ends = new Map<string, { n: THREE.Vector3; into: THREE.Vector3; many: number }>();
  for (const e of rim) for (const k of [e.a, e.b]) { const d = ends.get(k) ?? { n: new THREE.Vector3(), into: new THREE.Vector3(), many: 0 }; d.n.add(e.n); d.into.add(e.into); d.many++; ends.set(k, d); }
  const point = (k: string, e: Edge, [i, h]: P, to: THREE.Vector3) => { const d = ends.get(k)!, up = X.copy(d.n).normalize(), l = Y.copy(d.into); if (d.many !== 2 || l.length() < 0.5) l.copy(e.into); else l.divideScalar(l.length()).multiplyScalar(Math.min(1.8, 1 / Math.max(0.3, l.dot(e.into)))); return to.copy(at.get(k)!).addScaledVector(l, i / 1000).addScaledVector(up, h / 1000); };
  for (const e of rim) {
    const long = Z.copy(at.get(e.b)!).sub(at.get(e.a)!), right = long.cross(e.n).dot(e.into) < 0;
    for (let i = 0; i < form.length - (fine ? 0 : 1); i++) {
      const p = form[i], q = form[(i + 1) % form.length], [a, b] = right ? [e.a, e.b] : [e.b, e.a], c = [point(a, e, p, new THREE.Vector3()), point(b, e, p, new THREE.Vector3()), point(b, e, q, new THREE.Vector3()), point(a, e, q, new THREE.Vector3())];
      const nn = c[1].clone().sub(c[0]).cross(c[2].clone().sub(c[0])).normalize();
      for (const k of [0, 1, 2, 0, 2, 3]) { s.pos.push(c[k].x, c[k].y, c[k].z); s.nrm.push(nn.x, nn.y, nn.z); const dark = fine && SLOT.includes(i) ? 0.002 : 0.013; s.col.push(dark, dark, dark * 1.05); s.srf.push(fine && i < 3 ? 0.42 : 0.72, 0); } parts.push(e.part, e.part);
    }
  }
  return parts.length ? { g: shape(s), part: Uint8Array.from(parts), bit: new Uint8Array(parts.length) } : null;
}
