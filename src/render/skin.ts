// What people are made of, as shader code: skin that light goes into, wet eyes with a drawn iris, hair that shines in two bands, and cloth.
// docs/people.md says what real people look like and why each part is here. Points are stored in halves (UNIT) of a metre: tools/export/person.py.
import * as THREE from 'three';

export const UNIT = 2;
/** The longest way of an eyelid in metres, as in tools/export/face.py. */
const LID = '.016';

/** A tile of fine detail for everybody: pores as the slope of the skin (x, y), threads of cloth, and soft blotches. */
let fine: THREE.DataTexture | null = null;
export function detail(): THREE.DataTexture {
  if (fine) return fine;
  const N = 256, h = new Float32Array(N * N), out = new Uint8Array(N * N * 4); let seed = 12345; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, at = (x: number, y: number) => ((y + N) % N) * N + ((x + N) % N);
  // Pores, and between them the net of fine lines that every skin has.
  for (let i = 0; i < 2600; i++) { const x = Math.floor(r() * N), y = Math.floor(r() * N), R = 1 + Math.floor(r() * 2.4), d = 0.5 + r() * 0.8; for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) { const f = 1 - Math.hypot(a, b) / (R + 0.6); if (f > 0) h[at(x + a, y + b)] -= d * f; } }
  for (let i = 0; i < 420; i++) { let x = r() * N, y = r() * N; const a = r() * 6.28, long = 8 + r() * 22; for (let s = 0; s < long; s++) { x += Math.cos(a); y += Math.sin(a); h[at(Math.floor(x), Math.floor(y))] -= 0.3; } }
  const wave = Array.from({ length: 14 }, () => [Math.round((r() - 0.5) * 9), Math.round((r() - 0.5) * 9), r() * 6.28]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = y * N + x, over = (x >> 2) % 2 === (y >> 2) % 2, t = over ? Math.sin(((x % 4) + 0.5) * 0.785) : Math.sin(((y % 4) + 0.5) * 0.785); let b = 0; for (const [u, v, p] of wave) b += Math.sin(((u * x + v * y) / N) * 6.2832 + p);
    out[k * 4] = 128 + 60 * (h[at(x - 1, y)] - h[at(x + 1, y)]); out[k * 4 + 1] = 128 + 60 * (h[at(x, y - 1)] - h[at(x, y + 1)]); out[k * 4 + 2] = 90 + 150 * t; out[k * 4 + 3] = 128 + 17 * b;
  }
  fine = new THREE.DataTexture(out, N, N); fine.wrapS = fine.wrapT = THREE.RepeatWrapping; fine.magFilter = THREE.LinearFilter; fine.minFilter = THREE.LinearMipmapLinearFilter; fine.generateMipmaps = true; fine.anisotropy = 4; fine.needsUpdate = true;
  return fine;
}

/** Shared by the materials of one person. uFace: lids shut, jaw open, smile (below 0: pain), brows up (below 0: a frown). uBody: breath, sweat, out of the rain, hair and cloth shade.
 * uSwing: how far loose things hang behind, metres. uMouth: height and depth of the line between the lips and half its width. */
export const VERTEX_HEAD = /* glsl */ `attribute vec4 _live; varying vec3 vAt; varying vec4 vLive; uniform vec4 uFace, uBody; uniform vec3 uSwing, uEye, uMouth;
#define HILL(d,r) exp(-dot(d,d)/((r)*(r)))
`;
/** In metres, before the bones: `p` is moved. */
export const BREATH = /* glsl */ `{ float h = (p.y-uMouth.x)+.36; p += normal*(uBody.x*.0055*exp(-h*h*42.)*step(0.,normal.z)); p.y += uBody.x*.0035*smoothstep(-.14,.02,h)*(1.-smoothstep(.1,.2,h)); }`;
export const FACE = /* glsl */ `
p += _live.xyz*${LID}*uFace.x;
{ float a = _live.w*uFace.y*.30; vec2 ear = vec2(uEye.y-.028,uEye.z-.088), q = p.yz-ear; p.yz = ear+vec2(q.x*cos(a)-q.y*sin(a),q.x*sin(a)+q.y*cos(a)); }
if(p.z > uEye.z-.05){
  float s = sign(p.x), x = abs(p.x); vec2 corner = vec2(x-uMouth.z,position.y*${UNIT}.-uMouth.x), cheek = corner-vec2(.012,.034), brow = vec2(x-uEye.x,p.y-uEye.y-.024), knit = vec2(x-.012,p.y-uEye.y-.02);
  float g = HILL(corner*vec2(.72,1.),.024)*uFace.z; p.x -= s*.0035*uFace.y*HILL(corner,.014); p += vec3(s*.0065,uFace.z > 0. ? .0062 : .0045,-.0035)*g; p += vec3(s*.002,.0042,.0026)*HILL(cheek,.02)*max(uFace.z,0.);
  p.y += .0055*uFace.w*HILL(brow*vec2(.7,1.),.019); if(uFace.w < 0.) p += vec3(s*.0035,.0035,.0012)*uFace.w*HILL(knit,.015);
}`;
/** Eyeballs belong to bones 16 and 17. */
export const EYE_PART = /* glsl */ `vLive.w = 0.; for(int i = 0; i < 4; i++) if(skinIndex[i] > 15.5) vLive.w += skinWeight[i]; vLive.w /= max(.01,dot(skinWeight,vec4(1.)));`;

export const FRAGMENT_HEAD = /* glsl */ `#define USE_PACKED_NORMALMAP
varying vec3 vAt; varying vec4 vLive; uniform vec4 uFace, uBody, uLook; uniform vec3 uEye, uMouth, uIris, uDye[2]; uniform sampler2D tFine;
float soaked1(float d, float w){ return clamp((d+w)/(1.+w),0.,1.); }
float rainOn(){ return uWet.x*(1.-uBody.z); }
`;
/** The blue of the relief picture holds the roughness. */
export const ROUGH = 'float roughnessFactor = roughness*texture2D(normalMap,vNormalMapUv).b;';

/** Skin and eyes. uLook: freckles, age, redness, how far the pores show (0 on phones). */
export const SKIN_COLOR = /* glsl */ `
bool eye = vLive.w > .5; float gloss = 1.;
if(eye){
  vec3 q = normalize(vAt-vec3(vAt.x < 0. ? -uEye.x : uEye.x,uEye.yz)); float r = length(q.xy), a = atan(q.y,q.x), iris = .405, in1 = 1.-smoothstep(iris-.022,iris+.022,r), pupil = 1.-smoothstep(.135,.165,r+.03*(uLook.w*0.));
  float thread = .5+.5*sin(a*41.+sin(a*9.)*2.+r*16.), ring = texture2D(tFine,vec2(a*.9,r*.6)).a;
  vec3 white = mix(vec3(.35,.32,.31),vec3(.36,.19,.165),.55*smoothstep(.5,.95,abs(q.x))+.10*smoothstep(.62,.8,texture2D(tFine,q.xy*.8).a));
  vec3 c = uIris*(.30+.45*thread*ring+.35*smoothstep(.30,.17,r))*mix(1.,.28,smoothstep(iris*.78,iris,r)); c = mix(c,vec3(.006),pupil);
  // The upper lid and its lashes shade the eye.
  diffuseColor.rgb = mix(white,c,in1)*mix(.22,1.,smoothstep(.46,-.02,q.y))*mix(.6,1.,smoothstep(.95,.6,abs(q.x)));
} else {
  vec3 c = diffuseColor.rgb; float l = dot(c,vec3(.2126,.7152,.0722)); c = mix(vec3(l),c,.70)*vec3(.99,1.01,1.06);
  vec2 low = vAt.xy*9.+vAt.zz*5.; float blotch = texture2D(tFine,low).a-.5;
  // Blood shows on cheeks, nose, ears and knuckles.
  vec3 f = vAt-vec3(0.,uEye.y,uEye.z); float x = abs(f.x), rosy = HILLF(vec2(x-.042,f.y+.042),.022)+.8*HILLF(vec2(x,f.y+.045),.013)*step(0.,f.z)+.9*smoothstep(.068,.078,x)*step(-.07,f.y)*step(f.y,.03);
  c *= 1.+vec3(.10,-.05,-.06)*(rosy*(uLook.z+.25)+blotch*1.3);
#ifdef FINE
  { vec2 e = texture2D(tFine,vMapUv*26.).xy-.5; c *= 1.-.16*clamp(abs(e.x)+abs(e.y)-.12,0.,.6)+.10*(texture2D(tFine,vMapUv*7.).a-.5); }
#endif
  // Freckles and a few moles, somewhere else on everybody.
  if(uLook.w > 0.){ vec2 u = vMapUv*120., i = floor(u); float h1 = fract(sin(dot(i+uLook.y,vec2(127.1,311.7)))*43758.5), h2 = fract(h1*57.3); vec2 d = fract(u)-.3-.4*vec2(h2,fract(h1*91.7)); float s = smoothstep(.20*h2+.06,.0,length(d)); c *= 1.-vec3(.22,.34,.42)*s*step(1.-uLook.x*.5,h1)*HILLF(vec2(x-.02,f.y+.035),.045); if(h1 > .9965) c *= 1.-vec3(.55,.66,.7)*s; }
  // Lips, and the dark of an open mouth.
  float in1 = smoothstep(-.006,-.016,vAt.z-uMouth.y)*HILLF(vec2(vAt.x,vAt.y-uMouth.x),.03)*step(uEye.z-.06,vAt.z); c *= 1.-.65*in1;
  diffuseColor.rgb = c;
}`.replace(/HILLF\(/g, 'hillF(');
export const SKIN_FUNCTIONS = /* glsl */ `float hillF(vec2 d, float r){ return exp(-dot(d,d)/(r*r)); }
`;
export const SKIN_ROUGH = ROUGH + /* glsl */ `
if(eye) roughnessFactor = .07; else {
  vec3 f = vAt-vec3(0.,uEye.yz); float x = abs(f.x), front = step(-.03,f.z), oil = front*(hillF(vec2(x,f.y-.055),.032)+1.1*hillF(vec2(x,f.y+.035),.014)+.5*hillF(vec2(x-.045,f.y+.03),.018)), lips = front*hillF(vec2(vAt.x/max(.01,uMouth.z)*.011,vAt.y-uMouth.x),.0075);
  roughnessFactor = clamp(roughnessFactor*.98-.10*oil-.14*lips,.34,.9); float drop = smoothstep(.55,.8,texture2D(tFine,vAt.xy*23.+vAt.zx*11.).a);
  roughnessFactor = mix(roughnessFactor,.24,clamp(uBody.y*(.35+.5*oil+.4*drop)+rainOn()*(.55+.45*drop),0.,1.));
}`;
export const SKIN_NORMAL = /* glsl */ `#include <normal_fragment_maps>
#ifdef FINE
if(!eye){ vec2 d = texture2D(tFine,vMapUv*26.).xy*2.-1.; normal = normalize(normal+(tbn[0]*d.x+tbn[1]*d.y)*uLook.w*(vAt.y > uMouth.x-.07 ? 1. : .45)); }
#endif
if(eye) normal = normalize(vNormal)*faceDirection;`;
/** Light goes in, and comes out a little further on, red the furthest: soft in the relief and past the edge of the shade. */
export const SOAK = (chunk: string) => {
  const a = 'vec3 irradiance = dotNL * directLight.color;', b = 'reflectedLight.directDiffuse += irradiance';
  if (!chunk.includes(a) || !chunk.includes(b)) throw new Error('three has another light function');
  return chunk.replace(a, `${a}
  vec3 deep = irradiance; { float s = dot(normalize(vNormal)*(gl_FrontFacing ? 1. : -1.),directLight.direction), m = dot(geometryNormal,directLight.direction); deep = vec3(soaked1(mix(m,s,.75),.26),soaked1(mix(m,s,.4),.10),soaked1(mix(m,s,.15),.05))*directLight.color; }`).replace(b, 'reflectedLight.directDiffuse += deep');
};
export const SKIN_END = /* glsl */ `#include <lights_fragment_end>
if(!eye){
  // Oil on top of the skin: a second, sharper shine, and down on the cheek that glows at a flat angle.
  float rim = pow(1.-clamp(dot(geometryNormal,geometryViewDir),0.,1.),4.); reflectedLight.indirectDiffuse *= 1.+.22*rim;
#ifdef FINE
#if NUM_DIR_LIGHTS > 0
  { PhysicalMaterial oil = material; oil.roughness = max(.16,material.roughness*.58); reflectedLight.directSpecular = reflectedLight.directSpecular*.75+.30*clamp(dot(geometryNormal,directionalLights[0].direction),0.,1.)*directionalLights[0].color*sunny*BRDF_GGX(directionalLights[0].direction,geometryViewDir,geometryNormal,oil); }
#endif
#endif
} else {
  // The sky and the sun mirrored in the wet eye, where no lid hides them; the round front of the eye makes the mirror smaller and brighter.
  float open = smoothstep(.55,.15,normalize(vAt-vec3(vAt.x < 0. ? -uEye.x : uEye.x,uEye.yz)).y); vec3 r = reflect(-geometryViewDir,geometryNormal);
  float sky = smoothstep(.22,.34,(vec4(r,0.)*viewMatrix).y)*smoothstep(.75,.55,(vec4(r,0.)*viewMatrix).y)*smoothstep(.34,.2,abs(dot(r,vec3(1.,0.,0.))-.16));
  reflectedLight.indirectSpecular = reflectedLight.indirectSpecular*open*.6+irradiance*RECIPROCAL_PI*(.55*sky)*open;
#if NUM_DIR_LIGHTS > 0
  reflectedLight.directSpecular = directionalLights[0].color*sunny*open*pow(max(dot(r,directionalLights[0].direction),0.),500.)*1.6;
#endif
}`;

export const HAIR_COLOR = /* glsl */ `#include <map_fragment>
float strand, tip = 1.-vMapUv.y; { vec2 t = vMapUv*512.; float ml = max(0.,.5*log2(max(dot(dFdx(t),dFdx(t)),dot(dFdy(t),dFdy(t))))); diffuseColor.a *= 1.+ml*.34; strand = texture2D(map,vMapUv).g; diffuseColor.rgb *= mix(.42,1.06,smoothstep(0.,.5,tip))*(1.+.16*tip)*mix(1.,.5,rainOn())*uBody.w; }`;
/** Two bands of shine across the locks, one white and one in the colour of the hair (Kajiya and Kay 1989, Marschner 2003). */
export const HAIR_END = /* glsl */ `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{ vec3 T = normalize(vHair), L = directionalLights[0].direction, H = normalize(L+geometryViewDir); float j = (strand-.5)*.32, wet = rainOn(); vec3 T1 = normalize(T+normal*(.10+j)), T2 = normalize(T-normal*(.12-j));
  float d1 = dot(T1,H), d2 = dot(T2,H), s1 = pow(max(1.-d1*d1,0.),mix(46.,120.,wet)), s2 = pow(max(1.-d2*d2,0.),11.), root = smoothstep(.02,.35,tip); vec3 sun1 = directionalLights[0].color*sunny*RECIPROCAL_PI*clamp(.35+.65*dot(normalize(vNormal),L),0.,1.);
  reflectedLight.directSpecular = reflectedLight.directSpecular*.2+sun1*root*(s1*mix(.10,.28,wet)+diffuseColor.rgb*s2*1.5); reflectedLight.directDiffuse *= .86;
  // The sky shines along the locks too.
  float e = dot(T,normalize(geometryViewDir+vec3(0.,1.,0.)*mat3(viewMatrix)*-1.)); reflectedLight.indirectSpecular = reflectedLight.indirectSpecular*.4+reflectedLight.indirectDiffuse*pow(max(1.-e*e,0.),9.)*.35*root; }
#endif`;

/** Cloth: the whole number in the picture's x says which piece it is (0 shoes and things, 1 top, 2 trousers). */
export const CLOTH_COLOR = /* glsl */ `#include <map_fragment>
int piece = int(floor(vMapUv.x)); if(piece > 0) diffuseColor.rgb *= uDye[piece-1];
#ifdef FINE
if(piece > 0){ vec3 n0 = abs(vNormal); diffuseColor.rgb *= .90+.20*texture2D(tFine,vec2(vAt.x+vAt.z,vAt.y)*34.).b; }
#endif`;
export const CLOTH_ROUGH = ROUGH + /* glsl */ `
{ float w = rainOn(); diffuseColor.rgb *= mix(1.,.52,w); roughnessFactor = mix(roughnessFactor,.42,w*.8); }`;
/** Fine hairs stand off cotton and wool and catch the light at the edge. */
export const CLOTH_END = /* glsl */ `#include <lights_fragment_end>
if(piece > 0){ float rim = pow(1.-clamp(dot(geometryNormal,geometryViewDir),0.,1.),3.); vec3 all = (reflectedLight.indirectDiffuse+reflectedLight.directDiffuse); reflectedLight.indirectDiffuse += (all*.45+.012*dot(irradiance,vec3(.333)))*rim*(1.-rainOn()); }`;
