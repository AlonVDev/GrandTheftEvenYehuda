// Every car that stands or drives further away, drawn together in one go: public/cars/fleet.bin holds a light model of each kind.
import * as THREE from 'three';
import type { CarShape } from './carmodel.ts';
import { lit } from './lit.ts';

/** Metres that the largest stored number stands for. */
const REACH = 8;
interface Entry extends CarShape { points: number; faces: number; pos: number; nrm: number; col: number; idx: number }
export type FleetIndex = Record<string, Entry>;

export class Fleet {
  readonly mesh: THREE.BatchedMesh;
  /** The models of every kind, from the lightest to the finest. */
  private readonly shape = new Map<string, number[]>();
  private readonly is: { kind: string; level: number }[] = [];
  private readonly spare: number[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly size = new THREE.Vector3().setScalar(REACH);

  readonly index: FleetIndex;

  constructor(levels: { index: FleetIndex; data: ArrayBuffer }[], most: number, envMap: THREE.Texture, shadows: boolean) {
    this.index = levels[0].index;
    const all = levels.flatMap(({ index, data }) => Object.entries(index).map(([kind, k]) => [kind, k, data] as const));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.1, envMap, envMapIntensity: 0.9 });
    // Colours are stored as the eye sees them; the fourth number says what it is made of: paint, glass, metal or the rest.
    mat.onBeforeCompile = (s) => {
      lit(s);
      s.fragmentShader = 'varying vec2 vShine;\n' + s.fragmentShader.replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vShine.y; roughnessFactor = vShine.x;');
      s.vertexShader = 'varying vec2 vShine;\n' + s.vertexShader.replace('#include <color_vertex>', `vColor = vec4( pow( color.rgb, vec3( 2.2 ) ), 1. );
        #ifdef USE_BATCHING_COLOR
          vColor.rgb *= mix( vec3( 1. ), getBatchingColor( getIndirectIndex( gl_DrawID ) ).rgb, step( .9, color.a ) );
        #endif
        vShine = color.a > .9 ? vec2( .27, .3 ) : color.a > .5 ? vec2( .05, .1 ) : color.a > .2 ? vec2( .3, .7 ) : vec2( .75, 0. );`);
    };
    this.mesh = new THREE.BatchedMesh(most, all.reduce((n, [, k]) => n + k.points, 0), all.reduce((n, [, k]) => n + k.faces * 3, 0), mat);
    this.mesh.sortObjects = false; this.mesh.frustumCulled = false; this.mesh.castShadow = shadows; this.mesh.receiveShadow = true;
    const cast = this.mesh.onBeforeShadow;
    this.mesh.onBeforeShadow = (...a) => { this.swap(true); cast.apply(this.mesh, a); };
    this.mesh.onAfterShadow = () => this.swap(false);
    for (const [kind, k, data] of all) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Int16Array(data, k.pos, k.points * 4), 4, true));
      g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(data, k.nrm, k.points * 4), 4, true));
      g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(data, k.col, k.points * 4), 4, true));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(data, k.idx, k.faces * 3), 1));
      this.shape.set(kind, [...(this.shape.get(kind) ?? []), this.mesh.addGeometry(g)]);
    }
  }

  /** Returns the number of this car, or -1 when there is no room for another one. */
  add(kind: string, color: THREE.Color): number {
    let id = this.spare.pop();
    if (id === undefined) { if (this.mesh.instanceCount >= this.mesh.maxInstanceCount) return -1; id = this.mesh.addInstance(this.shape.get(kind)![0]); } else this.mesh.setGeometryIdAt(id, this.shape.get(kind)![0]);
    this.is[id] = { kind, level: 0 };
    this.mesh.setColorAt(id, color); this.mesh.setVisibleAt(id, true);
    return id;
  }

  place(id: number, at: THREE.Vector3, turn: THREE.Quaternion, size = 1) { this.mesh.setMatrixAt(id, this.m.compose(at, turn, this.size.setScalar(REACH * size))); }
  /** How fine a car is drawn: 0 the lightest model, 1 the next, and so on up to the finest there is. */
  level(id: number, wish: number) {
    const car = this.is[id], all = this.shape.get(car.kind)!, level = Math.min(wish, all.length - 1);
    if (level !== car.level) { car.level = level; this.mesh.setGeometryIdAt(id, all[level]); }
  }

  /** Shadows come from the lightest models: their outline is the same. */
  private swap(light: boolean) { this.is.forEach((c, id) => { if (c.level) this.mesh.setGeometryIdAt(id, this.shape.get(c.kind)![light ? 0 : c.level]); }); }
  show(id: number, on: boolean) { this.mesh.setVisibleAt(id, on); }
  drop(id: number) { this.mesh.setVisibleAt(id, false); this.spare.push(id); }
}
