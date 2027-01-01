// The four corners of a car that is made out of another one, seen slantwise: old air slots, lamps and their holes close here in one smooth surface, from the
// wheel arch round to the face. The new faces (face.ts) are then laid over clean bodywork and end nowhere in the middle of a hole.
import * as THREE from 'three';
import { PARTS } from './carparts.ts';
import { Field, type Skin } from './facefield.ts';

const HOOD = PARTS.indexOf('hood') + 1, S = Math.SQRT1_2, KEEP = { /** Share of half the width from which it is a corner. */ from: 0.5, cols: 47, rows: 33, close: 4, /** Above the wheel it reaches this much further back: old lamps run into the wing there. */ wing: 0.22 };

export class Corner {
  private readonly field: Field; private readonly mid: number;
  /** `to`: 1 front, -1 back; `back`: no further back than this, metres from the middle; `end`: how far out the car goes; `half`: half its width; `arch`: the top of the wheel arch; from `y0` up to `y1`. */
  constructor(skins: readonly Skin[], private readonly to: 1 | -1, private readonly half: number, y0: number, y1: number, private readonly end: number, private readonly back: number, arch: number) {
    const inner = half * KEEP.from, a = (inner - end) * S, b = (half - back + KEEP.wing) * S; this.mid = (a + b) / 2;
    const turned = skins.map((s): Skin => {
      const p = s.g.getAttribute('position'), n = s.g.getAttribute('normal'), pos = new Float32Array(p.count * 3), nrm = new Float32Array(p.count * 3), q: number[] = [0, 0];
      for (let i = 0; i < p.count; i++) { this.turn(p.getX(i), p.getZ(i), this.mid, q); pos[i * 3] = q[0]; pos[i * 3 + 1] = p.getY(i); pos[i * 3 + 2] = q[1]; if (n) { this.turn(n.getX(i), n.getZ(i), 0, q); nrm[i * 3] = q[0]; nrm[i * 3 + 1] = n.getY(i); nrm[i * 3 + 2] = q[1]; } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setIndex(s.g.index); return { g, part: s.part, glass: s.glass };
    });
    this.field = new Field(turned, 1, (b - a) / 2, y0, y1, (half + end) * S, 0.9, true, KEEP.cols, KEEP.rows, { close: KEEP.close, within: (x, y, z, part) => { const u = x + this.mid, w = (z + u) * S, d = (z - u) * S; return part !== (to > 0 ? HOOD : -1) && w > inner && w < half + 0.05 && d > back - (y > arch ? KEEP.wing : 0) && d < end + 0.05; } });
  }
  /** From the car, its right side, to the slanting view. */
  private turn(x: number, z: number, mid: number, o: number[]) { const d = z * this.to; o[0] = (x - d) * S - mid; o[1] = (x + d) * S; }

  /** Whether the new surface stands for this place, and if so how far under it the old one goes: [x, z, 2 well inside or 1 at the edge]. */
  under(x: number, y: number, z: number): [number, number, 1 | 2] | null {
    const side = x < 0 ? -1 : 1, q = [0, 0]; if (Math.abs(x) < this.half * KEEP.from || z * this.to < this.back - KEEP.wing - 0.1 || z * this.to > this.end + 0.1) return null;
    this.turn(x * side, z, this.mid, q); const how = this.field.over(q[0], y, q[1]); if (!how) return null;
    const low = Math.min(q[1], this.field.z(q[0], y, -0.014)), u = q[0] + this.mid; return [(low + u) * S * side, (low - u) * S * this.to, how];
  }
  /** The right and the left one, as they lie on the car. */
  skins(): Skin[] {
    const h = this.field.sheet();
    return [1, -1].map((side) => {
      const pos = new Float32Array(h.pos.length), nrm = new Float32Array(h.pos.length), idx = h.idx.slice();
      for (let i = 0; i < pos.length; i += 3) { const u = h.pos[i] + this.mid, w = h.pos[i + 2]; pos[i] = (w + u) * S * side; pos[i + 1] = h.pos[i + 1]; pos[i + 2] = (w - u) * S * this.to; nrm[i] = (h.nrm[i + 2] + h.nrm[i]) * S * side; nrm[i + 1] = h.nrm[i + 1]; nrm[i + 2] = (h.nrm[i + 2] - h.nrm[i]) * S * this.to; }
      if (side * this.to < 0) for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setIndex(idx); return { g, part: Uint8Array.from(h.part, (p) => (this.to > 0 ? 0 : p)), glass: false };
    });
  }
}
