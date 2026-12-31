// The inside of houses on screen. The light in a room was worked out when the house was built (world/home/light.ts); here it gets
// the colour of the hour, the sun falls through the windows, and smooth floors mirror them.
import * as THREE from 'three';
import type { BuiltHome } from '../world/home/home.ts';
import { FEEL, LOOKS } from '../world/home/paint.ts';
import { INDOOR, LIGHT } from './light.ts';
import { looks } from './looks.ts';

const LOOK = { day: 1.8, warm: [1.03, 1, 0.94], lamp: 1.05, lampColor: '#ffe0b8', sun: 0.42, glow: 2.6 };

const VERTEX = /* glsl */ `
attribute vec4 aCol, aLight; attribute vec3 aMap; varying vec4 vCol, vLight; varying vec3 vMap, vAt, vN;
void main(){ vCol = aCol; vLight = aLight; vMap = aMap; vAt = position; vN = normal; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`;
const N = LOOKS.length, list = (f: (k: (typeof LOOKS)[number]) => number) => LOOKS.map((k) => f(k).toFixed(5)).join();
const FRAGMENT = (most: number, fine: boolean) => /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray tLook; uniform vec3 uDay, uLamp, uSun, uToSun; uniform float uOn; uniform vec4 uWin[${most}], uPane[${most}]; uniform float uOpen[${most}]; uniform int uCount;
varying vec4 vCol, vLight; varying vec3 vMap, vAt, vN;
/** Where a ray meets the window: 1 in the middle of the glass, 0 beside it. */
float through(int i, vec3 d, float soft){
  vec4 w = uWin[i], p = uPane[i]; float n = d.x*p.x+d.z*p.y; if(n > -.02) return 0.;
  vec3 to = w.xyz-vAt; float t = (to.x*p.x+to.z*p.y)/n; if(t < 0.) return 0.;
  vec3 h = d*t-to; float a = abs(-h.x*p.y+h.z*p.x), b = abs(h.y), s = .012+soft*t;
  float bar = w.w > .5 ? smoothstep(.02,.03+s,a) : 1.;
  return (1.-smoothstep(w.w-s,w.w+s,a))*(1.-smoothstep(p.z-s,p.z+s,b))*bar;
}
void main(){
  vec3 n = normalize(vN), c = vCol.rgb*vCol.rgb; int k = int(vMap.z+.5);
  float size[${N}] = float[${N}](${list((k) => FEEL[k].size)}), pile[${N}] = float[${N}](${list((k) => (FEEL[k].cloth ? 1 : 0))});
  vec2 at = vMap.xy*size[k]; vec4 look = texture(tLook,vec3(at,float(k)));
  c *= look.rgb*(k == 9 ? 1. : 1.25);
  vec3 light = uDay*(vLight.x*2.)+uLamp*(vLight.y*2.*uOn), sun = vec3(0.), sky = vec3(0.), see = normalize(vAt-cameraPosition), flat_ = n;
${fine ? `  // Threads, grain and folds stand out: the surface turns with the height in the picture, most where the window's light comes from the side.
  float deep[${N}] = float[${N}](${list((k) => FEEL[k].deep / 1000)}), d = deep[k];
  if(d > 0.){
    vec2 ax = dFdx(at), ay = dFdy(at); vec3 px = dFdx(vAt), py = dFdy(vAt), r1 = cross(py,n), r2 = cross(n,px); float det = dot(px,r1);
    float hx = (texture(tLook,vec3(at+ax,float(k))).a-look.a)*d, hy = (texture(tLook,vec3(at+ay,float(k))).a-look.a)*d;
    n = normalize(abs(det)*n-sign(det)*(hx*r1+hy*r2)+n*1e-12);
    vec3 from = vec3(.12,.5,.2); for(int i = 0; i < uCount; i++){ if(abs(uPane[i].w-vLight.z*255.) > .5) continue; vec3 to = uWin[i].xyz-vAt; from += to/(dot(to,to)+.3)*1.4; }
    light *= clamp(1.+dot(n-flat_,normalize(from))*1.5,.45,1.7);
  }` : ''}
  // The pile of cloth catches the light at its rim.
  c *= 1.+pile[k]*.4*pow(1.-max(dot(-see,flat_),0.),3.);
  float up = dot(n,uToSun), gloss = vCol.a; vec3 back = reflect(see,n);
  for(int i = 0; i < uCount; i++){
    if(abs(uPane[i].w-vLight.z*255.) > .5) continue;
    if(up > 0. && uOpen[i] > 0.) sun += through(i,uToSun,.006)*uOpen[i]*up;
    if(gloss > .1) sky += through(i,back,.05);
  }
  vec3 col = c*(light+uSun*sun);
  if(gloss > .02){
    float f = gloss > .95 ? .82 : gloss*(.07+.75*pow(1.-max(dot(-see,n),0.),4.));
    vec3 room = (uDay*vLight.x*2.+uLamp*vLight.y*2.*uOn)*mix(vec3(.42,.38,.33),vec3(.85,.84,.8),smoothstep(-.6,.5,back.y));
    col = mix(col, room+uDay*sky*1.1, f);
  }
  col += c*vLight.a*${LOOK.glow.toFixed(1)}*(.12+.88*uOn);
  gl_FragColor = vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const SOFT_V = 'attribute vec2 aAt; varying vec2 vUv; void main(){ vUv = aAt; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }';
const SOFT_F = 'varying vec2 vUv; void main(){ vec2 d = smoothstep(vec2(1.),vec2(.55),abs(vUv)); gl_FragColor = vec4(0.,0.,0.,.42*d.x*d.y); }';

/** Metres from the floor to the eye. */
const EYE = 1.6;
export interface RoomView { group: THREE.Group; inside: THREE.BufferGeometry; storeys: number[]; base: number; storey: number; suns: Float32Array; /** Whether the sun reaches each window, 0 or 1. */ open: Float32Array; dispose(): void }

export class Rooms {
  private readonly most: number;
  private readonly material: THREE.ShaderMaterial;
  private readonly soft = new THREE.ShaderMaterial({ vertexShader: SOFT_V, fragmentShader: SOFT_F, transparent: true, depthWrite: false });
  private readonly order: number[] = [];
  private readonly warm = new THREE.Color(...(LOOK.warm as [number, number, number]));

  constructor(private readonly scene: THREE.Scene, private readonly phone: boolean) {
    this.most = phone ? 8 : 16;
    const list = () => Array.from({ length: this.most }, () => new THREE.Vector4());
    this.material = new THREE.ShaderMaterial({ glslVersion: null, vertexShader: VERTEX, fragmentShader: FRAGMENT(this.most, !phone), uniforms: { tLook: { value: null }, uDay: { value: new THREE.Color() }, uLamp: { value: new THREE.Color(LOOK.lampColor).multiplyScalar(LOOK.lamp) }, uSun: { value: new THREE.Color() }, uToSun: { value: LIGHT.toSun }, uOn: { value: 0 }, uWin: { value: list() }, uPane: { value: list() }, uOpen: { value: new Float32Array(this.most) }, uCount: { value: 0 } } });
  }

  add(b: BuiltHome): RoomView {
    this.material.uniforms.tLook.value ??= looks(this.phone);
    const g = new THREE.BufferGeometry(), s = b.inside, put = (k: string, a: Float32Array | Int8Array | Uint8Array, n: number, norm: boolean) => g.setAttribute(k, new THREE.BufferAttribute(a, n, norm));
    put('position', s.pos, 3, false); put('normal', s.nrm, 4, true); put('aCol', s.col, 4, true); put('aMap', s.map, 3, false); put('aLight', s.light, 4, true); g.setIndex(new THREE.BufferAttribute(s.idx, 1)); g.computeBoundingSphere();
    const f = new THREE.BufferGeometry(), n = b.shadows.length / 5, pos = new Float32Array(n * 3), at = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { pos.set(b.shadows.subarray(i * 5, i * 5 + 3), i * 3); at.set(b.shadows.subarray(i * 5 + 3, i * 5 + 5), i * 2); }
    f.setAttribute('position', new THREE.BufferAttribute(pos, 3)); f.setAttribute('aAt', new THREE.BufferAttribute(at, 2)); f.computeBoundingSphere();
    const group = new THREE.Group(), room = new THREE.Mesh(g, this.material), soft = new THREE.Mesh(f, this.soft); room.name = 'rooms'; soft.name = 'room shadows';
    for (const m of [room, soft]) { m.matrixAutoUpdate = false; group.add(m); }
    group.visible = false; this.scene.add(group);
    return { group, inside: g, storeys: b.storeys, base: b.base, storey: b.storey, suns: b.suns, open: new Float32Array(b.suns.length / 9).fill(1), dispose: () => { this.scene.remove(group); g.dispose(); f.dispose(); } };
  }

  /** Before a picture in which a house can be seen into: the hour, and the windows near the eye. */
  update(v: RoomView, eye: THREE.Vector3) {
    // Furniture of a storey the eye is not on is left out; half way up the stairs both are there.
    const on = (k: number) => Math.abs(eye.y - v.base - k * v.storey - EYE) < v.storey * 0.7, ends = v.storeys; let last = 1; for (let k = 1; k < ends.length - 1; k++) if (on(k)) last = k + 1;
    const from = on(0) || eye.y < v.base ? 0 : ends[0]; v.inside.setDrawRange(from, ends[last] - from);
    const u = this.material.uniforms, w = v.suns, order = this.order, away = (i: number) => Math.hypot(w[i * 9] - eye.x, (w[i * 9 + 1] - eye.y) * 3, w[i * 9 + 2] - eye.z);
    (u.uDay.value as THREE.Color).copy(INDOOR.day).multiplyScalar(LOOK.day).multiply(this.warm); (u.uSun.value as THREE.Color).copy(INDOOR.sun).multiplyScalar(LOOK.sun); u.uOn.value = INDOOR.lamps;
    order.length = 0; for (let i = 0; i < w.length / 9; i++) order.push(i);
    if (order.length > this.most) order.sort((a, b) => away(a) - away(b));
    const n = (u.uCount.value = Math.min(order.length, this.most)); this.material.uniformsNeedUpdate = true;
    for (let i = 0; i < n; i++) { const k = order[i], o = k * 9; (u.uWin.value as THREE.Vector4[])[i].set(w[o], w[o + 1], w[o + 2], w[o + 5]); (u.uPane.value as THREE.Vector4[])[i].set(w[o + 3], w[o + 4], w[o + 6], w[o + 7]); (u.uOpen.value as Float32Array)[i] = v.open[k]; }
  }
}
