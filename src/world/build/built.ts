// Things the map brings piece by piece: boxes and loose shapes (playground edges, sails, seats, walls ...).
import type { Tile } from '../schema.gen.ts';
import { gateParts } from './fence.ts';
import { type Meshes, type RGB, type Solid, type Surface, type V3, bytes, rgb } from './mesh.ts';
import { PAVING_STYLES } from './street.ts';
import { parts } from './things.ts';

/** Only things thinner than this can be seen from below; a patio's slab lies in the ground. */
const THIN = 0.3;

/** Water is walked through, not on. */
const WADE = 0.25;

/** A painted box no side of which is longer, metres, is a small thing: a handle, a slat, a pack. */
const LITTLE = 1;

/** `near` takes the small things that are not drawn from far away. */
export function boxes(t: Tile, m: Meshes, solid: Solid, near: Meshes) {
  for (const [surface, list] of Object.entries(t.boxes)) for (const b of list) {
    const [x, y, z, l, w, h, yaw] = b as number[], ux = Math.cos(yaw), uy = Math.sin(yaw), color = rgb(b[7] as string);
    const to = surface === 'paint' && Math.max(l, w, h) < LITTLE ? near : m;
    to.foot = z;
    to.box(surface as Surface, x, y, z, z + h, l / 2, w / 2, ux, uy, color, h < THIN, b[8] ? rgb(b[8] as string) : color);
    solid.wall(x - (ux * l) / 2, y - (uy * l) / 2, x + (ux * l) / 2, y + (uy * l) / 2, w / 2, z, z + h, z + h);
  }
}

export function shells(t: Tile, m: Meshes, solid: Solid, near: Meshes) {
  for (const [name, s] of Object.entries(t.shells)) {
    const p = new Int16Array(bytes(s.pos).buffer), n = new Int8Array(bytes(s.nrm).buffer), c = bytes(s.col ?? ''), raw = bytes(s.idx).buffer, idx = s.wide ? new Uint32Array(raw) : new Uint16Array(raw);
    const [base, style] = name.split(':'), paved = base === 'paving' ? (PAVING_STYLES.indexOf(style) + 0.5) / PAVING_STYLES.length : -1;
    const goods = name === 'goods', cloth = name === 'cloth' || goods, twice = cloth || name.endsWith('2'), part = (goods ? near : m).part(cloth ? 'paint' : name === 'heap' ? 'mark' : name === 'water' ? 'glass' : (base.replace('2', '') as Surface));
    for (const side of twice ? [1, -1] : [1]) {
      const first = part.pos.length / 3;
      for (let i = 0; i < s.count; i++) {
        const at: V3 = [t.x0 + p[i * 3] / 100, t.y0 + p[i * 3 + 1] / 100, p[i * 3 + 2] / 100], color = paved >= 0 ? [paved, 1, 1] as RGB : [linear(c[i * 3]), linear(c[i * 3 + 1]), linear(c[i * 3 + 2])] as RGB;
        part.vertex(at, [(n[i * 3] / 127) * side, (n[i * 3 + 1] / 127) * side, (n[i * 3 + 2] / 127) * side], color, paved >= 0 ? 0 : 1);
      }
      for (let i = 0; i < idx.length; i += 3) part.idx.push(first + idx[i], first + idx[i + (side > 0 ? 1 : 2)], first + idx[i + (side > 0 ? 2 : 1)]);
    }
    if (!cloth) solid.add(Array.from({ length: s.count * 3 }, (_, i) => { const k = Math.floor(i / 3) * 3, j = i % 3; return j === 0 ? t.x0 + p[k] / 100 : j === 1 ? p[k + 2] / 100 - (name === 'water' ? WADE : 0) : -(t.y0 + p[k + 1] / 100); }), idx);
  }
}

const linear = (v: number) => (v <= 10 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);

/** What stops you at the placed models: the solid parts listed in things.ts; and at gates. */
export function blocks(t: Tile, solid: Solid) {
  for (const { x, y, z, half, wide, h, c, s } of [...parts(t), ...t.gates.flatMap(gateParts)]) solid.wall(x - c * half, y - s * half, x + c * half, y + s * half, wide, z, z + h, z + h);
}
