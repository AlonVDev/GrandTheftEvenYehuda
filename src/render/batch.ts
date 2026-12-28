// Many different small models drawn with one call: for window frames, signs, garden plants and other things
// of which each kind is seen only a few times. All models of a batch share one material.
import * as THREE from 'three';

const ORDER = ['position', 'normal', 'color', 'uv'];

export class Batch {
  private readonly shapes: THREE.BufferGeometry[] = [];
  private mesh: THREE.BatchedMesh | null = null;
  private ids: number[] = [];
  private size = 0;
  private used = 0;
  private shown = 0;
  private readonly matrix = new THREE.Matrix4();
  private readonly color = new THREE.Vector4(1, 1, 1, 1);

  constructor(private readonly scene: THREE.Scene, private readonly name: string, private readonly material: THREE.Material) {}

  /** Number of the shape, for `put`. */
  add(g: THREE.BufferGeometry): number { this.shapes.push(alike(g)); this.mesh?.removeFromParent(); this.mesh?.dispose(); this.mesh = null; return this.shapes.length - 1; }

  /** Start a new picture with room for `need` objects. */
  begin(need: number) {
    if (!this.mesh || need > this.size) this.build(Math.max(this.size, Math.ceil(need * 1.5) + 200));
    this.used = 0;
  }

  put(shape: number, matrix: ArrayLike<number>, r: number, g: number, b: number) {
    const m = this.mesh!, n = this.used++;
    m.setGeometryIdAt(n, this.ids[shape]);
    m.setMatrixAt(n, this.matrix.fromArray(matrix as number[]));
    m.setColorAt(n, this.color.set(r, g, b, 1) as unknown as THREE.Vector4);
    if (n >= this.shown) m.setVisibleAt(n, true);
  }

  end() {
    const m = this.mesh!;
    for (let i = this.used; i < this.shown; i++) m.setVisibleAt(i, false);
    this.shown = this.used; m.visible = this.used > 0;
  }

  private build(size: number) {
    this.mesh?.removeFromParent(); this.mesh?.dispose();
    const sum = (f: (g: THREE.BufferGeometry) => number) => this.shapes.reduce((a, g) => a + f(g), 0);
    const m = this.mesh = new THREE.BatchedMesh(size, sum((g) => g.getAttribute('position').count), sum((g) => g.index!.count), this.material);
    m.name = this.name; m.frustumCulled = false; m.perObjectFrustumCulled = false; m.sortObjects = false; m.receiveShadow = true;
    this.ids = this.shapes.map((g) => m.addGeometry(g));
    for (let i = 0; i < size; i++) { m.addInstance(this.ids[0]); m.setVisibleAt(i, false); }
    this.size = size; this.shown = 0;
    this.scene.add(m);
  }
}

/** The same attributes in the same form on every shape: a batch keeps them in one buffer. */
function alike(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry(), count = g.getAttribute('position').count;
  for (const k of ORDER) {
    const a = g.getAttribute(k) as THREE.BufferAttribute | undefined;
    if (k === 'uv' && !a) { out.setAttribute(k, new THREE.BufferAttribute(new Float32Array(count * 2), 2)); continue; }
    if (k !== 'color') { out.setAttribute(k, k === 'uv' ? new THREE.BufferAttribute(plain(a!, 2), 2) : a!); continue; }
    const c = new Uint8Array(count * 4).fill(255);
    if (a) for (let i = 0; i < count; i++) for (let j = 0; j < a.itemSize; j++) c[i * 4 + j] = Math.round(Math.min(1, a.getComponent(i, j)) * 255);
    out.setAttribute(k, new THREE.BufferAttribute(c, 4, true));
  }
  out.setIndex(g.index ?? new THREE.BufferAttribute(Uint32Array.from({ length: count }, (_, i) => i), 1));
  return out;
}

function plain(a: THREE.BufferAttribute, n: number): Float32Array {
  const out = new Float32Array(a.count * n);
  for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) out[i * n + j] = a.getComponent(i, j);
  return out;
}
