// The finishing pass: the town is drawn into a high range picture with its depth; from the depth comes the soft shade in
// corners and under things, and the last step turns light into screen colours. For the maps it also ends the town at its border.
import * as THREE from 'three';
import { type Border, MIST, MISTY } from './border.ts';
import { DEPTH } from './depthglsl.ts';
import { LIT } from './lit.ts';
import type { Quality } from './quality.ts';
import { Retina, SEEN, type Seeing } from './retina.ts';

const VERTEX = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }';
const SHADE = (samples: number) => DEPTH + /* glsl */ `
uniform vec2 texel; uniform float reach;
void main(){
  vec2 at = vUv+texel*.01; vec3 p = place(at); if(-p.z > 160.){ gl_FragColor = vec4(1.); return; }
  vec3 r = place(at+vec2(texel.x,0.))-p, l = p-place(at-vec2(texel.x,0.)), u = place(at+vec2(0.,texel.y))-p, d = p-place(at-vec2(0.,texel.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
  float turn = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853, sum = 0.;
  float px = min(reach/(-p.z*lens.y*2.), .22);
  for(int i = 0; i < ${samples}; i++){
    float k = (float(i)+.5)/${samples}., a = turn+float(i)*2.399963; vec2 o = vec2(cos(a)*lens.y/lens.x,sin(a))*px*k;
    vec3 v = place(at+o)-p; float vv = dot(v,v), vn = dot(v,n)-.012+p.z*.0009;
    sum += max(vn,0.)/(vv+.05)*smoothstep(reach*reach*1.6,0.,vv)*(.35+k);
  }
  gl_FragColor = vec4(vec3(mix(clamp(1.-sum*${(2.6 / samples).toFixed(4)},0.,1.),1.,smoothstep(90.,160.,-p.z))),1.);
}`;
const BLUR = DEPTH + /* glsl */ `
uniform sampler2D tShade; uniform vec2 dir;
void main(){ float z = far(vUv), s = 0., w = 0.; for(int i = -3; i <= 3; i++){ vec2 u = vUv+dir*float(i); float k = exp(-float(i*i)*.16)*exp(-abs(far(u)-z)*(9./(1.+z*.12))); s += texture2D(tShade,u).r*k; w += k; } gl_FragColor = vec4(vec3(s/w),1.); }`;
const FINISH = DEPTH + MISTY + SEEN + /* glsl */ `
uniform sampler2D tColor, tShade, tGlow, tRays; uniform vec4 sunAt; uniform mat4 toWorld; uniform vec3 mist; uniform vec4 wets; uniform float hot, wobble;
#ifdef WETS
/** What a wet street mirrors: the picture itself, followed from the water upwards until something stands in the way. wets: the way up as the camera sees it, and seconds. */
vec4 mirrored(vec2 at){
  vec3 p = place(at), v = normalize(p), n = wets.xyz; float flat1 = -dot(v,n); if(flat1 <= 0. || -p.z > 120.) return vec4(0.);
  vec3 r = reflect(v,n); float t = .12+.02*-p.z, turn = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); t *= 1.+.3*turn;
  for(int i = 0; i < WETS; i++){
    vec3 s = p+r*t; if(s.z > -.15) break; vec2 u = s.xy/(-s.z*lens.xy)*.5+.5; if(u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) break;
    float deep = -s.z-far(u);
    if(deep > 0. && deep < .25+t*.32){ vec2 rim = smoothstep(vec2(0.),vec2(.08),u)*smoothstep(vec2(1.),vec2(.92),u); return vec4(min(texture2D(tColor,u).rgb,vec3(5.)),rim.x*rim.y*(.05+.95*pow(1.-flat1,4.))*smoothstep(120.,60.,-p.z)); }
    t *= float(STRIDE);
  }
  return vec4(0.);
}
#endif
void main(){
  vec3 c = texture2D(tColor,vUv).rgb;
  #ifdef SOFT
  // Over hot asphalt the air trembles, far away and low.
  vec2 at0 = vUv; if(hot > .02){ float z = far(vUv), k = hot*smoothstep(35.,140.,z)*step(z,lens.w*.9); at0 += vec2(sin(vUv.y*310.+wobble*5.)+sin(vUv.y*170.-wobble*3.3),sin(vUv.x*90.+wobble*4.))*.00055*k; c = texture2D(tColor,at0).rgb; }
  // A lens draws edges crisp: more of the middle than of what is beside it, and never beyond the brightest and darkest of them.
  { vec2 o = 1./vec2(textureSize(tColor,0)); vec3 n = texture2D(tColor,vUv+vec2(0.,o.y)).rgb, s = texture2D(tColor,vUv-vec2(0.,o.y)).rgb, e = texture2D(tColor,vUv+vec2(o.x,0.)).rgb, w = texture2D(tColor,vUv-vec2(o.x,0.)).rgb;
    vec3 lo = min(c,min(min(n,s),min(e,w))), hi = max(c,max(max(n,s),max(e,w))); c = clamp(c+(c-(n+s+e+w)*.25)*.42,lo,hi); }
  // An eye has no lens hood and no sharpener: it sees sharply only what it looks at.
  if(human > .5){ vec4 b = texture2D(tBlur,vUv); c = mix(texture2D(tColor,vUv).rgb,b.rgb,b.a); }
  float a = texture2D(tShade,vUv).r, l = dot(c,vec3(.25,.6,.15));
  // Sunlit places keep most of their light: only the sky's share is blocked in a corner.
  c *= mix(vec3(1.), pow(vec3(a),vec3(1.,1.04,1.1)), mix(1.,.5,smoothstep(.25,.9,l)));
  c += texture2D(tGlow,vUv).rgb*mix(.075,.12,human);
  #ifdef RAYS
  c += texture2D(tRays,vUv).rgb*sunAt.z;
  #endif
  #endif
  #ifdef WETS
  if(wets.w > 0.){ float m = -texture2D(tColor,vUv).a; if(m > .04){ vec4 r = mirrored(vUv); c = mix(c,r.rgb,r.a*min(1.,m)); } }
  #endif
  #ifdef SOFT
  // Shade is lit by the blue sky and light by the warm sun; towards the corners a lens gathers less.
  { float y = dot(c,vec3(.25,.6,.15)); c *= mix(vec3(1.,.995,1.),vec3(1.03,1.,.96),smoothstep(.05,.75,y)); c = mix(vec3(y),c,.99); vec2 v = (vUv-.5)*vec2(1.,.82); c *= 1.-.55*dot(v,v)*(1.-human); }
  if(human > .5){
    c *= exp2(texture2D(tEye,vec2(.5)).g);
    // In the dark only the cells that see no colour are left, and they see blue as brighter than red.
    float y = dot(c,vec3(.25,.6,.15)); c = mix(c,dot(c,vec3(.08,.55,.6))*vec3(.72,.95,1.5),dark*.75*(1.-smoothstep(.0,.05,y*toneMappingExposure)));
    // Where the sun fell the cells are tired: a dull greenish spot with a violet rim that goes along with the look.
    float t = texture2D(tSpots,vUv).r; c *= mix(vec3(1.),vec3(.42,.6,.38),smoothstep(.12,.7,t)); c *= mix(vec3(1.),vec3(.95,.72,1.),smoothstep(.02,.12,t)*(1.-smoothstep(.12,.4,t)));
    // Lids, seen from inside.
    vec2 q = vUv-.5; c *= smoothstep(0.,.14,(1.-lids)*.72-abs(q.y+.04)-q.x*q.x*.25+.14*(1.-lids)); }
  #endif
  gl_FragColor = vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #ifdef BORDER
  vec3 p = place(vUv);
  gl_FragColor.rgb = mix(gl_FragColor.rgb,mist,-p.z > lens.w*.99 ? 1. : misty((toWorld*vec4(p,1.)).xz));
  #endif
  gl_FragColor.rgb += (fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;
}`;
/** Light from the sun through gaps in trees and clouds: first the bright sky round the sun, then drawn out away from it. */
const SKYLIGHT = DEPTH + /* glsl */ `
uniform sampler2D tColor; uniform vec4 sunAt;
void main(){ vec2 d = (vUv-sunAt.xy)*vec2(lens.x/lens.y,1.); float open = texture2D(tDepth,vUv).r >= 1. ? 1. : 0.; vec3 c = min(texture2D(tColor,vUv).rgb,vec3(4.)); gl_FragColor = vec4(max(c-.35,0.)*open*exp(-dot(d,d)*5.),1.); }`;
const RAYS = (samples: number) => /* glsl */ `
uniform sampler2D tColor; uniform vec4 sunAt; uniform float reach; varying vec2 vUv;
void main(){ vec2 to = (sunAt.xy-vUv)*reach; float turn = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); vec3 s = vec3(0.); float w = 0.;
  for(int i = 0; i < ${samples}; i++){ float k = (float(i)+turn)/${samples}., f = 1.-.75*k; s += texture2D(tColor,vUv+to*k).rgb*f; w += f; } gl_FragColor = vec4(s/w,1.); }`;
const GLOW = /* glsl */ `
uniform sampler2D tColor; uniform vec2 step1; uniform float over; varying vec2 vUv;
void main(){ vec3 s = vec3(0.); for(int x = -2; x <= 2; x++) for(int y = -2; y <= 2; y++) s += min(texture2D(tColor,vUv+vec2(float(x),float(y))*step1).rgb, vec3(6.)); gl_FragColor = vec4(max(s/25.-over,0.),1.); }`;

export class Post {
  /** Metres over which things shade each other: a street has wide corners, a room small ones. */
  readonly reach = { value: 1.5 };
  private readonly color: THREE.WebGLRenderTarget;
  private readonly shade = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }));
  private readonly glow = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, type: THREE.HalfFloatType }));
  private readonly rays = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, type: THREE.HalfFloatType }));
  /** Where the sun is in the picture, and how strong its rays are. */
  private readonly sunAt = new THREE.Vector4();
  private readonly spot = new THREE.Vector3();
  private readonly scene = new THREE.Scene();
  private readonly eye = new THREE.Camera();
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private readonly lens = new THREE.Vector4();
  private readonly pass: Record<'shade' | 'blur' | 'glow' | 'open' | 'rays' | 'finish' | 'border', THREE.ShaderMaterial>;
  /** The way up as the camera sees it, and how wet the street is; 0 switches its mirror off. */
  private readonly wets = new THREE.Vector4();
  private readonly size = new THREE.Vector2();
  private readonly retina: Retina | null = null;

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly q: Quality, border: Border) {
    this.color = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) });
    const make = (fragmentShader: string, uniforms: Record<string, unknown>, defines: Record<string, number> = {}, toneMapped = false) => new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false, toneMapped, defines, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])) });
    const depth = { tDepth: this.color.depthTexture, lens: this.lens }, light = { tColor: this.color.texture, tShade: this.shade[0].texture, tGlow: this.glow[0].texture, tRays: this.rays[0].texture, sunAt: this.sunAt, wets: this.wets, hot: 0, wobble: 0 }, soft: Record<string, number> = q.shading ? { SOFT: 1, WETS: q.tier === 'desktop' ? 26 : 16, STRIDE: q.tier === 'desktop' ? 1.24 : 1.42, ...(q.rays ? { RAYS: 1 } : {}) } : {};
    if (q.shading) this.retina = new Retina(make, depth, this.color.texture, q.shading);
    const seen = this.retina ? this.retina.uniforms : {};
    this.pass = {
      shade: make(SHADE(q.shading), { ...depth, texel: new THREE.Vector2(), reach: this.reach }), blur: make(BLUR, { ...depth, tShade: null as THREE.Texture | null, dir: new THREE.Vector2() }),
      open: make(SKYLIGHT, { ...depth, tColor: this.color.texture, sunAt: this.sunAt }), rays: make(RAYS(q.rays || 1), { tColor: null, sunAt: this.sunAt, reach: 0 }),
      glow: make(GLOW, { tColor: null, step1: new THREE.Vector2(), over: 0 }), finish: make(FINISH, light, soft, true),
      border: make(FINISH, { ...depth, ...light, tBorder: border.uniforms.tBorder.value, borderAt: border.uniforms.borderAt.value, toWorld: new THREE.Matrix4(), mist: new THREE.Color().setStyle(MIST, THREE.LinearSRGBColorSpace) }, { ...soft, BORDER: 1 }, true),
    };
    // The eye's pictures change places every time, so the last step shares its values.
    for (const m of [this.pass.finish, this.pass.border]) Object.assign(m.uniforms, seen);
    this.quad.frustumCulled = false; this.scene.add(this.quad);
  }

  resize() {
    const { x, y } = this.renderer.getDrawingBufferSize(this.size), w = Math.ceil(x / 2), h = Math.ceil(y / 2);
    this.color.setSize(x, y);
    this.retina?.resize(x, y);
    for (const t of this.shade) t.setSize(w, h);
    for (const t of this.glow) t.setSize(Math.ceil(x / 8), Math.ceil(y / 8));
    for (const t of this.rays) t.setSize(Math.ceil(x / 4), Math.ceil(y / 4));
  }

  /** `ends`: for the maps, with mist instead of everything outside the border. `seeing`: somebody looks out of his own eyes. */
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, ends = false, sun: { dir: THREE.Vector3; rays: number } | null = null, seeing: Seeing | null = null) {
    const r = this.renderer, p = this.pass, ty = Math.tan((camera.fov * Math.PI) / 360);
    this.lens.set(ty * camera.aspect, ty, camera.near, camera.far);
    r.setRenderTarget(this.color); r.render(scene, camera);
    if (this.q.shading) this.soften();
    if (this.q.rays) this.shine(camera, sun);
    const up = this.spot.set(0, 1, 0).transformDirection(camera.matrixWorldInverse); this.wets.set(up.x, up.y, up.z, ends ? 0 : LIT.uWet.value.x); p.finish.uniforms.wobble.value = LIT.uWet.value.w % 1000; p.finish.uniforms.hot.value = ends ? 0 : LIT.uYear.value.w;
    this.retina?.see(seeing, this.draw);
    if (ends) p.border.uniforms.toWorld.value.copy(camera.matrixWorld);
    this.draw(ends ? p.border : p.finish, null);
  }

  private soften() {
    const p = this.pass, [a, b] = this.shade, [g, g2] = this.glow;
    p.shade.uniforms.texel.value.set(1 / this.color.width, 1 / this.color.height);
    this.draw(p.shade, a);
    p.blur.uniforms.tShade.value = a.texture; p.blur.uniforms.dir.value.set(1 / a.width, 0); this.draw(p.blur, b);
    p.blur.uniforms.tShade.value = b.texture; p.blur.uniforms.dir.value.set(0, 1 / a.height); this.draw(p.blur, a);
    p.glow.uniforms.tColor.value = this.color.texture; p.glow.uniforms.over.value = 0.8; p.glow.uniforms.step1.value.set(1.6 / g.width, 1.6 / g.height); this.draw(p.glow, g2);
    p.glow.uniforms.tColor.value = g2.texture; p.glow.uniforms.over.value = 0; p.glow.uniforms.step1.value.set(3 / g.width, 3 / g.height); this.draw(p.glow, g);
  }

  private shine(camera: THREE.PerspectiveCamera, sun: { dir: THREE.Vector3; rays: number } | null) {
    const p = this.pass, [a, b] = this.rays, s = this.sunAt, v = this.spot;
    s.z = 0;
    if (!sun || sun.rays <= 0) return;
    v.copy(sun.dir).transformDirection(camera.matrixWorldInverse);
    if (v.z > -0.25) return;
    const z = -v.z, x = v.x / z / this.lens.x, y = v.y / z / this.lens.y, off = Math.max(Math.abs(x), Math.abs(y));
    // The sun may stand a little outside the picture; then the rays come in from its edge.
    s.set(x * 0.5 + 0.5, y * 0.5 + 0.5, sun.rays * (1 - THREE.MathUtils.smoothstep(off, 1, 1.7)), 0);
    if (s.z <= 0) return;
    this.draw(p.open, a);
    for (const [from, to, reach] of [[a, b, 0.32], [b, a, 0.75]] as const) { p.rays.uniforms.tColor.value = from.texture; p.rays.uniforms.reach.value = reach; this.draw(p.rays, to); }
  }

  dispose() { this.retina?.dispose(); this.color.depthTexture?.dispose(); for (const t of [this.color, ...this.shade, ...this.glow, ...this.rays]) t.dispose(); for (const m of Object.values(this.pass)) m.dispose(); this.quad.geometry.dispose(); }

  private readonly draw = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => {
    this.quad.material = m;
    this.renderer.setRenderTarget(to); this.renderer.render(this.scene, this.eye);
  };
}
