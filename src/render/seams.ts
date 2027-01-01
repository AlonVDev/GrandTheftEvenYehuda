// Where one panel of a car ends and the next begins: doors, bonnet, boot, fuel flap. The files disagree about it (panels touch, lie apart or fold in),
// so the car is looked at from five sides and it is noted which part shows where. carlook.ts sinks a gap along the lines between them.
import * as THREE from 'three';
import { PARTS } from './carparts.ts';

/** A shape of the car's outside, and the part that each of its triangles belongs to (carparts.ts). `skip`: triangles that stand out from the body and hide it, such as mirrors. */
export interface Panel { points: ArrayLike<number>; index: ArrayLike<number>; part: Uint8Array; skip?: (triangle: number) => boolean }
/** One look at the car: the axis towards the eye and its sign, the two axes of the picture. */
const LOOKS = [{ to: 0, sign: 1, u: 2, v: 1 }, { to: 0, sign: -1, u: 2, v: 1 }, { to: 1, sign: 1, u: 2, v: 0 }, { to: 2, sign: 1, u: 0, v: 1 }, { to: 2, sign: -1, u: 0, v: 1 }] as const;
/** Which of four masks a part is drawn in: parts that touch each other need two different ones. */
const MASK: Partial<Record<(typeof PARTS)[number], number>> = { FL: 0, FR: 0, boot2: 0, RL: 1, RR: 1, hood: 2, fuel: 2, boot: 3 };
/** Cells of the look for one of the picture, and how far the edge of a mask is blurred, in cells of the picture. */
const FINE = 2, BLUR = 1.25;

export interface Seams {
  /** Four masks, 0 to 255; a line runs where one goes through the middle. */
  data: Uint8Array; width: number; height: number;
  /** For each look: where its corner lies in the picture, and the coordinates of the car there. */
  at: [number, number, number, number][];
  /** Metres to a cell, and from the line for one whole step of a mask away from its middle. */
  cell: number; spread: number;
}

/** Square metres below which a patch is no panel but a strip, a handle or a corner that looks out from under the next one. */
const SCRAP = 0.03, FUEL = PARTS.indexOf('fuel') + 1;
/** Gives every patch of fewer than `least` cells to the one beside it; the fuel flap is small and stays. */
function merge(who: Uint8Array, W: number, H: number, least: number) {
  const seen = new Uint8Array(who.length), todo = new Int32Array(who.length);
  for (let o = 0; o < who.length; o++) {
    if (seen[o]) continue;
    const part = who[o]; let n = 1, next = -1; todo[0] = o; seen[o] = 1;
    for (let q = 0; q < n; q++) { const k = todo[q], x = k % W; for (const j of [x > 0 ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W]) { if (j < 0 || j >= who.length) continue; if (who[j] !== part) { if (next < 0 || who[j] !== FUEL) next = who[j]; } else if (!seen[j]) { seen[j] = 1; todo[n++] = j; } } }
    if (n < least && part !== FUEL && next >= 0 && next !== FUEL) for (let q = 0; q < n; q++) who[todo[q]] = next;
  }
}

/** `bb`: the car's half width, lowest point, half length and height, as in its file; `cell`: metres. It stops after every small piece of work, so that no picture has to wait for it. */
export function* findSeams(panels: readonly Panel[], bb: readonly number[], cell: number): Generator<void, Seams> {
  const pad = 4, lo = [-bb[3], bb[1], bb[2]].map((v) => v - pad * cell), n = [bb[3] * 2, bb[4] - bb[1], bb[5] - bb[2]].map((v) => Math.ceil(v / cell) + pad * 2), width = Math.max(n[2], n[0] * 2), height = n[1] * 3 + n[0], data = new Uint8Array(width * height * 4);
  const corner = [[0, 0], [0, n[1]], [0, n[1] * 2], [0, n[1] * 2 + n[0]], [n[0], n[1] * 2 + n[0]]], at: Seams['at'] = [];
  for (const [k, l] of LOOKS.entries()) {
    const w = n[l.u], h = n[l.v], W = w * FINE, H = h * FINE, step = cell / FINE, far = new Float32Array(W * H).fill(-Infinity), who = new Uint8Array(W * H);
    for (const { points: p, index: idx, part, skip } of panels) {
      for (let t = 0; t < part.length; t++) {
        if (t % 4000 === 3999) yield;
        const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3, ax = (p[a + l.u] - lo[l.u]) / step - 0.5, ay = (p[a + l.v] - lo[l.v]) / step - 0.5, bx = (p[b + l.u] - lo[l.u]) / step - 0.5, by = (p[b + l.v] - lo[l.v]) / step - 0.5, cx = (p[c + l.u] - lo[l.u]) / step - 0.5, cy = (p[c + l.v] - lo[l.v]) / step - 0.5;
        const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(d) < 1e-7 || skip?.(t)) continue;
        const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), x1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx))), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))), y1 = Math.min(H - 1, Math.floor(Math.max(ay, by, cy)));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d; if (u < 0 || v < 0 || u + v > 1) continue;
          const z = (u * p[a + l.to] + v * p[b + l.to] + (1 - u - v) * p[c + l.to]) * l.sign, i = y * W + x; if (z > far[i]) { far[i] = z; who[i] = part[t]; }
        }
      }
    }
    // Where nothing is, the edge of a panel goes on: a line along the outline of the car would be wrong.
    for (let pass = 0; pass < pad * FINE; pass++) { yield; const was = far.slice(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (was[i] !== -Infinity) continue; const j = x > 0 && was[i - 1] !== -Infinity ? i - 1 : x < W - 1 && was[i + 1] !== -Infinity ? i + 1 : y > 0 && was[i - W] !== -Infinity ? i - W : y < H - 1 && was[i + W] !== -Infinity ? i + W : -1; if (j >= 0) { far[i] = was[j]; who[i] = who[j]; } } }
    yield; merge(who, W, H, SCRAP / (step * step)); yield;
    const reach = Math.ceil(BLUR * 2.5), soft = Array.from({ length: reach * 2 + 1 }, (_, i) => Math.exp(-((i - reach) ** 2) / (2 * BLUR ** 2))), sum = soft.reduce((x, y) => x + y, 0), one = new Float32Array(w * h), two = new Float32Array(w * h);
    const [ox, oy] = corner[k]; at.push([ox, oy, lo[l.u], lo[l.v]]);
    for (let m = 0; m < 4; m++) {
      yield; one.fill(0); let any = false;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const q = who[y * W + x]; if (q && MASK[PARTS[q - 1]] === m) { any = true; one[Math.floor(y / FINE) * w + Math.floor(x / FINE)] += 1 / (FINE * FINE); } }
      if (!any) continue;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let i = -reach; i <= reach; i++) v += one[y * w + Math.max(0, Math.min(w - 1, x + i))] * soft[i + reach]; two[y * w + x] = v / sum; }
      yield;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let i = -reach; i <= reach; i++) v += two[Math.max(0, Math.min(h - 1, y + i)) * w + x] * soft[i + reach]; data[((y + oy) * width + x + ox) * 4 + m] = Math.round((v / sum) * 255); }
    }
  }
  // The blurred edge of a straight line rises as the integral of a bell does: this is its slope in the middle, widened by the size of a cell.
  return { data, width, height, at, cell, spread: (Math.hypot(BLUR, 0.29) * Math.sqrt(2 * Math.PI) * cell) / 2 };
}

/** What the shader needs: the picture, where each look lies in it, cells to a metre and metres to a step of a mask. */
export class SeamMap {
  readonly uSeams = { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) as THREE.DataTexture };
  readonly uSeamAt = { value: LOOKS.map(() => new THREE.Vector4()) };
  /** One over the size of the picture, cells to a metre, metres to a step; no seams while the last is 0. */
  readonly uSeamBy = { value: new THREE.Vector4() };
  private stopped = false;
  /** Settled when the lines are there. */
  done: Promise<void> = Promise.resolve();

  /** Works on it between the pictures, a few milliseconds at a time. */
  start(work: Generator<void, Seams>) {
    this.done = (async () => {
      while (!this.stopped) {
        const t = performance.now(); let r = work.next(); while (!r.done && performance.now() - t < 3) r = work.next();
        if (r.done) { this.set(r.value); return; }
        await new Promise<void>((go) => setTimeout(go, 8));
      }
    })();
  }

  private set(s: Seams) {
    this.uSeams.value.dispose(); const t = this.uSeams.value = new THREE.DataTexture(s.data, s.width, s.height); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    s.at.forEach((a, i) => this.uSeamAt.value[i].set(...a)); this.uSeamBy.value.set(1 / s.width, 1 / s.height, 1 / s.cell, s.spread);
  }
  dispose() { this.stopped = true; this.uSeams.value.dispose(); }
}

/** Shader: metres to the nearest line between two panels, for a point of the car and the way its surface looks. */
export const SEAM = `uniform sampler2D uSeams; uniform vec4 uSeamAt[5]; uniform vec4 uSeamBy; varying float vSeam;
float seamAt(vec3 p, vec3 n) { vec3 a = abs(n); vec4 k; vec2 q;
  if (a.x > a.y && a.x > a.z) { k = n.x > 0. ? uSeamAt[0] : uSeamAt[1]; q = p.zy; } else if (a.y > a.z) { k = uSeamAt[2]; q = p.zx; } else { k = n.z > 0. ? uSeamAt[3] : uSeamAt[4]; q = p.xy; }
  vec4 f = abs(texture2D(uSeams, (k.xy + (q - k.zw) * uSeamBy.z) * uSeamBy.xy) * 2. - 1.); return min(min(f.x, f.y), min(f.z, f.w)) * uSeamBy.w; }
`;
