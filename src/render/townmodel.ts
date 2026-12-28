// The town as a light 3D map: the drawn map lies on the land, houses stand on it as plain blocks and trees as round
// crowns. It shares the distant copy's data on the graphics card. Close up the big map shows the game's own world instead.
import * as THREE from 'three';
import { BODY, FAR_TREE, type BuiltFar, WINDOWS } from '../world/build/far.ts';
import { Heights } from '../world/heights.ts';
import type { WorldIndex } from '../world/schema.gen.ts';
import type { Eye, Lens, TownModel } from '../ui/townmodel.ts';
import { type Border, MIST, MISTY } from './border.ts';
import type { FarTown } from './far.ts';
import type { Quality } from './quality.ts';

const LOOK = { cream: '#efe9df', fov: 45, toSun: new THREE.Vector3(-0.45, 1, 0.35).normalize(), mini: { reach: 330, haze: [230, 330] } };
const QUAD = new THREE.PlaneGeometry(2, 2);
const CLEAR = new THREE.Color(MIST), BLACK = new THREE.Color(0);
/** A colour whose numbers are used as they are written. */
const raw = (hex: string) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);
const MATRIX = new THREE.Matrix4();
const tile = (i: number, j: number) => (i + 500) * 1000 + j + 500;
const buffer = (g: THREE.BufferGeometry) => (g.getAttribute('at') as THREE.InterleavedBufferAttribute).data;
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
  vec3 c = mix(pow(color.rgb,vec3(.45)),vec3(.80,.77,.72),.5);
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
const LAND_F = PARS + MISTY + /* glsl */ `
varying vec2 vAt; varying float vLit; uniform sampler2D tTown, tSheet; uniform vec4 town, sheet; uniform vec2 have;
void main(){
  vec3 c = haze; vec2 u = (vAt-town.xy)*town.zw, s = (vAt-sheet.xy)*sheet.zw;
  if(have.x > .5 && u.x > 0. && u.y > 0. && u.x < 1. && u.y < 1.) c = texture2D(tTown,vec2(u.x,1.-u.y)).rgb;
  vec2 e = abs(s-.5)*2.; vec3 fine = texture2D(tSheet,vec2(s.x,1.-s.y)).rgb;
  c = mix(c, fine, have.y*(1.-smoothstep(.9,.99,max(e.x,e.y))));
  gl_FragColor = done(mix(c*mix(1.,vLit,.8),haze,misty(vAt)));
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

export interface ModelParts { renderer: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera; far: FarTown; built: BuiltFar; index: WorldIndex; quality: Quality; landmark: THREE.Object3D; land: Heights; border: Border; /** Loads and draws the game's own world for the game's camera as it stands, up to the border; true while tiles are missing. */ world: (at: THREE.Vector3) => boolean; /** The game's own view is back. */ left: () => void }

export class TownModel3D implements TownModel {
  readonly land: Heights;
  readonly big: View;
  readonly mini: View;
  readonly every: number;
  private readonly scene = new THREE.Scene();
  private readonly shared = { toSun: { value: LOOK.toSun }, haze: { value: raw(MIST) }, hazeAt: { value: new THREE.Vector2() }, cream: { value: raw(LOOK.cream) } };
  private readonly ground: Record<'tTown' | 'tSheet', { value: THREE.Texture | null }> & Record<'town' | 'sheet', { value: THREE.Vector4 }> & { have: { value: THREE.Vector2 } } & Record<string, THREE.IUniform> = { ...this.shared, tTown: { value: null as THREE.Texture | null }, tSheet: { value: null as THREE.Texture | null }, town: { value: new THREE.Vector4() }, sheet: { value: new THREE.Vector4() }, have: { value: new THREE.Vector2() } };
  private readonly pieces: { mesh: THREE.Mesh; idx: Uint32Array; ranges: Int32Array; shown: string }[] = [];
  /** All trees, tile after tile; `from` tells where a tile's trees begin and end. The small map draws those in view from a list of its own. */
  private readonly trees: { all: THREE.Mesh; near: THREE.Mesh; from: Map<number, [number, number]>; shown: string };
  private readonly picture = new THREE.WebGLRenderTarget(4, 4, { samples: 4, generateMipmaps: false });
  private readonly screen = new THREE.Scene();
  private readonly nowhere = new THREE.Camera();
  private readonly frame = new THREE.Vector4();
  private readonly at = new THREE.Vector3();
  /** Many small things at the Karaso centre, for the big map only. */
  private readonly fine: THREE.Mesh[] = [];
  private readonly view = new THREE.Frustum();
  private readonly box = new THREE.Box3();
  private readonly inView = new Set<number>();
  private shown = false;
  private saved: { near: number; fov: number } | null = null;

  constructor(private readonly p: ModelParts) {
    const { far, built, quality: q } = p;
    this.every = q.map.every;
    this.land = p.land; Object.assign(this.ground, p.border.uniforms);
    this.big = new View(this.land); this.mini = new View(this.land);
    this.scene.background = null;
    const make = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, more: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, toneMapped: false, ...more });
    const house = make(HOUSE_V, HOUSE_F, this.shared, { defines: { WINDOWS: 1 }, side: THREE.DoubleSide }), land = make(LAND_V, LAND_F, this.ground), tree = make(TREE_V, TREE_F, this.shared), marked = make(HOUSE_V, HOUSE_F, this.shared, { defines: { LINEAR: 1 }, side: THREE.DoubleSide });
    for (const [name, material, parts] of [['far houses', house, ['position', 'normal', 'color']], ['far land', land, ['position', 'normal']]] as const) for (const { geometry: g, from } of far.pieces(name)) {
      const own = new THREE.BufferGeometry(), order = new THREE.BufferAttribute(new Uint32Array(from.idx.length), 1);
      for (const k of parts) own.setAttribute(k, g.getAttribute(k));
      order.setUsage(THREE.DynamicDrawUsage); own.setIndex(order); own.boundingSphere = g.boundingSphere;
      const mesh = new THREE.Mesh(own, material); this.pieces.push({ mesh, idx: from.idx, ranges: from.ranges, shown: '' }); this.scene.add(mesh);
    }
    this.trees = this.forest(built.trees, tree);
    p.landmark.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry.hasAttribute('color') || !/^(slab|paint)/.test(m.name)) return;
      const copy = new THREE.Mesh(m.geometry, marked); copy.matrixAutoUpdate = false; copy.matrix.copy(m.matrixWorld); this.scene.add(copy); if (m.name.startsWith('paint')) this.fine.push(copy);
    });
    const blit = new THREE.Mesh(QUAD, make('varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy,0.,1.); }', 'varying vec2 v; uniform sampler2D t; void main(){ gl_FragColor = vec4(texture2D(t,v).rgb,1.); }', { t: { value: this.picture.texture } }, { depthTest: false, depthWrite: false }));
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

  private forest(lists: readonly Float32Array[], material: THREE.Material) {
    const size = this.p.index.size, tiles = new Map<number, number[][]>(), from = new Map<number, [number, number]>();
    for (const list of lists) for (let i = 0; i < list.length; i += FAR_TREE) {
      const [x, y, z, , w, h] = list.subarray(i, i + FAR_TREE), k = tile(Math.floor(x / size), Math.floor(-z / size));
      if (this.p.border.outside(x, z) > 0) continue;
      let l = tiles.get(k); if (!l) tiles.set(k, (l = []));
      l.push([x, y, z, (Math.abs(x) * 7.3) % 1, w, h]);
    }
    const flat: number[] = [];
    for (const [k, l] of tiles) { from.set(k, [flat.length, flat.length + l.length * 6]); for (const t of l) flat.push(...t); }
    const make = (usage: THREE.Usage, data: number[] | number) => {
      const g = new THREE.InstancedBufferGeometry(), b = new THREE.InstancedInterleavedBuffer(typeof data === 'number' ? new Float32Array(data) : Float32Array.from(data), 6);
      b.setUsage(usage); g.index = QUAD.index; g.setAttribute('position', QUAD.getAttribute('position'));
      g.setAttribute('at', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('size', new THREE.InterleavedBufferAttribute(b, 2, 4));
      const m = new THREE.Mesh(g, material); m.frustumCulled = false; this.scene.add(m); return m;
    };
    return { all: make(THREE.StaticDrawUsage, flat), near: make(THREE.DynamicDrawUsage, flat.length), from, shown: '' };
  }

  /** What is drawn: the tiles a camera sees, with the plain bodies of their houses, or everything. */
  private choose(camera: THREE.PerspectiveCamera | null) {
    const s = this.p.index.size, seen = this.inView, last = camera || this.p.quality.phone ? BODY : WINDOWS;
    if (camera) {
      const { x, z } = camera.position, reach = Math.ceil(camera.far / s), ci = Math.floor(x / s), cj = Math.floor(-z / s);
      this.view.setFromProjectionMatrix(MATRIX.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); seen.clear();
      for (let i = ci - reach; i <= ci + reach; i++) for (let j = cj - reach; j <= cj + reach; j++) {
        const low = this.land.at((i + 0.5) * s, -(j + 0.5) * s);
        this.box.min.set(i * s - 6, low - 12, -(j + 1) * s - 6); this.box.max.set((i + 1) * s + 6, low + 32, -j * s + 6);
        if (this.view.intersectsBox(this.box)) seen.add(tile(i, j));
      }
    }
    for (const p of this.pieces) {
      const { mesh, idx, ranges: r } = p;
      let shown = '';
      for (let i = 0; i < r.length; i += 5) shown += r[i + 2] <= last && (!camera || seen.has(tile(r[i], r[i + 1]))) ? '1' : '0';
      if (shown === p.shown) continue;
      p.shown = shown;
      const out = mesh.geometry.index!; let n = 0;
      for (let i = 0, k = 0; i < r.length; i += 5, k++) if (shown[k] === '1') { (out.array as Uint32Array).set(idx.subarray(r[i + 3], r[i + 4]), n); n += r[i + 4] - r[i + 3]; }
      mesh.visible = n > 0; mesh.geometry.setDrawRange(0, n);
      if (n) { out.clearUpdateRanges(); out.addUpdateRange(0, n); out.needsUpdate = true; }
    }
    for (const m of this.fine) m.visible = !camera;
    const t = this.trees, shown = camera ? [...seen].join() : t.shown;
    t.all.visible = !camera; t.near.visible = !!camera;
    if (shown === t.shown) return;
    t.shown = shown;
    const g = t.near.geometry as THREE.InstancedBufferGeometry, b = buffer(g), all = buffer(t.all.geometry).array as Float32Array; let n = 0;
    for (const k of seen) { const f = t.from.get(k); if (f) { (b.array as Float32Array).set(all.subarray(f[0], f[1]), n); n += f[1] - f[0]; } }
    g.instanceCount = n / 6; b.clearUpdateRanges(); b.addUpdateRange(0, n); b.needsUpdate = true;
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
    this.leave(); this.choose(null);
    const c = view.camera; c.aspect = view.width / view.height; c.near = Math.max(1, eye.distance * 0.03); c.far = eye.distance * 5 + 4000;
    this.shared.hazeAt.value.set(eye.distance * 2 + 2500, eye.distance * 4 + 4000);
    view.look(eye);
    this.render(c, null);
    return false;
  }

  /** The game's camera gets its own lens back. */
  leave() { const s = this.saved, c = this.p.camera; if (!s) return; this.p.left(); c.near = s.near; c.fov = s.fov; c.updateProjectionMatrix(); this.saved = null; }

  drawMini(eye: Eye, frame: DOMRect) {
    const view = this.mini, ratio = Math.max(1, Math.min(2, this.p.renderer.getPixelRatio())), w = Math.round(frame.width * ratio), h = Math.round(frame.height * ratio), c = view.camera;
    if (w !== this.picture.width || h !== this.picture.height) this.picture.setSize(w, h);
    this.frame.set(frame.left, innerHeight - frame.bottom, frame.width, frame.height); this.shown = true;
    view.width = frame.width; view.height = frame.height;
    c.aspect = frame.width / frame.height; c.near = 5; c.far = eye.distance + LOOK.mini.reach;
    this.shared.hazeAt.value.set(eye.distance * 0.5 + LOOK.mini.haze[0], eye.distance * 0.5 + LOOK.mini.haze[1]);
    view.look(eye);
    this.choose(c);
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
