// Everything that is placed many times: window frames, fences, lamps, trees. The town keeps the full list as numbers;
// only what the camera can see now is copied to the graphics card, in one draw call per model and level of detail.
import * as THREE from 'three';
import { ITEM } from '../world/build/mesh.ts';

export interface Level { geometry: THREE.BufferGeometry; material: THREE.Material; /** Drawn up to this distance. */ to: number; shadow: boolean; /** Colour for this part when the placed object has none. */ tint?: THREE.Color }
interface Model { name: string; levels: Level[][]; meshes: THREE.InstancedMesh[][]; reach: number; size: number; lists: Map<string, Float32Array>; count: number[]; /** How many of them, the first in the list, are near enough for the shadow map. */ near: number[] }

const STEP = 1, TURN = 0.05, NEAR = 28;

export class PropField {
  private readonly models = new Map<string, Model>();
  private readonly frustum = new THREE.Frustum();
  private readonly matrix = new THREE.Matrix4();
  private readonly sphere = new THREE.Sphere();
  private readonly lastAt = new THREE.Vector3(Infinity, 0, 0);
  private readonly lastLook = new THREE.Vector3();
  private dirty = true;
  /** Distance of the object looked at last. */
  private d = 0;
  private readonly front: number[] = [];
  private readonly back: number[] = [];

  /** Objects farther than `shade` metres are outside the near shadow map and are not drawn into it. */
  constructor(private readonly scene: THREE.Scene, private readonly shade: number) {}

  /** `levels[i]` lists the parts drawn together at level i, nearest level first. */
  define(name: string, levels: Level[][]) {
    let size = 1;
    for (const l of levels) for (const p of l) { p.geometry.computeBoundingSphere(); const s = p.geometry.boundingSphere!; size = Math.max(size, s.center.length() + s.radius); }
    this.models.set(name, { name, levels, meshes: levels.map(() => []), reach: levels[levels.length - 1][0].to, size, lists: new Map(), count: levels.map(() => 0), near: levels.map(() => 0) });
  }

  has(name: string) { return this.models.has(name); }
  add(tile: string, name: string, list: Float32Array) { const m = this.models.get(name); if (m) { m.lists.set(tile, list); this.dirty = true; } }
  remove(tile: string) { for (const m of this.models.values()) m.lists.delete(tile); this.dirty = true; }
  refresh() { this.dirty = true; }

  /** Pick what is in view. Does nothing while the camera has hardly moved. */
  update(camera: THREE.PerspectiveCamera, look: THREE.Vector3) {
    const p = camera.position;
    if (!this.dirty && p.distanceToSquared(this.lastAt) < STEP * STEP && look.distanceToSquared(this.lastLook) < TURN * TURN) return;
    this.dirty = false; this.lastAt.copy(p); this.lastLook.copy(look);
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const m of this.models.values()) this.pick(m, p);
  }

  private pick(m: Model, p: THREE.Vector3) {
    m.count.fill(0); m.near.fill(0);
    for (const l of m.lists.values()) for (let i = 0; i < l.length; i += ITEM) { const k = this.level(m, l, i, p); if (k >= 0) { m.count[k]++; if (this.d < this.shade) m.near[k]++; } }
    m.levels.forEach((parts, k) => { if (m.count[k] > (m.meshes[k][0]?.instanceMatrix.count ?? 0)) this.grow(m, k, parts, m.count[k]); });
    const front = this.front, back = this.back; m.levels.forEach((_, k) => { front[k] = 0; back[k] = m.near[k]; });
    for (const l of m.lists.values()) for (let i = 0; i < l.length; i += ITEM) {
      const k = this.level(m, l, i, p);
      if (k < 0) continue;
      const n = this.d < this.shade ? front[k]++ : back[k]++;
      for (const mesh of m.meshes[k]) this.write(mesh, n, l, i);
    }
    m.meshes.forEach((list, k) => {
      for (const mesh of list) {
        mesh.count = m.count[k]; mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16); mesh.instanceMatrix.needsUpdate = true;
        const c = mesh.instanceColor!; c.clearUpdateRanges(); c.addUpdateRange(0, mesh.count * 3); c.needsUpdate = true;
      }
    });
  }

  private level(m: Model, l: Float32Array, i: number, p: THREE.Vector3): number {
    const dx = l[i] - p.x, dy = l[i + 1] - p.y, dz = l[i + 2] - p.z, d = (this.d = Math.sqrt(dx * dx + dy * dy + dz * dz));
    if (d > m.reach) return -1;
    if (d > NEAR + m.size) {
      this.sphere.center.set(l[i], l[i + 1], l[i + 2]); this.sphere.radius = m.size * Math.max(l[i + 4], l[i + 5]) + STEP + d * TURN * 1.3;
      if (!this.frustum.intersectsSphere(this.sphere)) return -1;
    }
    for (let k = 0; k < m.levels.length; k++) if (d <= m.levels[k][0].to) return k;
    return -1;
  }

  private write(mesh: THREE.InstancedMesh, n: number, l: Float32Array, i: number) {
    const a = mesh.instanceMatrix.array, o = n * 16, c = Math.cos(l[i + 3]), s = Math.sin(l[i + 3]), sx = l[i + 4], sz = l[i + 6];
    a[o] = c * sx; a[o + 1] = l[i + 7]; a[o + 2] = -s * sx; a[o + 3] = 0;
    a[o + 4] = 0; a[o + 5] = l[i + 5]; a[o + 6] = 0; a[o + 7] = 0;
    a[o + 8] = s * sz; a[o + 9] = 0; a[o + 10] = c * sz; a[o + 11] = 0;
    a[o + 12] = l[i]; a[o + 13] = l[i + 1]; a[o + 14] = l[i + 2]; a[o + 15] = 1;
    const col = mesh.instanceColor!.array, t = mesh.userData.tint as THREE.Color | undefined;
    col[n * 3] = l[i + 8] * (t?.r ?? 1); col[n * 3 + 1] = l[i + 9] * (t?.g ?? 1); col[n * 3 + 2] = l[i + 10] * (t?.b ?? 1);
  }

  private grow(m: Model, k: number, parts: Level[], need: number) {
    const size = Math.ceil(need * 1.5) + 8;
    for (const old of m.meshes[k]) { this.scene.remove(old); old.dispose(); }
    m.meshes[k] = parts.map((p) => {
      const mesh = new THREE.InstancedMesh(p.geometry, p.material, size);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(size * 3), 3);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.name = m.name; mesh.frustumCulled = false; mesh.castShadow = p.shadow; mesh.receiveShadow = true; mesh.userData.tint = p.tint;
      if (p.shadow) { mesh.onBeforeShadow = () => { mesh.count = m.near[k]; }; mesh.onAfterShadow = () => { mesh.count = m.count[k]; }; }
      this.scene.add(mesh);
      return mesh;
    });
  }
}
