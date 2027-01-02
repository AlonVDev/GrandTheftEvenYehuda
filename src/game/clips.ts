// Recorded movements that everybody shares: blows, what they do to somebody, ducking, falling, getting up, and everybody's own jog.
// Made by tools/export/moves.py; where they come from: docs/people.md.
import { AnimationClip, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';
import { BONES } from './moves.ts';

export interface Clip {
  name: string; /** Pictures, and seconds. */ n: number; T: number; loop?: 1;
  /** A blow: second at which it lands, with what (h hand, o foot, s knee; L or R), and where: left, up, forward from the feet. */ c?: number; limb?: string; at?: [number, number, number];
  /** Metres gone in one round. */ dist?: number;
  /** Radians the body turns before this one begins. */ yaw?: number;
  /** Turns of the 16 bones, picture by picture. */ q: Float32Array;
  /** The hips against their place when standing: left, up for a man, up for a woman, forward. */ p: Float32Array;
}
/** Numbers of one pose: 16 turns, then the hips left, up, forward. */
export const POSE = 67;
const TURNED = BONES.flatMap((b, i) => (b === 'hL' || b === 'hR' ? [] : [i])), ROW = TURNED.length * 3 + 4;
const all = new Map<string, Clip>(), jogs = new Map<string, AnimationClip>();

/** Reads the file; called once, before the first person is made. */
export function openMoves(data: ArrayBuffer) {
  const long = new DataView(data).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, long))) as (Omit<Clip, 'q' | 'p'> & { from: number })[], raw = new Int16Array(data, 4 + long);
  for (const { from, ...h } of head) {
    const q = new Float32Array(h.n * 64), p = new Float32Array(h.n * 4);
    for (let i = 0; i < h.n; i++) {
      for (let j = 0; j < 16; j++) q[(i * 16 + j) * 4 + 3] = 1;
      TURNED.forEach((j, k) => { const a = from + i * ROW + k * 3, o = (i * 16 + j) * 4, x = raw[a] / 32767, y = raw[a + 1] / 32767, z = raw[a + 2] / 32767; q[o] = x; q[o + 1] = y; q[o + 2] = z; q[o + 3] = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z)); });
      for (let k = 0; k < 4; k++) p[i * 4 + k] = raw[from + i * ROW + ROW - 4 + k] / 1e4;
    }
    all.set(h.name, { ...h, q, p });
  }
}
/** Left and right changed over: every movement can be done by the other hand or foot, which is its name with a ~. */
function mirrored(c: Clip): Clip {
  const q = new Float32Array(c.q.length), p = c.p.slice(), swap = (j: number) => { const b = BONES[j], o = b.endsWith('L') ? `${b[0]}R` : b.endsWith('R') ? `${b[0]}L` : b; return BONES.indexOf(o as (typeof BONES)[number]); };
  for (let i = 0; i < c.n; i++) {
    for (let j = 0; j < 16; j++) { const a = (i * 16 + j) * 4, o = (i * 16 + swap(j)) * 4; q[o] = c.q[a]; q[o + 1] = -c.q[a + 1]; q[o + 2] = -c.q[a + 2]; q[o + 3] = c.q[a + 3]; }
    p[i * 4] = -p[i * 4];
  }
  return { ...c, name: `${c.name}~`, q, p, ...(c.limb ? { limb: c.limb[0] + (c.limb[1] === 'L' ? 'R' : 'L') } : {}), ...(c.at ? { at: [-c.at[0], c.at[1], c.at[2]] as [number, number, number] } : {}), ...(c.yaw ? { yaw: -c.yaw } : {}) };
}
export const clip = (name: string): Clip => { let c = all.get(name); if (!c && name.endsWith('~') && all.has(name.slice(0, -1))) all.set(name, (c = mirrored(all.get(name.slice(0, -1))!))); if (!c) throw new Error(`no such move: ${name}`); return c; };

/** The part of the way from one turn to another, the short way round; `to`, `a` and `b` are places in the lists. */
export function mix(out: Float32Array, to: number, A: Float32Array, a: number, B: Float32Array, b: number, k: number) {
  const s = A[a] * B[b] + A[a + 1] * B[b + 1] + A[a + 2] * B[b + 2] + A[a + 3] * B[b + 3] < 0 ? -k : k, l = 1 - k;
  const x = A[a] * l + B[b] * s, y = A[a + 1] * l + B[b + 1] * s, z = A[a + 2] * l + B[b + 2] * s, w = A[a + 3] * l + B[b + 3] * s, n = 1 / Math.hypot(x, y, z, w);
  out[to] = x * n; out[to + 1] = y * n; out[to + 2] = z * n; out[to + 3] = w * n;
}

/** The pose at a second of a movement. */
export function sample(c: Clip, t: number, woman: boolean, out: Float32Array) {
  const x = Math.min(1, Math.max(0, c.loop ? (((t % c.T) + c.T) % c.T) / c.T : t / c.T)) * (c.n - 1), i = Math.min(c.n - 2, Math.floor(x)), u = x - i, p = c.p, up = woman ? 2 : 1;
  for (let j = 0; j < 16; j++) mix(out, j * 4, c.q, (i * 16 + j) * 4, c.q, ((i + 1) * 16 + j) * 4, u);
  out[64] = p[i * 4] * (1 - u) + p[i * 4 + 4] * u; out[65] = p[i * 4 + up] * (1 - u) + p[i * 4 + 4 + up] * u; out[66] = p[i * 4 + 3] * (1 - u) + p[i * 4 + 7] * u;
}

/** Somebody's own jog, for the mixer that plays walk and sprint; `rest`: where the hips are when standing. */
export function jogOf(who: string, woman: boolean, rest: { x: number; y: number; z: number }): { clip: AnimationClip; dist: number } {
  const c = all.get(`jog_${who}`) ?? clip(woman ? 'jog_F02' : 'jog_P1');
  const key = `${c.name}${woman}`; let made = jogs.get(key);
  if (!made) {
    const times = Array.from({ length: c.n }, (_, i) => (i / (c.n - 1)) * c.T);
    made = new AnimationClip('jog', c.T, [
      ...TURNED.map((j) => new QuaternionKeyframeTrack(`${BONES[j]}.quaternion`, times, Array.from({ length: c.n }, (_, i) => [...c.q.subarray((i * 16 + j) * 4, (i * 16 + j) * 4 + 4)]).flat())),
      new VectorKeyframeTrack('hips.position', times, times.flatMap((_, i) => [rest.x, rest.y + c.p[i * 4 + (woman ? 2 : 1)], rest.z]))]);
    jogs.set(key, made);
  }
  return { clip: made, dist: c.dist! };
}
