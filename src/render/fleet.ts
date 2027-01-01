// Every car that stands or drives further away, drawn together in one go: public/cars/fleet.bin holds a light model of each kind.
import * as THREE from 'three';
import type { CarShape } from './carmodel.ts';
import type { Style } from './face.ts';
import { reshaped } from './fleetface.ts';
import { lit } from './lit.ts';
import { BEHIND_LAYER } from './rearview.ts';
import { Remake, type Sizes } from './remake.ts';

/** Metres that the largest stored number stands for. */
const REACH = 8;
interface Entry extends CarShape { points: number; faces: number; pos: number; nrm: number; col: number; idx: number }
export type FleetIndex = Record<string, Entry>;
export interface Made { base: string; sizes: Sizes; style: Style }

function stored(k: Entry, data: ArrayBuffer): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Int16Array(data, k.pos, k.points * 4), 4, true));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(data, k.nrm, k.points * 4), 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(data, k.col, k.points * 4), 4, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(data, k.idx, k.faces * 3), 1));
  return g;
}

export class Fleet {
  readonly mesh: THREE.BatchedMesh;
  /** The models of every kind, from the lightest to the finest. */
  private readonly shape = new Map<string, number[]>();
  private readonly is: { kind: string; level: number }[] = [];
  private readonly spare: number[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly size = new THREE.Vector3().setScalar(REACH);

  readonly index: FleetIndex;
  private readonly levels: { index: FleetIndex; data: ArrayBuffer }[];
  private readonly begun = new Map<string, number[]>();
  private readonly first: string;

  /** `book`: the cars that are made out of others; their light models come when the first of a kind is needed. */
  constructor(levels: { index: FleetIndex; data: ArrayBuffer }[], most: number, envMap: THREE.Texture, shadows: boolean, private readonly book: ReadonlyMap<string, Made>) {
    this.levels = levels; this.index = { ...levels[0].index }; this.first = Object.keys(this.index)[0];
    for (const [kind, { base, sizes }] of book) this.index[kind] = new Remake(base, sizes).frame(this.index[base]);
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
    // Room for these and for some out of the book; more is made when it is needed.
    const sum = (of: 'points' | 'faces') => Math.ceil(all.reduce((n, [, k]) => n + k[of], 0) * (book.size ? 1.8 : 1));
    this.mesh = new THREE.BatchedMesh(most, sum('points'), sum('faces') * 3, mat);
    this.mesh.sortObjects = false; this.mesh.frustumCulled = false; this.mesh.castShadow = shadows; this.mesh.receiveShadow = true;
    this.mesh.layers.enable(BEHIND_LAYER); const cast = this.mesh.onBeforeShadow;
    this.mesh.onBeforeShadow = (...a) => { this.swap(true); cast.apply(this.mesh, a); };
    this.mesh.onAfterShadow = () => this.swap(false);
    for (const [kind, k, data] of all) this.shape.set(kind, [...(this.shape.get(kind) ?? []), this.mesh.addGeometry(stored(k, data))]);
  }

  /** One light model more of a car out of the book, at most one in a frame; true when it has them all. The lightest keeps the lamps of the car it is made from. */
  ready(kind: string): boolean {
    if (this.shape.has(kind)) return true;
    const { base, sizes, style } = this.book.get(kind)!, done = this.begun.get(kind) ?? [], l = done.length, { index, data } = this.levels[l];
    done.push(this.put(reshaped(stored(index[base], data), new Remake(base, sizes), l ? style : null, this.index[kind], REACH))); this.begun.set(kind, done);
    if (done.length < this.levels.length) return false;
    this.begun.delete(kind); this.shape.set(kind, done); return true;
  }
  private of(kind: string): number[] { while (!this.ready(kind)); return this.shape.get(kind)!; }

  /** When there is no room, the kinds that nobody drives or parks go; if that is not enough there is more room. */
  private put(g: THREE.BufferGeometry): number {
    const m = this.mesh, points = g.getAttribute('position').count, corners = g.index!.count;
    if (m.unusedVertexCount < points || m.unusedIndexCount < corners) {
      const spare = new Set(this.spare), used = new Set(this.is.filter((_, id) => !spare.has(id)).map((c) => c.kind));
      for (const [kind, ids] of this.shape) if (this.book.has(kind) && !used.has(kind)) { for (const id of ids) m.deleteGeometry(id); this.shape.delete(kind); }
      m.optimize();
      const { count } = m.geometry.getAttribute('position'), corner = m.geometry.index!.count;
      if (m.unusedVertexCount < points + count / 5 || m.unusedIndexCount < corners + corner / 5) m.setGeometrySize(Math.ceil(count * 1.4) + points, Math.ceil(corner * 1.4) + corners);
    }
    return m.addGeometry(g);
  }

  /** Returns the number of this car, or -1 when there is no room for another one. */
  add(kind: string, color: THREE.Color): number {
    let id = this.spare.pop();
    if (id === undefined) { if (this.mesh.instanceCount >= this.mesh.maxInstanceCount) return -1; id = this.mesh.addInstance(this.of(kind)[0]); } else this.mesh.setGeometryIdAt(id, this.of(kind)[0]);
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
  /** The place it leaves must not hold on to a shape that may go. */
  drop(id: number) { this.mesh.setVisibleAt(id, false); const kind = this.first; this.is[id] = { kind, level: 0 }; this.mesh.setGeometryIdAt(id, this.shape.get(kind)![0]); this.spare.push(id); }
}
