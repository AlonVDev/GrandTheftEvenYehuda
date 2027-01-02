// The inside of houses on screen. The light in a room was worked out when the house was built (world/home/light.ts); here it gets
// the colour of the hour, the sun falls through the windows, and smooth floors mirror them.
import * as THREE from 'three';
import type { BuiltHome } from '../world/home/home.ts';
import { FEEL, LOOKS, type Soaked } from '../world/home/paint.ts';
import { INDOOR, LIGHT } from './light.ts';
import { roomLight } from './lit.ts';
import { looks } from './looks.ts';

const LOOK = { day: 2.2, warm: [1.03, 1, 0.94], lamp: 1.05, lampColor: '#ffe0b8', /** Shops of the mall have whiter lamps than homes. */ lampWhite: '#fff3e6', sun: 0.42, glow: 2.6, /** The patch of sun on the floor as a lamp, and dust in its beams. */ bounce: 0.22, dust: 0.075 };

const VERTEX = /* glsl */ `
attribute vec4 aCol, aLight; attribute vec3 aMap; varying vec4 vCol, vLight; varying vec3 vMap, vAt, vN;
void main(){ vCol = aCol; vLight = aLight; vMap = aMap; vAt = position; vN = normal; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`;
const N = LOOKS.length, list = (f: (k: (typeof LOOKS)[number]) => number) => LOOKS.map((k) => f(k).toFixed(5)).join();
const BULBS = 6;
/** Whether something stands between a place and a light: the cubes of world/home/blocks.ts, looked through along a cone as wide as the light looks from there, and whoever is in the house, as an upright capsule. */
const SHADES = /* glsl */ `
uniform sampler3D tBlocks; uniform vec4 uFrame, uBody, uFrom; uniform vec3 uCubes; uniform vec4 uBulb[${BULBS}]; uniform int uBulbs;
float seen(vec3 at, vec3 n, vec3 d, float far, float wide){
  float cell = uFrom.w, open1 = 1.;
  if(uCubes.x > 0.){
    vec3 a = at+n*cell*1.7, w = vec3(a.x-uFrame.x,-a.z-uFrame.y,a.y), p = vec3(w.x*uFrame.z+w.y*uFrame.w,w.y*uFrame.z-w.x*uFrame.w,w.z)-uFrom.xyz, e = vec3(d.x*uFrame.z-d.z*uFrame.w,-d.z*uFrame.z-d.x*uFrame.w,d.y);
    float t = cell*(1.+.16*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))));
    for(int i = 0; i < 16; i++){ if(t > far-.15 || open1 < .03) break; float r = max(t*wide*2.,cell), l = log2(r/cell); open1 *= 1.-min(1.,textureLod(tBlocks,(p+e*t)/uCubes,l).r*(1.15+l*1.1)); t += r*.95; }
  }
  if(uBody.w > 0.){
    // The nearest the ray comes to the middle line of the body.
    vec3 q = at-uBody.xyz; float dd = dot(d.xz,d.xz), t = dd > 1e-4 ? clamp(-dot(q.xz,d.xz)/dd,0.,far) : 0.; float y = q.y+d.y*t, off = length(vec2(length(q.xz+d.xz*t),max(max(.2-y,y-1.62),0.))), soft = .05+t*wide;
    if(t > .02) open1 *= mix(1.,smoothstep(-soft,soft,off-.2),uBody.w);
  }
  return open1;
}
`;
/** Takes from the light of a place, which was summed up without furniture, what the furniture hides of each window and lamp. The sums are those of world/home/light.ts. */
const HIDDEN = /* glsl */ `  {
    float day = vLight.x*2., lamp = vLight.y*2., d0 = day, l0 = lamp;
    for(int i = 0; i < uCount; i++){ if(abs(uPane[i].w-vLight.z*255.) > .5 || (uPane[i].x == 0. && uPane[i].y == 0.)) continue; vec3 to = uWin[i].xyz-vAt; float d2 = dot(to,to)+.02, d1 = sqrt(d2), area = 4.*uWin[i].w*uPane[i].z, b = -(to.x*uPane[i].x+to.z*uPane[i].y)/d1;
      if(b <= 0. || abs(to.y) > 3.) continue; float part = 1.15*area*b*max(0.,dot(to,flat_)/d1*.85+.15)/(3.14159*(d2+area)); if(part > .02) day -= part*(1.-seen(vAt,flat_,to/d1,d1,.2)); }
    if(uOn > .01) for(int i = 0; i < uBulbs; i++){ if(abs(uBulb[i].w-vLight.z*255.) > .5) continue; vec3 to = uBulb[i].xyz-vAt; float d2 = dot(to,to)+.15, d1 = sqrt(d2), part = 1.5*max(0.,dot(to,flat_)/d1*.9+.1)/(d2+1.); if(part > .02) lamp -= part*(1.-seen(vAt,flat_,normalize(to),d1,.09)); }
    // Some light always finds its way round.
    vec3 had = uDay*d0+uLamp*(l0*uOn); light *= (uDay*max(day,d0*.3)+uLamp*(max(lamp,l0*.3)*uOn))/max(had,vec3(1e-4));
    // Light that has bounced around comes from all sides: less of it reaches under a table and behind a sofa.
    light *= .42+.58*seen(vAt,flat_,flat_,1.1,.5)*(.55+.45*seen(vAt,flat_,normalize(flat_+vec3(.8,.35,.5)),1.,.4));
  }
`;
const DEEPEST = [LOOKS.indexOf('cladding'), LOOKS.indexOf('slats')];
/** Stones and battens on a wall stand out of it: the eye's ray is followed to where it meets them. */
const SUNK = /* glsl */ `  if(k == ${DEEPEST[0]} || k == ${DEEPEST[1]}){
    float most = k == ${DEEPEST[0]} ? ${(FEEL.cladding.deep / 1000).toFixed(3)} : ${(FEEL.slats.deep / 1000).toFixed(3)}; vec2 ax = dFdx(at), ay = dFdy(at); vec3 px = dFdx(vAt), py = dFdy(vAt), r1 = cross(py,n), r2 = cross(n,px); float det = dot(px,r1), into = -dot(normalize(vAt-cameraPosition),n);
    if(abs(det) > 1e-12 && into > .02){
      vec3 tx = (ax.x*r1+ay.x*r2)/det, ty = (ax.y*r1+ay.y*r2)/det, e = normalize(vAt-cameraPosition)*most/max(into,.2); vec2 run = vec2(dot(e,tx),dot(e,ty)); float a = 0., gap = 0.;
      for(int i = 0; i <= 12; i++){ a = float(i)/12.; float g = 1.-textureGrad(tLook,vec3(at+run*a,float(k)),ax,ay).a-a; if(g <= 0.){ if(i > 0) a -= -g/max(gap-g,1e-5)/12.; break; } gap = g; }
      at += run*a; dent = mix(1.,.5,smoothstep(.3,.9,a));
    }
  }
`;
/** Dust in the air shows where the sun comes in. */
const BEAMS = /* glsl */ `  { vec3 way = vAt-cameraPosition; float len = length(way), upto = min(len,9.), start = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), sum = 0.; way /= len;
    for(int i = 0; i < uCount; i++){ if(uOpen[i] <= 0. || abs(uPane[i].w-vLight.z*255.) > .5) continue; for(int j = 0; j < 10; j++) sum += through(i,cameraPosition+way*upto*(float(j)+start)/10.,uToSun,uPane[i].x == 0. && uPane[i].y == 0. ? .25 : .03)*uOpen[i]*(uPane[i].x == 0. && uPane[i].y == 0. ? .3 : 1.); }
    float to = max(dot(way,uToSun),0.); col += uSun*(sum*upto/10.*${LOOK.dust}*(.6+1.6*to*to*to)); }
`;
const WHITE = new THREE.Color(1, 1, 1);
const FRAGMENT = (most: number, fine: boolean) => /* glsl */ `
precision highp sampler2DArray; precision highp sampler3D;
uniform sampler2DArray tLook; uniform vec3 uDay, uLamp, uSun, uToSun; uniform float uOn, uFloor; uniform vec4 uWin[${most}], uPane[${most}]; uniform float uOpen[${most}]; uniform int uCount;
varying vec4 vCol, vLight; varying vec3 vMap, vAt, vN;
/** Where a ray from a point meets the window: 1 in the middle of the glass, 0 beside it. */
float through(int i, vec3 at, vec3 d, float soft){
  // A pane without a direction is a glass roof: it lies flat.
  vec4 w = uWin[i], p = uPane[i]; bool flat1 = p.x == 0. && p.y == 0.; vec3 f = flat1 ? vec3(0.,-1.,0.) : vec3(p.x,0.,p.y); float n = dot(d,f); if(n > -.02) return 0.;
  vec3 to = w.xyz-at; float t = dot(to,f)/n; if(t < 0.) return 0.;
  vec3 h = d*t-to; float a = flat1 ? abs(h.x) : abs(-h.x*p.y+h.z*p.x), b = flat1 ? abs(h.z) : abs(h.y), s = .012+soft*t;
  vec2 g = (.5-abs(fract(h.xz/1.1)-.5))*1.1, v = vec2(abs(h.x-h.z),abs(h.x+h.z))*.7071;
  float bar = flat1 ? (.55+.45*smoothstep(.01,.03+s,g.x)*smoothstep(.01,.03+s,g.y))*(.4+.6*smoothstep(.03,.06+s,min(v.x,v.y))) : w.w > .5 ? smoothstep(.02,.03+s,a) : 1.;
  return (1.-smoothstep(w.w-s,w.w+s,a))*(1.-smoothstep(p.z-s,p.z+s,b))*bar;
}
${fine ? SHADES : ''}void main(){
  vec3 n = normalize(vN), c = vCol.rgb*vCol.rgb; int k = int(vMap.z+.5);
  float size[${N}] = float[${N}](${list((k) => FEEL[k].size)}), pile[${N}] = float[${N}](${list((k) => (FEEL[k].cloth ? 1 : 0))});
  vec2 at = vMap.xy*size[k]; vec4 look; float dent = 1.;
${fine ? SUNK : ''}  look = texture(tLook,vec3(at,float(k)));
  c *= look.rgb*(k == 9 ? 1. : 1.25)*dent;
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
${fine ? HIDDEN : ''}  float up = dot(n,uToSun), gloss = vCol.a; vec3 back = reflect(see,n);
  for(int i = 0; i < uCount; i++){
    if(abs(uPane[i].w-vLight.z*255.) > .5) continue;
    if(up > 0. && uOpen[i] > 0.) { float s = through(i,vAt,uToSun,.02)*uOpen[i]*up; ${fine ? 'if(s > .004) s *= seen(vAt,flat_,uToSun,6.,.03);' : ''} sun += s; }
    if(gloss > .1) sky += through(i,vAt,back,.05);
    // The patch of sun on the floor lights up the room round it.
    if(uPane[i].x == 0. && uPane[i].y == 0.){ if(uOpen[i] > 0.){ vec3 to = uWin[i].xyz-uToSun*((uWin[i].y-uFloor)/max(uToSun.y,.25))-vAt; light += uSun*vec3(1.,.9,.76)*(uToSun.y*2.2*(.35+.65*max(dot(n,to)/length(to),0.))/(1.+dot(to,to)*.02)); } continue; }
    float low = -(uToSun.x*uPane[i].x+uToSun.z*uPane[i].y);
    if(uOpen[i] > 0. && low > .02){ float high = clamp((uWin[i].y-uFloor)/max(uToSun.y,.12),.3,4.5); vec3 to = uWin[i].xyz-uToSun*high-vAt; float far = dot(to,to)+.6; light += uSun*vec3(1.,.9,.76)*(uWin[i].w*uPane[i].z*4.*low*uOpen[i]*${LOOK.bounce}*(.35+.65*max(dot(n,to)/sqrt(far),0.))/far); }
  }
  vec3 col = c*(light+uSun*sun);
  if(gloss > .02){
    float f = gloss > .95 ? .82 : gloss*(.07+.75*pow(1.-max(dot(-see,n),0.),4.));
    vec3 room = (uDay*vLight.x*2.+uLamp*vLight.y*2.*uOn)*mix(vec3(.42,.38,.33),vec3(.85,.84,.8),smoothstep(-.6,.5,back.y));
    col = mix(col, room+uDay*sky*1.1, f);
  }
  col += c*vLight.a*${LOOK.glow.toFixed(1)}*(.12+.88*uOn);
${fine ? BEAMS : ''}  gl_FragColor = vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const SOFT_V = 'attribute vec2 aAt; varying vec2 vUv; void main(){ vUv = aAt; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }';
const SOFT_F = 'varying vec2 vUv; void main(){ vec2 d = smoothstep(vec2(1.),vec2(.55),abs(vUv)); gl_FragColor = vec4(0.,0.,0.,.42*d.x*d.y); }';

/** Metres from the floor to the eye. */
const EYE = 1.6;
export interface RoomView { /** Furniture as cubes, for shadows. */ cubes: THREE.Data3DTexture | null; built: BuiltHome; group: THREE.Group; inside: THREE.BufferGeometry; storeys: number[]; base: number; storey: number; suns: Float32Array; /** Whether the sun reaches each window, 0 or 1. */ open: Float32Array; dispose(): void }

export class Rooms {
  private readonly most: number;
  private readonly material: THREE.ShaderMaterial;
  private readonly soft = new THREE.ShaderMaterial({ vertexShader: SOFT_V, fragmentShader: SOFT_F, transparent: true, depthWrite: false });
  private readonly order: number[] = [];
  private readonly bulbs: number[] = [];
  private readonly warm = new THREE.Color(...(LOOK.warm as [number, number, number]));

  constructor(private readonly scene: THREE.Scene, private readonly phone: boolean) {
    this.most = phone ? 8 : 16;
    const list = () => Array.from({ length: this.most }, () => new THREE.Vector4());
    this.material = new THREE.ShaderMaterial({ glslVersion: null, vertexShader: VERTEX, fragmentShader: FRAGMENT(this.most, !phone), uniforms: { tLook: { value: null }, uDay: { value: new THREE.Color() }, uLamp: { value: new THREE.Color(LOOK.lampColor).multiplyScalar(LOOK.lamp) }, uSun: { value: new THREE.Color() }, uFloor: { value: 0 }, tBlocks: { value: null }, uFrame: { value: new THREE.Vector4() }, uFrom: { value: new THREE.Vector4() }, uCubes: { value: new THREE.Vector3() }, uBody: { value: new THREE.Vector4() }, uBulbs: { value: 0 }, uBulb: { value: Array.from({ length: BULBS }, () => new THREE.Vector4()) }, uToSun: { value: LIGHT.toSun }, uOn: { value: 0 }, uWin: { value: list() }, uPane: { value: list() }, uOpen: { value: new Float32Array(this.most) }, uCount: { value: 0 } } });
  }

  /** Draws the surfaces rooms are made of. It takes a moment, so it is done while the game still loads. */
  prepare() { this.material.uniforms.tLook.value ??= looks(this.phone); }

  add(b: BuiltHome): RoomView {
    this.prepare();
    const { g, f } = this.shapes(b.inside, b.shadows);
    const group = new THREE.Group(), room = new THREE.Mesh(g, this.material), soft = new THREE.Mesh(f, this.soft); room.name = 'rooms'; soft.name = 'room shadows';
    for (const m of [room, soft]) { m.matrixAutoUpdate = false; group.add(m); }
    group.visible = false; this.scene.add(group); const cubes = this.cubes(b.blocks);
    return { cubes, built: b, group, inside: g, storeys: b.storeys, base: b.base, storey: b.storey, suns: b.suns, open: new Float32Array(b.suns.length / 9).fill(1), dispose: () => { this.scene.remove(group); g.dispose(); f.dispose(); cubes?.dispose(); } };
  }

  /** One more piece of the same inside, drawn with it: a shop of the mall. */
  part(v: RoomView, inside: Soaked, shadows: Float32Array): { meshes: THREE.Mesh[]; dispose(): void } {
    const { g, f } = this.shapes(inside, shadows), meshes = [new THREE.Mesh(g, this.material), new THREE.Mesh(f, this.soft)]; for (const m of meshes) { m.name = 'rooms'; m.matrixAutoUpdate = false; v.group.add(m); }
    return { meshes, dispose: () => { g.dispose(); f.dispose(); } };
  }

  private shapes(s: Soaked, shadows: Float32Array) {
    const g = new THREE.BufferGeometry(), put = (k: string, a: Float32Array | Int8Array | Uint8Array, n: number, norm: boolean) => g.setAttribute(k, new THREE.BufferAttribute(a, n, norm));
    put('position', s.pos, 3, false); put('normal', s.nrm, 4, true); put('aCol', s.col, 4, true); put('aMap', s.map, 3, false); put('aLight', s.light, 4, true); g.setIndex(new THREE.BufferAttribute(s.idx, 1)); g.computeBoundingSphere();
    const f = new THREE.BufferGeometry(), n = shadows.length / 5, pos = new Float32Array(n * 3), at = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { pos.set(shadows.subarray(i * 5, i * 5 + 3), i * 3); at.set(shadows.subarray(i * 5 + 3, i * 5 + 5), i * 2); }
    f.setAttribute('position', new THREE.BufferAttribute(pos, 3)); f.setAttribute('aAt', new THREE.BufferAttribute(at, 2)); f.computeBoundingSphere();
    return { g, f };
  }
  cubes(b: BuiltHome['blocks']): THREE.Data3DTexture | null {
    if (!b) return null; const t = new THREE.Data3DTexture(b.data as Uint8Array<ArrayBuffer>, ...b.size); t.format = THREE.RedFormat; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true; return t;
  }

  /** Before a picture in which a house can be seen into: the hour, and the windows near the eye. */
  /** `body`: where the feet of whoever is in the house stand. */
  update(v: RoomView, eye: THREE.Vector3, body: THREE.Vector3 | null) {
    // Furniture of a storey the eye is not on is left out; half way up the stairs both are there.
    const on = (k: number) => Math.abs(eye.y - v.base - k * v.storey - EYE) < v.storey * 0.7, ends = v.storeys; let last = 1; for (let k = 1; k < ends.length - 1; k++) if (on(k)) last = k + 1;
    const from = on(0) || eye.y < v.base ? 0 : ends[0]; v.inside.setDrawRange(from, ends[last] - from);
    (this.material.uniforms.uLamp.value as THREE.Color).set(v.built.mall ? LOOK.lampWhite : LOOK.lampColor).multiplyScalar(LOOK.lamp);
    const u = this.material.uniforms, w = v.suns, order = this.order, away = (i: number) => Math.hypot(w[i * 9] - eye.x, (w[i * 9 + 1] - eye.y) * 3, w[i * 9 + 2] - eye.z);
    (u.uDay.value as THREE.Color).copy(INDOOR.day).multiplyScalar(LOOK.day * (v.built.mall ? 0.85 : 1)).multiply(v.built.mall ? WHITE : this.warm); (u.uSun.value as THREE.Color).copy(INDOOR.sun).multiplyScalar(LOOK.sun); u.uOn.value = v.built.lit ? Math.max(0.55, INDOOR.lamps) : INDOOR.lamps; roomLight.copy(u.uLamp.value as THREE.Color).multiplyScalar(u.uOn.value * 2.4); u.uFloor.value = v.base + v.storey * Math.max(0, Math.round((eye.y - v.base - EYE) / v.storey));
    const k3 = v.built.blocks; (u.uCubes.value as THREE.Vector3).setScalar(0); u.tBlocks.value = v.cubes;
    if (k3) { (u.uCubes.value as THREE.Vector3).fromArray(k3.size).multiplyScalar(k3.cell); (u.uFrame.value as THREE.Vector4).fromArray(k3.frame); (u.uFrom.value as THREE.Vector4).set(...k3.from, k3.cell); }
    (u.uBody.value as THREE.Vector4).set(body?.x ?? 0, body?.y ?? 0, body?.z ?? 0, body ? 1 : 0);
    const L = v.built.bulbs, bulbs = this.bulbs; bulbs.length = 0; for (let i = 0; i < L.length / 5; i++) if (Math.abs(L[i * 5 + 1] - eye.y) < 3) bulbs.push(i);
    const off = (i: number) => Math.hypot(L[i * 5] - eye.x, L[i * 5 + 2] - eye.z); bulbs.sort((a, b) => off(a) - off(b)); u.uBulbs.value = Math.min(bulbs.length, BULBS);
    for (let i = 0; i < u.uBulbs.value; i++) (u.uBulb.value as THREE.Vector4[])[i].fromArray(L, bulbs[i] * 5);
    order.length = 0; for (let i = 0; i < w.length / 9; i++) order.push(i);
    if (order.length > this.most) order.sort((a, b) => away(a) - away(b));
    const n = (u.uCount.value = Math.min(order.length, this.most)); this.material.uniformsNeedUpdate = true;
    for (let i = 0; i < n; i++) { const k = order[i], o = k * 9; (u.uWin.value as THREE.Vector4[])[i].set(w[o], w[o + 1], w[o + 2], w[o + 5]); (u.uPane.value as THREE.Vector4[])[i].set(w[o + 3], w[o + 4], w[o + 6], w[o + 7]); (u.uOpen.value as Float32Array)[i] = v.open[k]; }
  }
}
