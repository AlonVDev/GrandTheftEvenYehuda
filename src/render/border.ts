// The border of the town for the 3D maps: how far a place lies outside it, as numbers for the code and as a picture for
// shaders. Only the maps end here; while playing, the land goes on.
import * as THREE from 'three';

/** Metres between two measured places, and the greatest distance that is kept. */
const STEP = 8, MOST = 64;
/** The maps fade into mist from here to there: metres outside the border, negative inside it. */
const FADE = [-8, 34];
/** What lies outside, in screen colours: the land's cream with a breath of grey. */
export const MIST = '#ecedeb';

/** Shader part: 0 inside, 1 in the full mist, by place (Three.js x and z). */
export const MISTY = /* glsl */ `uniform sampler2D tBorder; uniform vec4 borderAt;
float outside(vec2 at){ return (texture2D(tBorder,(at-borderAt.xy)*borderAt.zw).r-.5)*${(2 * MOST).toFixed(1)}; }
float misty(vec2 at){ return smoothstep(${FADE[0].toFixed(1)},${FADE[1].toFixed(1)},outside(at)); }`;

export class Border {
  readonly uniforms: { tBorder: { value: THREE.DataTexture }; borderAt: { value: THREE.Vector4 } };
  private readonly wide: number;
  private readonly high: number;
  private readonly cells: Uint8Array;
  private readonly x0: number;
  private readonly z0: number;

  /** `ring`: the border, x east and y north; `signed`: metres to it, negative inside. */
  constructor(ring: readonly (readonly number[])[], signed: (x: number, y: number) => number) {
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]), m = MOST + STEP;
    this.x0 = Math.min(...xs) - m; this.z0 = -Math.max(...ys) - m;
    const w = (this.wide = Math.ceil((Math.max(...xs) + m - this.x0) / STEP) + 1), h = (this.high = Math.ceil((-Math.min(...ys) + m - this.z0) / STEP) + 1), c = (this.cells = new Uint8Array(w * h));
    // Measured in squares: far from the border one measurement stands for the whole square.
    for (let j0 = 0; j0 < h; j0 += 8) for (let i0 = 0; i0 < w; i0 += 8) {
      const mid = signed(this.x0 + (i0 + 4) * STEP, -this.z0 - (j0 + 4) * STEP), far = Math.abs(mid) > MOST + 6 * STEP;
      for (let j = j0; j < Math.min(h, j0 + 8); j++) for (let i = i0; i < Math.min(w, i0 + 8); i++) {
        const d = far ? mid : signed(this.x0 + i * STEP, -this.z0 - j * STEP);
        c[j * w + i] = Math.round((Math.max(-1, Math.min(1, d / MOST)) * 0.5 + 0.5) * 255);
      }
    }
    const t = new THREE.DataTexture(c, w, h, THREE.RedFormat);
    t.unpackAlignment = 1; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    this.uniforms = { tBorder: { value: t }, borderAt: { value: new THREE.Vector4(this.x0 - STEP / 2, this.z0 - STEP / 2, 1 / (w * STEP), 1 / (h * STEP)) } };
  }

  /** Metres outside the border, negative inside, at most 64 either way. Three.js x and z. */
  outside(x: number, z: number): number {
    const u = Math.max(0, Math.min(this.wide - 1.001, (x - this.x0) / STEP)), v = Math.max(0, Math.min(this.high - 1.001, (z - this.z0) / STEP)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * this.wide + i, c = this.cells;
    return (((c[k] * (1 - a) + c[k + 1] * a) * (1 - b) + (c[k + this.wide] * (1 - a) + c[k + this.wide + 1] * a) * b) / 255 - 0.5) * 2 * MOST;
  }
}
