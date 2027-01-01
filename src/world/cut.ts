// Cuts boxes out of triangles, so that a room can stand where the town has a closed wall.

/** An upright box in a frame of its own: its origin, the directions of u and v on the ground (Three.js frame), and its ranges. */
export interface Box { x: number; z: number; ux: number; uz: number; vx: number; vz: number; u0: number; u1: number; v0: number; v1: number; y0: number; y1: number }
/** A corner of a piece: where it is, and its shares of the three corners of the triangle it came from. */
export type Corner = [x: number, y: number, z: number, a: number, b: number, c: number];

const side = (b: Box, k: number, p: Corner) => {
  const u = (p[0] - b.x) * b.ux + (p[2] - b.z) * b.uz, v = (p[0] - b.x) * b.vx + (p[2] - b.z) * b.vz;
  return k === 0 ? b.u0 - u : k === 1 ? u - b.u1 : k === 2 ? b.v0 - v : k === 3 ? v - b.v1 : k === 4 ? b.y0 - p[1] : p[1] - b.y1;
};

/** Parts a convex piece into what lies outside a box and what lies in it. */
export function split(piece: Corner[], b: Box): { out: Corner[][]; within: Corner[] | null } {
  const out: Corner[][] = []; let left = piece;
  for (let k = 0; k < 6 && left.length > 2; k++) {
    const d = left.map((p) => side(b, k, p)); if (d.every((v) => v <= 1e-5)) continue;
    if (d.every((v) => v >= -1e-5)) return { out: [piece], within: null };
    const away: Corner[] = [], stay: Corner[] = [];
    left.forEach((p, i) => { const j = (i + 1) % left.length, q = left[j]; if (d[i] >= 0) away.push(p); if (d[i] <= 0) stay.push(p); if (d[i] * d[j] < 0) { const t = d[i] / (d[i] - d[j]), m = p.map((v, n) => v + (q[n] - v) * t) as Corner; away.push(m); stay.push(m); } });
    if (away.length > 2) out.push(away); left = stay;
  }
  return left.length > 2 ? { out, within: left } : { out: [piece], within: null };
}

/** What is left of a triangle outside the boxes, as convex pieces; null when none of them touches it. */
export function rest(tri: Corner[], boxes: readonly Box[]): Corner[][] | null {
  let list: Corner[][] = [tri], hit = false;
  for (const b of boxes) list = list.flatMap((p) => { const s = split(p, b); hit ||= s.within !== null; return s.out; });
  return hit ? list : null;
}

/** Quick look: whether a triangle may touch a box at all. */
export function near(b: Box, ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number): boolean {
  if (Math.max(ay, by, cy) < b.y0 || Math.min(ay, by, cy) > b.y1) return false;
  const u = (x: number, z: number) => (x - b.x) * b.ux + (z - b.z) * b.uz, v = (x: number, z: number) => (x - b.x) * b.vx + (z - b.z) * b.vz;
  const p = u(ax, az), q = u(bx, bz), r = u(cx, cz); if (Math.max(p, q, r) < b.u0 || Math.min(p, q, r) > b.u1) return false;
  const s = v(ax, az), t = v(bx, bz), w = v(cx, cz); return Math.max(s, t, w) >= b.v0 && Math.min(s, t, w) <= b.v1;
}

/** Cuts the boxes out of a list of triangles; null when it has nothing in them. */
export function carve(pos: Float32Array, idx: Uint32Array, boxes: readonly Box[]): { pos: Float32Array; idx: Uint32Array } | null {
  const keep: number[] = [], more: number[] = [], n = pos.length / 3; let hit = false;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const left = boxes.some((q) => near(q, pos[a], pos[a + 1], pos[a + 2], pos[b], pos[b + 1], pos[b + 2], pos[c], pos[c + 1], pos[c + 2])) ? rest([[pos[a], pos[a + 1], pos[a + 2], 1, 0, 0], [pos[b], pos[b + 1], pos[b + 2], 0, 1, 0], [pos[c], pos[c + 1], pos[c + 2], 0, 0, 1]], boxes) : null;
    if (!left) { keep.push(idx[t], idx[t + 1], idx[t + 2]); continue; }
    hit = true; for (const p of left) { const first = n + more.length / 3; for (const q of p) more.push(q[0], q[1], q[2]); for (let i = 2; i < p.length; i++) keep.push(first, first + i - 1, first + i); }
  }
  if (!hit) return null;
  const all = new Float32Array(pos.length + more.length); all.set(pos); all.set(more, pos.length); return { pos: all, idx: new Uint32Array(keep) };
}
