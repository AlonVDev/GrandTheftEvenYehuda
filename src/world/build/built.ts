// Things the map brings piece by piece: boxes and loose shapes (playground edges, sails, seats, walls ...).
import type { Tile } from '../schema.gen.ts';
import { type Meshes, type RGB, type Solid, type Surface, type V3, bytes, rgb } from './mesh.ts';
import { PAVING_STYLES } from './street.ts';

/** Solid parts of the playground models: middle, half sizes and height, in the model's own frame. */
const BLOCKS: Record<string, [number, number, number, number, number][]> = {
  play_tower: [[0, 0, 0.62, 0.62, 3], [1.95, 0, 1.35, 0.3, 0.6]],
  play_big: [[-1.7, 0, 0.65, 0.65, 3], [1.7, 0, 0.65, 0.65, 3], [3.6, 0, 1.35, 0.55, 0.6], [-3.4, 0.8, 0.7, 1, 1]],
  swing_frame: [[-1.75, 0, 0.08, 1.05, 2.3], [0, 0, 0.08, 1.05, 2.3], [1.75, 0, 0.08, 1.05, 2.3]],
  spring_rider: [[0, 0, 0.35, 0.17, 0.8]], seesaw: [[0, 0, 1.4, 0.16, 0.7]], carousel: [[0, 0, 0.6, 0.6, 0.9]], rope_net: [[0, 0, 0.12, 0.12, 3.1]],
  drink_fountain: [[0, 0, 0.18, 0.17, 1]], bball_hoop: [[0, -1.35, 0.12, 0.12, 3.5]], goal_big: [[0, -1.8, 3.7, 0.15, 2.4]], goal_mini: [[0, -0.9, 1.5, 0.12, 2]],
  tennis_net: [[0, 0, 6.4, 0.06, 1]], volley_net: [[-4.9, 0, 0.07, 0.07, 2.5], [4.9, 0, 0.07, 0.07, 2.5]], dog_agility: [[-3.2, 0, 0.45, 1.5, 0.5], [3.2, 1, 0.36, 1.2, 0.6]],
  water_tower: [[0, 0, 3.9, 1.7, 11.5], [0, 0, 1.7, 3.9, 11.5], [0, 0, 3, 3, 11.5]], sail_mast: [[0, 0, 0.08, 0.08, 3]],
};

/** Only things thinner than this can be seen from below; a patio's slab lies in the ground. */
const THIN = 0.3;

/** Water is walked through, not on. */
const WADE = 0.25;

export function boxes(t: Tile, m: Meshes, solid: Solid) {
  for (const [surface, list] of Object.entries(t.boxes)) for (const b of list) {
    const [x, y, z, l, w, h, yaw] = b as number[], ux = Math.cos(yaw), uy = Math.sin(yaw), color = rgb(b[7] as string);
    m.foot = z;
    m.box(surface as Surface, x, y, z, z + h, l / 2, w / 2, ux, uy, color, h < THIN, b[8] ? rgb(b[8] as string) : color);
    solid.wall(x - (ux * l) / 2, y - (uy * l) / 2, x + (ux * l) / 2, y + (uy * l) / 2, w / 2, z, z + h, z + h);
  }
}

export function shells(t: Tile, m: Meshes, solid: Solid) {
  for (const [name, s] of Object.entries(t.shells)) {
    const p = new Int16Array(bytes(s.pos).buffer), n = new Int8Array(bytes(s.nrm).buffer), c = bytes(s.col ?? ''), raw = bytes(s.idx).buffer, idx = s.wide ? new Uint32Array(raw) : new Uint16Array(raw);
    const [base, style] = name.split(':'), paved = base === 'paving' ? (PAVING_STYLES.indexOf(style) + 0.5) / PAVING_STYLES.length : -1;
    const cloth = name === 'cloth', twice = cloth || name.endsWith('2'), part = m.part(cloth ? 'paint' : name === 'heap' ? 'mark' : name === 'water' ? 'glass' : (base.replace('2', '') as Surface));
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

/** What stops you in the playground: the solid parts of every model listed above. */
export function blocks(t: Tile, solid: Solid) {
  for (const [name, list] of Object.entries(t.props)) {
    const parts = BLOCKS[name.replace(/\d$/, '')];
    if (parts) for (const [x, y, z, yaw] of list) {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      // the model's z axis points to the south when it is not turned
      for (const [u, v, half, wide, h] of parts) solid.wall(x + c * (u - half) + s * v, y + s * (u - half) - c * v, x + c * (u + half) + s * v, y + s * (u + half) - c * v, wide, z, z + h, z + h);
    }
  }
}
