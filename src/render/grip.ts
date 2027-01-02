// Hands that hold something. The people have one bone for a whole hand, so a fist can't be made by turning bones: a second shape of the
// same body is made once, with the fingers bent round a rod, and drawn while the hands are at a wheel. Bones hang straight down when nothing moves them.
import * as THREE from 'three';

/** Of the hand's length: where fingers begin; radians they bend; how far to the side the thumb begins, and where it ends. */
const KNUCKLE = 0.52, BEND = 2.5, FIST = 4.6, THUMB = [0.28, 0.74] as const;
export interface Hold { /** Middle of the rod in the hand's own frame, metres. */ rod: THREE.Vector3; /** Ways in that frame: along the fingers, out of the palm, to the thumb. */ fingers: THREE.Vector3; palm: THREE.Vector3; thumb: THREE.Vector3 }
type Held = { geometry: THREE.BufferGeometry; holds: [Hold, Hold] };
const made = { rod: new WeakMap<THREE.BufferGeometry, Held>(), fist: new WeakMap<THREE.BufferGeometry, Held>() };

/** Ways of the left hand (side 1) or the right one (-1), arms hanging: palms look at the legs and a little back. */
const ways = (side: number) => ({ fingers: new THREE.Vector3(0, -1, 0), palm: new THREE.Vector3(-side * 0.9, 0, -0.436).normalize(), thumb: new THREE.Vector3(-side * 0.436, 0, 0.9).normalize() });

/** `fist`: closed all the way, with the thumb over the fingers, instead of round a rod. */
export function gripping(m: THREE.SkinnedMesh, fist = false) {
  const list = fist ? made.fist : made.rod, known = list.get(m.geometry);
  if (known) return known;
  const from = m.geometry, P = from.getAttribute('position'), N = from.getAttribute('normal'), I = from.getAttribute('skinIndex'), W = from.getAttribute('skinWeight'), n = P.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), p = new THREE.Vector3(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (let i = 0; i < n; i++) { p.fromBufferAttribute(P, i).toArray(pos, i * 3); v.fromBufferAttribute(N, i).toArray(nor, i * 3); }
  const holds = [1, -1].map((side) => {
    const k = m.skeleton.bones.findIndex((b) => b.name === (side > 0 ? 'hL' : 'hR')), to = new THREE.Matrix4().multiplyMatrices(m.skeleton.boneInverses[k], m.bindMatrix), back = to.clone().invert(), { fingers, palm, thumb } = ways(side);
    const mine: { i: number; f: number; p: number; t: number }[] = []; let long = 0.01;
    for (let i = 0; i < n; i++) {
      let w = 0; for (let j = 0; j < 4; j++) if (I.getComponent(i, j) === k) w += W.getComponent(i, j);
      if (w < 0.5) continue;
      p.fromArray(pos, i * 3).applyMatrix4(to); const q = { i, f: p.dot(fingers), p: p.dot(palm), t: p.dot(thumb) }; mine.push(q); long = Math.max(long, q.f);
    }
    const start = KNUCKLE * long, all = long - start, R = all / (fist ? FIST : BEND), finger = mine.filter((q) => q.f > start && (q.t < THUMB[0] * long || q.f > THUMB[1] * long)), mean = (key: 'p' | 't', a: number, b: number) => { const s = finger.filter((q) => q.f >= a && q.f < b); return s.length ? s.reduce((x, q) => x + q[key], 0) / s.length : null; };
    // The middle of the fingers, from knuckle to tip: they are a little bent already.
    const steps = 6, line = Array.from({ length: steps + 1 }, (_, j) => mean('p', start + ((j - 0.5) / steps) * all, start + ((j + 0.5) / steps) * all)); for (let j = 1; j <= steps; j++) line[j] ??= line[j - 1]; const p0 = line[0] ?? line[1] ?? 0;
    nm.getNormalMatrix(back);
    if (fist) for (const q of mine) {
      const out = q.t - THUMB[0] * long; if (out <= 0 || q.f < 0.22 * long || q.f > THUMB[1] * long) continue;
      p.set(0, 0, 0).addScaledVector(fingers, q.f).addScaledVector(palm, q.p + Math.min(out, 0.035) * 0.9).addScaledVector(thumb, THUMB[0] * long + out * 0.15).applyMatrix4(back).toArray(pos, q.i * 3);
    }
    const turnN = new THREE.Matrix3().getNormalMatrix(to);
    for (const q of finger) {
      const s = q.f - start, a = s / R, j = Math.min(steps - 1, Math.floor((s / all) * steps)), r = (s / all) * steps - j, c = (line[j] ?? p0) * (1 - r) + (line[j + 1] ?? p0) * r, d = Math.min(R * 0.9, fist ? Math.max(-0.01, q.p - c) : q.p - c), sin = Math.sin(a), cos = Math.cos(a);
      p.set(0, 0, 0).addScaledVector(fingers, start + (R - d) * sin).addScaledVector(palm, p0 + R - (R - d) * cos).addScaledVector(thumb, fist ? q.t * (1 - (0.24 * s) / all) : q.t).applyMatrix4(back).toArray(pos, q.i * 3);
      v.fromArray(nor, q.i * 3).applyMatrix3(turnN).normalize(); const x = v.dot(fingers), y = v.dot(palm), z = v.dot(thumb);
      v.set(0, 0, 0).addScaledVector(fingers, x * cos - y * sin).addScaledVector(palm, x * sin + y * cos).addScaledVector(thumb, z).applyMatrix3(nm).normalize().toArray(nor, q.i * 3);
    }
    const t0 = mean('t', start, long) ?? 0;
    return { rod: new THREE.Vector3().addScaledVector(fingers, start).addScaledVector(palm, p0 + R).addScaledVector(thumb, t0), fingers, palm, thumb };
  }) as [Hold, Hold];
  const geometry = new THREE.BufferGeometry(); geometry.index = from.index; geometry.groups = from.groups; geometry.drawRange = from.drawRange;
  for (const name of Object.keys(from.attributes)) geometry.setAttribute(name, from.getAttribute(name));
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geometry.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geometry.boundingSphere = from.boundingSphere; geometry.boundingBox = from.boundingBox;
  const out = { geometry, holds }; list.set(from, out); return out;
}
