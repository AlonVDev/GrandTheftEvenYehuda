// What an eye does with the light it gets, in first person: it looks sharply at one distance and only in the middle, its pupil opens in a
// dark room and closes in the sun, and very bright things leave a spot in it for a while. Everything stays on the graphics chip.
import * as THREE from 'three';
import { DEPTH } from './depthglsl.ts';

/** Width of the pupil in metres by day and at night, one and a half times the real one: a screen is smaller than the world. */
const PUPIL = { day: 0.0052, night: 0.0085 };
/** Seconds: to look at another distance, to get used to brighter and to darker, and until a spot has faded. */
const TIME = { focus: 0.11, bright: 0.3, dark: 1.5, spot: 2.6 };
/** Light of the street on a clear day, for which the pictures are made; how much of a difference the pupil evens out; the most it dims, and brightens by day and at night. */
const LIGHT = { usual: 0.33, even: 0.42, least: 0.6, most: [1.75, 1.2] as const };
/** Widest blur, as a share of the picture's height. */
const WIDE = 0.0052;

/** One pixel that remembers: r nearness of what is looked at (1 / metres), g how far the pupil is open, as a power of two. */
const STATE = DEPTH + /* glsl */ `
uniform sampler2D tColor, tWas; uniform float dt, fresh, most;
void main(){
  float near = 0., w = 0.;
  for(int i = 0; i < 13; i++){ float a = float(i)*2.399963, r = sqrt(float(i)/13.)*.035; float k = 1.-r*18.; near += k/far(vec2(.5)+vec2(cos(a)*lens.y/lens.x,sin(a))*r); w += k; }
  float sum = 0., n = 0.;
  for(int x = 0; x < 12; x++) for(int y = 0; y < 9; y++){ vec2 u = (vec2(float(x),float(y))+.5)/vec2(12.,9.); vec2 d = u-.5; float k = exp(-dot(d,d)*4.); sum += k*log2(clamp(dot(texture2D(tColor,u).rgb,vec3(.25,.6,.15)),.004,8.)); n += k; }
  float open = clamp((log2(${LIGHT.usual})-sum/n)*${LIGHT.even},${Math.log2(LIGHT.least).toFixed(3)},log2(most));
  vec4 was = texture2D(tWas,vec2(.5)); vec2 to = vec2(min(near/w,5.),open), k = 1.-exp(-dt/vec2(${TIME.focus},open < was.g ? ${TIME.bright} : ${TIME.dark}));
  gl_FragColor = vec4(mix(was.rg,to,max(k,vec2(fresh))),0.,1.); }`;
/** Spots that the sun leaves, where on the eye it fell. */
const SPOTS = /* glsl */ `
uniform sampler2D tColor, tWas; uniform float dt, fresh; uniform vec2 step1; varying vec2 vUv;
void main(){ float b = 0.; for(int x = -1; x <= 1; x++) for(int y = -1; y <= 1; y++) b += smoothstep(8.,13.,dot(texture2D(tColor,vUv+vec2(float(x),float(y))*step1).rgb,vec3(.3,.5,.2)));
  float was = texture2D(tWas,vUv).r*exp(-dt/${TIME.spot})*(1.-fresh); gl_FragColor = vec4(was+(1.-was)*(1.-exp(-b*dt*.9)),0.,0.,1.); }`;
/** The unsharp picture at half size; a: how much of it is seen. */
const BLUR = (samples: number) => DEPTH + /* glsl */ `
uniform sampler2D tColor, tEye; uniform float pupil;
float wide(float z, float f){ return min(.5*pupil*abs(1./z-f)/(2.*lens.y),${WIDE}); }
void main(){
  float f = texture2D(tEye,vec2(.5)).r, z = far(vUv); vec2 e = (vUv-.5)*2.; e.x *= min(1.,lens.x/lens.y/1.78);
  // Away from the middle an eye has fewer cells: things are there, but not sharp.
  float side = .0012*smoothstep(.55,1.3,length(e)), own = max(wide(z,f),side), spill = 0., w = 1.; vec3 s = min(texture2D(tColor,vUv).rgb,vec3(12.));
  float turn = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853;
  for(int i = 0; i < ${samples}; i++){ float r = sqrt((float(i)+.5)/${samples}.)*${WIDE}, a = turn+float(i)*2.399963; vec2 u = vUv+vec2(cos(a)*lens.y/lens.x,sin(a))*r;
    // Something near spreads over what is behind it, never the other way round.
    float d = far(u), c = max(wide(d,f),side), k = smoothstep(r*.75,r*1.15+1e-5,d > z*1.03 ? min(c,own) : c); s += min(texture2D(tColor,u).rgb,vec3(12.))*k; w += k; if(d < z*.97) spill += k; }
  gl_FragColor = vec4(s/w,max(smoothstep(.0005,.0016,own),min(1.,spill/${samples}.*2.5))); }`;

/** For the last step of the picture: `human` is 0 for every picture that is not seen by somebody. */
export const SEEN = /* glsl */ `
uniform sampler2D tEye, tSpots, tBlur; uniform float human, dark, lids;`;

export interface Seeing { dt: number; /** 0 by day, 1 at night. */ dark: number; /** 0 open to 1 shut. */ lids: number; /** The eye was somewhere else before. */ fresh: boolean }

export class Retina {
  private readonly state = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
  private readonly spots = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, type: THREE.HalfFloatType }));
  private readonly blur = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, type: THREE.HalfFloatType });
  readonly uniforms = { tEye: { value: this.state[0].texture }, tSpots: { value: this.spots[0].texture }, tBlur: { value: this.blur.texture }, human: { value: 0 }, dark: { value: 0 }, lids: { value: 0 } };
  private readonly look: THREE.ShaderMaterial;
  private readonly burn: THREE.ShaderMaterial;
  private readonly soft: THREE.ShaderMaterial;
  private open = false;

  constructor(make: (shader: string, uniforms: Record<string, unknown>) => THREE.ShaderMaterial, depth: Record<string, unknown>, color: THREE.Texture, samples: number) {
    this.look = make(STATE, { ...depth, tColor: color, tWas: null, dt: 0, fresh: 1, most: 1 });
    this.burn = make(SPOTS, { tColor: color, tWas: null, dt: 0, fresh: 1, step1: new THREE.Vector2() });
    this.soft = make(BLUR(samples), { ...depth, tColor: color, tEye: null, pupil: PUPIL.day });
  }

  resize(x: number, y: number) { this.blur.setSize(Math.ceil(x / 2), Math.ceil(y / 2)); for (const t of this.spots) t.setSize(Math.ceil(x / 8), Math.ceil(y / 8)); this.open = false; this.burn.uniforms.step1.value.set(2.6 / x, 2.6 / y); }

  /** Once per picture, after the scene was drawn; null when nobody looks out of his eyes. */
  see(s: Seeing | null, draw: (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget) => void) {
    const u = this.uniforms; u.human.value = s ? 1 : 0;
    if (!s) { this.open = false; return; }
    const fresh = this.open && !s.fresh ? 0 : 1, mix = THREE.MathUtils.lerp, a = this.look.uniforms, b = this.burn.uniforms, c = this.soft.uniforms; this.open = true;
    this.state.reverse(); a.tWas.value = this.state[1].texture; a.dt.value = s.dt; a.fresh.value = fresh; a.most.value = mix(LIGHT.most[0], LIGHT.most[1], s.dark); draw(this.look, this.state[0]);
    this.spots.reverse(); b.tWas.value = this.spots[1].texture; b.dt.value = s.dt; b.fresh.value = fresh; draw(this.burn, this.spots[0]);
    c.tEye.value = this.state[0].texture; c.pupil.value = mix(PUPIL.day, PUPIL.night, s.dark); draw(this.soft, this.blur);
    u.tEye.value = this.state[0].texture; u.tSpots.value = this.spots[0].texture; u.dark.value = s.dark; u.lids.value = s.lids;
  }

  dispose() { for (const t of [...this.state, ...this.spots, this.blur]) t.dispose(); for (const m of [this.look, this.burn, this.soft]) m.dispose(); }
}
