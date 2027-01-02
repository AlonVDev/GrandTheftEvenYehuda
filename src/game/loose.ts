// What hangs on a body comes after it: a hand swings on when the arm stops, the head and the shoulders follow the hips a moment later,
// and the knees give under a landing or a blow. Springs on top of the recorded movement, so that nobody looks carved from one piece.
import * as THREE from 'three';

/** Bone, the bone it hangs on, how stiff (1/s²) and how damped (1/s), the share of the lag that shows, and the most of it, radians. */
const JOINTS = [[1, 0, 420, 30, 0.35, 0.16], [2, 1, 360, 27, 0.35, 0.16], [3, 2, 300, 22, 0.4, 0.22], [4, 2, 260, 19, 0.3, 0.24], [7, 2, 260, 19, 0.3, 0.24], [5, 4, 240, 17, 0.28, 0.3], [8, 7, 240, 17, 0.28, 0.3], [6, 5, 170, 12, 0.75, 0.6], [9, 8, 170, 12, 0.75, 0.6]] as const;
const PARENT = [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8], HAND = 6;

export class Loose {
  private readonly lag = JOINTS.map(() => ({ q: new THREE.Quaternion(), v: new THREE.Vector3() }));
  private readonly ways = PARENT.map(() => new THREE.Quaternion());
  private readonly d = new THREE.Quaternion();
  private readonly e = new THREE.Quaternion();
  private readonly a = new THREE.Vector3();
  private fresh = true;
  /** How far the knees give, metres, and how fast. */
  private sunk = 0;
  private falls = 0;

  /** A push down, metres a second: a landing, or the weight one puts into a blow. */
  drop(v: number) { this.falls = Math.min(2.2, this.falls + v); }
  reset() { this.fresh = true; this.sunk = this.falls = 0; }

  /** `root`: which way the whole body stands. `fists`: clenched hands hardly swing. */
  update(dt: number, bones: readonly THREE.Object3D[], root: THREE.Quaternion, fists: boolean) {
    if (dt <= 0) return;
    for (let j = 0; j < PARENT.length; j++) this.ways[j].multiplyQuaternions(j ? this.ways[PARENT[j]] : root, bones[j].quaternion);
    const n = Math.min(8, Math.ceil(dt * 120)), h = dt / n;
    JOINTS.forEach(([bone, on, stiff, damp, share, most], i) => {
      const l = this.lag[i], to = this.ways[on];
      if (this.fresh || l.q.angleTo(to) > 1.6) { l.q.copy(to); l.v.set(0, 0, 0); return; }
      for (let k = 0; k < n; k++) {
        turnOf(this.d.copy(to).multiply(this.e.copy(l.q).invert()), this.a);
        l.v.addScaledVector(this.a, stiff * h).multiplyScalar(Math.max(0, 1 - damp * h));
        const w = l.v.length() * h; if (w > 1e-7) l.q.premultiply(this.d.setFromAxisAngle(this.a.copy(l.v).normalize(), w)).normalize();
      }
      // How far it is behind, seen from the bone it hangs on.
      turnOf(this.d.copy(to).invert().multiply(l.q), this.a);
      const w = this.a.length() * share * (fists && bone % 3 === 0 && bone >= HAND ? 0.25 : 1); if (w < 1e-4) return;
      bones[bone].quaternion.premultiply(this.d.setFromAxisAngle(this.a.normalize(), most * Math.tanh(w / most)));
    });
    this.fresh = false;
  }

  /** The knees give and come back; the feet stay where they are. */
  give(dt: number, bones: readonly THREE.Object3D[]) {
    const n = Math.min(8, Math.ceil(dt * 120)), h = dt / Math.max(1, n);
    for (let k = 0; k < n; k++) { this.falls += (-210 * this.sunk - 21 * this.falls) * h; this.sunk += this.falls * h; }
    const y = Math.min(0.2, Math.max(0, this.sunk)); if (y < 0.002) return;
    for (const t of [10, 13]) {
      const l = bones[t + 1].quaternion, long = bones[t + 1].position.length() + bones[t + 2].position.length(), bent = Math.acos(Math.min(1, Math.abs(l.w)));
      const more = Math.acos(Math.max(-1, Math.cos(bent) - y / long)) - bent; if (!(more > 0)) continue;
      this.bend(bones[t], -more); this.bend(bones[t + 1], 2 * more); this.bend(bones[t + 2], -more);
    }
    bones[0].position.y -= y;
  }
  private bend(b: THREE.Object3D, a: number) { b.quaternion.multiply(this.d.setFromAxisAngle(ACROSS, a)); }
}
const ACROSS = new THREE.Vector3(1, 0, 0);

/** A turn as its axis times its angle, the short way round. */
function turnOf(q: THREE.Quaternion, out: THREE.Vector3) {
  const s = q.w < 0 ? -1 : 1, l = Math.hypot(q.x, q.y, q.z), k = l < 1e-9 ? 0 : (2 * Math.atan2(l, q.w * s) * s) / l;
  return out.set(q.x * k, q.y * k, q.z * k);
}
