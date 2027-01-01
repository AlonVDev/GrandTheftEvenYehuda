// What the surfaces of a car are made of: lacquer with metal flakes, glass that mirrors, lamps with a bowl and a bulb, moulded tyres, chrome.
// Every point carries its own roughness, metal and how closed in it is (White City's files), so that all plain parts are one material.
import * as THREE from 'three';
import { lit } from './lit.ts';
import { SEAM, SeamMap } from './seams.ts';

/** How bright the day lights are: low enough that the glass still shows. */
export const DAY = 0.3;
/** What a lamp's point belongs to: day light, bowl round the bulb, tail, brake, reverse. The numbers are in the files, 4 is ours. */
export const CHANNEL = { low: 1, high: 2, day: 3, left: 4, tail: 5, brake: 6, reverse: 7, right: 8, fog: 9, bowl: 10, turn: 11 };

const HEAD = 'attribute vec4 surf; varying vec3 vSurf; varying vec3 vOwn; varying float vSeam;\n';
type Edit = (fragment: string) => string;

/** `surf` of a point: roughness, metal, closed in. Where the sky does not reach nothing is mirrored: gaps and openings are dark. */
function shade<T extends THREE.MeshStandardMaterial>(m: T, own: boolean, edit: Edit = (f) => f, more: Record<string, THREE.IUniform> = {}): T {
  m.onBeforeCompile = (s) => {
    lit(s); Object.assign(s.uniforms, more);
    s.vertexShader = HEAD + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf.xyz; vSeam = surf.w; vOwn = position;');
    let f = 'varying vec3 vSurf; varying vec3 vOwn;\n' + s.fragmentShader;
    if (own) f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;');
    f = f.replace('#include <aomap_fragment>', `#include <aomap_fragment>
      { float o = clamp((1. - vSurf.z) * 1.22, 0., 1.); o = o * o * (1.4 - .4 * o);
        reflectedLight.indirectDiffuse *= o; reflectedLight.directDiffuse *= mix(.35, 1., o); reflectedLight.indirectSpecular *= smoothstep(0., .8, o); reflectedLight.directSpecular *= smoothstep(0., .5, o);
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= smoothstep(0., .8, o); clearcoatSpecularDirect *= smoothstep(0., .5, o);
        #endif
      }`);
    s.fragmentShader = edit(f);
  };
  m.customProgramCacheKey = () => 'car' + own + edit.toString();
  return m;
}

/** Small relief, in metres, as the light sees it; and soft lumps of one unit, from 0 to 1. */
const RELIEF = `float knot(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float lump(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(knot(i), knot(i + vec3(1, 0, 0)), f.x), mix(knot(i + vec3(0, 1, 0)), knot(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(knot(i + vec3(0, 0, 1)), knot(i + vec3(1, 0, 1)), f.x), mix(knot(i + vec3(0, 1, 1)), knot(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
vec3 raise(vec3 n, float h) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), R1 = cross(py, n), R2 = cross(n, px); float d = dot(px, R1); return abs(d) > 1e-10 ? normalize(abs(d) * n - (R1 * dFdx(h) + R2 * dFdy(h)) * sign(d)) : n; }
/** How much of a pattern with this many lumps to the metre is left at this size on the screen. */
float seen(float many) { return 1. - smoothstep(.25, .9, length(fwidth(vOwn)) * many); }
`;
/** The gap between two panels: half its width, how far its edges are rounded, how deep it is, metres. */
const GAP = { half: 0.0027, round: 0.006, deep: 0.014 };
const num = (v: number) => v.toFixed(5);
/** Finds the gap at this point: `cut` is how much of the pixel lies in it, `rim` the height of the rounded edge; in the gap one sees its far wall, and below that nothing. */
const SPLIT = `float cut = 0., rim = 0.;
  if (uSeamBy.w > 0. && vSeam > .5) { vec3 dx = dFdx(vOwn), dy = dFdy(vOwn), flat3 = normalize(cross(dx, dy)); float far = length(vViewPosition);
    if (far < 30.) { float d = seamAt(vOwn, flat3), px = max(length(dx), length(dy)), w = max(px, .0004);
      cut = (1. - smoothstep(${num(GAP.half)} - w * .5, ${num(GAP.half)} + w * .5, d)) * min(1., ${num(GAP.half * 2)} / w * 1.3);
      float near = 1. - smoothstep(.0012, .004, px); if (near > 0.) { float t = clamp((d - ${num(GAP.half * 0.6)}) / ${num(GAP.round)}, 0., 1.); rim = -(1. - t) * (1. - t) * ${num(GAP.round * 0.55)} * near; } 
      // The eye follows its ray down into the gap and a little to the side: where that meets the edge again there is a wall of painted sheet.
      vec3 e = normalize(vViewPosition); vec2 s = vec2(dot(e, normalize(dFdx(vViewPosition))), dot(e, normalize(dFdy(vViewPosition)))); vec3 slip = (normalize(dx) * s.x + normalize(dy) * s.y) / max(.25, abs(dot(e, normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))))));
      float wall = near * smoothstep(${num(GAP.half * 0.8)}, ${num(GAP.half * 1.3)}, seamAt(vOwn + slip * ${num(GAP.deep * 0.35)}, flat3));
      diffuseColor.rgb *= 1. - cut * (1. - .22 * wall); } }`;
/** Moulded plastic and leather have a grain, metal the marks of its making; what is smoother than that stays smooth. */
const GRAIN: Edit = (f) => f.replace('void main() {', RELIEF + SEAM + 'void main() {').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  ${SPLIT}
  roughnessFactor = mix(roughnessFactor, 1., cut); metalnessFactor *= 1. - cut;
  { float hide = smoothstep(.38, .5, roughnessFactor) * (1. - smoothstep(.2, .5, metalnessFactor)), steel = smoothstep(.4, .6, metalnessFactor) * smoothstep(.13, .24, roughnessFactor), h = 0.;
    if (length(vViewPosition) < 4.) { if (hide > 0.) h += hide * (lump(vOwn * 850.) * .00015 * seen(850.) + lump(vOwn * 1900.) * .00005 * seen(1900.));
      if (steel > 0.) { float s = lump(vOwn * vec3(1500., 1500., 40.)); roughnessFactor = clamp(roughnessFactor + steel * (s - .5) * .24 * seen(700.) + steel * (lump(vOwn * 26.) - .5) * .1, .02, 1.); h += steel * lump(vOwn * 900.) * .00007 * seen(900.); } }
    normal = raise(normal, h + rim); }`);

/** Glass shows what it mirrors in full, however clear it is. */
const CRAZE = `{ vec3 q = vOwn * 26.; vec3 c = floor(q); float one = 9., two = 9.;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) { vec3 e = c + vec3(i, j, k); vec3 h = fract(sin(vec3(dot(e, vec3(127.1, 311.7, 74.7)), dot(e, vec3(269.5, 183.3, 246.1)), dot(e, vec3(113.5, 271.9, 124.6)))) * 43758.5453); float d = length(e + h - q); if (d < one) { two = one; one = d; } else if (d < two) two = d; }
    float line = 1. - smoothstep(.02, .02 + fwidth(two - one) * 1.5 + .05, two - one); outgoingLight = mix(outgoingLight, vec3(.62, .68, .7) * (.25 + .9 * reflectedLight.directDiffuse.g / max(diffuseColor.g, .001) * .1 + .3), max(line, .16)); diffuseColor.a = max(diffuseColor.a, max(line * .92, .3)); }`;
const MIRRORS: Edit = (f) => f.replace('void main() {', RELIEF + 'void main() {').replace('#include <opaque_fragment>', `if (vSurf.y > .5) ${CRAZE}
{ vec3 m = reflectedLight.directSpecular + reflectedLight.indirectSpecular, to = normalize(vViewPosition); float a = diffuseColor.a, flat1 = clamp(abs(dot(normal, to)), .12, 1.);
  // A pane is thick: seen at a slant there is more of it, green, and its far side mirrors too, a little beside the near one.
  a = 1. - pow(1. - a, mix(1., min(1. / flat1, 2.5), .4)); outgoingLight += vec3(.0015, .005, .0035) * min(1. / flat1 - 1., 2.);
  #ifdef USE_ENVMAP
    vec3 wave = vec3(lump(vOwn * 7.), lump(vOwn * 7. + 31.), lump(vOwn * 7. + 67.)) - .5;
    m += getIBLRadiance(to, normalize(normal + wave * .05), .03) * vec3(.8, 1., .9) * (.03 + .35 * pow(1. - flat1, 4.));
  #endif
  // Drops of rain on the panes, each a little lens that shows the bright sky; the wipers and the wind take them along again and again.
  float rain = uWet.z > .02 ? uWet.z * (1. - smoothstep(5., 9., length(vViewPosition))) : 0.;
  #ifdef USE_ENVMAP
  if (rain > 0.) { vec3 q = vOwn * 42., e = floor(q); float one = fract(sin(dot(e, vec3(12.99, 78.23, 37.72))) * 43758.5), age = fract(uWet.w * .7 + one * 7.); vec3 o = fract(q) - .5; float d = length(o) / (.2 + .24 * fract(one * 9.7)), drop = step(one, rain * .55) * smoothstep(1., .75, d) * smoothstep(0., .15, age) * smoothstep(1., .9, age);
    m += drop * vec3(.5, .56, .62) * (.12 + .9 * smoothstep(.2, .9, d) * step(0., o.y)) * getIBLIrradiance((viewMatrix * vec4(0., 1., 0., 0.)).xyz) * .5; a = mix(a, a * .7, drop); }
  #endif
  float b = clamp(a + max(m.r, max(m.g, m.b)), 0., 1.);
  outgoingLight = ((outgoingLight - m) * a + m) / max(b, .001); diffuseColor.a = b; }\n#include <opaque_fragment>`);

/** Flakes of metal under the lacquer, seen from close by; the darker tone paint takes at a flat angle. */
const FLAKES: Edit = (f) => f.replace('void main() {', RELIEF + SEAM + 'uniform float uFlake;\nvec3 flake(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }\nvoid main() {')
  .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  ${SPLIT}
  roughnessFactor = mix(roughnessFactor, 1., cut); metalnessFactor *= 1. - cut; normal = raise(normal, rim);
  { float n = clamp(dot(normal, normalize(vViewPosition)), 0., 1.), d = uFlake * (1. - smoothstep(.6, 3.6, length(vViewPosition))); diffuseColor.rgb *= mix(mix(.86, .6, uFlake), 1.05, pow(n, .7));
    if (d > .01) normal = normalize(normal + (flake(floor(vOwn * 750.) + 37.) - .5) * .09 * d); }`)
  // Lacquer dries with a skin like an orange's; low down the road has left some dust on it.
  .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
  #ifdef USE_CLEARCOAT
    clearcoatNormal = raise(clearcoatNormal, length(vViewPosition) < 5. ? lump(vOwn * 190.) * .00005 * seen(190.) + rim : rim);
  #endif
  float dust = smoothstep(.62, .16, vOwn.y) * (.45 + .55 * lump(vOwn * vec3(9., 5., 9.))) * .42; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.27, .23, .18), dust * .5);`)
  .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
  #ifdef USE_CLEARCOAT
    material.clearcoatRoughness = mix(material.clearcoatRoughness, .5, dust); material.clearcoat *= (1. - dust * .6) * (1. - cut);
  #endif`)
  // A picture of the street has no lamp as bright as the real sky has: lacquer gets some of it back.
  .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
  #ifdef USE_CLEARCOAT
    // Seen flat along the side lacquer mirrors nearly everything by itself: more there would bleach the colour.
    clearcoatRadiance *= mix(1.45, .7, pow(1. - saturate(dot(clearcoatNormal, normalize(vViewPosition))), 2.));
  #endif`)
  // Police and the like: where the picture is solid it lies over the paint.
  .replace('#include <map_fragment>', `#ifdef USE_MAP
    { vec4 t = texture2D(map, vMapUv); diffuseColor.rgb = mix(diffuseColor.rgb, t.rgb, t.a); }
  #endif`);

/** Sidewall with rings, raised letters and ribs, and blocks on the tread: White City's (src/carshade.js). The wheel's radius is one. */
const TYRE: Edit = (f) => f.replace('void main() {', 'float bit(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 4375.5); }\nvarying vec3 vSide;\nvoid main() {').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { float r = length(vOwn.yz), a = atan(vOwn.z, vOwn.y), side = smoothstep(.45, .8, abs(vSide.x)), h = 0., near = 1. - smoothstep(2.5, 9., length(vViewPosition));
    float n = a * 12.7324, band = smoothstep(.795, .8, r) * (1. - smoothstep(.845, .85, r)), word = step(.45, fract(a * .6366 + .12)) * step(fract(a * .6366 + .12), .93);
    vec2 g = vec2(fract(n), (r - .797) / .05); float ink = step(.16, g.x) * step(g.x, .84) * step(.08, g.y) * step(g.y, .92), q = bit(vec2(floor(n), 3.));
    ink *= 1. - (q < .33 ? step(.36, g.x) * step(.3, g.y) * step(g.y, .7) : q < .66 ? step(.36, g.x) * step(g.x, .62) * step(.28, g.y) : step(.36, g.x) * step(.55, g.y));
    h += side * (band * word * ink * .6 + smoothstep(.012, 0., abs(r - .715)) * 1.1 + smoothstep(.004, 0., abs(r - .775)) * .5 + smoothstep(.004, 0., abs(r - .87)) * .5 + smoothstep(.9, .93, r) * step(.55, fract(a * 11.14)) * .7);
    float x = vOwn.x * 9., b = step(.13, fract(a * 10. + abs(x) * .35 + step(0., x) * .5)), t = smoothstep(.03, .07, abs(fract(x * .5 + .25) - .5)), tread = (1. - side) * step(.9, r); h += tread * b * t * 1.6;
    diffuseColor.rgb *= 1. - tread * (1. - b * t) * .75; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.085, .078, .068), tread * b * .3 + side * smoothstep(.8, 1., r) * .2);
    vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); h *= .0035 * near; vec3 R1 = cross(py, normal), R2 = cross(normal, px); float d = dot(px, R1); if (abs(d) > 1e-9) normal = normalize(abs(d) * normal - (R1 * dFdx(h) + R2 * dFdy(h)) * sign(d)); }`);

const LAMP: Edit = (f) => f.replace('void main() {', RELIEF + 'uniform vec4 uGlow; uniform vec4 uOut; uniform vec3 uTurn; varying float vKind;\nvoid main() {')
  // Ribs in the glass of a tail lamp, facets in a bowl.
  .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { float k = floor(vKind + .5), many = k == ${CHANNEL.bowl}. ? 330. : 520.; normal = raise(normal, k == ${CHANNEL.day}. ? 0. : sin(vOwn.x * many) * sin(vOwn.y * many) * .00045 * seen(many * .32)); }`)
  .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { float c = floor(vKind + .5), whole = 1. - (vOwn.z > 0. ? (vOwn.x > 0. ? uOut.x : uOut.y) : (vOwn.x > 0. ? uOut.z : uOut.w));
    float on = c == ${CHANNEL.day}. || c == ${CHANNEL.low}. ? uGlow.x : c == ${CHANNEL.tail}. ? uGlow.y : c == ${CHANNEL.brake}. ? uGlow.z : c == ${CHANNEL.reverse}. ? uGlow.w : 0.;
    totalEmissiveRadiance += diffuseColor.rgb * on * 2.2 * whole;
    // Indicators: lamps of their own, or else the amber ones at the back and the outer end of those in front (then uTurn.z is half the width of the car).
    float end = (c == ${CHANNEL.left}. ? uTurn.x : c == ${CHANNEL.right}. ? uTurn.y : (c == ${CHANNEL.turn}. ? 1. : uTurn.z > 0. && vOwn.z > 0. ? smoothstep(.76, .8, abs(vOwn.x) / uTurn.z) : 0.) * (vOwn.x > 0. ? uTurn.x : uTurn.y)) * whole; if (c > 0.) { totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(1.9, .62, .02), end); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9, .35, .02), end); }
    // The bowl throws the bulb back where it faces you.
    if (c == ${CHANNEL.bowl}.) totalEmissiveRadiance += vec3(1., .97, .9) * uGlow.x * 5. * whole * pow(max(dot(normal, normalize(vViewPosition)), 0.), 30.); }`);

/** One black point, for mirrors without a picture. */
const NOTHING = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); NOTHING.needsUpdate = true;

export type Glow = { value: THREE.Vector4 };
export class Surfaces {
  /** The lacquer, and the same with a picture on it for cars that wear one. */
  readonly paint: THREE.MeshPhysicalMaterial;
  private livery: THREE.MeshPhysicalMaterial | null = null;
  readonly solid: THREE.MeshStandardMaterial;
  readonly glass: THREE.MeshStandardMaterial;
  readonly lens: THREE.MeshStandardMaterial;
  readonly lamps: THREE.MeshStandardMaterial;
  readonly tyre: THREE.MeshStandardMaterial;
  /** Mirror glass: what is behind the car (rearview.ts), or the street as lacquer mirrors it. */
  readonly rear: THREE.MeshStandardMaterial;
  /** Day, tail, brake, reverse; and which lamps are out: front left, front right, rear left, rear right. */
  readonly glow: Glow = { value: new THREE.Vector4(DAY, 0.25, 0, 0) };
  readonly out: Glow = { value: new THREE.Vector4() };
  /** Indicators: left, right; and half the width of a car without lamps of their own for it, else 0. */
  readonly turn = { value: new THREE.Vector3(0, 0, 0.9) };
  private readonly flake = { value: 1 };
  /** The lines between its panels. */
  readonly seams = new SeamMap();
  /** Everything that mirrors the street. */
  private readonly shiny: THREE.MeshStandardMaterial[];

  private get lines() { const { uSeams, uSeamAt, uSeamBy } = this.seams; return { uSeams, uSeamAt, uSeamBy }; }

  constructor(private envMap: THREE.Texture) {
    this.paint = this.lacquer(null);
    this.solid = shade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMap, envMapIntensity: 0.95 }), true, GRAIN, { ...this.lines });
    this.glass = shade(new THREE.MeshStandardMaterial({ color: 0x0c1114, roughness: 0.03, transparent: true, opacity: 0.55, envMap, envMapIntensity: 1.5 }), false, MIRRORS);
    this.glass.userData.crazes = true;
    this.rear = new THREE.MeshStandardMaterial({ color: 0xdde4e6, roughness: 0, metalness: 1, envMap, emissive: 0xffffff, emissiveMap: NOTHING });
    this.lens = shade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.03, transparent: true, envMap, envMapIntensity: 1.6, depthWrite: false }), false, MIRRORS);
    const lamps = this.lamps = shade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMap }), true, LAMP, { uGlow: this.glow, uOut: this.out, uTurn: this.turn }), tyre = this.tyre = shade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 }), false, TYRE);
    // Two more things that these shaders have to hear about a point.
    for (const [m, say] of [[lamps, 'varying float vKind;\nattribute float kind;|vKind = kind;'], [tyre, 'varying vec3 vSide;|vSide = normal;']] as const) {
      const first = m.onBeforeCompile, [head, line] = say.split('|');
      m.onBeforeCompile = (s, r) => { first.call(m, s, r); s.vertexShader = head + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + line); };
    }
    this.shiny = [this.paint, this.solid, this.glass, this.lens, lamps, this.rear];
  }

  private lacquer(map: THREE.Texture | null) {
    return shade(new THREE.MeshPhysicalMaterial({ map, roughness: 0.36, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.02, vertexColors: true, envMap: this.envMap, side: THREE.DoubleSide, shadowSide: THREE.BackSide, /* trim that lies in the same surface wins */ polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }), false, FLAKES, { uFlake: this.flake, ...this.lines });
  }

  /** The paint with a picture on it: where that is solid the car is not its own colour. */
  painted(map: THREE.Texture | null) {
    if (!map) return this.paint;
    if (!this.livery) { this.livery = this.lacquer(map); this.livery.color = this.paint.color; this.shiny.push(this.livery); }
    return this.livery;
  }

  /** A material from the file that mirrors the street as well: its own pictures say where it is metal. */
  file(m: THREE.MeshStandardMaterial) {
    if (this.shiny.includes(m)) return;
    m.envMap = this.envMap; this.shiny.push(m);
    if (!m.userData.shaded) { m.userData.shaded = true; if (m.map) m.map.anisotropy = 8; shade(m, false, GRAIN, { uSeams: { value: null }, uSeamAt: { value: [0, 1, 2, 3, 4].map(() => new THREE.Vector4()) }, uSeamBy: { value: new THREE.Vector4() } }); }
  }

  /** Most colours are metallic, white, plain red and black are not. */
  setPaint(color: number) {
    const c = this.paint.color.set(color), l = c.r * 0.21 + c.g * 0.72 + c.b * 0.07, hs = { h: 0, s: 0, l: 0 }; c.getHSL(hs);
    const plain = l > 0.55 || l < 0.012 || (hs.s > 0.9 && hs.h < 0.02); if (l > 0.62) c.multiplyScalar(0.62 / l); // white lacquer throws back some 60 % of the light
    this.flake.value = plain ? 0 : 1;
    for (const p of [this.paint, this.livery]) if (p) { p.metalness = plain ? 0 : l < 0.05 ? 0.2 : 0.5; p.roughness = plain ? 0.5 : 0.34; p.envMapIntensity = plain ? 0.95 : 1.15; }
  }

  dispose() { this.seams.dispose(); for (const m of [this.paint, this.livery, this.solid, this.glass, this.lens, this.lamps, this.tyre, this.rear]) m?.dispose(); }
  /** A picture for the door mirrors, or null for none. */
  behind(t: THREE.Texture | null) { this.rear.emissiveMap = t ?? NOTHING; this.rear.envMapIntensity = t ? 0.06 : 1; }
  /** Mirror this street from now on. */
  mirror(street: THREE.Texture) { this.envMap = street; for (const m of this.shiny) m.envMap = street; }
}
