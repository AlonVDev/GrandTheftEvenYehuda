// White City's moves for getting in and out of cars, as tables of keys, and the way they become the pose of a skeleton (its src/getin.js).
// The tables are written for the left side of a car and mirrored for the right.
import * as THREE from 'three';

/** t: seconds. x: 0 the seat, 1 the side of the body, more = metres beside it; z forward; e: 1 standing, 0 seated; a: turned out of the car.
 *  S spine, C chest, N head; T and K thigh and knee, left and right; A arms; o and i outer and inner foot: place, on the car's floor, lift, forward, free. */
export type Move = { t: number[] } & Record<string, number[]>;

const back = (S: Move, all: number): Move => { const end = S.t[S.t.length - 1], o = {} as Move; for (const k in S) o[k] = [...S[k]].reverse(); o.t = S.t.map((v) => ((end - v) / end) * all).reverse(); return o; };
export const IN: Move = {
  t: [0, .26, .50, .76, 1.0, 1.26], x: [1.36, 1.24, 1.02, .50, .10, 0], z: [.24, .22, .13, .04, 0, 0], e: [1, .98, .88, .36, .03, 0], a: [-.62, -.42, -.24, -.04, .12, 0],
  SX: [.10, .36, .54, .52, .10, -.12], SZ: [.04, .20, .40, .36, .10, 0], CX: [.02, .08, .12, .10, .02, 0], NX: [.12, .02, -.12, -.05, .04, .06], NY: [-.2, -.25, -.2, -.1, -.15, 0],
  ox: [1.44, 1.44, 1.44, 1.42, .98, .4], of: [0, 0, 0, 0, 1, 1], ol: [0, 0, 0, .02, .20, .02], oz: [.30, .30, .30, .32, .52, .55], wo: [0, 0, 0, 0, .15, 1],
  ix: [1.26, 1.04, .45, .2, .1, 0], if: [0, .9, 1, 1, 1, 1], il: [0, .24, .05, 0, 0, 0], iz: [.14, .40, .60, .62, .6, .55], wi: [0, 0, .1, .7, 1, 1],
  ho: [.2, 1, 1, .75, .1, 0], IX: [-.25, -.85, -1.15, -1.05, -.95, -.95], IE: [-.4, -.7, -.45, -.55, -.62, -.62],
};
export const OUT: Move = { ...back(IN, 1.12), ho: [0, .3, .9, 1, .8, .2] };
/** Dragged out by somebody: sideways, bent over, stumbling onto the road. */
export const DRAGGED: Move = {
  t: [0, .22, .48, .72, .95], x: [0, .22, .95, 1.75, 2.35], z: [0, .02, .06, .02, -.02], e: [0, .05, .42, .86, .92], a: [0, .45, 1.05, 1.35, 1.45], SX: [-.05, .25, .62, .85, 1.0], SZ: [-.05, -.45, -.40, -.1, 0], CX: [0, .1, .2, .25, .3],
  NX: [0, -.2, -.35, -.3, -.35], NY: [.35, .4, .1, 0, 0], TL: [-1.5, -1.45, -1.0, -.75, -.35], KL: [1.45, 1.4, 1.3, 1.2, .9], TR: [-1.5, -1.5, -1.35, -.2, -.9], KR: [1.45, 1.5, 1.5, .9, 1.2], AX: [-1, -1.5, -1.7, -1.9, -2.2], AE: [-.6, -.9, -.7, -.5, -.3],
};
/** Kicked out from the seat beside. */
export const KICKED: Move = {
  t: [0, .10, .30, .52, .72], x: [0, .10, .95, 1.85, 2.45], z: [0, 0, .02, 0, -.05], e: [0, .05, .45, .72, .95], a: [-.35, -.1, .55, 1.2, 1.45], SX: [.05, -.15, .2, .7, 1.0], SZ: [.1, -.55, -.75, -.3, 0], CX: [0, 0, .1, .25, .3],
  NX: [0, .2, -.2, -.35, -.35], NY: [-.6, -.3, 0, 0, 0], TL: [-1.5, -1.35, -1.1, -.9, -.4], KL: [1.45, 1.2, 1.1, 1.2, .9], TR: [-1.5, -1.6, -1.4, -.5, -.9], KR: [1.45, 1.2, 1.1, .9, 1.2], AX: [-1, -1.4, -2.0, -2.1, -2.3], AE: [-.6, -.5, -.4, -.5, -.3],
};
/** The kick itself, on the passenger's seat: turn to the driver, knees up, both feet out. */
export const KICK: Move = {
  t: [0, .26, .40, .50, .66, .9], x: [0, .16, .20, .12, .10, 0], e: [0, 0, 0, 0, 0, 0], u: [0, .10, .13, .14, .10, .02], a: [0, 1.15, 1.45, 1.5, 1.4, .55], SX: [-.12, -.34, -.42, -.55, -.40, -.1], CX: [0, .12, .2, .1, .1, 0], NX: [.06, .3, .42, .38, .3, .05],
  TL: [-1.5, -2.0, -2.35, -1.62, -1.75, -1.5], KL: [1.45, 2.05, 2.3, .10, 1.0, 1.45], TR: [-1.5, -1.95, -2.3, -1.55, -1.7, -1.5], KR: [1.45, 2.0, 2.25, .16, 1.1, 1.45], AX: [-.95, -.2, .35, .45, .2, -.6], AE: [-.62, -.9, -.9, -.7, -.8, -.7],
};

/** Smooth curve through the keys without overshoot. */
export function at(S: Move, key: string, t: number): number {
  const K = S[key], T = S.t, n = T.length;
  if (!K) return 0;
  if (t <= T[0]) return K[0];
  if (t >= T[n - 1]) return K[n - 1];
  let i = 0; while (t > T[i + 1]) i++;
  const h = T[i + 1] - T[i], s = (t - T[i]) / h, s2 = s * s, s3 = s2 * s;
  return K[i] * (2 * s3 - 3 * s2 + 1) + h * slope(T, K, i) * (s3 - 2 * s2 + s) + K[i + 1] * (3 * s2 - 2 * s3) + h * slope(T, K, i + 1) * (s3 - s2);
}
function slope(T: number[], K: number[], j: number): number {
  if (j <= 0 || j >= T.length - 1) return 0;
  const a = (K[j] - K[j - 1]) / (T[j] - T[j - 1]), b = (K[j + 1] - K[j]) / (T[j + 1] - T[j]);
  return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
}

export const BONES = ['hips', 'spine', 'chest', 'head', 'uL', 'fL', 'hL', 'uR', 'fR', 'hR', 'tL', 'sL', 'oL', 'tR', 'sR', 'oR'] as const;
type B = THREE.Object3D[];
const smooth = THREE.MathUtils.smoothstep;

/** The pose of a move at a time; side 1 = left, -1 = right. */
export function pose(b: B, S: Move, t: number, side: number) {
  const v = (k: string) => at(S, k, t);
  b[0].rotation.set(0, 0, 0); b[1].rotation.set(v('SX'), 0, v('SZ') * side); b[2].rotation.set(v('CX'), 0, 0); b[3].rotation.set(v('NX'), v('NY') * side, 0);
  for (const i of [6, 9, 12, 15]) b[i].rotation.set(0, 0, 0);
  if (S.TL) {
    const l = side > 0, x = v('AX'), e = v('AE');
    legs(b, v(l ? 'TL' : 'TR'), v(l ? 'KL' : 'KR'), v(l ? 'TR' : 'TL'), v(l ? 'KR' : 'KL'));
    b[4].rotation.set(x, 0, 0.3); b[7].rotation.set(x, 0, -0.3); b[5].rotation.set(e, 0, 0); b[8].rotation.set(e, 0, 0);
    return;
  }
  const k = 1 - smooth(v('e'), 0.35, 1), i = side > 0 ? 7 : 4, o = side > 0 ? 4 : 7;
  legs(b, -1.5 * k, 1.45 * k, -1.5 * k, 1.45 * k);
  b[i].rotation.set(v('IX'), i === 7 ? 0.16 : -0.16, 0); b[i + 1].rotation.set(v('IE'), 0, 0);
  b[o].rotation.set(THREE.MathUtils.lerp(-0.5, -0.95, v('wo')), o === 7 ? 0.16 : -0.16, 0); b[o + 1].rotation.set(-0.62, 0, 0);
}
function legs(b: B, tl: number, kl: number, tr: number, kr: number) { b[10].rotation.set(tl, 0, 0.12); b[11].rotation.set(kl, 0, 0); b[13].rotation.set(tr, 0, -0.12); b[14].rotation.set(kr, 0, 0); }

/** What a body at the wheel does besides its hands: radians; `look` and `behind` to the left and backwards, `lean` forward to the wheel. */
export interface Seat { look: number; behind: number; lean: number; sway: number }
/** At the wheel, before hands and feet reach out. */
export function sit(b: B, s: Seat) {
  for (const i of [0, 2, 6, 9, 12, 15]) b[i].rotation.set(0, 0, 0);
  // Looking back one turns the shoulders and then the head, to the right.
  b[1].rotation.set(-0.12 + s.lean, -0.22 * s.behind, s.sway); b[2].rotation.set(0, -0.2 * s.behind, 0); b[3].rotation.set(0.06 - s.lean * 0.8, s.look * (1 - s.behind) - 0.95 * s.behind, -s.sway * 0.7); legs(b, -1.5, 1.45, -1.5, 1.45);
  b[4].rotation.set(-0.95, -0.16, 0); b[7].rotation.set(-0.95, 0.16, 0); b[5].rotation.set(-0.62, 0, 0); b[8].rotation.set(-0.62, 0, 0);
}

/** Lying on the road after being thrown out; up 1 = on the way back to the feet. */
export function lie(b: B, up: number) {
  const m = (a: number, c: number) => a + (c - a) * up;
  b[0].rotation.set(0, 0, 0); b[1].rotation.set(0.7 * up, 0, 0); b[2].rotation.set(0, 0, 0); b[3].rotation.set(0.05, 0.4 * (1 - up), 0); legs(b, m(-0.15, -1.5), m(0.3, 1.9), m(0.1, -0.6), m(0.2, 1.6));
  b[4].rotation.set(m(0.2, -1.1), 0, m(1.15, 0.2)); b[7].rotation.set(m(0.1, -0.9), 0, -m(0.6, 0.2)); b[5].rotation.set(-0.5, 0, 0); b[8].rotation.set(-0.4, 0, 0);
}

const A = new THREE.Vector3(), M = new THREE.Vector3(), E = new THREE.Vector3(), G = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), a1 = new THREE.Vector3(), a2 = new THREE.Vector3(), q = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
function turn(b: THREE.Object3D, r: THREE.Quaternion) { b.parent!.getWorldQuaternion(qa); qb.copy(qa).invert().multiply(r).multiply(qa); b.quaternion.premultiply(qb); b.updateMatrixWorld(true); }

/** An arm or a leg, from bone i on, reaches for a point of the world; `pole` is the side its joint bends to, `much` 0..1. */
export function reach(b: B, i: number, goal: THREE.Vector3, pole: THREE.Vector3, much: number) {
  if (much < 0.01) return;
  const U = b[i], L = b[i + 1];
  A.setFromMatrixPosition(U.matrixWorld); M.setFromMatrixPosition(L.matrixWorld); E.setFromMatrixPosition(b[i + 2].matrixWorld); G.copy(E).lerp(goal, much);
  const l1 = A.distanceTo(M), l2 = M.distanceTo(E);
  u.subVectors(G, A);
  if (l1 < 0.03 || l2 < 0.03 || u.lengthSq() < 1e-8) return;
  const d = THREE.MathUtils.clamp(u.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.995);
  u.normalize(); w.copy(pole).addScaledVector(u, -pole.dot(u));
  if (w.lengthSq() < 1e-5) w.subVectors(M, A).addScaledVector(u, -w.dot(u));
  w.normalize();
  // The joint keeps some of its own bend, so nothing flips when the reach begins.
  a1.subVectors(M, A); a1.addScaledVector(u, -a1.dot(u)); if (a1.lengthSq() > 1e-5) w.lerp(a1.normalize(), (1 - much) * 0.8).normalize();
  const c = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  a2.copy(u).multiplyScalar(c).addScaledVector(w, Math.sqrt(1 - c * c)); G.copy(A).addScaledVector(u, d);
  turn(U, q.setFromUnitVectors(a1.subVectors(M, A).normalize(), a2));
  M.setFromMatrixPosition(L.matrixWorld); E.setFromMatrixPosition(b[i + 2].matrixWorld);
  turn(L, q.setFromUnitVectors(a1.subVectors(E, M).normalize(), a2.subVectors(G, M).normalize()));
}

const local = new THREE.Quaternion(), twist = new THREE.Quaternion();
/** Turn the hand at the end of an arm to `to`, in the world. The forearm takes part of the twist, as its two bones do. */
export function wrist(b: B, i: number, to: THREE.Quaternion) {
  const F = b[i + 1], H = b[i + 2];
  F.getWorldQuaternion(qa); local.copy(qa).invert().multiply(to);
  u.copy(H.position).normalize(); const d = u.x * local.x + u.y * local.y + u.z * local.z;
  let a = 2 * Math.atan2(d, local.w); a = Math.atan2(Math.sin(a), Math.cos(a));
  F.quaternion.multiply(twist.setFromAxisAngle(u, a * 0.6)); F.updateMatrixWorld(true);
  F.getWorldQuaternion(qa); H.quaternion.copy(qa.invert().multiply(to)); H.updateMatrixWorld(true);
}
