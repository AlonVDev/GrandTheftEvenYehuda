// The shade under the cars: a soft dark patch on the road, so that a car stands on it also where the sun does not reach. One call for all.
import * as THREE from 'three';

/** Points of the picture across and along; metres of soft edge around the car; how dark the middle is. */
const W = 24, L = 48, EDGE = 0.22, DARK = 0.62;

export class Under {
  readonly mesh: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();

  constructor(private readonly most: number) {
    const px = new Uint8Array(W * L * 4), soft = (v: number) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };
    for (let y = 0; y < L; y++) for (let x = 0; x < W; x++) {
      const u = Math.min(x + 0.5, W - x - 0.5) / W, v = Math.min(y + 0.5, L - y - 0.5) / L;
      px[(y * W + x) * 4 + 3] = 255 * DARK * soft(u / 0.26) * soft(v / 0.13);
    }
    const map = new THREE.DataTexture(px, W, L); map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
    const mat = new THREE.MeshBasicMaterial({ color: 0x000000, map, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, most);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  /** Every frame anew: start, then one patch for each car near the player. */
  start() { this.mesh.count = 0; }

  /** `bb` is the car's box: smallest x, y, z, then largest. */
  add(at: THREE.Vector3, turn: THREE.Quaternion, bb: readonly number[]) {
    if (this.mesh.count >= this.most) return;
    this.at.set(0, 0.025, (bb[2] + bb[5]) / 2).applyQuaternion(turn).add(at);
    this.mesh.setMatrixAt(this.mesh.count++, this.m.compose(this.at, turn, this.size.set(2 * (bb[3] + EDGE), 1, bb[5] - bb[2] + 2 * EDGE)));
  }

  done() { this.mesh.visible = this.mesh.count > 0; this.mesh.instanceMatrix.needsUpdate = true; }
}
