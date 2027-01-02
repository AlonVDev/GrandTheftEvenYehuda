// What people wear when it is cold or hot: a jacket over shirt and arms. Worked out in the shader of the
// clothes they already have, from the bones that move them: no other model and no other draw call. All of them are made-up people.
import * as THREE from 'three';

/** °C in the street, the same for everybody. */
const air = { value: 22 };
export const dressFor = (warm: number) => { air.value = warm; };

/** Jacket colour, whether it is quilted, and below how many °C it is put on. */
export interface Outfit { jacket: string; quilted: boolean; cold: number }
const OUTFITS: Outfit[] = [
  { jacket: '#27303c', quilted: true, cold: 18 }, { jacket: '#8c3b35', quilted: false, cold: 19 },
  { jacket: '#3d4433', quilted: true, cold: 16 }, { jacket: '#c9b79a', quilted: false, cold: 20 },
  { jacket: '#1d1f23', quilted: false, cold: 17 }, { jacket: '#5c6f86', quilted: true, cold: 19 },
  { jacket: '#4a3628', quilted: false, cold: 15 }, { jacket: '#6d2f4a', quilted: true, cold: 19 },
];
/** The player's own. */
export const MINE: Outfit = { jacket: '#2b3a4d', quilted: true, cold: 16 };

// Places in the skeleton, the same in every file of tools/export: spine 1, chest 2, upper arms 4 and 7, lower arms 5 and 8.
export const JACKET_POINT_HEAD = /* glsl */ `varying vec2 vWorn; uniform float uAir; uniform float uWhen, uCuff;
float worn(vec4 j, vec4 w){ float s = 0.; for(int i = 0; i < 4; i++){ int b = int(j[i]+.5); if(b == 1 || b == 2 || b == 4 || b == 5 || b == 7 || b == 8) s += w[i]; } return s; }
float armed(vec4 j, vec4 w){ float s = 0.; for(int i = 0; i < 4; i++){ int b = int(j[i]+.5); if(b >= 4 && b <= 9) s += w[i]; } return s; }`;
/** Moves the point `p`, in metres: a jacket is thicker than a shirt. */
export const JACKET_POINT = /* glsl */ `vWorn = vec2(0.); float k = worn(skinIndex,skinWeight)/max(.01,dot(skinWeight,vec4(1.))); float cold = step(uAir,uWhen);
// A sleeve ends in a straight line above the wrist, not where the bones happen to take over from each other.
if(armed(skinIndex,skinWeight) > .5*dot(skinWeight,vec4(1.)) && p.y < uCuff+.12) k = clamp(.55+(p.y-uCuff)/.08,0.,1.);
#ifdef USE_MAP
float part = (mapTransform*vec3(uv,1.)).x;
// All of a shirt down to the hips is under the jacket, not only what hangs on the spine.
vWorn.y = cold*step(1.,part)*step(part,2.); k = max(k,vWorn.y*smoothstep(-.84,-.76,p.y-uMouth.x));
#endif
vWorn.x = k*cold; p += normal*(.017*smoothstep(.45,.75,vWorn.x));`;
export const JACKET_HEAD = 'varying vec2 vWorn; uniform vec3 uJacket; uniform float uQuilt;';
export const JACKET_COLOR = /* glsl */ `float coat = vWorn.y > .5 ? step(uMouth.x-.80,vAt.y) : step(.55,vWorn.x);
if(coat > .5){
  // Seams of a quilted jacket every seven centimetres, the zip in front, and a darker band at the hem.
  float seam = abs(fract(vAt.y/.07)-.5)*2., fold = .9+.12*sin(vAt.y*31.+sin(vAt.x*23.)*2.+vAt.z*17.);
  vec3 c = uJacket*fold*mix(1.,(.84+.2*sqrt(1.-seam*seam))*(.6+.4*smoothstep(0.,.09,1.-seam)),uQuilt); if(vAt.z > 0. && abs(vAt.x) < .004) c *= .45;
  diffuseColor.rgb = c*(vWorn.y > .5 ? 1.-.3*smoothstep(.022,.016,vAt.y-uMouth.x+.80) : 1.-.35*smoothstep(.66,.58,vWorn.x)); }`;
/** The values one person's jacket needs. */
export const jacket = (o: Outfit, woman: boolean) => ({ uCuff: { value: woman ? 0.905 : 0.89 }, uAir: air, uWhen: { value: o.cold }, uJacket: { value: new THREE.Color(o.jacket) }, uQuilt: { value: o.quilted ? 1 : 0 } });
export const outfitOf = (who: number) => OUTFITS[who % OUTFITS.length];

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
