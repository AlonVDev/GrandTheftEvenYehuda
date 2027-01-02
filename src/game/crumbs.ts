// Grains of earth with a life of their own: thrown up by tyres and feet they fly, bounce, roll out and lie there, until somebody kicks them again.
import * as THREE from 'three';

const G = 9.81, /** Share of its fall a grain keeps when it bounces, and of its way along the ground. */ BOUNCE = 0.3, GRIP = 0.55, /** Slower than this it lies still. */ STILL = 0.35, AIR = 0.25;
/** What the flight asks of the world: the height of the ground below a place, null for none. */
export type Floor = (x: number, y: number, z: number) => number | null;

/** The flight of the grains, without a picture: x, y, z, and their speeds. */
export class Flight {
  readonly at: Float32Array; readonly v: Float32Array; readonly size: Float32Array; readonly turn: Float32Array;
  /** 0 not there, 1 in the air, 2 lying. */
  readonly state: Uint8Array;
  private next = 0;
  flying = 0;
  readonly most: number;
  private readonly floor: Floor;
  constructor(most: number, floor: Floor) { this.most = most; this.floor = floor; this.at = new Float32Array(most * 3); this.v = new Float32Array(most * 3); this.size = new Float32Array(most); this.turn = new Float32Array(most * 2); this.state = new Uint8Array(most); }

  /** Returns its number. */
  throw(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number): number {
    const i = this.next; this.next = (i + 1) % this.most;
    this.at.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.size[i] = size; this.state[i] = 1; return i;
  }
  /** Grains that lie within `reach` of a place fly off along (vx, vz). */
  kick(x: number, z: number, vx: number, vz: number, reach: number) {
    for (let i = 0; i < this.most; i++) {
      if (this.state[i] !== 2) continue;
      const dx = this.at[i * 3] - x, dz = this.at[i * 3 + 2] - z; if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
      const k = 0.35 + 0.5 * ((i * 0.618) % 1); this.v.set([vx * k + dx * 3, 0.5 + Math.hypot(vx, vz) * 0.22 * k, vz * k + dz * 3], i * 3); this.at[i * 3 + 1] += 0.01; this.state[i] = 1;
    }
  }
  /** Whether anything moved. */
  step(dt: number): boolean {
    this.flying = 0;
    for (let i = 0; i < this.most; i++) {
      if (this.state[i] !== 1) continue;
      this.flying++; const a = i * 3, { at, v } = this, drag = Math.exp(-AIR * dt);
      v[a + 1] -= G * dt; v[a] *= drag; v[a + 2] *= drag; const was = at[a + 1]; for (let k = 0; k < 3; k++) at[a + k] += v[a + k] * dt;
      const fast = Math.hypot(v[a], v[a + 2]); this.turn[i * 2] += fast * dt * 20; this.turn[i * 2 + 1] = Math.atan2(v[a], v[a + 2]);
      if (v[a + 1] > 0) continue;
      const y = this.floor(at[a], was + 0.3, at[a + 2]); if (y === null) { this.state[i] = 0; continue; }
      if (at[a + 1] > y + this.size[i] * 0.4) continue;
      at[a + 1] = y + this.size[i] * 0.4; v[a] *= GRIP; v[a + 2] *= GRIP; v[a + 1] *= -BOUNCE;
      if (Math.hypot(v[a], v[a + 1], v[a + 2]) < STILL) this.state[i] = 2;
    }
    return this.flying > 0;
  }
}

/** The same grains on the screen, in one draw. */
export class Crumbs {
  readonly flight: Flight;
  private readonly mesh: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly tone = new THREE.Color();
  constructor(scene: THREE.Scene, most: number, floor: Floor) {
    this.flight = new Flight(most, floor);
    const g = new THREE.OctahedronGeometry(1, 0), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const k = 0.8 + 0.35 * Math.abs(Math.sin(p.getX(i) * 5 + p.getY(i) * 9 + p.getZ(i) * 3)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * 0.75 * k, p.getZ(i) * k); } g.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial(), most); this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3);
    this.m.makeScale(0, 0, 0); for (let i = 0; i < most; i++) this.mesh.setMatrixAt(i, this.m);
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.visible = false; this.mesh.name = 'crumbs'; scene.add(this.mesh);
  }
  throw(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, color: number) {
    const i = this.flight.throw(x, y, z, vx, vy, vz, size); this.mesh.setColorAt(i, this.tone.setHex(color).multiplyScalar(0.7 + Math.random() * 0.6)); this.mesh.instanceColor!.needsUpdate = true; this.mesh.visible = true;
  }
  update(dt: number) {
    if (!this.mesh.visible || !this.flight.step(Math.min(dt, 0.04))) return;
    const f = this.flight;
    for (let i = 0; i < f.most; i++) if (f.state[i]) { this.q.setFromEuler(this.e.set(f.turn[i * 2], f.turn[i * 2 + 1], 0, 'YXZ')); this.mesh.setMatrixAt(i, this.m.compose(this.p.fromArray(f.at, i * 3), this.q, this.s.setScalar(f.size[i]))); }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
