// Sky, sun, soft light from the sky and the one moving shadow map.
import * as THREE from 'three';
import type { Quality } from './quality.ts';

export const LIGHT = {
  top: '#6aa3dd', horizon: '#dbe7ef', ground: '#a89f92', sun: '#fff6ea',
  /** Late morning sun from the south, a little east: direction to the sun, Three.js frame. */
  toSun: new THREE.Vector3(0.3, 0.7, 0.66).normalize(),
  sunPower: 3.4, skyPower: 1.25, exposure: 1.0,
  /** The light of the sky is greyer than the sky looks: haze and clouds mix it. */
  fillTop: '#a9bfdc', fillHorizon: '#e4e6e6', fillGround: '#b3a893',
  hazeFrom: 220, hazeTo: 1500, clouds: 0.57,
};

const SKY = /* glsl */ `
varying vec3 vDir; uniform vec3 top, horizon, ground, toSun, sun; uniform float clouds, disc;
float h(vec2 p){ p = fract(p*vec2(.1031,.1030)+.137); p += dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i = 0; i < 6; i++){ s += a*n(p); p = mat2(1.6,1.2,-1.2,1.6)*p+3.1; a *= .5; } return s; }
void main(){
  vec3 d = normalize(vDir); float up = max(d.y,0.);
  vec3 c = mix(horizon, top, pow(smoothstep(0.,.62,up),.62));
  float s = max(dot(d,toSun),0.); c += sun*(pow(s,8.)*.10+pow(s,90.)*.22);
  if(d.y > .015){ vec2 p = d.xz/(d.y+.16)*1.15; float f = fbm(p+fbm(p*.7+4.)*.6), l = fbm(p*1.03+toSun.xz*.16+fbm(p*.7+4.)*.6);
    float k = smoothstep(1.-clouds-.02, 1.-clouds+.24, f)*smoothstep(.015,.16,d.y);
    c = mix(c, mix(vec3(.70,.76,.84),vec3(1.06,1.04,1.01), clamp(.62+(f-l)*3.2,0.,1.)), k*.92); }
  c = mix(c, ground, smoothstep(0.,-.12,d.y)); c += sun*disc*smoothstep(.99955,.9998,dot(d,toSun))*12.;
  gl_FragColor = vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Sky {
  readonly sun: THREE.DirectionalLight;
  private readonly dome: THREE.Mesh;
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
    scene.add(this.sun, this.sun.target);
    this.right.set(LIGHT.toSun.z, 0, -LIGHT.toSun.x).normalize();
    this.up.crossVectors(LIGHT.toSun, this.right);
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
