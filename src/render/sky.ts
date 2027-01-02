// Sky, sun, soft light from the sky and the two shadow maps.
import * as THREE from 'three';
import { type FarTown, SHADOW_LAYER } from './far.ts';
import { MIRROR_LAYER } from './mirror.ts';
import { type Tone, heightOfSun, homesAt, lampsAt, newTone, sunAt, toneAt } from './daylight.ts';
import { CLOUDS, Clouds, ROUND } from './clouds.ts';
import { ClearSky, ROW, SKY_HIGH, SKY_WIDE, luminance } from './atmosphere.ts';
import { INDOOR, LIGHT } from './light.ts';
import { BOUNCE_LIGHT, LAMP_LIGHT, LIT, LIT_HEAD, litByDefault } from './lit.ts';
import type { Quality } from './quality.ts';

const SKY = CLOUDS + /* glsl */ `
varying vec3 vDir; uniform vec3 top, horizon, ground, toSun, toMoon, sun, cloud, shade; uniform float disc, street, stars, time, dip, air, night; uniform vec4 veil; uniform sampler2D tAir;
float h(float p){ return fract(sin(p*127.1)*43758.5453); }
float h3(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
void main(){
  // The horizon of a round earth sinks as one goes up.
  vec3 d = normalize(vDir); float y = d.y+dip, up = clamp(y,0.,1.), to = dot(d,toSun), s = max(to,0.), round = atan(d.x,-d.z)/6.2831853;
  float side = .5+.5*dot(normalize(d.xz+1e-5),normalize(toSun.xz));
  // Pale and thick with haze at the horizon, deep blue above: by day as the air scatters the light, at night in given colours.
  vec3 c = mix(horizon, top, 1.-exp(-up*3.4)), clear = texture2D(tAir,vec2(acos(clamp(side*2.-1.,-1.,1.))/3.14159265*${((SKY_WIDE - 1) / SKY_WIDE).toFixed(5)}+${(0.5 / SKY_WIDE).toFixed(5)},pow(up,${ROW.toFixed(2)})*${((SKY_HIGH - 1) / SKY_HIGH).toFixed(5)}+${(0.5 / SKY_HIGH).toFixed(5)})).rgb*air;
  c = mix(clear, c, night);
  float high = smoothstep(-.12,.04,toSun.y); vec3 halo = sun*high*(pow(s,60.)*.10+pow(s,700.)*.8); c += halo;
  if(stars > 0.){
    vec3 g = d*150., id = floor(g); float r = h3(id); vec3 f = fract(g)-.5;
    c += stars*step(.985,r)*smoothstep(.32,.0,length(f))*(.35+.65*fract(r*913.))*(.75+.25*sin(time*(2.+fract(r*77.)*3.)+r*99.))*smoothstep(.02,.3,d.y)*vec3(.75,.82,1.);
    float m = dot(d,toMoon); vec3 q = (d-toMoon)*38.; float face = .82+.18*sin(q.x*5.+1.)*sin(q.y*6.)*sin(q.z*4.+2.);
    c += stars*disc*(vec3(.95,.93,.85)*face*smoothstep(.99972,.99980,m)*1.3+vec3(.10,.12,.17)*pow(max(m,0.),400.));
  }
  vec4 k = cloudAt(d);
  // Clouds take the sun's light and the sky's, and far ones go pale in the haze like everything else.
  c = mix(c, mix(c, cloud*k.x+shade*k.y, k.z), k.w);
  // Rain clouds without gaps, dust from the desert or haze: one even veil, brighter towards the sun.
  c = mix(c, veil.rgb*(.82+.3*(1.-up)+.35*pow(s,6.)*(1.-night)), veil.w*mix(1.,.82,up));
  c = mix(c, ground, smoothstep(0.,-.12,y)); { float edge = clamp((1.-to)/.00012,0.,1.); c += sun*disc*high*(1.-veil.w*.995)*smoothstep(1.,.86,edge)*(.55+.45*sqrt(1.-edge*edge))*14.*(1.-k.w)*(1.-k.w)*step(0.,y); }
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
/** Metres over the sea of the town's ground: from here the eye goes up. */
const GROUND = 70;
/** The sun's shadows are never longer than from this height, degrees: beyond it they would be endless. */
const LOWEST = 3.5;

const sunFrom = (hour: number) => { const v = new THREE.Vector3(); sunAt(hour, v); return v; };
/** Degrees the sun may move before the clear sky is worked out again, rows of it a frame, and a jump that can't wait. */
const CLEAR = { step: 0.4, rows: 1, jump: 1.5 };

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
  private veilAt = NaN;
  private readonly castAt = new THREE.Vector3();
  readonly clouds: Clouds;
  /** The clear sky as light, and the height of the sun it is for. */
  private readonly clear = new ClearSky();
  private readonly air = new THREE.DataTexture(new Uint16Array(SKY_WIDE * SKY_HIGH * 4), SKY_WIDE, SKY_HIGH, THREE.RGBAFormat, THREE.HalfFloatType);
  private clearAt = NaN;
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

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene, q: Quality) {
    this.clouds = new Clouds(renderer, q, sunFrom(LIGHT.start)); this.air.magFilter = this.air.minFilter = THREE.LinearFilter;
    const color = () => ({ value: new THREE.Color() }), shared = { ...this.clouds.uniforms, tAir: { value: this.air }, veil: { value: new THREE.Vector4() }, dip: { value: 0 }, sun: color(), cloud: color(), shade: color(), toSun: { value: new THREE.Vector3(0, 1, 0) }, toMoon: { value: MOON }, stars: { value: 0 }, time: LIT_TIME };
    const own = (disc: number) => ({ ...shared, top: color(), horizon: color(), ground: color(), disc: { value: disc }, street: { value: 0 }, air: { value: 0 }, night: { value: 0 } });
    this.uniforms = own(1); this.baked = own(0);
    const material = (uniforms: Record<string, THREE.IUniform>, toneMapped: boolean) => new THREE.ShaderMaterial({ uniforms, fragmentShader: SKY, vertexShader: DIR, side: THREE.BackSide, depthWrite: false, depthTest: false, toneMapped });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), material(this.uniforms, true));
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    // The light that comes from the whole sky, taken from the same picture that is drawn.
    this.only.add(new THREE.Mesh(this.dome.geometry, material(this.baked, false)));
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.soft = [0, 1].map(() => this.pmrem.fromScene(this.only, 0, 0.1, 50));
    this.street = this.soft[0].texture; scene.environment = this.soft[1].texture;
    LIT.tCloudShade.value = this.clouds.shade.texture;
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
  /** Colour and brightness of the sky low over the land. */
  get edge(): THREE.Color { return (this.scene.fog as THREE.Fog).color; }
  private readonly mix = new THREE.Color();
  private readonly sum = new THREE.Color();
  private morning: THREE.Color | null = null;
  /** Strength of the sunrays: most when the sun is low. */
  get rays() { return (1 - this.uniforms.veil.value.w) * LIGHT.rays * THREE.MathUtils.smoothstep(this.height, -1.5, 4) * (1 - 0.65 * THREE.MathUtils.smoothstep(this.height, 15, 45)); }
  /** Height of the sun, degrees. */
  height = 0;
  /** How dark it is, 0 to 1, as the lamps see it. */
  dark = 0;

  /** What the weather does to the light: how much of the sky rain clouds close, dust, haze, and a flash of lightning, 0 to 1 each. Call set() after a change. */
  readonly air1 = { gloom: 0, dust: 0, haze: 0, flash: 0 };
  private airWas = '';
  private readonly grey = new THREE.Color();

  /** Make it this hour of the day. */
  set(hour: number) {
    const a = this.air1, now = `${a.gloom.toFixed(3)} ${a.dust.toFixed(3)} ${a.haze.toFixed(3)} ${a.flash.toFixed(2)}`;
    if (hour === this.hour && now === this.airWas) return;
    this.hour = hour; this.airWas = now;
    const u = this.uniforms, height = heightOfSun(hour), t = this.weathered(toneAt(height, this.tone)), put = (c: THREE.Color, v: [number, number, number]) => c.setRGB(...v, THREE.LinearSRGBColorSpace);
    sunAt(hour, u.toSun.value); this.height = height;
    for (const k of ['top', 'ground', 'cloud', 'shade'] as const) put(u[k].value, t[k]);
    this.clearSky(height);
    put(u.sun.value, t.sun); u.stars.value = THREE.MathUtils.smoothstep(-height, 5, 13);
    this.renderer.toneMappingExposure = t.exposure;
    this.dark = Math.max(lampsAt(height), this.air1.gloom * THREE.MathUtils.smoothstep(-height, -16, -4));
    LIT.uLampAt.value.w = this.dark * LIGHT.lamps; LIT.uHomes.value.set(homesAt(hour), LIGHT.homes * this.dark, LIGHT.shops[0] + (LIGHT.shops[1] - LIGHT.shops[0]) * this.dark);
    LIT.uShadeAt.value.w = THREE.MathUtils.smoothstep(height, 2, 12) * LIGHT.cloudShade * (1 - this.air1.gloom);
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
    this.gather(height, LIGHT.tint.value.g);
  }

  /** The same hour under clouds, dust or haze: less sun, a flatter and greyer light; the veil and the haze over the land get their colour. */
  private weathered(t: Tone): Tone {
    const { gloom, dust, haze, flash } = this.air1, v = this.uniforms.veil.value, cover = Math.min(1, gloom + dust * 0.85 + haze * 0.4), lum = luminance(t.fillHorizon);
    t.sunPower *= (1 - 0.95 * gloom) * (1 - 0.55 * dust) * (1 - 0.22 * haze); t.skyPower *= 1 - 0.3 * gloom + flash * 2.2;
    const warm = dust / Math.max(0.001, dust + gloom), c = this.grey.setRGB(0.6 + 0.28 * warm, 0.66 - 0.02 * warm, 0.72 - 0.32 * warm, THREE.LinearSRGBColorSpace).multiplyScalar(lum * (1 - 0.35 * gloom) + flash * 0.9);
    v.set(c.r, c.g, c.b, Math.min(1, gloom + dust * 0.8 + haze * 0.18));
    for (const k of ['fillTop', 'fillHorizon', 'fillGround'] as const) { const y = luminance(t[k]), to = [y * (0.94 + 0.2 * warm), y, y * (1.06 - 0.35 * warm)]; for (let i = 0; i < 3; i++) t[k][i] += (to[i] - t[k][i]) * cover * 0.75; }
    LIGHT.haze.from.value = LIGHT.hazeFrom * (1 - 0.72 * Math.max(gloom * 0.8, dust, haze * 0.7)); LIGHT.haze.to.value = LIGHT.hazeTo * (1 - 0.5 * Math.max(gloom * 0.8, dust, haze * 0.55));
    const fog = this.scene.fog as THREE.Fog; fog.near = LIGHT.haze.from.value; fog.far = LIGHT.haze.to.value;
    return t;
  }

  /** The air's own colours, as bright as an eye used to this hour sees them; the haze over the land has the colour of the horizon. */
  private clearSky(height: number) {
    const s = this.clear, u = this.uniforms, t = this.tone, jump = !(Math.abs(height - this.clearAt) < CLEAR.jump), night = THREE.MathUtils.smoothstep(-height, 3, 9);
    if (!s.busy && !(Math.abs(height - this.clearAt) < CLEAR.step) || jump) { this.clearAt = height; s.begin(Math.sin(THREE.MathUtils.degToRad(Math.max(height, -9)))); }
    if (s.step(jump ? SKY_HIGH : CLEAR.rows)) {
      const to = this.air.image.data as Uint16Array; for (let i = 0; i < SKY_WIDE * SKY_HIGH; i++) { for (let k = 0; k < 3; k++) to[i * 4 + k] = THREE.DataUtils.toHalfFloat(s.light[i * 3 + k] * 16); to[i * 4 + 3] = 0x3c00; }
      this.air.needsUpdate = true;
    }
    u.night.value = night; u.air.value = Math.sqrt((luminance(t.horizon) * luminance(t.top)) / Math.max(luminance(s.horizon) * luminance(s.top), 1e-12)) / 16;
    const k = u.air.value * 16, h = u.horizon.value.setRGB(...t.horizon, THREE.LinearSRGBColorSpace), f = (this.scene.fog as THREE.Fog).color.setRGB(s.horizon[0] * k, s.horizon[1] * k, s.horizon[2] * k, THREE.LinearSRGBColorSpace);
    f.lerp(h, night); f.lerp(this.grey, u.veil.value.w * 0.95);
  }

  /** The soft light of the sky and what glass mirrors, gathered anew when the sun has moved enough to be seen. */
  private gather(height: number, light: number) {
    // From this height on nothing gets darker any more.
    height = Math.max(height, -14);
    const step = height > 20 ? 8 : height > 8 ? 2.5 : 1;
    const veil = this.uniforms.veil.value.w + this.air1.dust; this.scene.environmentIntensity = this.tone.skyPower;
    if (Math.abs(height - this.bakedAt) < step && height > 20 === this.bakedAt > 20 && Math.abs(veil - this.veilAt) < 0.12) return;
    this.bakedAt = height; this.veilAt = veil;
    const b = this.baked, u = this.uniforms, t = this.tone, r = this.renderer, before = r.getRenderTarget();
    for (const [i, street] of [[0, true], [1, false]] as const) {
      b.air.value = u.air.value; b.night.value = street ? u.night.value : 1;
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
    this.uniforms.dip.value = Math.sqrt((2 * Math.max(0, at.y - GROUND)) / ROUND);
    const w = LIT.uShadeAt.value, moved = Math.hypot(at.x - w.x, at.z - w.y) > this.clouds.wide / 4;
    if (this.clouds.update(dt, at, this.height < CHANGE ? MOON : this.toSun, this.toSun, w.w > 0, moved)) w.set(at.x, at.z, 1 / this.clouds.wide, w.w);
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
