// What grows or lies on the ground round the eye: one patch of a square metre, repeated. The shader puts every blade or stone in its place.
import * as THREE from 'three';

const IDENTITY = new THREE.Matrix4();
/** One ring of patches, `from` to `to` metres from the eye. */
interface Ring { mesh: THREE.InstancedMesh; cell: THREE.InstancedBufferAttribute; from: number; to: number }

export type Grows = (x: number, z: number) => boolean;

export class Squares {
  private readonly rings: Ring[] = [];
  private readonly at = new THREE.Vector2(Infinity, 0);
  private readonly look = new THREE.Vector2();
  /** `grows`: whether anything of it can stand in the square metre round a place (x, z); squares without are not drawn. */
  constructor(private readonly scene: THREE.Scene, private readonly name: string, private readonly grows: Grows) {}
  /** Not drawn where none of it can be seen. */
  show(on: boolean) { for (const r of this.rings) r.mesh.visible = on; }
  /** Look again, the town has changed. */
  renew() { this.at.x = Infinity; }

  ring(g: THREE.BufferGeometry, m: THREE.Material, from: number, to: number) {
    const max = Math.ceil(Math.PI * (to + 1) ** 2), cell = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2), mesh = new THREE.InstancedMesh(g, m, max);
    cell.setUsage(THREE.DynamicDrawUsage); g.setAttribute('cell', cell);
    for (let i = 0; i < max; i++) mesh.setMatrixAt(i, IDENTITY);
    mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = this.name; this.scene.add(mesh); this.rings.push({ mesh, cell, from, to });
  }

  update(camera: THREE.Camera, look: THREE.Vector3) {
    const x = Math.round(camera.position.x), z = Math.round(camera.position.z), l = Math.hypot(look.x, look.z) || 1, lx = look.x / l, lz = look.z / l;
    if (x === this.at.x && z === this.at.y && lx * this.look.x + lz * this.look.y > 0.995) return;
    this.at.set(x, z); this.look.set(lx, lz);
    // Squares behind the camera are left out; looking down shows the ones at its feet.
    const wide = Math.abs(look.y) > 0.6 ? -1 : 0.35;
    for (const { mesh, cell, from, to } of this.rings) {
      const r = Math.ceil(to), a = cell.array as Float32Array, max = mesh.instanceMatrix.count;
      let n = 0;
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
        const d = Math.hypot(i, j);
        if (d >= to || d < from || (d > 3 && i * lx + j * lz < d * wide) || n >= max || !this.grows(x + i, z + j)) continue;
        a[n * 2] = x + i; a[n * 2 + 1] = z + j; n++;
      }
      mesh.count = n; cell.clearUpdateRanges(); cell.addUpdateRange(0, n * 2); cell.needsUpdate = true;
    }
  }
}
