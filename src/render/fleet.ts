// Every car that stands or drives further away, drawn together in one go: public/cars/fleet.bin holds a light model of each kind.
import * as THREE from 'three';
import type { CarShape } from './carmodel.ts';

/** Metres that the largest stored number stands for. */
const REACH = 8;
interface Entry extends CarShape { points: number; faces: number; pos: number; nrm: number; col: number; idx: number }
export type FleetIndex = Record<string, Entry>;

export class Fleet {
  readonly mesh: THREE.BatchedMesh;
  private readonly shape = new Map<string, number>();
  private readonly spare: number[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly size = new THREE.Vector3().setScalar(REACH);

  constructor(readonly index: FleetIndex, data: ArrayBuffer, most: number, envMap: THREE.Texture, shadows: boolean) {
    const all = Object.entries(index);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.1, envMap, envMapIntensity: 0.8 });
    // Colours are stored as the eye sees them; the fourth number says where the paint of this one car goes.
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <color_vertex>', `vColor = vec4( pow( color.rgb, vec3( 2.2 ) ), 1. );
        #ifdef USE_BATCHING_COLOR
          vColor.rgb *= mix( vec3( 1. ), getBatchingColor( getIndirectIndex( gl_DrawID ) ).rgb, color.a );
        #endif`);
    };
    this.mesh = new THREE.BatchedMesh(most, all.reduce((n, [, k]) => n + k.points, 0), all.reduce((n, [, k]) => n + k.faces * 3, 0), mat);
    this.mesh.sortObjects = false; this.mesh.frustumCulled = false; this.mesh.castShadow = shadows; this.mesh.receiveShadow = true;
    for (const [kind, k] of all) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Int16Array(data, k.pos, k.points * 4), 4, true));
      g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(data, k.nrm, k.points * 4), 4, true));
      g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(data, k.col, k.points * 4), 4, true));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(data, k.idx, k.faces * 3), 1));
      this.shape.set(kind, this.mesh.addGeometry(g));
    }
  }

  /** Returns the number of this car, or -1 when there is no room for another one. */
  add(kind: string, color: THREE.Color): number {
    let id = this.spare.pop();
    if (id === undefined) { if (this.mesh.instanceCount >= this.mesh.maxInstanceCount) return -1; id = this.mesh.addInstance(this.shape.get(kind)!); } else this.mesh.setGeometryIdAt(id, this.shape.get(kind)!);
    this.mesh.setColorAt(id, color); this.mesh.setVisibleAt(id, true);
    return id;
  }

  place(id: number, at: THREE.Vector3, turn: THREE.Quaternion, size = 1) { this.mesh.setMatrixAt(id, this.m.compose(at, turn, this.size.setScalar(REACH * size))); }
  show(id: number, on: boolean) { this.mesh.setVisibleAt(id, on); }
  drop(id: number) { this.mesh.setVisibleAt(id, false); this.spare.push(id); }
}
