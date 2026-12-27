// Sky, sun, soft light from the sky and the two shadow maps.
import * as THREE from 'three';
import { type FarTown, SHADOW_LAYER } from './far.ts';
import { LIGHT } from './light.ts';
import type { Quality } from './quality.ts';

const SKY = /* glsl */ `
varying vec3 vDir; uniform vec3 top, horizon, ground, toSun, sun; uniform float clouds, disc;
float h(vec2 p){ p = fract(p*vec2(.1031,.1030)+.137); p += dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i = 0; i < 6; i++){ s += a*n(p); p = mat2(1.6,1.2,-1.2,1.6)*p+3.1; a *= .5; } return s; }
void main(){
  vec3 d = normalize(vDir); float up = max(d.y,0.);
  vec3 c = mix(horizon, top, pow(smoothstep(0.,.7,up),.72));
  float s = max(dot(d,toSun),0.); c += sun*(pow(s,8.)*.10+pow(s,90.)*.22);
  if(d.y > .015){ vec2 p = d.xz/(d.y+.16)*1.15; float f = fbm(p+fbm(p*.7+4.)*.6), l = fbm(p*1.03+toSun.xz*.16+fbm(p*.7+4.)*.6);
    float k = smoothstep(1.-clouds-.02, 1.-clouds+.17, f)*smoothstep(.015,.16,d.y);
    c = mix(c, mix(vec3(.70,.76,.84),vec3(1.06,1.04,1.01), clamp(.62+(f-l)*3.2,0.,1.)), k*.92); }
  c = mix(c, ground, smoothstep(0.,-.12,d.y)); c += sun*disc*smoothstep(.99955,.9998,dot(d,toSun))*12.;
  gl_FragColor = vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Two shadow maps for one sun: a sharp one round the camera and a still one of the wider surroundings, blended at the sharp one's edge.
const SUN_LOOP = /#if \( NUM_DIR_LIGHTS > 0 \) && defined\( RE_Direct \)[\s\S]*?#pragma unroll_loop_end\s*#endif/;
export function patchSunShadows() {
  THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(SUN_LOOP, (loop) => `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 2 && defined( RE_Direct )
  getDirectionalLightInfo( directionalLights[0], directLight );
  if(receiveShadow){
    vec4 nearAt = vDirectionalShadowCoord[0]; vec2 edge = abs(nearAt.xy-.5)*2.; float out1 = smoothstep(.8,.97,max(edge.x,edge.y)), s1 = 1., s2 = 1.;
    DirectionalLightShadow d1 = directionalLightShadows[0], d2 = directionalLightShadows[1];
    if(out1 < 1.) s1 = getShadow(directionalShadowMap[0], d1.shadowMapSize, d1.shadowIntensity, d1.shadowBias, d1.shadowRadius, nearAt);
    if(out1 > 0.) s2 = getShadow(directionalShadowMap[1], d2.shadowMapSize, d2.shadowIntensity, d2.shadowBias, d2.shadowRadius, vDirectionalShadowCoord[1]);
    directLight.color *= mix(s1, s2, out1);
  }
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#else
${loop}
#endif`);
}

export class Sky {
  private readonly far: THREE.DirectionalLight;
  readonly sun: THREE.DirectionalLight;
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

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, q: Quality) {
    const color = (s: string) => ({ value: new THREE.Color(s) });
    const uniforms = { top: color(LIGHT.top), horizon: color(LIGHT.horizon), ground: color(LIGHT.ground), sun: color(LIGHT.sun), toSun: { value: LIGHT.toSun }, clouds: { value: LIGHT.clouds }, disc: { value: 0 } };
    const material = new THREE.ShaderMaterial({
      uniforms, fragmentShader: SKY, side: THREE.BackSide, depthWrite: false, depthTest: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.); gl_Position = p; }',
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), material);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    // The light that comes from the whole sky, taken from the same picture that is drawn.
    const seen = [uniforms.top.value, uniforms.horizon.value, uniforms.ground.value].map((c) => c.clone());
    uniforms.top.value.set(LIGHT.fillTop); uniforms.horizon.value.set(LIGHT.fillHorizon); uniforms.ground.value.set(LIGHT.fillGround);
    const only = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer);
    only.add(this.dome);
    material.toneMapped = false;
    scene.environment = pmrem.fromScene(only, 0, 0.1, 50).texture;
    scene.environmentIntensity = LIGHT.skyPower;
    pmrem.dispose();
    material.toneMapped = true; material.needsUpdate = true;
    uniforms.disc.value = 1;
    [uniforms.top, uniforms.horizon, uniforms.ground].forEach((u, i) => u.value.copy(seen[i]));
    scene.add(this.dome);
    scene.fog = new THREE.Fog(new THREE.Color(LIGHT.horizon), LIGHT.hazeFrom, LIGHT.hazeTo);

    this.sun = new THREE.DirectionalLight(new THREE.Color(LIGHT.sun), LIGHT.sunPower);
    this.radius = q.shadow.radius;
    this.texel = (this.radius * 2) / q.shadow.size;
    this.sun.castShadow = true;
    const s = this.sun.shadow, c = s.camera;
    s.mapSize.set(q.shadow.size, q.shadow.size);
    c.left = c.bottom = -this.radius; c.right = c.top = this.radius; c.near = 1; c.far = 260;
    s.bias = -0.0004; s.normalBias = this.texel * 1.6; s.radius = q.phone ? 1.5 : 2.2;
    const f = (this.far = new THREE.DirectionalLight(0xffffff, 0)), fs = f.shadow, reach = (this.reach = q.shadow.reach);
    f.castShadow = true; fs.autoUpdate = false; fs.mapSize.set(q.shadow.far, q.shadow.far);
    fs.camera.left = fs.camera.bottom = -reach; fs.camera.right = fs.camera.top = reach; fs.camera.near = 1; fs.camera.far = 900;
    fs.bias = -0.0006; fs.normalBias = ((reach * 2) / q.shadow.far) * 1.5; fs.radius = 1.6;
    f.layers.enable(SHADOW_LAYER); this.nowhere.layers.set(SHADOW_LAYER); this.nowhere.position.y = 5000; this.nowhere.updateMatrixWorld();
    scene.add(this.sun, this.sun.target, f, f.target);
    this.right.set(LIGHT.toSun.z, 0, -LIGHT.toSun.x).normalize();
    this.up.crossVectors(LIGHT.toSun, this.right);
  }

  /** Draw the still shadow map again when the player has come a good part of the way to its edge. */
  updateFar(renderer: THREE.WebGLRenderer, scene: THREE.Scene, at: THREE.Vector3, town: FarTown) {
    if (at.distanceTo(this.from) < this.reach * 0.3) return;
    this.from.copy(at);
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
    this.sun.position.copy(this.centre).addScaledVector(LIGHT.toSun, 130);
  }
}
