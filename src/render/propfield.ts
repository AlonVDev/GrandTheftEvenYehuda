// Everything that is placed many times: window frames, fences, lamps, trees. The town keeps the full list as numbers;
// only what the camera can see now is copied to the graphics card, in one draw call per model and level of detail.
import * as THREE from 'three';
import { Batch } from './batch.ts';
import { ITEM } from '../world/build/mesh.ts';
import { MOVING } from './lit.ts';

export interface Level { geometry: THREE.BufferGeometry; material: THREE.Material; /** Drawn up to this distance. */ to: number; shadow: boolean; /** Simpler shape that throws the shadow instead of this one. */ thrower?: THREE.BufferGeometry; /** Colour for this part when the placed object has none. */ tint?: THREE.Color }
interface Model { name: string; /** Drawn together with other models, level k as shape `ids[k]`. */ batch: Batch | null; ids: number[]; levels: Level[][]; /** One shape per part that throws the shadow of every level: a draw per part and not per level. */ cast: Level[]; caster: THREE.InstancedMesh[]; meshes: THREE.InstancedMesh[][]; /** Meshes that are drawn into the shadow map only. */ throwers: THREE.InstancedMesh[][]; reach: number; size: number; lists: Map<string, Float32Array>; count: number[]; /** How many of them, the first in the list, are near enough for the shadow map. */ near: number[] }

/** An object taken out of the street. */
export interface Taken { tile: string; matrix: THREE.Matrix4; parts: { geometry: THREE.BufferGeometry; material: THREE.Material; tint: number[] }[]; x: number; y: number; z: number }

/** Things whose soft shadow looks the same from their next simpler shape. */
const LEAFY = /^(tree_|plant_|bush)/;
const STEP = 1, TURN = 0.05, NEAR = 28;
/** Seen through a window, a tree is drawn as if it stood this many times farther away. */
const THROUGH_GLASS = 3;

export class PropField {
  private readonly models = new Map<string, Model>();
  /** Places of models that are still being loaded. */
  private readonly waiting = new Map<string, Map<string, Float32Array>>();
  private readonly frustum = new THREE.Frustum();
  private readonly matrix = new THREE.Matrix4();
  private readonly sphere = new THREE.Sphere();
  private readonly lastAt = new THREE.Vector3(Infinity, 0, 0);
  private readonly lastLook = new THREE.Vector3();
  private readonly batches = new Map<string, Batch>();
  private readonly place = new Float32Array(16);
  private dirty = true;
  private inside = false;
  private readonly bounds = new WeakMap<Float32Array, number[]>();
  private within: ((x: number, z: number) => boolean) | null = null;
  /** Distance of the object looked at last. */
  private d = 0;
  private readonly front: number[] = [];
  private readonly back: number[] = [];

  /** Objects farther than `shade` metres are outside the near shadow map and are not drawn into it. */
  constructor(private readonly scene: THREE.Scene, private readonly shade: number, private readonly joinShadows: boolean) {}

  /** `levels[i]` lists the parts drawn together at level i, nearest level first. Models with the same `family` and material are drawn in one call; for things of which few of a kind are seen. */
  define(name: string, levels: Level[][], family?: string) {
    let batch: Batch | null = null;
    if (family) this.batches.set(family, (batch = this.batches.get(family) ?? new Batch(this.scene, family, levels[0][0].material)));
    const cast = batch ? [levels[LEAFY.test(name) ? levels.length - 1 : Math.min(1, levels.length - 1)][0]].filter((p) => p.shadow) : this.joinShadows && levels.length > 1 && levels.every((l) => l.length === levels[0].length && l.every((p, i) => p.material === levels[0][i].material)) ? levels[LEAFY.test(name) ? levels.length - 1 : 1].filter((p) => p.shadow) : [];
    if (cast.length) levels = levels.map((l) => l.map((p) => ({ ...p, shadow: false })));
    levels.forEach((parts, k) => parts.forEach((p, i) => { const next = levels[k + 1]?.[i]; if (p.shadow && LEAFY.test(name) && next?.material === p.material) p.thrower = next.geometry; }));
    let size = 1;
    for (const l of levels) for (const p of l) { p.geometry.computeBoundingSphere(); const s = p.geometry.boundingSphere!; size = Math.max(size, s.center.length() + s.radius); }
    this.models.set(name, { name, batch, ids: batch ? levels.map((l) => batch.add(l[0].geometry)) : [], levels, cast, caster: [], meshes: levels.map(() => []), throwers: levels.map(() => []), reach: levels[levels.length - 1][0].to, size, lists: this.waiting.get(name) ?? new Map(), count: levels.map(() => 0), near: levels.map(() => 0) });
    this.waiting.delete(name); this.dirty = true;
  }

  /** A model gets other shapes, as trees do over the year: what stands in the street stays. */
  redefine(name: string, levels: Level[][]) {
    const m = this.models.get(name); if (!m) { this.define(name, levels); return; }
    for (const old of [...m.meshes.flat(), ...m.throwers.flat(), ...m.caster]) { this.scene.remove(old); old.dispose(); }
    this.waiting.set(name, m.lists); this.define(name, levels);
  }

  /** The models whose name fits. */
  names(fits: RegExp): string[] { return [...this.models.keys()].filter((n) => fits.test(n)); }
  has(name: string) { return this.models.has(name); }
  add(tile: string, name: string, list: Float32Array) {
    let lists = this.models.get(name)?.lists ?? this.waiting.get(name);
    if (!lists) this.waiting.set(name, (lists = new Map()));
    lists.set(tile, list); this.dirty = true;
  }
  remove(tile: string) { for (const m of this.models.values()) m.lists.delete(tile); for (const l of this.waiting.values()) l.delete(tile); this.dirty = true; }
  refresh() { this.dirty = true; }

  /** Whether anything of a list can lie within reach: the box round it is kept, because objects never move aside. */
  private close(l: Float32Array, x: number, z: number, reach: number): boolean {
    let b = this.bounds.get(l);
    if (!b) { b = [Infinity, Infinity, -Infinity, -Infinity]; for (let i = 0; i < l.length; i += ITEM) { b[0] = Math.min(b[0], l[i]); b[1] = Math.min(b[1], l[i + 2]); b[2] = Math.max(b[2], l[i]); b[3] = Math.max(b[3], l[i + 2]); } this.bounds.set(l, b); }
    return x > b[0] - reach && x < b[2] + reach && z > b[1] - reach && z < b[3] + reach;
  }

  /** Every object of the named kinds within `reach` metres of a place (Three.js x and z). */
  near(names: Record<string, unknown>, x: number, z: number, reach: number, found: (name: string, list: Float32Array, i: number) => void) {
    for (const name in names) for (const l of this.models.get(name)?.lists.values() ?? []) if (this.close(l, x, z, reach)) for (let i = 0; i < l.length; i += ITEM) if (Math.abs(l[i] - x) < reach && Math.abs(l[i + 2] - z) < reach) found(name, l, i);
  }

  /** Take one object out of the street, to be bent or knocked over: its shape, where it stood and its colour. It stands there again when its tile is loaded anew. */
  take(name: string, l: Float32Array, i: number): Taken | null {
    const m = this.models.get(name);
    if (!m) return null;
    let tile = ''; for (const [k, v] of m.lists) if (v === l) tile = k;
    const parts = m.levels[0].map((p) => ({ geometry: p.geometry, material: p.material, tint: [l[i + 8] * (p.tint?.r ?? 1), l[i + 9] * (p.tint?.g ?? 1), l[i + 10] * (p.tint?.b ?? 1)] }));
    const out = { tile, matrix: new THREE.Matrix4().fromArray(matrixAt(this.place, 0, l, i)), parts, x: l[i], y: l[i + 1], z: l[i + 2] };
    l[i + 1] = -9999; this.dirty = true;
    return out;
  }
  /** Take an object away for a while, or put it back at its height. */
  move(l: Float32Array, i: number, y: number) { l[i + 1] = y; this.dirty = true; }
  /** Draw only what stands in the places for which `within` holds (Three.js x and z); null for everything. */
  only(within: ((x: number, z: number) => boolean) | null) { if (within !== this.within) { this.within = within; this.dirty = true; } }

  /** Whether the camera is in a house. */
  indoors(yes: boolean) { if (yes !== this.inside) { this.inside = yes; this.dirty = true; } }

  /** Pick what is in view. Does nothing while the camera has hardly moved. */
  update(camera: THREE.PerspectiveCamera, look: THREE.Vector3) {
    const p = camera.position;
    if (!this.dirty && p.distanceToSquared(this.lastAt) < STEP * STEP && look.distanceToSquared(this.lastLook) < TURN * TURN) return;
    this.dirty = false; this.lastAt.copy(p); this.lastLook.copy(look);
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const m of this.models.values()) if (!m.batch) this.pick(m, p);
    for (const b of this.batches.values()) this.together(b, p);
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
    if (m.cast.length) this.casters(m, p);
    m.throwers.forEach((list, k) => { for (const t of list) t.visible = m.near[k] > 0; });
    m.meshes.forEach((list, k) => {
      for (const mesh of list) {
        mesh.count = m.count[k]; mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        sendUsed(mesh, mesh.count);
      }
    });
  }

  /** All models of a batch: how many are in view, then their places. */
  private together(b: Batch, p: THREE.Vector3) {
    let need = 0;
    for (const m of this.models.values()) if (m.batch === b) {
      m.near.fill(0);
      for (const l of m.lists.values()) for (let i = 0; i < l.length; i += ITEM) if (this.level(m, l, i, p) >= 0) { need++; if (this.d < this.shade) m.near[0]++; }
    }
    b.begin(need);
    for (const m of this.models.values()) if (m.batch === b) {
      for (const l of m.lists.values()) for (let i = 0; i < l.length; i += ITEM) {
        const k = this.level(m, l, i, p);
        if (k < 0) continue;
        const t = m.levels[k][0].tint;
        b.put(m.ids[k], matrixAt(this.place, 0, l, i), l[i + 8] * (t?.r ?? 1), l[i + 9] * (t?.g ?? 1), l[i + 10] * (t?.b ?? 1));
      }
      if (m.cast.length) this.casters(m, p);
    }
    b.end();
  }

  /** Fills the meshes that only the shadow map sees. */
  private casters(m: Model, p: THREE.Vector3) {
    const need = m.near.reduce((a, b) => a + b, 0);
    if (need > (m.caster[0]?.instanceMatrix.count ?? 0)) {
      for (const old of m.caster) { this.scene.remove(old); old.dispose(); }
      m.caster = m.cast.map((c) => {
        const mesh = this.instances(m, c.geometry, c, Math.ceil(need * 1.5) + 8);
        mesh.castShadow = true; mesh.count = 0; mesh.onBeforeShadow = () => { mesh.count = mesh.userData.near as number; }; mesh.onAfterShadow = () => { mesh.count = 0; };
        return mesh;
      });
    }
    let n = 0;
    for (const l of m.lists.values()) for (let i = 0; i < l.length; i += ITEM) if (this.level(m, l, i, p) >= 0 && this.d < this.shade) { for (const mesh of m.caster) this.write(mesh, n, l, i); n++; }
    for (const mesh of m.caster) { mesh.userData.near = n; mesh.visible = n > 0; if (n) sendUsed(mesh, n); }
  }

  private instances(m: Model, geometry: THREE.BufferGeometry, p: Level, size: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, p.material, size);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(size * 3), 3);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    const moving = MOVING.get(p.material); if (moving) mesh.customDepthMaterial = moving;
    mesh.name = m.name; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.userData.tint = p.tint;
    this.scene.add(mesh);
    return mesh;
  }

  private level(m: Model, l: Float32Array, i: number, p: THREE.Vector3): number {
    const dx = l[i] - p.x, dy = l[i + 1] - p.y, dz = l[i + 2] - p.z, d = (this.d = Math.sqrt(dx * dx + dy * dy + dz * dz));
    if (d > m.reach || (this.within && !this.within(l[i], l[i + 2]))) return -1;
    if (d > NEAR + m.size) {
      this.sphere.center.set(l[i], l[i + 1], l[i + 2]); this.sphere.radius = m.size * Math.max(l[i + 4], l[i + 5]) + STEP + d * TURN * 1.3;
      if (!this.frustum.intersectsSphere(this.sphere)) return -1;
    }
    const seen = this.inside && LEAFY.test(m.name) ? d * THROUGH_GLASS : d;
    for (let k = 0; k < m.levels.length; k++) if (seen <= m.levels[k][0].to || (seen > d && k === m.levels.length - 1)) return k;
    return -1;
  }

  private write(mesh: THREE.InstancedMesh, n: number, l: Float32Array, i: number) {
    matrixAt(mesh.instanceMatrix.array as Float32Array, n * 16, l, i);
    const col = mesh.instanceColor!.array, t = mesh.userData.tint as THREE.Color | undefined;
    col[n * 3] = l[i + 8] * (t?.r ?? 1); col[n * 3 + 1] = l[i + 9] * (t?.g ?? 1); col[n * 3 + 2] = l[i + 10] * (t?.b ?? 1);
  }

  private grow(m: Model, k: number, parts: Level[], need: number) {
    const size = Math.ceil(need * 1.5) + 8;
    for (const old of [...m.meshes[k], ...m.throwers[k]]) { this.scene.remove(old); old.dispose(); }
    m.throwers[k] = [];
    m.meshes[k] = parts.map((p) => {
      const mesh = this.instances(m, p.geometry, p, size);
      mesh.castShadow = p.shadow && !p.thrower;
      if (p.shadow && p.thrower) {
        const t = new THREE.InstancedMesh(p.thrower, p.material, 0);
        t.instanceMatrix = mesh.instanceMatrix; t.name = m.name; t.frustumCulled = false; t.castShadow = true; t.customDepthMaterial = mesh.customDepthMaterial;
        t.onBeforeShadow = () => { t.count = m.near[k]; }; t.onAfterShadow = () => { t.count = 0; };
        m.throwers[k].push(t); this.scene.add(t);
      } else if (p.shadow) { mesh.onBeforeShadow = () => { mesh.count = m.near[k]; }; mesh.onAfterShadow = () => { mesh.count = m.count[k]; }; }
      return mesh;
    });
  }
}

/** Place, turn, size and slope of object i of a list as the 16 numbers of a matrix. */
function matrixAt(a: Float32Array, o: number, l: Float32Array, i: number): Float32Array {
  const c = Math.cos(l[i + 3]), s = Math.sin(l[i + 3]), sx = l[i + 4], sz = l[i + 6];
  a[o] = c * sx; a[o + 1] = l[i + 7]; a[o + 2] = -s * sx; a[o + 3] = 0;
  a[o + 4] = 0; a[o + 5] = l[i + 5]; a[o + 6] = 0; a[o + 7] = 0;
  a[o + 8] = s * sz; a[o + 9] = 0; a[o + 10] = c * sz; a[o + 11] = 0;
  a[o + 12] = l[i]; a[o + 13] = l[i + 1]; a[o + 14] = l[i + 2]; a[o + 15] = 1;
  return a;
}

/** Only the filled part of the lists goes to the graphics card. */
function sendUsed(mesh: THREE.InstancedMesh, n: number) {
  mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, n * 16); mesh.instanceMatrix.needsUpdate = true;
  const c = mesh.instanceColor!; c.clearUpdateRanges(); c.addUpdateRange(0, n * 3); c.needsUpdate = true;
}
