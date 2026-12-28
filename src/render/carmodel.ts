// Turns a car file into few draw calls: parts of one material are joined, four wheels share one shape.
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bake } from './assets.ts';

export interface CarShape {
  wheels: Record<'fl' | 'fr' | 'rl' | 'rr', [number, number, number]>;
  tireR: number; bb: [number, number, number, number, number, number]; eye: [number, number, number];
}

/** The sizes of a car that is drawn a little smaller or larger than its file. */
export function grown(s: CarShape, by: number): CarShape {
  const all = <T extends number[]>(v: T) => v.map((n) => n * by) as T;
  return { wheels: { fl: all(s.wheels.fl), fr: all(s.wheels.fr), rl: all(s.wheels.rl), rr: all(s.wheels.rr) }, tireR: s.tireR * by, bb: all(s.bb), eye: all(s.eye) };
}

const WHITE = [1, 1, 1], CHANNEL = { day: 3, tail: 5, brake: 6, reverse: 7 };

export class CarModel {
  readonly group = new THREE.Group();
  readonly shape: CarShape;
  private readonly paint: THREE.MeshPhysicalMaterial;
  private readonly wheel: THREE.InstancedMesh[] = [];
  private readonly glow: { value: THREE.Vector4 } = { value: new THREE.Vector4(1, 0.25, 0, 0) };
  private readonly m = new THREE.Matrix4();
  private readonly spin = new THREE.Quaternion();
  private readonly turn = new THREE.Quaternion();
  private readonly at = new THREE.Vector3();
  private readonly size: THREE.Vector3;
  private static readonly X = new THREE.Vector3(1, 0, 0);
  private static readonly Y = new THREE.Vector3(0, 1, 0);

  constructor(gltf: GLTF, color: THREE.ColorRepresentation, detail: 'full' | 'far', envMap: THREE.Texture, private readonly scale = 1) {
    const file = gltf.parser.json as { extras?: CarShape; asset?: { extras?: CarShape } };
    this.shape = grown((file.extras ?? file.asset?.extras)!, scale);
    this.group.scale.setScalar(scale);
    // Wheels are stored with a radius of one.
    this.size = new THREE.Vector3().setScalar(this.shape.tireR / scale);
    gltf.scene.updateMatrixWorld(true);
    const paint = this.paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.03, vertexColors: true, envMap, envMapIntensity: 0.85 });
    // Plain parts (rubber, plastic, metal) differ only in colour: one material, colour in the points.
    const plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), bright = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.8, envMap });
    const glass = new THREE.MeshStandardMaterial({ color: 0x0c1114, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.6, envMap, envMapIntensity: 1.1 });
    const lens = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.04, transparent: true, opacity: 0.35, envMap, depthWrite: false });
    const groups = new Map<THREE.Material, THREE.BufferGeometry[]>(), wheels = new Map<THREE.Material, THREE.BufferGeometry[]>(), lamps = this.lampMaterial();
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const far = o.name.startsWith('far_'), name = o.name.replace(/^far_/, ''), src = mesh.material as THREE.MeshStandardMaterial;
      if (detail === 'full' ? far : !far && gltf.scene.getObjectByName('far_' + name)) return;
      const textured = !!src.map;
      const mat = name.startsWith('body_paint') ? paint : name === 'glass_win' ? glass : name.startsWith('glass_x') ? lens : name.startsWith('body_lampx') ? lamps : textured ? src : src.metalness > 0.5 ? bright : plain;
      const g = bake(mesh, gltf.scene), c = mat === paint || textured ? WHITE : src.color.toArray();
      if (mat !== lamps) tint(g, c);
      if (!textured && mat !== lamps) g.deleteAttribute('uv');
      if (textured) g.deleteAttribute('color');
      const into = name.startsWith('wheel_') ? wheels : groups;
      into.set(mat, [...(into.get(mat) ?? []), g]);
    });
    for (const [mat, list] of groups) {
      const mesh = new THREE.Mesh(merge(list), mat);
      // The cabin, lamps and trim lie inside the shadow of the body.
      mesh.castShadow = mat === paint || mat === plain; mesh.receiveShadow = mat !== glass;
      if (mat === glass) mesh.renderOrder = 1; if (mat === lens) mesh.renderOrder = 2;
      this.group.add(mesh);
    }
    for (const [mat, list] of wheels) {
      const mesh = new THREE.InstancedMesh(merge(list), mat, 4);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
      this.wheel.push(mesh); this.group.add(mesh);
    }
  }

  /** drop: how far the wheel hangs below its place in the file; steer and roll in radians. */
  setWheel(i: number, key: keyof CarShape['wheels'], drop: number, steer: number, roll: number) {
    const [x, y, z] = this.shape.wheels[key], left = x > 0;
    this.turn.setFromAxisAngle(CarModel.Y, steer + (left ? 0 : Math.PI));
    this.spin.setFromAxisAngle(CarModel.X, left ? roll : -roll);
    this.m.compose(this.at.set(x, y - drop, z).divideScalar(this.scale), this.turn.multiply(this.spin), this.size);
    for (const w of this.wheel) { w.setMatrixAt(i, this.m); w.instanceMatrix.needsUpdate = true; }
  }

  setPaint(color: number) { this.paint.color.set(color); }
  setLamps(brake: boolean, reverse: boolean) { this.glow.value.z = brake ? 1 : 0; this.glow.value.w = reverse ? 1 : 0; }

  private lampMaterial(): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 });
    m.defines = { USE_UV: '' };
    m.onBeforeCompile = (s) => {
      s.uniforms.glow = this.glow;
      s.fragmentShader = 'uniform vec4 glow;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float c = floor(vUv.x+.5); float on = c == ${CHANNEL.day}. ? glow.x : c == ${CHANNEL.tail}. ? glow.y : c == ${CHANNEL.brake}. ? glow.z : c == ${CHANNEL.reverse}. ? glow.w : 0.; totalEmissiveRadiance += diffuseColor.rgb*on*2.2; }`);
    };
    return m;
  }
}

function tint(g: THREE.BufferGeometry, [r, gr, b]: number[]) {
  const n = g.getAttribute('position').count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([r, gr, b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
}

/** Join geometries whose attribute types may differ: everything becomes plain floats first. */
function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (list.length === 1) return list[0];
  for (const g of list) for (const [k, a] of Object.entries(g.attributes)) {
    const f = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) f[i * a.itemSize + j] = a.getComponent(i, j);
    g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize));
  }
  const out = mergeGeometries(list);
  if (!out) throw new Error('car parts do not fit together: ' + list.map((g) => Object.keys(g.attributes)).join(' | '));
  return out;
}
