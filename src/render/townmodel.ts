// The town as a light 3D map: the drawn map lies on the land, houses stand on it as plain blocks and trees as round
// crowns. It shares the distant copy's data on the graphics card. Close up the big map shows the game's own world instead.
import * as THREE from 'three';
import { BODY, FAR_TREE, type BuiltFar, WINDOWS } from '../world/build/far.ts';
import { Heights } from '../world/heights.ts';
import type { WorldIndex } from '../world/schema.gen.ts';
import type { Eye, Lens, TownModel } from '../ui/townmodel.ts';
import type { FarTown } from './far.ts';
import type { Quality } from './quality.ts';

const LOOK = { land: '#f2efe9', cream: '#efe9df', fov: 45, toSun: new THREE.Vector3(-0.45, 1, 0.35).normalize(), mini: { reach: 330, haze: [230, 330] } };
const CLEAR = new THREE.Color(LOOK.land), BLACK = new THREE.Color(0);
/** A colour whose numbers are used as they are written. */
const raw = (hex: string) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);
/** Crown: half width and height of each kind in metres, for a tree of size 1. */
const CROWN = /* glsl */ `vec2(2.3,2.1)`;

const PARS = /* glsl */ `uniform vec3 toSun, haze; uniform vec2 hazeAt; varying float vFar;
float lit(vec3 n){ return .70+.34*max(dot(n,toSun),0.)+.06*n.y; }
vec4 done(vec3 c){ return vec4(mix(c,haze,smoothstep(hazeAt.x,hazeAt.y,vFar)),1.); }`;
const HOUSE_V = PARS + /* glsl */ `
attribute vec4 color; varying vec3 vColor; uniform vec3 cream;
void main(){
  vec4 p = viewMatrix*modelMatrix*vec4(position,1.); vFar = length(p.xyz); vec3 n = normalize(mat3(modelMatrix)*normal);
  #ifdef LINEAR
  vec3 c = mix(pow(color.rgb,vec3(.45)),cream,.3);
  #else
  vec3 c = color.rgb;
  #endif
  vColor = (n.y > .3 ? mix(c,vec3(.86,.52,.40),.55*smoothstep(.12,.3,c.r-c.b)) : mix(c,cream,.45))*lit(n);
  #ifdef WINDOWS
  if(color.a > .5){ vColor = color.rgb*1.15; p.xyz *= 1.-.0015; }
  #endif
  gl_Position = projectionMatrix*p;
}`;
const HOUSE_F = PARS + 'varying vec3 vColor; void main(){ gl_FragColor = done(vColor); }';
const LAND_V = PARS + 'varying vec2 vAt; varying float vLit; void main(){ vec4 p = viewMatrix*vec4(position,1.); vFar = length(p.xyz); vAt = position.xz; vLit = lit(normal)/lit(vec3(0.,1.,0.)); gl_Position = projectionMatrix*p; }';
const LAND_F = PARS + /* glsl */ `
varying vec2 vAt; varying float vLit; uniform sampler2D tTown, tSheet; uniform vec4 town, sheet; uniform vec2 have;
void main(){
  vec3 c = haze; vec2 u = (vAt-town.xy)*town.zw, s = (vAt-sheet.xy)*sheet.zw;
  if(have.x > .5 && u.x > 0. && u.y > 0. && u.x < 1. && u.y < 1.) c = texture2D(tTown,vec2(u.x,1.-u.y)).rgb;
  vec2 e = abs(s-.5)*2.; vec3 fine = texture2D(tSheet,vec2(s.x,1.-s.y)).rgb;
  c = mix(c, fine, have.y*(1.-smoothstep(.9,.99,max(e.x,e.y))));
  gl_FragColor = done(c*mix(1.,vLit,.8));
}`;
const TREE_V = PARS + /* glsl */ `
attribute vec4 at; attribute vec2 size; varying vec2 vUv; varying vec3 vTone;
void main(){
  vec2 r = ${CROWN}*size; vec4 p = viewMatrix*vec4(at.xyz+vec3(0.,r.y*1.25,0.),1.);
  // The higher the eye, the rounder the crown looks from it.
  r.y = mix(r.y,r.x,abs(viewMatrix[1][2])); p.xy += position.xy*r; p.z += r.x*.5; vFar = length(p.xyz); vUv = position.xy;
  vTone = mix(vec3(.45,.60,.33),vec3(.60,.69,.42),at.w); gl_Position = projectionMatrix*p;
}`;
const TREE_F = PARS + /* glsl */ `
varying vec2 vUv; varying vec3 vTone;
void main(){
  float d = length(vUv); if(d > 1.) discard;
  vec3 n = (vec4(vUv,sqrt(1.-d*d),0.)*viewMatrix).xyz; gl_FragColor = done(vTone*(.52+.6*max(dot(n,toSun),0.)));
}`;

class View implements Lens {
  readonly camera = new THREE.PerspectiveCamera(LOOK.fov, 1, 1, 9000);
  width = 1; height = 1;
  private readonly out: [number, number] = [0, 0];
  private readonly found: [number, number] = [0, 0];
  private readonly v = new THREE.Vector3();

  constructor(private readonly land: Heights) {}

  look(eye: Eye, camera = this.camera) {
    const { x, y, distance: d, yaw, pitch } = eye, g = this.land.at(x, y), flat = Math.cos(pitch) * d;
    camera.position.set(x + Math.sin(yaw) * flat, Math.max(g + Math.sin(pitch) * d, this.land.at(x + Math.sin(yaw) * flat, y + Math.cos(yaw) * flat) + 3), y + Math.cos(yaw) * flat);
    camera.lookAt(x, g, y); camera.fov = LOOK.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    if (camera !== this.camera) { this.camera.copy(camera, false); this.camera.updateMatrixWorld(); }
  }

  project(x: number, y: number, up = 0) {
    const v = this.v.set(x, this.land.at(x, y) + up, y).applyMatrix4(this.camera.matrixWorldInverse);
    if (v.z > -0.5) return null;
    v.applyMatrix4(this.camera.projectionMatrix);
    this.out[0] = (v.x * 0.5 + 0.5) * this.width; this.out[1] = (0.5 - v.y * 0.5) * this.height;
    return this.out;
  }

  pick(px: number, py: number) {
    const o = this.camera.position, v = this.v.set((px / this.width) * 2 - 1, 1 - (py / this.height) * 2, 0.5).unproject(this.camera).sub(o).normalize(), t = this.land.hit(o.x, o.y, o.z, v.x, v.y, v.z);
    if (t === null) return null;
    this.found[0] = o.x + v.x * t; this.found[1] = o.z + v.z * t;
    return this.found;
  }
}

export interface ModelParts { renderer: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera; far: FarTown; built: BuiltFar; index: WorldIndex; quality: Quality; landmark: THREE.Object3D; land: Heights; /** Loads and draws the game's own world for the game's camera as it stands; true while tiles are missing. */ world: (at: THREE.Vector3) => boolean }

export class TownModel3D implements TownModel {
  readonly land: Heights;
  readonly big: View;
  readonly mini: View;
  readonly every: number;
  private readonly scene = new THREE.Scene();
  private readonly shared = { toSun: { value: LOOK.toSun }, haze: { value: raw(LOOK.land) }, hazeAt: { value: new THREE.Vector2() }, cream: { value: raw(LOOK.cream) } };
  private readonly ground = { ...this.shared, tTown: { value: null as THREE.Texture | null }, tSheet: { value: null as THREE.Texture | null }, town: { value: new THREE.Vector4() }, sheet: { value: new THREE.Vector4() }, have: { value: new THREE.Vector2() } };
  private readonly houses: { mesh: THREE.Mesh; idx: Uint32Array; ranges: Int32Array }[] = [];
  private readonly picture = new THREE.WebGLRenderTarget(4, 4, { samples: 4, generateMipmaps: false });
  private readonly screen = new THREE.Scene();
  private readonly nowhere = new THREE.Camera();
  private readonly frame = new THREE.Vector4();
  private readonly at = new THREE.Vector3();
  /** Round which place the houses were picked, NaN for all of them. */
  private readonly chosen = new THREE.Vector2(Infinity, 0);
  private shown = false;
  private saved: { near: number; fov: number } | null = null;

  constructor(private readonly p: ModelParts) {
    const { far, built, quality: q } = p;
    this.every = q.map.every;
    this.land = p.land;
    this.big = new View(this.land); this.mini = new View(this.land);
    this.scene.background = null;
    const make = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, more: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, toneMapped: false, ...more });
    const house = make(HOUSE_V, HOUSE_F, this.shared, { defines: { WINDOWS: 1 }, side: THREE.DoubleSide }), land = make(LAND_V, LAND_F, this.ground), tree = make(TREE_V, TREE_F, this.shared), marked = make(HOUSE_V, HOUSE_F, this.shared, { defines: { LINEAR: 1 }, side: THREE.DoubleSide });
    for (const { geometry: g, from } of far.pieces('far houses')) {
      const own = new THREE.BufferGeometry(), order = new THREE.BufferAttribute(new Uint32Array(from.idx.length), 1);
      for (const k of ['position', 'normal', 'color']) own.setAttribute(k, g.getAttribute(k));
      order.setUsage(THREE.DynamicDrawUsage); own.setIndex(order); own.boundingSphere = g.boundingSphere;
      const mesh = new THREE.Mesh(own, house); this.houses.push({ mesh, idx: from.idx, ranges: from.ranges }); this.scene.add(mesh);
    }
    for (const { geometry: g, from } of far.pieces('far land')) {
      const own = new THREE.BufferGeometry();
      for (const k of ['position', 'normal']) own.setAttribute(k, g.getAttribute(k));
      own.setIndex(new THREE.BufferAttribute(from.idx, 1)); own.boundingSphere = g.boundingSphere;
      this.scene.add(new THREE.Mesh(own, land));
    }
    const quad = new THREE.PlaneGeometry(2, 2);
    for (const list of built.trees) {
      const n = list.length / FAR_TREE, at = new Float32Array(n * 4), size = new Float32Array(n * 2), g = new THREE.InstancedBufferGeometry(), box = new THREE.Box3(), v = new THREE.Vector3();
      for (let i = 0; i < n; i++) {
        const [x, y, z, , w, h] = list.subarray(i * FAR_TREE, (i + 1) * FAR_TREE);
        at.set([x, y, z, (Math.abs(x) * 7.3) % 1], i * 4); size.set([w, h], i * 2); box.expandByPoint(v.set(x, y, z));
      }
      g.index = quad.index; g.setAttribute('position', quad.getAttribute('position'));
      g.setAttribute('at', new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute('size', new THREE.InstancedBufferAttribute(size, 2));
      g.boundingSphere = box.expandByScalar(9).getBoundingSphere(new THREE.Sphere());
      this.scene.add(new THREE.Mesh(g, tree));
    }
    p.landmark.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry.hasAttribute('color') || !/^(slab|paint|wood)/.test(m.name)) return;
      const copy = new THREE.Mesh(m.geometry, marked); copy.matrixAutoUpdate = false; copy.matrix.copy(m.matrixWorld); this.scene.add(copy);
    });
    const blit = new THREE.Mesh(quad, make('varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy,0.,1.); }', 'varying vec2 v; uniform sampler2D t; void main(){ gl_FragColor = vec4(texture2D(t,v).rgb,1.); }', { t: { value: this.picture.texture } }, { depthTest: false, depthWrite: false }));
    blit.frustumCulled = false; this.screen.add(blit);
  }

  setTown(c: HTMLCanvasElement, x0: number, y0: number, x1: number, y1: number) { this.lay('tTown', c); this.ground.town.value.set(x0, y0, 1 / (x1 - x0), 1 / (y1 - y0)); this.ground.have.value.x = 1; }
  setSheet(c: HTMLCanvasElement, x: number, y: number, metres: number) { this.lay('tSheet', c); this.ground.sheet.value.set(x - metres / 2, y - metres / 2, 1 / metres, 1 / metres); this.ground.have.value.y = 1; }

  private lay(slot: 'tTown' | 'tSheet', c: HTMLCanvasElement) {
    const u = this.ground[slot], old = u.value, size = old?.image as HTMLCanvasElement | undefined;
    if (old && size === c && old.userData.w === c.width && old.userData.h === c.height) { old.needsUpdate = true; return; }
    old?.dispose();
    const t = (u.value = new THREE.CanvasTexture(c)); t.anisotropy = this.p.quality.anisotropy; t.userData = { w: c.width, h: c.height };
  }

  /** Which houses are drawn: those within `reach` metres of a place, or all. */
  private choose(x: number, z: number, reach: number) {
    if (reach === Infinity ? Number.isNaN(this.chosen.x) : Math.hypot(x - this.chosen.x, z - this.chosen.y) < 40) return;
    this.chosen.set(reach === Infinity ? NaN : x, z);
    const s = this.p.index.size, last = reach === Infinity && !this.p.quality.phone ? WINDOWS : BODY;
    for (const { mesh, idx, ranges: r } of this.houses) {
      const out = mesh.geometry.index!; let n = 0;
      for (let i = 0; i < r.length; i += 5) {
        const a = r[i] * s, b = r[i + 1] * s, d = Math.hypot(Math.max(a - x, 0, x - a - s), Math.max(b + z, 0, -z - b - s));
        if (r[i + 2] <= last && (reach === Infinity || d < reach)) { (out.array as Uint32Array).set(idx.subarray(r[i + 3], r[i + 4]), n); n += r[i + 4] - r[i + 3]; }
      }
      mesh.visible = n > 0; mesh.geometry.setDrawRange(0, n);
      if (n) { out.clearUpdateRanges(); out.addUpdateRange(0, n); out.needsUpdate = true; }
    }
  }

  drawBig(eye: Eye): boolean {
    const { camera, quality: q } = this.p, view = this.big;
    view.width = innerWidth; view.height = innerHeight;
    if (eye.distance <= q.map.world) {
      this.saved ??= { near: camera.near, fov: camera.fov };
      camera.near = Math.max(0.5, eye.distance * 0.01);
      view.look(eye, camera);
      return this.p.world(this.at.set(eye.x, this.land.at(eye.x, eye.y), eye.y));
    }
    this.leave(); this.choose(0, 0, Infinity);
    const c = view.camera; c.aspect = view.width / view.height; c.near = Math.max(1, eye.distance * 0.03); c.far = eye.distance * 5 + 4000;
    this.shared.hazeAt.value.set(eye.distance * 2 + 2500, eye.distance * 4 + 4000);
    view.look(eye);
    this.render(c, null);
    return false;
  }

  /** The game's camera gets its own lens back. */
  leave() { const s = this.saved, c = this.p.camera; if (!s) return; c.near = s.near; c.fov = s.fov; c.updateProjectionMatrix(); this.saved = null; }

  drawMini(eye: Eye, frame: DOMRect) {
    const view = this.mini, ratio = Math.max(1, Math.min(2, this.p.renderer.getPixelRatio())), w = Math.round(frame.width * ratio), h = Math.round(frame.height * ratio), c = view.camera;
    if (w !== this.picture.width || h !== this.picture.height) this.picture.setSize(w, h);
    this.frame.set(frame.left, innerHeight - frame.bottom, frame.width, frame.height); this.shown = true;
    view.width = frame.width; view.height = frame.height;
    this.choose(eye.x, eye.y, LOOK.mini.reach);
    c.aspect = frame.width / frame.height; c.near = 5; c.far = eye.distance + LOOK.mini.reach;
    this.shared.hazeAt.value.set(eye.distance * 0.5 + LOOK.mini.haze[0], eye.distance * 0.5 + LOOK.mini.haze[1]);
    view.look(eye);
    this.render(c, this.picture);
  }

  private render(camera: THREE.Camera, to: THREE.WebGLRenderTarget | null) {
    const r = this.p.renderer;
    // A clear colour is turned into screen colour for the screen, but not for a picture.
    r.setRenderTarget(to); r.setClearColor(to ? this.shared.haze.value : CLEAR, 1); r.render(this.scene, camera); r.setRenderTarget(null); r.setClearColor(BLACK, 1);
  }

  /** Puts the last small picture on the screen, after the game's own picture. */
  showMini() {
    if (!this.shown) return;
    const r = this.p.renderer, clear = r.autoClear;
    r.autoClear = false; r.setViewport(this.frame); r.render(this.screen, this.nowhere); r.setViewport(0, 0, innerWidth, innerHeight); r.autoClear = clear;
  }
  hideMini() { this.shown = false; }
}
