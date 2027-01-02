// Collects the triangles of the inside of a house: place, direction, colour, picture and the light that falls on each corner.
import { type RGB, normalOf } from '../build/mesh.ts';
import type { RoomLight } from './light.ts';
import type { Plan } from './plan.ts';

export type V = readonly [number, number, number];
/** Pictures that repeat over a surface; the order of the layers in render/looks.ts. How often each repeats in a metre, how deep it is in millimetres, and whether it is a cloth. */
export const LOOKS = ['plain', 'plaster', 'tiles', 'planks', 'wood', 'cloth', 'small', 'marble', 'rug', 'print', 'linen', 'knit', 'leather', 'wicker', 'metal', 'bedding', 'cladding', 'slats', 'cement', 'corduroy', 'rugs', 'mosaic', 'art'] as const;
export type Look = (typeof LOOKS)[number];
export const FEEL: Record<Look, { size: number; deep: number; cloth?: true }> = {
  plain: { size: 1, deep: 0 }, plaster: { size: 0.8, deep: 1.1 }, tiles: { size: 0.8333, deep: 1.2 }, planks: { size: 0.8333, deep: 1.6 }, wood: { size: 1.25, deep: 0.9 }, cloth: { size: 4, deep: 1.6, cloth: true }, small: { size: 1.6667, deep: 1.4 }, marble: { size: 0.6667, deep: 0 },
  rug: { size: 0.625, deep: 5, cloth: true }, print: { size: 1, deep: 0 }, linen: { size: 3, deep: 1.1, cloth: true }, knit: { size: 6.75, deep: 4, cloth: true }, leather: { size: 2.2, deep: 1.6 }, wicker: { size: 5, deep: 6 }, metal: { size: 4.0, deep: 0.12 }, bedding: { size: 0.7, deep: 16, cloth: true }, cladding: { size: 0.8333, deep: 22 }, slats: { size: 1.25, deep: 18 },
  cement: { size: 0.5, deep: 0.8 }, corduroy: { size: 3.2, deep: 7, cloth: true }, rugs: { size: 1, deep: 3, cloth: true }, mosaic: { size: 3.2, deep: 2 }, art: { size: 1, deep: 0 },
};
/** What a surface is made of: colour, picture, how much it mirrors, and whether it shines by itself. */
export interface Stuff { c: RGB; look?: Look; gloss?: number; glow?: number }

export interface Soaked { pos: Float32Array; nrm: Int8Array; col: Uint8Array; map: Float32Array; light: Uint8Array; idx: Uint32Array }

export class Paint {
  private readonly pos: number[] = []; private readonly nrm: number[] = []; private readonly col: number[] = []; private readonly map: number[] = []; private readonly glow: number[] = []; private readonly idx: number[][] = [[], []];
  room = 0;
  /** What is drawn now stands in one room and can't be seen from another storey: furniture, but not that of halls, which the stairs look into. */
  loose = false;
  /** What is drawn now stands in the way of the light; its triangles are kept in `casts`. */
  throwing = false;
  readonly casts: number[] = [];
  private readonly l: [number, number] = [0, 0];
  private readonly p: Plan;
  private readonly base: number;
  readonly light: RoomLight;
  constructor(p: Plan, base: number, light: RoomLight) { this.p = p; this.base = base; this.light = light;}

  get triangles() { return this.idx.reduce((a, l) => a + l.length, 0) / 3; }

  /** One corner: plan frame, z above the floor of the house. */
  corner(q: V, n: V, m: Stuff, a: number, b: number, shade = 1): number {
    const { p } = this, i = this.pos.length / 3, look = LOOKS.indexOf(m.look ?? 'plain');
    // Plan frame to the frame of Three.js.
    this.pos.push(p.ox + q[0] * p.c - q[1] * p.s, this.base + q[2], -(p.oy + q[0] * p.s + q[1] * p.c));
    this.nrm.push((n[0] * p.c - n[1] * p.s) * 127, n[2] * 127, -(n[0] * p.s + n[1] * p.c) * 127, 0);
    this.light.at(this.room, q[0], q[1], q[2], n[0], n[1], n[2], this.l);
    const byte = (x: number) => Math.min(255, Math.max(0, Math.round(x * 255)));
    // Colours are kept as roots, so that dark ones don't come in steps.
    this.col.push(byte(Math.sqrt(m.c[0])), byte(Math.sqrt(m.c[1])), byte(Math.sqrt(m.c[2])), byte(m.gloss ?? 0));
    this.map.push(a, b, look);
    this.glow.push(byte((this.l[0] * shade) / 2), byte((this.l[1] * shade) / 2), (p.rooms[this.room]?.zone ?? 0) % 255, byte(m.glow ?? 0));
    return i;
  }
  tri(a: number, b: number, c: number) {
    const r = this.loose ? this.p.rooms[this.room] : undefined, part = !r || r.use === 'hall' || r.use === 'stairs' ? 1 : r.k ? r.k + 1 : 0;
    (this.idx[part] ??= []).push(a, b, c); if (this.throwing) this.casts.push(a, b, c);
  }
  /** Where the furniture of each storey ends in the list of corners: ground floor, then what is always seen, then the storeys above. So what one storey shows is always one stretch. */
  get storeys(): number[] { let n = 0; return Array.from(this.idx, (l) => (n += l?.length ?? 0)); }

  /** A flat convex shape, counter-clockwise from its front; `map` gives the place in the picture, metres. */
  face(pts: readonly V[], m: Stuff, map?: (q: V) => readonly [number, number], n: V = normalOf(pts[0], pts[1], pts[2]), shade = 1) {
    // Seen from the side that n points to, the corners go counter-clockwise.
    const own = normalOf(pts[0], pts[1], pts[2]); if (own[0] * n[0] + own[1] * n[1] + own[2] * n[2] < 0) pts = [...pts].reverse();
    const flat = Math.abs(n[2]) > 0.7, to = map ?? ((q: V) => (flat ? [q[0], q[1]] as const : [q[0] * -n[1] + q[1] * n[0], q[2]] as const));
    const at = pts.map((q) => { const [a, b] = to(q); return this.corner(q, n, m, a, b, shade); });
    for (let i = 1; i < at.length - 1; i++) this.tri(at[0], at[i], at[i + 1]);
  }

  /** The corners so far, frame of Three.js. */
  get corners(): readonly number[] { return this.pos; }
  pack(): Soaked { return { pos: new Float32Array(this.pos), nrm: new Int8Array(this.nrm), col: new Uint8Array(this.col), map: new Float32Array(this.map), light: new Uint8Array(this.glow), idx: new Uint32Array(Array.from(this.idx, (l) => l ?? []).flat()) }; }
}
