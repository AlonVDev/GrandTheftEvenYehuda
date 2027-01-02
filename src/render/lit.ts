// What every lit surface has to know besides the sun: where the clouds shade it, which lamps shine on it at night, and how the wind blows.
import * as THREE from 'three';

const empty = () => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t as THREE.Texture; };

/** One set for all materials; the systems that own a value write it here. */
export const LIT = {
  /** Lamps seen from above: sum of their light, and that times the way to them (x, height above uLampY, z). */
  tLamp: { value: empty() },
  /** Middle x and z of that picture, one over its width in metres, and how bright the lamps are. */
  uLampAt: { value: new THREE.Vector4(0, 0, 0.01, 0) },
  uLampY: { value: 0 },
  uLampColor: { value: new THREE.Color('#ffbe5e') },
  /** Shop fronts with white lamps near the player: x, z, how much of a street lamp they are, and the square of how far they reach. */
  uShopAt: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 1)) },
  /** The two lamps with a shadow map (lampshade.ts): where they are and how far their shadows are faded in; for a headlamp the way it shines, then its power and height as in lamps.ts. */
  uCast: { value: [new THREE.Vector4(), new THREE.Vector4()] },
  uCastWay: { value: [new THREE.Vector4(0, 0, 1, 5.8), new THREE.Vector4(0, 0, 1, 5.8)] },
  /** Clouds in front of the sun, seen from above, and the place of that picture; last, how much of the sun a cloud takes. */
  tShade: { value: empty() },
  uShadeAt: { value: new THREE.Vector4(0, 0, 0.001, 0) },
  /** Sunlight that the ground throws back up at walls and the undersides of things. */
  uBounce: { value: new THREE.Color(0, 0, 0) },
  /** Share of windows with light behind them, how bright they are, and how bright shop rooms are. */
  uHomes: { value: new THREE.Vector3(0, 0, 0.28) },
  /** Seconds, strength, and direction x, z. */
  uWind: { value: new THREE.Vector4(0, 0.6, 0.86, 0.5) },
  /** What the year does to the land: wild grass from straw 0 to green 1, flowers, dust; last, how far hot air trembles. */
  uYear: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** Rain: how wet everything is, how full the puddles are, how hard it falls now; last, seconds. */
  uWet: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** The house one can see into now: middle x, z and the way it is turned; half its width and depth, floor and top. No width: none. */
  uHouse: { value: new THREE.Vector4(0, 0, 1, 0) },
  uHouseSize: { value: new THREE.Vector4(0, 0, 0, 0) },
};

/** The lamps of the house that stands open, for whoever is in it; the place is that of uHouse. */
const ROOM = { uRoom: { value: new THREE.Color(0, 0, 0) }, uRoomAt: { value: LIT.uHouse.value }, uRoomSize: { value: LIT.uHouseSize.value } };
export const roomLight = ROOM.uRoom.value;

/** Materials whose shape moves by itself, with what throws their shadow. */
export const MOVING = new WeakMap<THREE.Material, THREE.Material>();

/** Gives a shader the shared values. Every lit material needs them; one with an onBeforeCompile of its own calls this in it. */
export function lit(s: { uniforms: Record<string, THREE.IUniform> }) { Object.assign(s.uniforms, LIT, ROOM); }

export const LIT_HEAD = /* glsl */ `
uniform sampler2D tLamp, tShade; uniform vec4 uLampAt, uShadeAt; uniform float uLampY; uniform vec3 uLampColor, uBounce; uniform vec4 uCast[2], uCastWay[2], uRoomAt, uRoomSize, uShopAt[4]; uniform vec3 uRoom; uniform vec4 uYear, uWet;
/** 1 in the rooms of the house that stands open, 0 outside. */
float inRoom(vec3 w){ vec2 d = w.xz-uRoomAt.xy, q = abs(vec2(dot(d,uRoomAt.zw),dot(d,vec2(-uRoomAt.w,uRoomAt.z)))); return uRoomSize.x > 0. && q.x < uRoomSize.x-.4 && q.y < uRoomSize.y-.4 && w.y > uRoomSize.z-.1 && w.y < uRoomSize.w ? 1. : 0.; }
/** The light of one of the two lamps with a shadow at a place: the same sum as in the picture of the lamps. */
float lampAt(int i, vec3 at){ vec2 to = uCast[i].xz-at.xz; vec4 w = uCastWay[i]; bool head = w.x != 0. || w.y != 0.; float r = length(to), R = head ? 34. : 24., k = max(0.,1.-r*r/(R*R)), l = w.z*k*k/(w.w*w.w+r*r); return head ? l*smoothstep(.80,.97,dot(-to/max(r,.01),w.xy))*smoothstep(.2,2.5,r) : l; }
/** How much of the sun reaches the bottom of a joint or a dent; surfaces with a depth of their own set it. */
float carved = 1.;
/** World place of a point in the frame of the camera. */
vec3 worldOf(vec3 p){ return cameraPosition+p*mat3(viewMatrix); }
float cloudShade(vec3 w){ return 1.-uShadeAt.w*texture2D(tShade,(w.xz-uShadeAt.xy)*uShadeAt.z+.5).r; }
`;

/** After the sun: what the ground throws back, less where it lies in the shade itself. `sunny` is the share of the sun that arrives here. */
export const BOUNCE_LIGHT = /* glsl */ `
#if defined( RE_IndirectDiffuse )
{ float sunlit = sunny;
  #if NUM_DIR_LIGHTS > 0
  // What is turned away from the sun only shades itself there: its shadow map holds noise, seen as stripes and blots on smooth paint.
  sunlit *= smoothstep(.02,.22,dot(geometryNormal,directionalLights[0].direction));
  #endif
  irradiance += uBounce*(.5-.5*(vec4(geometryNormal,0.)*viewMatrix).y)*mix(.35,1.,sunlit); }
if(uRoom.r > 0.) irradiance += uRoom*inRoom(worldOf(geometryPosition))*(.75+.25*(vec4(geometryNormal,0.)*viewMatrix).y);
#endif
`;

/** After the sun: all lamps near a point as one light, in the middle of them. */
export const LAMP_LIGHT = /* glsl */ `
#if defined( RE_Direct )
if(uLampAt.w > 0.){
  vec3 at = worldOf(geometryPosition); vec2 u = (at.xz-uLampAt.xy)*uLampAt.z; float rim = max(abs(u.x),abs(u.y));
  if(rim < .5){
    vec4 L = texture2D(tLamp,u+.5);
    if(L.r > .0002){
      vec3 d = vec3(L.g,L.a-(at.y-uLampY)*L.r,L.b)/L.r; float far = length(d); d /= max(far,.01);
      // Lamps shine down: what is above them stays dark.
      IncidentLight lamp; lamp.visible = true;
      // The share of white lamps in this light.
      float white = 0.; for(int i=0;i<4;i++){ vec2 to = at.xz-uShopAt[i].xy; float r = dot(to,to), k = max(0.,1.-r/uShopAt[i].w); white += uShopAt[i].z*k*k/(33.64+r); }
      lamp.color = mix(uLampColor,vec3(.84,.92,1.),min(1.,white/L.r))*(L.r*uLampAt.w*smoothstep(-.02,.3,d.y)*(1.-smoothstep(.42,.5,rim)));
#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS == 2
      if(receiveShadow){ float gone = 0., l0 = uCast[0].w > 0. && vSpotLightCoord[0].w > .3 ? lampAt(0,at) : 0., l1 = uCast[1].w > 0. && vSpotLightCoord[1].w > .3 ? lampAt(1,at) : 0.; SpotLightShadow z = spotLightShadows[0];
        if(l0 > 0.) gone += l0*uCast[0].w*(1.-getShadow(spotShadowMap[0],z.shadowMapSize,1.,z.shadowBias,z.shadowRadius,vSpotLightCoord[0]));
        if(l1 > 0.) gone += l1*uCast[1].w*(1.-getShadow(spotShadowMap[1],z.shadowMapSize,1.,z.shadowBias,z.shadowRadius,vSpotLightCoord[1]));
        lamp.color *= 1.-clamp(gone/L.r,0.,1.); }
#endif
      lamp.direction = (viewMatrix*vec4(d,0.)).xyz;
      RE_Direct( lamp, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      // The lit pavement throws some of it back at what is turned away from the lamp.
      reflectedLight.indirectDiffuse += lamp.color*BRDF_Lambert(material.diffuseColor)*.2*(.5-.5*(vec4(geometryNormal,0.)*viewMatrix).y);
    }
  }
}
#endif
`;

/** Lit from inside in the evening: panes carry a number of their own in the fourth value of their colour. `a` is that number. */
export const HOMES = /* glsl */ `
uniform vec3 uHomes;
vec3 homes(float a){ float w = fract(a*37.7), k = step(1.-uHomes.x,a); return k*uHomes.y*(.35+.65*fract(a*91.3))*mix(vec3(1.,.52,.16),vec3(1.,.72,.38),w); }
`;

/** Bends leaves in the wind. `root`: where the plant stands, `up`: metres above its foot. Moves the point by metres. */
export const SWAY = /* glsl */ `
uniform vec4 uWind;
vec3 sway(vec3 p, vec3 root, float up){
  float t = uWind.x, a = root.x*.11+root.z*.07, gust = .5+.5*sin(t*.5+a)*sin(t*.23+a*.6+1.3);
  float lean = up*(.010+.022*gust)*(1.+.45*sin(t*1.9+a*9.))*uWind.y, shake = (.010+.030*gust)*min(up,1.)*uWind.y;
  return vec3(uWind.z*lean,0.,uWind.w*lean)+shake*vec3(sin(t*5.3+p.x*2.7+p.y*3.1),.6*sin(t*6.1+p.z*3.3+p.x),sin(t*4.7+p.z*2.9+p.y*2.3));
}
uniform vec4 uHouse, uHouseSize;
/** Branches that reach into the house that stands open lie against its wall instead. Moves a point of the plant in its own frame. */
vec3 outside(vec3 p, mat4 m){
  if(uHouseSize.x <= 0.) return vec3(0.);
  vec3 w = (m*vec4(p,1.)).xyz; vec2 d = w.xz-uHouse.xy, a = uHouse.zw, q = vec2(dot(d,a),dot(d,vec2(-a.y,a.x))), deep = uHouseSize.xy+.06-abs(q);
  if(min(deep.x,deep.y) < 0. || w.y < uHouseSize.z || w.y > uHouseSize.w) return vec3(0.);
  vec2 o = deep.x < deep.y ? vec2(q.x < 0. ? -deep.x : deep.x,0.) : vec2(0.,q.y < 0. ? -deep.y : deep.y);
  vec3 move = vec3(o.x*a.x-o.y*a.y,0.,o.x*a.y+o.y*a.x);
  return vec3(dot(m[0].xyz,move)/dot(m[0].xyz,m[0].xyz),dot(m[1].xyz,move)/dot(m[1].xyz,m[1].xyz),dot(m[2].xyz,move)/dot(m[2].xyz,m[2].xyz));
}
`;

/** Before the first shader is made: materials without shader code of their own get the shared values too. */
export function litByDefault() { THREE.Material.prototype.onBeforeCompile = lit; }
