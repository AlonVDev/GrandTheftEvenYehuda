// Loads pictures and models once and keeps count, so the start screen can show real progress.
import * as THREE from 'three';
import { type GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { fetchPacked } from '../world/packed.ts';
import type { Quality } from './quality.ts';

const TEXTURES = ['asphalt_c', 'asphalt_n', 'plaster', 'stone', 'wear', 'roof_c', 'roof_n', 'shutter_c', 'wood_c', 'brick', 'lawn_c', 'lawn_n', 'dry_c', 'soil_c', 'bark_c', 'bark_n', 'leaves', 'leaves_n', 'rooms'] as const;
export type TextureName = (typeof TEXTURES)[number];
const COLOR = new Set<TextureName>(['asphalt_c', 'roof_c', 'shutter_c', 'wood_c', 'lawn_c', 'dry_c', 'soil_c', 'bark_c', 'leaves', 'rooms']);

export class Assets {
  readonly tex = {} as Record<TextureName, THREE.Texture>;
  private readonly gltf = new GLTFLoader();
  private done = 0;
  private total = 0;
  onProgress: (share: number) => void = () => {};

  constructor(readonly q: Quality, private readonly base: string) {}

  private track<T>(p: Promise<T>): Promise<T> {
    this.total++;
    return p.then((v) => { this.done++; this.onProgress(this.done / this.total); return v; });
  }

  async textures() {
    const loader = new THREE.TextureLoader();
    // Phones light their leaves without a relief picture.
    await Promise.all(TEXTURES.filter((n) => n !== 'leaves_n' || !this.q.phone).map(async (name) => {
      const t = await this.track(loader.loadAsync(`${this.base}tex/${name}${this.q.suffix}.webp`));
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = this.q.anisotropy;
      if (COLOR.has(name)) t.colorSpace = THREE.SRGBColorSpace;
      if (name.startsWith('bark')) t.repeat.set(1, 0.14);
      this.tex[name] = t;
    }));
  }

  /** The picture of the ground as seen from far away. */
  async land() {
    const t = await this.track(new THREE.TextureLoader().loadAsync(`${this.base}world/land${this.q.suffix}.webp`));
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.q.anisotropy;
    // Beyond the map the land goes on as its mirror image.
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    return t;
  }

  model(path: string): Promise<GLTF> { return this.track(this.late(path)); }
  /** Files that may arrive while the game runs already; they don't count for the start screen. */
  async late(path: string): Promise<GLTF> { const g = await this.gltf.parseAsync(await this.file(path), ''), name = /(?:walk_)([FM]\d+)/.exec(path)?.[1]; if (name) g.userData.name = name; return g; }
  file(path: string): Promise<ArrayBuffer> { return fetchPacked(this.base + path, import.meta.env.PROD); }
  async latePicture(name: string) {
    const t = await new THREE.TextureLoader().loadAsync(`${this.base}tex/${name}${this.q.suffix}.webp`);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.q.anisotropy;
    return t;
  }
  json<T>(path: string): Promise<T> {
    return this.track(fetch(this.base + path).then((r) => { if (!r.ok) throw new Error(`${r.status} ${path}`); return r.json() as Promise<T>; }));
  }
}

/** Geometry of a mesh with its node's position and size applied, as plain floats, so it can be instanced or merged. */
export function bake(mesh: THREE.Mesh, root?: THREE.Object3D): THREE.BufferGeometry {
  mesh.updateWorldMatrix(true, false);
  const m = root ? new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(mesh.matrixWorld) : mesh.matrixWorld;
  const src = mesh.geometry, g = new THREE.BufferGeometry(), v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m);
  const p = src.getAttribute('position'), n = src.getAttribute('normal'), pos = new Float32Array(p.count * 3), nrm = new Int8Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(m).toArray(pos, i * 3);
    v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
    nrm[i * 4] = v.x * 127; nrm[i * 4 + 1] = v.y * 127; nrm[i * 4 + 2] = v.z * 127;
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true));
  for (const k of ['uv', 'color']) if (src.hasAttribute(k)) g.setAttribute(k, src.getAttribute(k));
  // How closed in a point is, in the car files.
  if (src.hasAttribute('_ao')) g.setAttribute('ao', src.getAttribute('_ao'));
  g.setIndex(src.index);
  return g;
}
