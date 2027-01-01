// What people wear when it is cold or hot: a jacket over shirt and arms, or trousers that end above the knee. Worked out in the shader of the
// clothes they already have, from the bones that move them: no other model and no other draw call. All of them are made-up people.
import * as THREE from 'three';
import { lit } from './lit.ts';

/** °C in the street, the same for everybody. */
const air = { value: 22 };
export const dressFor = (warm: number) => { air.value = warm; };

/** Jacket colour, whether it is quilted, below how many °C it is put on, and above how many shorts are (999: never). */
export interface Outfit { jacket: string; quilted: boolean; cold: number; shorts: number; skin: string }
const OUTFITS: Outfit[] = [
  { jacket: '#27303c', quilted: true, cold: 18, shorts: 999, skin: '#b07c5c' }, { jacket: '#8c3b35', quilted: false, cold: 19, shorts: 25, skin: '#bd8c6c' },
  { jacket: '#3d4433', quilted: true, cold: 16, shorts: 24, skin: '#a87452' }, { jacket: '#c9b79a', quilted: false, cold: 20, shorts: 999, skin: '#bd8c6c' },
  { jacket: '#1d1f23', quilted: false, cold: 17, shorts: 999, skin: '#b07c5c' }, { jacket: '#5c6f86', quilted: true, cold: 19, shorts: 26, skin: '#bd8c6c' },
  { jacket: '#4a3628', quilted: false, cold: 15, shorts: 999, skin: '#b07c5c' }, { jacket: '#6d2f4a', quilted: true, cold: 19, shorts: 27, skin: '#bd8c6c' },
];
/** The player's own. */
export const MINE: Outfit = { jacket: '#2b3a4d', quilted: true, cold: 16, shorts: 999, skin: '#b07c5c' };

// Places in the skeleton, the same in every file of tools/export: spine 1, chest 2, upper arms 4 and 7, lower arms 5 and 8, shins 11 and 14.
const WEIGHTS = /* glsl */ `varying vec3 vWorn; varying vec3 vCut; uniform float uAir; uniform vec2 uWhen;
vec2 worn(vec4 j, vec4 w){ vec2 s = vec2(0.); for(int i = 0; i < 4; i++){ int b = int(j[i]+.5); if(b == 1 || b == 2 || b == 4 || b == 5 || b == 7 || b == 8) s.x += w[i]; if(b == 11 || b == 14) s.y += w[i]; } return s; }`;

/** Teach the materials of one person's file to wear it. `who` counts the people, so that they differ. */
export function clothe(model: THREE.Object3D, who: number, outfit = OUTFITS[who % OUTFITS.length]) {
  const done = new Set<THREE.Material>(), when = { value: new THREE.Vector2(outfit.cold, outfit.shorts) }, jacket = { value: new THREE.Color(outfit.jacket) }, skin = { value: new THREE.Color(outfit.skin) }, quilt = { value: outfit.quilted ? 1 : 0 };
  model.traverse((o) => {
    const mat = (o as THREE.SkinnedMesh).material as THREE.Material | undefined;
    if (!mat || done.has(mat) || !/^(body|head)$/.test(mat.name)) return;
    done.add(mat);
    const cloth = mat.name === 'body' ? '1.' : '0.';
    mat.onBeforeCompile = (s) => {
      lit(s); Object.assign(s.uniforms, { uAir: air, uWhen: when, uJacket: jacket, uSkin: skin, uQuilt: quilt });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + WEIGHTS).replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec2 k = worn(skinIndex,skinWeight)/max(.01,dot(skinWeight,vec4(1.))); float cold = step(uAir,uWhen.x), hot = step(uWhen.y,uAir)*${cloth}; vWorn = vec3(k.x*cold,k.y*hot,0.); vCut = position;
          transformed += normal*(.017*smoothstep(.45,.75,vWorn.x)-.014*smoothstep(.55,.85,vWorn.y)); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorn; varying vec3 vCut; uniform vec3 uJacket, uSkin; uniform float uQuilt;').replace('#include <map_fragment>', `#include <map_fragment>
        float coat = step(.55,vWorn.x);
        if(coat > .5){
          // Seams of a quilted jacket every seven centimetres, the zip in front, and a darker band at the hem.
          float seam = abs(fract(vCut.y/.07)-.5)*2., fold = .9+.12*sin(vCut.y*31.+sin(vCut.x*23.)*2.+vCut.z*17.);
          vec3 c = uJacket*fold*mix(1.,.55+.5*smoothstep(0.,.35,1.-seam),uQuilt); if(vCut.z > 0. && abs(vCut.x) < .007) c *= .35;
          diffuseColor.rgb = c*(1.-.35*smoothstep(.66,.58,vWorn.x)); }
        if(vWorn.y > .62) diffuseColor.rgb = uSkin*(.93+.07*sin(vCut.y*19.));`);
    };
    mat.customProgramCacheKey = () => 'worn' + cloth; mat.needsUpdate = true;
  });
}

/** Umbrellas of everybody in the street, in one draw call. */
export class Umbrellas {
  private readonly mesh: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly one = new THREE.Vector3(1, 1, 1);
  private n = 0;
  constructor(scene: THREE.Scene, most: number) {
    const pos: number[] = [], col: number[] = [], RIBS = 8, R = 0.52, HIGH = 0.78, add = (v: number[][], c: number) => { for (const p of v) { pos.push(...p); col.push(c, c, c); } };
    // Eight sails between ribs that bend down; each hangs a little between two ribs.
    const at = (k: number, r: number) => { const a = (k / RIBS) * Math.PI * 2; return [Math.cos(a) * r * R, HIGH - 0.2 * r * r, Math.sin(a) * r * R]; };
    const sag = (k: number, r: number) => { const a = at(k, r), b = at(k + 1, r); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.012 * r, (a[2] + b[2]) / 2]; };
    for (let k = 0; k < RIBS; k++) for (const [r0, r1] of [[0, 0.5], [0.5, 1]]) for (const [a, b] of [[at, sag], [sag, at]] as const) {
      const p = a === at ? k : k, q = b === at ? k + 1 : k, A = a(p, r0), B = a(p, r1), C = b(q, r1), D = b(q, r0); add([A, C, B, A, D, C], 1);
    }
    for (let k = 0; k < 4; k++) { const c = (i: number, y: number) => [Math.cos((i * Math.PI) / 2) * 0.007, y, Math.sin((i * Math.PI) / 2) * 0.007]; add([c(k, -0.08), c(k, HIGH + 0.05), c(k + 1, HIGH + 0.05), c(k, -0.08), c(k + 1, HIGH + 0.05), c(k + 1, -0.08)], 0.05); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide }), most);
    this.mesh.name = 'umbrellas'; this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.count = 0; this.mesh.visible = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const tones = ['#1b1d22', '#22314e', '#7c1f28', '#1b1d22', '#3b5a4a', '#c8a23a', '#8fa6b8'].map((c) => new THREE.Color(c)); for (let i = 0; i < most; i++) this.mesh.setColorAt(i, tones[i % tones.length]);
    scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  /** One held in a hand, leaning `lean` radians the way its owner goes. */
  held(hand: THREE.Vector3, heading: number, lean: number) { if (this.n < this.mesh.instanceMatrix.count) this.mesh.setMatrixAt(this.n++, this.m.compose(hand, this.q.setFromEuler(this.e.set(lean, heading, 0, 'YXZ')), this.one)); }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (this.n) this.mesh.instanceMatrix.needsUpdate = true; }
}
