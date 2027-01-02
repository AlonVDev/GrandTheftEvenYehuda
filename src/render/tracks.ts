// What feet and tyres press into soft ground, seen from above in one small picture round the player: earth keeps a print, grass gets
// up again. The ground, the grass and the grains read it.
import * as THREE from 'three';

/** Shared with every shader that reads the picture. tTrack: how deep earth is pressed, how flat grass lies, and the earth thrown up beside it. uTrack: middle x and z, one over the width in metres, one texel as a share. */
export const TRACK = { tTrack: { value: null as THREE.Texture | null }, uTrack: { value: new THREE.Vector4(0, 0, 0, 0.001) } };
export const TRACK_HEAD = /* glsl */ `
uniform sampler2D tTrack; uniform vec4 uTrack;
/** The picture at a place on the ground: pressed earth, flat grass, thrown up earth. Nothing outside it. */
vec3 trackAt(vec2 xz){ vec2 u = (xz-uTrack.xy)*uTrack.z; return uTrack.z > 0. && max(abs(u.x),abs(u.y)) < .495 ? textureLod(tTrack,u+.5,0.).rgb : vec3(0.); }
`;
/** Seconds until grass stands again, and until a print in the earth has gone; metres the player goes before the picture is drawn round the new place; seconds between two pictures. */
const STANDS = 22, KEEPS = 420, MOVE = 2.5, PAUSE = 0.05, REST = 1.5;

export class Tracks {
  private readonly target: THREE.WebGLRenderTarget;
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.RawShaderMaterial>;
  private readonly camera: THREE.OrthographicCamera;
  private readonly scene = new THREE.Scene();
  private readonly place: THREE.InstancedBufferAttribute;
  private readonly kind: THREE.InstancedBufferAttribute;
  private time = 1000;
  private next = 0;
  private fresh = false;
  private waited = 0;
  private last = -Infinity;
  /** Prints made so far. */
  made = 0;

  /** `wide`: metres of the picture, `pixels` along its side, `most`: prints that are kept. */
  constructor(private readonly wide: number, pixels: number, private readonly most: number) {
    this.target = new THREE.WebGLRenderTarget(pixels, pixels, { depthBuffer: false });
    this.camera = new THREE.OrthographicCamera(-wide / 2, wide / 2, wide / 2, -wide / 2, 0, 2);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4); this.kind = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4);
    g.setAttribute('place', this.place); g.setAttribute('kind', this.kind); g.instanceCount = 0;
    const m = new THREE.RawShaderMaterial({
      // The deepest print wins: one over the other does not get deeper.
      transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uTrack: TRACK.uTrack, now: { value: 0 } },
      vertexShader: `precision highp float; attribute vec3 position; attribute vec4 place, kind; uniform vec4 uTrack; uniform float now; varying vec2 v; varying vec4 k; varying float len, age;
        void main(){ vec2 way = place.zw; float l = max(length(way),.001), w = abs(kind.x); way /= l; float e = kind.w < 0. ? l : l+.03; v = position.xy*vec2(1.6,e/l); k = kind; len = l; age = now-kind.z;
          vec2 p = place.xy+way*position.y*e+vec2(-way.y,way.x)*position.x*w*1.6; gl_Position = vec4((p-uTrack.xy)*uTrack.z*vec2(2.,2.),0.,1.); }`,
      fragmentShader: `precision highp float; varying vec2 v; varying vec4 k; varying float len, age;
        void main(){ float in1, lug = 1.;
          // A tyre: a flat bed with the pattern of its tread. A foot: sole and heel.
          if(k.w >= 0.){ in1 = smoothstep(1.05,.85,abs(v.x)); float a = (k.w+v.y*len)/.14+abs(v.x)*.9; lug = .72+.28*smoothstep(.25,.4,abs(fract(a)-.5)); }
          else { float y = v.y; vec2 q = y > -.25 ? vec2(v.x,(y-.35)/.62) : vec2(v.x/.8,(y+.66)/.33); in1 = smoothstep(1.05,.8,length(q)); }
          float rim = smoothstep(1.55,1.15,length(k.w < 0. ? v : vec2(v.x,0.)))*(1.-in1), old = clamp(1.-age/${KEEPS}.,0.,1.);
          gl_FragColor = vec4(k.y*in1*lug*min(1.,old*2.),in1*clamp(1.-age/${STANDS}.,0.,1.),k.y*rim*min(1.,old*2.)*.8,1.); }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
    TRACK.tTrack.value = this.target.texture; TRACK.uTrack.value.w = 1 / pixels;
  }

  /** One print: middle, half of its length as a way (x, z), half its width, how deep it is from 0 to 1; `along`: metres the tyre has rolled, for its pattern, or null for a foot. */
  press(x: number, z: number, dx: number, dz: number, half: number, deep: number, along: number | null) {
    const i = this.next; this.next = (i + 1) % this.most; this.made++;
    this.place.setXYZW(i, x, z, dx, dz); this.kind.setXYZW(i, half, deep, this.time, along === null ? -1 : along % 70);
    for (const a of [this.place, this.kind]) { a.addUpdateRange(i * 4, 4); a.needsUpdate = true; }
    const g = this.mesh.geometry; g.instanceCount = Math.max(g.instanceCount, i + 1); this.fresh = true; this.last = this.time;
  }

  update(renderer: THREE.WebGLRenderer, dt: number, at: THREE.Vector3) {
    this.time += dt; this.waited += dt;
    const u = TRACK.uTrack.value, gone = Math.hypot(at.x - u.x, at.z - u.y) > MOVE || !u.z, rising = this.time - this.last < STANDS + REST && this.waited > REST;
    if (!this.mesh.geometry.instanceCount || !(gone || rising || (this.fresh && this.waited > PAUSE))) return;
    this.waited = 0; this.fresh = false;
    // Whole texels, or prints would tremble when the picture moves on.
    if (gone) { const t = this.wide / this.target.width; u.set(Math.round(at.x / t) * t, Math.round(at.z / t) * t, 1 / this.wide, u.w); }
    this.mesh.material.uniforms.now.value = this.time;
    const was = renderer.getRenderTarget(); renderer.setRenderTarget(this.target); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(this.scene, this.camera); renderer.setRenderTarget(was); renderer.setClearColor(0, 1);
    for (const a of [this.place, this.kind]) a.clearUpdateRanges();
  }
}
