// Sky, sun, soft light from the sky and the two shadow maps.
import * as THREE from 'three';
import { type FarTown, SHADOW_LAYER } from './far.ts';
import { MIRROR_LAYER } from './mirror.ts';
import { heightOfSun, homesAt, lampsAt, newTone, sunAt, toneAt } from './daylight.ts';
import { INDOOR, LIGHT } from './light.ts';
import { BOUNCE_LIGHT, LAMP_LIGHT, LIT, LIT_HEAD, litByDefault } from './lit.ts';
import type { Quality } from './quality.ts';

/** How much a cloud hides in a direction: the panorama of tools/clouds.py, drifting round with the wind. */
const CLOUDS = /* glsl */ `
uniform sampler2D tClouds; uniform float drift;
#ifdef FINE
float puff(vec2 p){ vec2 i = floor(p), f = p-i; f = f*f*(3.-2.*f); vec4 k = fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1.,0.),vec2(127.1,311.7)),dot(i+vec2(0.,1.),vec2(127.1,311.7)),dot(i+1.,vec2(127.1,311.7))))*43758.5453); return mix(mix(k.x,k.y,f.x),mix(k.z,k.w,f.x),f.y); }
float billow(vec2 p){ float s = 0., a = .5; for(int i = 0; i < 5; i++){ s += a*puff(p); p = mat2(1.6,1.2,-1.2,1.6)*p+3.7; a *= .5; } return s*1.03; }
#endif
vec2 cloudAt(vec3 d){ float up = max(d.y,0.); vec2 u = vec2(atan(d.x,-d.z)/6.2831853+drift, pow(asin(min(up,1.))/1.5707963,.7142857)), k;
  #ifdef FINE
  // Real clouds have no outline: the picture gives where one stands, and swirls down to a few metres tear its edge and model its body.
  float turn = u.x*6.2831853; vec2 p = vec2(cos(turn),sin(turn))*(1./(up+.22))*7.; float a = billow(p), b = billow(p*2.7+a*1.6), c = billow(p*2.7+a*1.6+vec2(.22,-.16));
  k = texture2D(tClouds,u+vec2(a-.5,b-.5)*vec2(.012,.05)).rg;
  float body = smoothstep(.0,.9,k.g*1.18-(1.-k.g)*(b-.30)*1.05); return vec2(clamp(k.r*(.80+.36*b)+(b-c)*.85*body,0.,1.), pow(body,1.25)*smoothstep(.03,.22,d.y));
  #else
  k = texture2D(tClouds,u).rg;
  // Their edges are frayed by smaller clouds of the same picture.
  float fine = texture2D(tClouds,u*vec2(5.,2.3)+vec2(.37,.11)).g*.65+texture2D(tClouds,u*vec2(13.,5.1)+vec2(.71,.23)).g*.35; k.g = clamp(k.g+(fine-.42)*1.1*k.g*(1.15-k.g),0.,1.); k.r *= .86+.28*fine; return vec2(k.r, smoothstep(.05,.97,k.g)*smoothstep(.05,.22,d.y));
  #endif
}
`;
const SKY = CLOUDS + /* glsl */ `
varying vec3 vDir; uniform vec3 top, horizon, ground, dusk, toSun, toMoon, sun, cloud, shade; uniform float disc, street, stars, time;
float h(float p){ return fract(sin(p*127.1)*43758.5453); }
float h3(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
void main(){
  vec3 d = normalize(vDir); float up = max(d.y,0.), to = dot(d,toSun), s = max(to,0.), round = atan(d.x,-d.z)/6.2831853;
  float side = .5+.5*dot(normalize(d.xz+1e-5),normalize(toSun.xz));
  // Pale and thick with haze at the horizon, deep blue above.
  vec3 c = mix(horizon, top, 1.-exp(-up*3.4)); c = mix(c, c*.86, smoothstep(.45,1.,up));
  // Dusk: a glowing band where the sun is, a rosy one on the other side.
  c = mix(c, dusk, min(1.,length(dusk))*(.85*side*side*side*exp(-up*7.)+.18*exp(-(up*7.-1.1)*(up*7.-1.1))*(1.-side)));
  float high = smoothstep(-.12,.04,toSun.y); vec3 halo = sun*high*(pow(s,6.)*.10+pow(s,60.)*.22+pow(s,700.)*.8); c += halo;
  if(stars > 0.){
    vec3 g = d*150., id = floor(g); float r = h3(id); vec3 f = fract(g)-.5;
    c += stars*step(.985,r)*smoothstep(.32,.0,length(f))*(.35+.65*fract(r*913.))*(.75+.25*sin(time*(2.+fract(r*77.)*3.)+r*99.))*smoothstep(.02,.3,d.y)*vec3(.75,.82,1.);
    float m = dot(d,toMoon); vec3 q = (d-toMoon)*38.; float face = .82+.18*sin(q.x*5.+1.)*sin(q.y*6.)*sin(q.z*4.+2.);
    c += stars*disc*(vec3(.95,.93,.85)*face*smoothstep(.99972,.99980,m)*1.3+vec3(.10,.12,.17)*pow(max(m,0.),400.));
  }
  vec2 k = cloudAt(d);
  // Edges of clouds before the sun shine, thick ones hide it; the side away from it takes the colour of the sky.
  float thin = k.y*(1.-k.y)*4.; vec3 lit1 = mix(shade, cloud, smoothstep(.2,.95,k.x)*(.55+.45*side));
  lit1 += sun*high*thin*(pow(s,8.)*.35+pow(s,90.)*2.2);
  c = mix(c, lit1+halo*.5, k.y*.96);
  c = mix(c, ground, smoothstep(0.,-.12,d.y)); c += sun*disc*high*smoothstep(.99955,.9998,to)*12.*(1.-k.y);
  // What smooth things mirror also has a street in it: a row of trees and houses, and the road below.
  if(street > .5){
    float cell = floor(round*34.), r = h(cell), lit = .55+.45*dot(normalize(d.xz),-normalize(toSun.xz)), in1 = fract(round*34.);
    float tall = r > .45 ? .10+.10*h(cell+7.) : (.11+.13*h(cell+3.))*sqrt(max(0.,1.-pow(in1*2.-1.,2.)));
    vec3 row = r > .45 ? mix(vec3(.26,.29,.34),vec3(.92,.86,.77),lit) : mix(vec3(.035,.05,.025),vec3(.10,.14,.05),lit);
    // The drawn street gets darker with the light that falls on it.
    float day = street-1.;
    c = mix(c, row*day, smoothstep(.012,-.012,d.y-max(tall,.05)));
    c = mix(c, (d.y < -.22 ? vec3(.20,.195,.185) : vec3(.36,.29,.26))*day, smoothstep(-.03,-.05,d.y));
  }
  gl_FragColor = vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const DIR = 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.); gl_Position = p; }';

/** Where clouds stand between the ground and the sun, seen from above: `at` is the middle, `wide` the width in metres. */
const SHADOWS = CLOUDS + /* glsl */ `
varying vec2 vUv; uniform vec3 toSun, at; uniform float wide;
void main(){ vec2 p = at.xy+(vUv-.5)*wide; vec3 d = normalize(vec3(p.x,0.,p.y)+toSun/max(toSun.y,.06)*1100.); gl_FragColor = vec4(cloudAt(d).y,0.,0.,1.); }`;
/** Width of that picture in metres, its points, seconds between two of them. */
const SHADE = { wide: 1600, points: 160, every: 0.25 };

// Two shadow maps for one sun: a sharp one round the camera and a still one of the wider surroundings, blended at the sharp one's edge.
const SUN_LOOP = /#if \( NUM_DIR_LIGHTS > 0 \) && defined\( RE_Direct \)[\s\S]*?#pragma unroll_loop_end\s*#endif/;
/** Spot lights only carry the shadows of lamps: the lamps themselves shine through their picture. */
const SPOT_LOOP = /#if \( NUM_SPOT_LIGHTS > 0 \) && defined\( RE_Direct \)[\s\S]*?#pragma unroll_loop_end\s*#endif/;
const NEAR = { from: 1, to: 320 }, FAR = { from: 1, to: 900 };
/** Metres that the edge of a shadow is wide for each metre to what throws it: a branch overhead is blurred, a shoe on the ground sharp. Wider than under a clear sky, as in thin haze. */
const SPREAD = 0.028;
/** A shadow with such an edge. First the distance to what stands in the way is felt out in four steps, then the edge is drawn that wide. `m`: share of the map per metre, and of its depth. */
const softShadow = (feel: number, taps: number) => /* glsl */ `
float softShadow(sampler2DShadow map, vec4 c, float bias, vec2 m){
  vec3 p = c.xyz/c.w; p.z += bias; if(p.x < 0. || p.y < 0. || p.x > 1. || p.y > 1. || p.z > 1.) return 1.;
  float turn = interleavedGradientNoise(gl_FragCoord.xy)*PI2; vec4 far = vec4(.12,.6,2.2,7.), wide = vec4(.05,.14,.2,.26), hit = vec4(0.);
  for(int j = 0; j < 4; j++) for(int i = 0; i < ${feel}; i++) hit[j] += 1.-texture(map,vec3(p.xy+vogelDiskSample(i,${feel},turn+float(j))*wide[j]*m.x,p.z-far[j]*m.y));
  hit /= ${feel}.; float most = max(max(hit.x,hit.y),max(hit.z,hit.w));
  float away = most > 0. ? dot(hit,vec4(.12,.48,1.6,4.8))/most : 0., r = clamp(away*${SPREAD},.022,.2), sum = 0.;
  // The wider the edge, the further from the surface it is looked for: a slope must not shade itself.
  for(int i = 0; i < ${taps}; i++){ vec2 o = vogelDiskSample(i,${taps},turn)*r; sum += texture(map,vec3(p.xy+o*m.x,p.z-max(length(o)-.03,0.)*1.6*m.y)); }
  return sum/${taps}.;
}`;
export function patchLights(q: Quality) {
  litByDefault();
  const soft = !q.phone, map = (wide: number, d: { from: number; to: number }) => `vec2(${(1 / (2 * wide)).toFixed(7)},${(1 / (d.to - d.from)).toFixed(7)})`;
  THREE.ShaderChunk.lights_pars_begin = LIT_HEAD + THREE.ShaderChunk.lights_pars_begin;
  if (soft) THREE.ShaderChunk.shadowmap_pars_fragment += `\n#if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF )\n${softShadow(q.tier === 'desktop' ? 4 : 2, q.tier === 'desktop' ? 12 : 7)}\n#endif\n`;
  const near = soft ? `softShadow(directionalShadowMap[0], nearAt, d1.shadowBias, ${map(q.shadow.radius, NEAR)})` : 'getShadow(directionalShadowMap[0], d1.shadowMapSize, d1.shadowIntensity, d1.shadowBias, d1.shadowRadius, nearAt)';
  THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(SPOT_LOOP, '').replace(SUN_LOOP, (loop) => `
float sunny = 1.;
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 2 && defined( RE_Direct )
  getDirectionalLightInfo( directionalLights[0], directLight );
  if(receiveShadow){
    vec4 nearAt = vDirectionalShadowCoord[0]; vec2 edge = abs(nearAt.xy-.5)*2.; float out1 = smoothstep(.8,.97,max(edge.x,edge.y)), s1 = 1., s2 = 1.;
    DirectionalLightShadow d1 = directionalLightShadows[0], d2 = directionalLightShadows[1];
    if(out1 < 1.) s1 = ${near};
    if(out1 > 0.) s2 = getShadow(directionalShadowMap[1], d2.shadowMapSize, d2.shadowIntensity, d2.shadowBias, d2.shadowRadius, vDirectionalShadowCoord[1]);
    sunny = mix(s1, s2, out1);
  }
  sunny *= cloudShade(worldOf(geometryPosition)); directLight.color *= sunny*carved;
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#else
${loop}
#endif` + LAMP_LIGHT) + BOUNCE_LIGHT;
}

/** Share of the light that streets, stones and dry gardens throw back. */
const BOUNCE = new THREE.Color().setRGB(0.5, 0.42, 0.31, THREE.LinearSRGBColorSpace);
/** Cosine of the angle the light may turn before the still shadows are drawn again: a degree and a half. */
const TURNED = Math.cos(0.026);
const LIT_TIME = { value: 0 };
/** Lights the moon instead of the sun once it is this far below the horizon, degrees. */
const MOON = new THREE.Vector3(-0.42, 0.66, 0.62).normalize(), CHANGE = -4;
/** The sun's shadows are never longer than from this height, degrees: beyond it they would be endless. */
const LOWEST = 3.5;

export class Sky {
  private readonly far: THREE.DirectionalLight;
  /** What paint and window panes mirror: the sky over a street. */
  readonly street: THREE.Texture;
  readonly sun: THREE.DirectionalLight;
  /** Hour of the day, 0 to 24. */
  hour = -1;
  private readonly tone = newTone();
  private readonly uniforms;
  private readonly baked;
  private readonly only = new THREE.Scene();
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly soft: THREE.WebGLRenderTarget[];
  /** Height of the sun when its light was last gathered, and direction of the light when the still shadows were drawn. */
  private bakedAt = NaN;
  private readonly castAt = new THREE.Vector3();
  private readonly shadow: { target: THREE.WebGLRenderTarget; scene: THREE.Scene; eye: THREE.Camera; at: { value: THREE.Vector3 }; wait: number };
  private readonly dome: THREE.Mesh;
  private readonly reach: number;
  private readonly from = new THREE.Vector3(Infinity, 0, 0);
  private readonly tiny = new THREE.WebGLRenderTarget(1, 1);
  private readonly nowhere = new THREE.OrthographicCamera(-0.01, 0.01, 0.01, -0.01, 0.01, 0.02);
  private readonly radius: number;
  private readonly texel: number;
  private readonly centre = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene, q: Quality, clouds: THREE.Texture) {
    const color = () => ({ value: new THREE.Color() }), shared = { sun: color(), dusk: color(), cloud: color(), shade: color(), toSun: { value: new THREE.Vector3(0, 1, 0) }, toMoon: { value: MOON }, tClouds: { value: clouds }, drift: { value: 0 }, stars: { value: 0 }, time: LIT_TIME };
    const own = (disc: number) => ({ ...shared, top: color(), horizon: color(), ground: color(), disc: { value: disc }, street: { value: 0 } });
    this.uniforms = own(1); this.baked = own(0);
    const material = (uniforms: Record<string, THREE.IUniform>, toneMapped: boolean) => new THREE.ShaderMaterial({ uniforms, fragmentShader: SKY, defines: q.phone ? {} : { FINE: '' }, vertexShader: DIR, side: THREE.BackSide, depthWrite: false, depthTest: false, toneMapped });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), material(this.uniforms, true));
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    clouds.wrapS = THREE.RepeatWrapping; clouds.wrapT = THREE.ClampToEdgeWrapping; clouds.generateMipmaps = false; clouds.minFilter = THREE.LinearFilter;
    // The light that comes from the whole sky, taken from the same picture that is drawn.
    this.only.add(new THREE.Mesh(this.dome.geometry, material(this.baked, false)));
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.soft = [0, 1].map(() => this.pmrem.fromScene(this.only, 0, 0.1, 50));
    this.street = this.soft[0].texture; scene.environment = this.soft[1].texture;
    const at = { value: new THREE.Vector3() }, cast = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ fragmentShader: SHADOWS, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }', depthTest: false, depthWrite: false, uniforms: { tClouds: shared.tClouds, drift: shared.drift, toSun: shared.toSun, at, wide: { value: SHADE.wide } } }));
    cast.frustumCulled = false;
    this.shadow = { target: new THREE.WebGLRenderTarget(SHADE.points, SHADE.points, { depthBuffer: false }), scene: new THREE.Scene().add(cast), eye: new THREE.Camera(), at, wait: 0 };
    LIT.tShade.value = this.shadow.target.texture;
    scene.add(this.dome);
    scene.fog = new THREE.Fog(new THREE.Color(), LIGHT.hazeFrom, LIGHT.hazeTo);

    this.sun = new THREE.DirectionalLight();
    this.radius = q.shadow.radius;
    this.texel = (this.radius * 2) / q.shadow.size;
    this.sun.castShadow = true;
    const s = this.sun.shadow, c = s.camera;
    s.mapSize.set(q.shadow.size, q.shadow.size);
    c.left = c.bottom = -this.radius; c.right = c.top = this.radius; c.near = NEAR.from; c.far = NEAR.to;
    s.bias = -0.0004; s.normalBias = this.texel * 1.6; s.radius = q.phone ? 2.1 : 2.2;
    const f = (this.far = new THREE.DirectionalLight(0xffffff, 0)), fs = f.shadow, reach = (this.reach = q.shadow.reach);
    f.castShadow = true; fs.autoUpdate = false; fs.mapSize.set(q.shadow.far, q.shadow.far);
    fs.camera.left = fs.camera.bottom = -reach; fs.camera.right = fs.camera.top = reach; fs.camera.near = FAR.from; fs.camera.far = FAR.to;
    fs.bias = -0.0006; fs.normalBias = ((reach * 2) / q.shadow.far) * 1.5; fs.radius = 1.6;
    f.layers.enable(SHADOW_LAYER); this.nowhere.layers.set(SHADOW_LAYER); this.nowhere.position.y = 5000; this.nowhere.updateMatrixWorld();
    for (const o of [this.sun, f, this.dome]) o.layers.enable(MIRROR_LAYER);
    scene.add(this.sun, this.sun.target, f, f.target);
    this.set(LIGHT.start);
  }

  /** Direction to the sun itself, also when it is below the horizon. */
  get toSun(): THREE.Vector3 { return this.uniforms.toSun.value; }
  private readonly mix = new THREE.Color();
  private readonly sum = new THREE.Color();
  private morning: THREE.Color | null = null;
  /** Strength of the sunrays: most when the sun is low. */
  get rays() { return LIGHT.rays * THREE.MathUtils.smoothstep(this.height, -1.5, 4) * (1 - 0.65 * THREE.MathUtils.smoothstep(this.height, 15, 45)); }
  /** Height of the sun, degrees. */
  height = 0;
  /** How dark it is, 0 to 1, as the lamps see it. */
  dark = 0;

  /** Make it this hour of the day. */
  set(hour: number) {
    if (hour === this.hour) return;
    this.hour = hour;
    const u = this.uniforms, height = heightOfSun(hour), t = toneAt(height, this.tone), put = (c: THREE.Color, v: [number, number, number]) => c.setRGB(...v, THREE.LinearSRGBColorSpace);
    sunAt(hour, u.toSun.value); this.height = height;
    for (const k of ['top', 'horizon', 'ground', 'dusk', 'cloud', 'shade'] as const) put(u[k].value, t[k]);
    put(u.sun.value, t.sun); u.stars.value = THREE.MathUtils.smoothstep(-height, 5, 13);
    this.renderer.toneMappingExposure = t.exposure;
    this.dark = lampsAt(height);
    LIT.uLampAt.value.w = this.dark * LIGHT.lamps; LIT.uHomes.value.set(homesAt(hour), LIGHT.homes * this.dark, LIGHT.shops[0] + (LIGHT.shops[1] - LIGHT.shops[0]) * this.dark);
    LIT.uShadeAt.value.w = THREE.MathUtils.smoothstep(height, 2, 12) * LIGHT.cloudShade;
    // The shadows need a light that stands above the ground: the low sun, then the moon.
    const night = height < CHANGE, dir = LIGHT.toSun;
    if (night) dir.copy(MOON); else { dir.copy(u.toSun.value); const low = Math.sin((LOWEST * Math.PI) / 180); if (dir.y < low) { dir.y = 0; dir.normalize().multiplyScalar(Math.sqrt(1 - low * low)); dir.y = low; } }
    put(this.sun.color, t.sun); this.sun.intensity = night ? t.sunPower * THREE.MathUtils.smoothstep(CHANGE - height, 0, 3) : t.sunPower;
    put(INDOOR.day, t.fillHorizon).multiplyScalar(t.skyPower); put(INDOOR.sun, t.sun).multiplyScalar(height < 1 ? 0 : t.sunPower); INDOOR.lamps = lampsAt(height - 6);
    LIT.uBounce.value.copy(this.sun.color).multiplyScalar(this.sun.intensity * dir.y).multiply(BOUNCE);
    this.right.set(dir.z, 0, -dir.x).normalize(); this.up.crossVectors(dir, this.right);
    // What falls on a tree or a wall now, beside the morning in which the pictures of distant trees are taken.
    const all = this.mix.copy(this.sun.color).multiplyScalar(this.sun.intensity * 0.5 * Math.max(0.15, dir.y)).add(put(this.sum, t.fillHorizon).multiplyScalar(t.skyPower * 0.62));
    if (!this.morning) this.morning = all.clone();
    LIGHT.tint.value.setRGB(all.r / this.morning.r, all.g / this.morning.g, all.b / this.morning.b, THREE.LinearSRGBColorSpace);
    (this.scene.fog as THREE.Fog).color.copy(u.horizon.value).lerp(u.dusk.value, 0.25 * Math.min(1, u.dusk.value.r));
    this.gather(height, LIGHT.tint.value.g);
  }

  /** The soft light of the sky and what glass mirrors, gathered anew when the sun has moved enough to be seen. */
  private gather(height: number, light: number) {
    // From this height on nothing gets darker any more.
    height = Math.max(height, -14);
    const step = height > 20 ? 8 : height > 8 ? 2.5 : 1;
    if (Math.abs(height - this.bakedAt) < step && height > 20 === this.bakedAt > 20) return;
    this.bakedAt = height;
    const b = this.baked, u = this.uniforms, t = this.tone, r = this.renderer, before = r.getRenderTarget();
    for (const [i, street] of [[0, true], [1, false]] as const) {
      b.street.value = street ? 1 + Math.max(0.001, Math.min(1, light)) : 0;
      if (street) for (const k of ['top', 'horizon', 'ground'] as const) b[k].value.copy(u[k].value);
      else { b.top.value.setRGB(...t.fillTop, THREE.LinearSRGBColorSpace); b.horizon.value.setRGB(...t.fillHorizon, THREE.LinearSRGBColorSpace); b.ground.value.setRGB(...t.fillGround, THREE.LinearSRGBColorSpace); }
      const out = this.pmrem.fromScene(this.only, 0, 0.1, 50);
      // Every material keeps the texture it was given at the start; only what the graphics card holds for it changes places with the new one.
      const mine = r.properties.get(this.soft[i].texture) as { __webglTexture: WebGLTexture }, fresh = r.properties.get(out.texture) as { __webglTexture: WebGLTexture };
      [mine.__webglTexture, fresh.__webglTexture] = [fresh.__webglTexture, mine.__webglTexture]; out.dispose();
    }
    r.setRenderTarget(before);
    this.scene.environmentIntensity = t.skyPower;
  }

  /** Clouds and stars move on; the clouds' shade on the ground follows them. */
  update(dt: number, at: THREE.Vector3) {
    LIT_TIME.value = LIT.uWind.value.x;
    this.uniforms.drift.value = (this.uniforms.drift.value + dt * LIGHT.drift) % 1;
    const s = this.shadow, w = LIT.uShadeAt.value;
    if (w.w <= 0 || ((s.wait -= dt) > 0 && Math.hypot(at.x - w.x, at.z - w.y) < SHADE.wide / 4)) return;
    s.wait = SHADE.every; w.set(at.x, at.z, 1 / SHADE.wide, w.w); s.at.value.set(at.x, at.z, 0);
    const r = this.renderer, before = r.getRenderTarget(); r.setRenderTarget(s.target); r.render(s.scene, s.eye); r.setRenderTarget(before);
  }

  /** Draw the still shadow map again when the player has come a good part of the way to its edge. */
  updateFar(renderer: THREE.WebGLRenderer, scene: THREE.Scene, at: THREE.Vector3, town: FarTown) {
    if (at.distanceTo(this.from) < this.reach * 0.3 && this.castAt.dot(LIGHT.toSun) > TURNED) return;
    this.from.copy(at); this.castAt.copy(LIGHT.toSun);
    town.castFrom(at.x, at.z, this.reach * 1.3);
    this.far.target.position.copy(at); this.far.position.copy(at).addScaledVector(LIGHT.toSun, 450);
    this.far.shadow.needsUpdate = true;
    renderer.setRenderTarget(this.tiny); renderer.render(scene, this.nowhere); renderer.setRenderTarget(null);
  }

  /** Keep the shadow map around the view, moved in whole texels so edges don't crawl. */
  follow(camera: THREE.Camera, look: THREE.Vector3) {
    this.centre.copy(camera.position).addScaledVector(look, this.radius * 0.62);
    const a = this.centre.dot(this.right), b = this.centre.dot(this.up);
    this.centre.addScaledVector(this.right, Math.round(a / this.texel) * this.texel - a).addScaledVector(this.up, Math.round(b / this.texel) * this.texel - b);
    this.sun.target.position.copy(this.centre);
    this.sun.position.copy(this.centre).addScaledVector(LIGHT.toSun, 170);
  }
}
