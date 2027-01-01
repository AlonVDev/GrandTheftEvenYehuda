// Falling rain: streaks round the eye that the graphics card moves by itself, and small crowns where drops hit the ground. One draw call each.
import * as THREE from 'three';
import { LIT, lit } from './lit.ts';
import type { GroundMap } from './grass.ts';

/** Metres round the eye in which drops fall, and metres per second they fall. */
const WIDE = 24, HIGH = 15, FALLS = 9;

export class Rain {
  private readonly streaks: THREE.Mesh;
  private readonly crowns: THREE.Mesh | null = null;
  private readonly at = { value: new THREE.Vector3() };
  private readonly bright = { value: new THREE.Color() };
  /** Metres round the eye without drops, as under a roof. */
  private readonly dry = { value: 0.35 };

  /** `many`: drops at the hardest rain. Crowns need the map of the ground. */
  constructor(scene: THREE.Scene, private readonly many: number, map: GroundMap | null, base: number) {
    const quads = (n: number) => {
      const g = new THREE.InstancedBufferGeometry(), seed = new Float32Array(n * 4); for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = n; return g;
    };
    const dry = 'uniform vec4 uHouse, uHouseSize; float indoors(vec3 w){ vec2 d = w.xz-uHouse.xy; return uHouseSize.x > 0. && abs(dot(d,uHouse.zw)) < uHouseSize.x && abs(dot(d,vec2(-uHouse.w,uHouse.z))) < uHouseSize.y && w.y < uHouseSize.w ? 1. : 0.; }';
    const make = (vertexShader: string, fragmentShader: string, more = {}) => { const m = new THREE.ShaderMaterial({ uniforms: { at: this.at, bright: this.bright, uDry: this.dry, ...more }, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide }); lit(m); return m; };
    const screen = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';
    this.streaks = new THREE.Mesh(quads(many), make(`uniform vec3 at; uniform float uDry; uniform vec4 uWet, uWind; attribute vec4 seed; varying vec3 vAt; ${dry}
      void main(){
        // Every drop has a column of its own; the field of columns repeats round the eye.
        float v = ${FALLS}.*(.85+.3*seed.w); vec3 way = vec3(uWind.z*uWind.y*1.6,-v,uWind.w*uWind.y*1.6), p = vec3(seed.x*${WIDE}.,seed.y*${HIGH}.,seed.z*${WIDE}.)+way*uWet.w, half1 = vec3(${WIDE}.,${HIGH}.,${WIDE}.)*.5;
        p = at+mod(p-at+half1,half1*2.)-half1;
        vec3 see = p-cameraPosition, side = normalize(cross(way,see)); float d = length(see), wide = max(.0022,d*.0009); p += side*position.x*wide-way*position.y*.034;
        vAt = vec3(position.x,position.y,(1.-smoothstep(${WIDE * 0.34},${WIDE / 2}.,d))*smoothstep(uDry,uDry*1.5+.6,d)*min(1.,.0055/wide)*(1.-indoors(p)));
        gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }`,
      `uniform vec3 bright; varying vec3 vAt; void main(){ float a = (1.-vAt.x*vAt.x)*smoothstep(0.,.2,vAt.y)*smoothstep(1.,.5,vAt.y)*vAt.z*.5; if(a < .004) discard; gl_FragColor = vec4(bright,a);\n${screen}\n}`));
    this.streaks.renderOrder = 4;
    if (map) {
      this.crowns = new THREE.Mesh(quads(Math.round(many / 6)), make(`uniform vec3 at; uniform float uDry; uniform vec4 uWet, uArea; uniform sampler2D tMap; uniform float uBase; attribute vec4 seed; varying vec3 vAt; ${dry}
        float rn(float a, float b){ return fract(sin(a*91.7+b*47.3)*4375.85); }
        void main(){ float t = uWet.w*(2.6+seed.w)+seed.x*9., n = floor(t), k = t-n; vec2 q = (vec2(rn(seed.y,n),rn(seed.z,n+3.))-.5)*18., w = at.xz+q, uv = (vec2(w.x,-w.y)-uArea.xy)/uArea.zw; vec2 g = textureLod(tMap,uv,0.).rg;
          vec3 p = vec3(w.x,uBase+g.r+.01,w.y), see = p-cameraPosition, side = normalize(vec3(see.z,0.,-see.x)); float s = .018+.05*k; p += side*position.x*s; p.y += position.y*s*1.5*(1.-k*.4);
          vAt = vec3(position.x,position.y,(1.-k)*step(.5,g.g)*smoothstep(uDry,uDry*1.5+.6,length(see))*(1.-indoors(p))); gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }`,
        `uniform vec3 bright; varying vec3 vAt; void main(){ float r = abs(vAt.x), a = smoothstep(.45,.0,abs(vAt.y-(.15+.75*r*r)))*smoothstep(1.,.75,r)*vAt.z*.55; if(a < .01) discard; gl_FragColor = vec4(bright,a);\n${screen}\n}`,
        { tMap: { value: map.target.texture }, uArea: { value: map.area }, uBase: { value: base } }));
      this.crowns.renderOrder = 4;
    }
    for (const m of [this.streaks, this.crowns]) if (m) { m.frustumCulled = false; m.visible = false; scene.add(m); }
  }

  /** `light`: how bright the sky is now; `dry`: metres round the eye without drops. */
  update(camera: THREE.Camera, light: THREE.Color, dry: number) {
    this.dry.value = dry;
    const k = LIT.uWet.value.z;
    for (const m of [this.streaks, this.crowns]) if (m) m.visible = k > 0.02;
    if (k <= 0.02) return;
    (this.streaks.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.round(this.many * Math.min(1, 0.15 + 0.85 * k));
    if (this.crowns) (this.crowns.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.round((this.many / 6) * k);
    // The field of drops lies ahead of the eye, where it is looked at.
    camera.getWorldDirection(this.at.value).multiplyScalar(WIDE * 0.3).setY(0).add(camera.position);
    this.bright.value.copy(light).multiplyScalar(1.5);
  }
}
