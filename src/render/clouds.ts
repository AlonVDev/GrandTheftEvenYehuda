// Clouds with a body: a field of water drops in the air above the town, in a layer that bends round the earth. Each line of
// sight is followed through it, and from every step on the way the sun is looked for. Clouds are far away and change slowly, so
// this is done a few rows a frame into a map of the sky, and the map is moved with the wind and the player in between.
import * as THREE from 'three';
import type { Quality } from './quality.ts';

/** Metres: how high the flat undersides are, how tall the tallest cloud is, and the thin ice clouds far above. */
const BASE = 1150, TALL = 1150, ICE = 7500;
/** Radius of the earth for the clouds, metres. A tenth of the real one, on purpose: the real bend begins to show only where haze has hidden everything. */
export const ROUND = 6.4e5;
/** Metres a second, from the west: x east, z south. */
const WIND = new THREE.Vector2(9, 2.5);
/** Metres after which a cloud has half gone into the haze, more or less. */
const HAZE = 16000;
/** Seconds in which the whole map is painted anew, and after a jump in time. */
const ROUND_TIME = 14, HURRY = 1.5;
/** Cosine of the angle the light may turn before the map is painted in a hurry. */
const JUMP = Math.cos(0.12);
/** Metres the player goes while a map is painted, at most, and in one frame more than anybody can fly. */
const FAR = 250, LEAP = 60;
/** Cells of the two blocks of noise. */
const COARSE = 64, FINE = 32;

const HASH = /* glsl */ `
vec3 hash(ivec3 p, int wrap){ uvec3 v = uvec3((p%wrap+wrap)%wrap)*uvec3(1664525u,1013904223u,374761393u)+1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v>>16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return vec3(v>>8u)/16777215.; }
float bubbles(vec3 p, int n){ p *= float(n); ivec3 i = ivec3(floor(p)); vec3 f = fract(p); float d = 1.; for(int x = -1; x <= 1; x++) for(int y = -1; y <= 1; y++) for(int z = -1; z <= 1; z++){ ivec3 o = ivec3(x,y,z); vec3 r = vec3(o)+hash(i+o,n)-f; d = min(d,dot(r,r)); } return 1.-sqrt(d); }
float corner(ivec3 i, ivec3 o, vec3 f, int n){ return dot(hash(i+o,n)*2.-1.,f-vec3(o)); }
float swell(vec3 p, int n){ p *= float(n); ivec3 i = ivec3(floor(p)); vec3 f = fract(p), u = f*f*f*(f*(f*6.-15.)+10.); ivec2 e = ivec2(0,1);
  return mix(mix(mix(corner(i,e.xxx,f,n),corner(i,e.yxx,f,n),u.x),mix(corner(i,e.xyx,f,n),corner(i,e.yyx,f,n),u.x),u.y),mix(mix(corner(i,e.xxy,f,n),corner(i,e.yxy,f,n),u.x),mix(corner(i,e.xyy,f,n),corner(i,e.yyy,f,n),u.x),u.y),u.z); }`;
/** One slice of a block of noise that repeats: r body of clouds, g and b smaller lumps, a wide swell for where clouds stand. */
const NOISE = HASH + /* glsl */ `
varying vec2 vUv; uniform float slice;
void main(){ vec3 p = vec3(vUv,slice);
  float s = swell(p,4)+swell(p,8)*.5+swell(p,16)*.25, a = bubbles(p,4), b = bubbles(p,8), c = bubbles(p,16), lumps = a*.625+b*.25+c*.125;
  float body = clamp((s*.75+.5-(1.-lumps)*.62)/(1.-(1.-lumps)*.62)*1.05,0.,1.);
  gl_FragColor = vec4(body, b*.625+c*.375, c, clamp(.5+.62*(swell(p+.37,3)+swell(p+.37,7)*.45+swell(p+.37,14)*.2),0.,1.)); }`;

/** How thick the cloud is at a place: metres east, height, south, moving with the wind. */
const FIELD = /* glsl */ `
precision highp sampler3D;
uniform sampler3D tBody; uniform float amount;
float low(vec3 p){ float h = (p.y-${BASE}.)/${TALL}.; if(h <= 0. || h >= 1.) return 0.;
  // Where air rises stand many clouds or a tall one, elsewhere none.
  float where1 = textureLod(tBody,vec3(p.xz/15000.,.21),0.).a*.6+textureLod(tBody,vec3(p.zx/6100.+.3,.63),0.).a*.4;
  float cover = smoothstep(.66-amount*.5,.92-amount*.42,where1); if(cover <= 0.) return 0.;
  // Flat below, round above, and the taller the more air rises.
  float roof = .22+.78*cover, shape = smoothstep(0.,.06,h)*smoothstep(roof,roof*.35,h);
  float body = textureLod(tBody,p/vec3(3900.,3300.,3900.),0.).r*.72+textureLod(tBody,p.zyx/1450.+.4,0.).g*.42;
  return clamp((body*shape-(1.-cover)*.62)/(1.-(1.-cover)*.62)-.15,0.,1.)*1.7; }
`;
/** Height over the ground after some metres in a direction, the ground being round; and the way to a layer. */
const SHELL = /* glsl */ `
float shell(float up, float high){ float a = ${ROUND.toFixed(1)}*up, b = 2.*${ROUND.toFixed(1)}*high+high*high; return b/(a+sqrt(a*a+b)); }`;

const PAINT = (steps: number, lights: number, near: number) => FIELD + SHELL + /* glsl */ `
varying vec2 vUv; uniform sampler3D tFine; uniform vec3 toLight; uniform vec2 at;
const float REACH[6] = float[6](35.,90.,180.,320.,560.,900.);
float fine(vec3 p, float d, bool close){ float h = (p.y-${BASE}.)/${TALL}.; vec3 n = textureLod(tFine,p/470.,0.).rgb; float lump = n.r*.625+n.g*.25+n.b*.125;
  #ifdef CLOSE
  if(close){ vec3 m = textureLod(tFine,p.yzx/131.,0.).rgb; lump = lump*.62+(m.r*.55+m.g*.45)*.38; }
  #endif
  // Wisps under a cloud, knobs on top of it.
  return clamp((d-mix(1.-lump,lump,clamp(h*7.,0.,1.))*(.72-.34*d))/(1.-.42),0.,1.); }
float phase(float c, float g){ return (1.-g*g)/pow(1.+g*g-2.*g*c,1.5); }
void main(){
  vec2 q = vUv*2.-1.; vec3 d = vec3((q.x+q.y)*.5,0.,(q.x-q.y)*.5); d.y = 1.-abs(d.x)-abs(d.z); d = normalize(d);
  float t = shell(d.y,${BASE}.), end = min(shell(d.y,${BASE + TALL}.), t+14000.), c = dot(d,toLight), left = 1., far = 0.; vec2 light = vec2(0.);
  // Light that has met many drops has forgotten where it came from: three rounds, each weaker, further and more even.
  vec3 throws = vec3(mix(phase(c,.80),phase(c,-.25),.35),mix(phase(c,.42),phase(c,-.12),.35),1.);
  float turn = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), step1 = max(${near.toFixed(1)},(end-t)/${steps}.); t += step1*turn;
  for(int i = 0; i < ${steps * 2}; i++){
    if(t > end || left < .015) break;
    vec2 xz = d.xz*t; vec3 p = vec3(xz.x+at.x,d.y*t+dot(xz,xz)/${(2 * ROUND).toFixed(1)},xz.y+at.y); float k = low(p);
    if(k <= 0.){ t += step1; continue; }
    k = fine(p,k,t < 6000.); float go = step1*.5; t += go; if(k <= .003) continue;
    float deep = 0., from = 0.; for(int j = 0; j < ${lights}; j++){ float r = REACH[j]; vec3 s = p+toLight*r; float n = low(s); deep += (j < 2 && n > 0. ? fine(s,n,false) : n)*(r-from); from = r; }
    deep *= .045; float h = (p.y-${BASE}.)/${TALL}.;
    float sun = exp(-deep)*throws.x+.55*exp(-deep*.32)*throws.y+.36*exp(-deep*.09)*throws.z;
    // Thin edges have few drops to throw light back; the open sky lights the top, the ground the underside.
    sun *= mix(1.,.42+.58*(1.-exp(-k*9.)),.5-.5*c); float sky = (.42+.58*smoothstep(0.,.7,h))*(.55+.45*exp(-k*2.2));
    float gone = left*(1.-exp(-k*.05*go)); light += gone*vec2(sun,sky); far += gone*clamp(h,0.,1.)*.8; left -= gone;
  }
  // Threads of ice, drawn out by the wind high above.
  float ti = shell(d.y,${ICE}.); vec2 i = d.xz*ti+at*1.6; i = mat2(.94,.34,-.34,.94)*i; i.y += 900.*textureLod(tBody,vec3(i/31000.,.4),0.).a;
  float threads = textureLod(tBody,vec3(i.x/52000.,i.y/9000.,.55),0.).r*.6+textureLod(tBody,vec3(i.x/21000.,i.y/2600.,.8),0.).g*.4, patch1 = smoothstep(.45,.75,textureLod(tBody,vec3(i/47000.,.1),0.).a);
  float ice = smoothstep(.34,.85,threads)*patch1*.42*left; light += ice*vec2(1.05+.25*throws.x,.9); far += ice; left -= ice;
  float a = 1.-left; gl_FragColor = vec4(sqrt(min(light.x*.2,1.)),min(light.y,1.),far,a)+(turn-.5)/255.; }`;

/** For the sky: the clouds in a direction, out of the last two maps. x: light of the sun on them, y: of the sky, z: how clear the air before them is, w: how much they hide. */
export const CLOUDS = SHELL + /* glsl */ `
uniform sampler2D tOld, tNew; uniform vec3 oldAt, newAt; uniform float fresh;
vec4 seen(sampler2D t, vec3 d, vec3 by, float far){ vec3 q = d*far+by; q.y = max(q.y,0.); vec2 o = q.xz/(abs(q.x)+q.y+abs(q.z)); o = vec2(o.x+o.y,o.x-o.y)*.5+.5; vec2 half1 = .75/vec2(textureSize(t,0)); vec4 c = (texture2D(t,o+half1)+texture2D(t,o-half1)+texture2D(t,o+vec2(half1.x,-half1.y))+texture2D(t,o+vec2(-half1.x,half1.y)))*.25; c.x *= c.x*5.; return c; }
// Seen from another place than it was painted from: low clouds pass by, threads of ice high above hardly move. Light, height and cover are multiplied by the cover in the map.
vec4 painted(sampler2D t, vec3 d, vec3 by){ float near = shell(d.y,${BASE + 400}.), far = shell(d.y,${ICE}.); vec4 a = seen(t,d,by,near), b = seen(t,d,by,far);
  a *= 1.-smoothstep(.8,.97,a.z/max(a.w,.01)); b *= smoothstep(.8,.97,b.z/max(b.w,.01)); float air = ${(-Math.LN2 / HAZE).toExponential(3)};
  return vec4(a.xy,a.w*exp(near*air),a.w)+vec4(b.xy,b.w*exp(far*air*.45),b.w)*(1.-a.w); }
vec4 cloudAt(vec3 d){ d.y = max(d.y,.0005); vec4 a = painted(tOld,d,oldAt), b = painted(tNew,d,newAt); 
  vec4 c = mix(a,b,fresh); c.xyz /= max(c.w,.004); c.w *= smoothstep(.0005,.03,d.y); return c; }
`;

/** Shade on the ground, seen from above: the same field, followed from the ground towards the sun. */
const SHADOWS = FIELD + /* glsl */ `
varying vec2 vUv; uniform vec3 toSun; uniform vec2 at; uniform float wide;
void main(){ vec2 p = at+(vUv-.5)*wide, way = toSun.xz/max(toSun.y,.06); float deep = 0.;
  for(int i = 0; i < 8; i++){ float h = ${BASE}.+${TALL}.*(float(i)+.5)/8.; deep += low(vec3(p.x+way.x*h,h,p.y+way.y*h)); }
  gl_FragColor = vec4(1.-exp(-deep*${((TALL / 8) * 0.018).toFixed(3)}),0.,0.,1.); }`;
/** Width of that picture in metres, its points, seconds between two of them. */
const SHADE = { wide: 1600, points: 160, every: 0.25 };
const FLAT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }';

interface Painted { target: THREE.WebGLRenderTarget; /** Where the player was, and how far the wind had come. */ at: THREE.Vector2; wind: THREE.Vector2; light: THREE.Vector3 }

export class Clouds {
  /** What the shader part CLOUDS reads. */
  readonly uniforms = { tOld: { value: null as THREE.Texture | null }, tNew: { value: null as THREE.Texture | null }, oldAt: { value: new THREE.Vector3() }, newAt: { value: new THREE.Vector3() }, fresh: { value: 1 } };
  readonly shade = new THREE.WebGLRenderTarget(SHADE.points, SHADE.points, { depthBuffer: false });
  private readonly wind = new THREE.Vector2();
  /** Two finished maps, the older one first, and the one being painted. */
  private maps: [Painted, Painted, Painted];
  private row = 0;
  private readonly eyeWas = new THREE.Vector2();
  private hurry = false;
  /** How far the newer map has replaced the older one, 0 to 1, and seconds that takes. */
  private fresh = 1;
  private fade = HURRY;
  private wait = 0;
  private readonly size: number;
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private readonly scene = new THREE.Scene();
  private readonly eye = new THREE.Camera();
  private readonly paint: THREE.ShaderMaterial;
  private readonly cast: THREE.ShaderMaterial;

  constructor(private readonly renderer: THREE.WebGLRenderer, q: Quality, light: THREE.Vector3) {
    this.quad.frustumCulled = false; this.scene.add(this.quad); this.size = q.clouds.size;
    const make = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: FLAT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
    const noise = make(NOISE, { slice: { value: 0 } }), blocks = [COARSE, FINE].map((n) => {
      const t = new THREE.WebGL3DRenderTarget(n, n, n, { depthBuffer: false }), x = t.texture; x.wrapS = x.wrapT = x.wrapR = THREE.RepeatWrapping; x.minFilter = x.magFilter = THREE.LinearFilter;
      const m = n === FINE ? make(HASH + 'varying vec2 vUv; uniform float slice; void main(){ vec3 p = vec3(vUv,slice); gl_FragColor = vec4(bubbles(p,3),bubbles(p,6),bubbles(p,12),1.); }', noise.uniforms) : noise;
      for (let i = 0; i < n; i++) { noise.uniforms.slice.value = (i + 0.5) / n; this.draw(m, t, i); }
      m.dispose(); return x;
    });
    const shared = { tBody: { value: blocks[0] }, tFine: { value: blocks[1] }, amount: { value: 0.5 } };
    this.paint = make((q.phone ? '' : '#define CLOSE\n') + PAINT(q.clouds.steps, q.clouds.lights, q.clouds.near), { ...shared, toLight: { value: new THREE.Vector3() }, at: { value: new THREE.Vector2() } });
    this.cast = make(SHADOWS, { tBody: shared.tBody, amount: shared.amount, toSun: { value: new THREE.Vector3() }, at: { value: new THREE.Vector2() }, wide: { value: SHADE.wide } });
    // The first sky is small and there at once; the first full one replaces it while the player looks round.
    const first = this.blank(q.clouds.size / 4); first.light.copy(light); this.rows(first, 0, first.target.height);
    this.maps = [first, first, this.blank(this.size)];
    this.maps[2].light.copy(light); this.hurry = true; this.place(new THREE.Vector3());
  }

  private blank(size: number): Painted {
    return { target: new THREE.WebGLRenderTarget(size, size, { depthBuffer: false }), at: new THREE.Vector2(), wind: new THREE.Vector2(), light: new THREE.Vector3() };
  }

  private draw(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget, layer = 0) {
    const r = this.renderer, before = r.getRenderTarget();
    this.quad.material = m; r.setRenderTarget(to, layer); r.render(this.scene, this.eye); r.setRenderTarget(before);
  }

  private rows(m: Painted, from: number, count: number) {
    const u = this.paint.uniforms, t = m.target;
    u.toLight.value.copy(m.light); u.at.value.subVectors(m.at, m.wind);
    t.scissorTest = true; t.scissor.set(0, from, t.width, count);
    this.draw(this.paint, t);
  }

  /** Where the maps are looked at from now: the wind and the player have moved on since they were painted. */
  private place(eye: THREE.Vector3) {
    const u = this.uniforms, [a, b] = this.maps;
    for (const [m, at] of [[a, u.oldAt.value], [b, u.newAt.value]] as const) at.set(eye.x - m.at.x - this.wind.x + m.wind.x, 0, eye.z - m.at.y - this.wind.y + m.wind.y);
    u.tOld.value = a.target.texture; u.tNew.value = b.target.texture; u.fresh.value = this.fresh;
  }

  /** The wind blows on and the next rows are painted. `light`: direction to the sun, or to the moon at night. `shaded`: whether clouds shade the ground; true when that picture is new. */
  update(dt: number, eye: THREE.Vector3, light: THREE.Vector3, toSun: THREE.Vector3, shaded: boolean, moved: boolean): boolean {
    // The faster the player goes, the sooner the map is too old. Who jumps to another place takes the clouds along.
    let gone = Math.hypot(eye.x - this.eyeWas.x, eye.z - this.eyeWas.y);
    if (gone > LEAP) { this.wind.x += eye.x - this.eyeWas.x; this.wind.y += eye.z - this.eyeWas.y; gone = 0; }
    this.eyeWas.set(eye.x, eye.z);
    this.wind.addScaledVector(WIND, dt); this.fresh = Math.min(1, this.fresh + dt / this.fade);
    const next = this.maps[2], high = next.target.height;
    // The light has jumped, as when somebody asks for a later hour: begin again, and quickly.
    if (!this.hurry && this.maps[1].light.dot(light) < JUMP) { this.hurry = true; this.row = 0; }
    if (this.row === 0) { next.at.set(eye.x, eye.z); next.wind.copy(this.wind); next.light.copy(light); }
    const count = Math.min(high - this.row, Math.max(1, Math.round(high * Math.min(1 / 30 / HURRY, this.hurry ? dt / HURRY : dt / ROUND_TIME + gone / FAR))));
    this.rows(next, this.row, count); this.row += count;
    if (this.row >= high) {
      const [old, last] = this.maps; this.row = 0; this.fresh = 0; this.fade = this.hurry ? HURRY : ROUND_TIME * 0.9; this.hurry = false;
      let free = old;
      if (old === last || old.target.width < this.size) { if (old !== last) old.target.dispose(); free = this.blank(this.size); }
      this.maps = [last, next, free];
    }
    this.place(eye);
    if (!shaded || ((this.wait -= dt) > 0 && !moved)) return false;
    this.wait = SHADE.every;
    this.cast.uniforms.toSun.value.copy(toSun); this.cast.uniforms.at.value.set(eye.x - this.wind.x, eye.z - this.wind.y); this.draw(this.cast, this.shade);
    return true;
  }

  /** How many clouds there are: 0.5 is fair weather. New ones come with the next map of the sky. */
  set amount(a: number) { this.paint.uniforms.amount.value = this.cast.uniforms.amount.value = a; }

  /** Width of the picture of the shade, metres. */
  readonly wide = SHADE.wide;
}
