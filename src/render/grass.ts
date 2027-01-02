// Real blades of grass on the lawns round the camera. The same patch of one square metre is repeated; the shader puts
// every blade on the ground with a height map taken from the finished tiles, and hides those that don't stand on a lawn.
import * as THREE from 'three';
import type { Quality } from './quality.ts';
import { COVER_SIZE, type Surfaces } from './surfaces.ts';
import { lit } from './lit.ts';
import { Squares, type Grows } from './squares.ts';
import { TRACK, TRACK_HEAD } from './tracks.ts';

const BLADES = 3, HEIGHT = 0.115;

/** Share of the map the player may move before it is drawn again. */
const MOVE = 0.2;
/** What lies on the ground, for devices that draw it often. */
const LIES = /^(ground|asphalt|paving|path|mark|roof)$/;

/** The ground round the player seen from above: height over `base` and whether it lies open to the sky. */
export class GroundMap {
  readonly target: THREE.WebGLRenderTarget;
  readonly area: THREE.Vector4;
  private readonly open: THREE.ShaderMaterial;
  private readonly shut: THREE.ShaderMaterial;
  private readonly camera: THREE.OrthographicCamera;
  private readonly scene = new THREE.Scene();
  /** Set when a tile came or went. */
  stale = true;

  /** `wide`: metres it covers; `light`: only what lies flat is drawn. */
  constructor(private readonly base: number, private readonly wide: number, width: number, private readonly light: boolean) {
    this.area = new THREE.Vector4(Infinity, 0, wide, wide); this.camera = new THREE.OrthographicCamera(-wide / 2, wide / 2, wide / 2, -wide / 2, 1, 600);
    this.target = new THREE.WebGLRenderTarget(width, width, { type: THREE.HalfFloatType, format: THREE.RGFormat });
    const make = (free: number) => new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { base: { value: base } }, vertexShader: 'varying float h; uniform float base; void main(){ vec4 w = modelMatrix*vec4(position,1.); h = w.y-base; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: `varying float h; void main(){ gl_FragColor = vec4(h,${free}.,0.,1.); }`,
    });
    this.open = make(1); this.shut = make(0); this.camera.up.set(0, 0, -1);
  }

  /** Draw the map again when the player (Three.js frame) left its middle or the tiles changed. */
  update(renderer: THREE.WebGLRenderer, x: number, z: number, meshes: () => THREE.Mesh[]) {
    if (!this.stale && Math.hypot(x - this.camera.position.x, z - this.camera.position.z) < this.wide * MOVE) return;
    this.stale = false;
    this.area.x = x - this.wide / 2; this.area.y = -z - this.wide / 2;
    this.camera.position.set(x, this.base + 300, z); this.camera.lookAt(x, this.base, z);
    this.scene.clear();
    for (const m of meshes()) {
      if (this.light && !LIES.test(m.name)) continue;
      const copy = new THREE.Mesh(m.geometry, m.name === 'ground' ? this.open : this.shut);
      copy.matrixAutoUpdate = false; copy.matrix.copy(m.matrixWorld); this.scene.add(copy);
    }
    renderer.setRenderTarget(this.target); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(null); renderer.setClearColor(0, 1);
  }
}

export class Grass {
  /** Fine, dense grass at the feet and wider blades, fewer of them, beyond it. */
  readonly squares: Squares;
  private readonly time = { value: 0 };
  private readonly reach: number;

  constructor(scene: THREE.Scene, q: Quality, map: GroundMap, surfaces: Surfaces, lawn: THREE.Texture, base: number, grows: Grows) {
    this.reach = q.grass.reach;
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      lit(s);
      Object.assign(s.uniforms, TRACK, { tMap: { value: map.target.texture }, uArea: { value: map.area }, tCover: { value: surfaces.cover }, tLawn: { value: lawn }, uBase: { value: base }, uReach: { value: this.reach }, uTime: this.time });
      s.vertexShader = `attribute vec2 cell; attribute vec4 blade; uniform vec4 uYear; uniform sampler2D tMap, tCover, tLawn; uniform vec4 uArea; uniform float uBase, uReach, uTime; varying vec3 vTint; ${TRACK_HEAD}
        float rn(vec2 p){ p = fract(p*vec2(.1031,.1030)+.137); p += dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }\n` + s.vertexShader
        .replace('#include <beginnormal_vertex>', `vec3 objectNormal; { float t = rn(cell)*6.2831853; objectNormal = normalize(vec3(mat2(cos(t),sin(t),-sin(t),cos(t))*blade.zw*.55,1.).xzy); }`)
        .replace('#include <begin_vertex>', `
        float turn = rn(cell)*6.2831853, c0 = cos(turn), s0 = sin(turn); mat2 M = mat2(c0,s0,-s0,c0);
        vec2 root = cell+M*blade.xy, uvm = (vec2(root.x,-root.y)-uArea.xy)/uArea.zw; float h1 = rn(root*7.3), far = distance(root,cameraPosition.xz);
        vec4 e = vec4(.22,-.22,0.,0.)/uArea.z; vec2 g = textureLod(tMap,uvm,0.).rg;
        float clear = min(g.g,min(min(textureLod(tMap,uvm+e.xz,0.).g,textureLod(tMap,uvm+e.yz,0.).g),min(textureLod(tMap,uvm+e.zx*1.5,0.).g,textureLod(tMap,uvm+e.zy*1.5,0.).g)));
        vec4 cover = textureLod(tCover,vec2(root.x,-root.y)/${COVER_SIZE}.,0.); float on = step(.5,clear)*step(.35+h1*.35,cover.x+cover.y*(.35+.6*uYear.x))*step(far,uReach*(.55+.45*h1));
        float tall = ${HEIGHT}*(.62+.42*rn(root*3.1)+.3*rn(floor(root*2.3)))*mix(1.,.72,cover.x)*(1.-.35*cover.y+1.1*cover.y*uYear.x*uYear.x)*on; vec2 bend = M*blade.zw;
        // Trodden grass lies down, away from the middle of the print, and gets up again.
        vec3 tr = trackAt(root); float q0 = uTrack.w/max(uTrack.z,.001)*1.5, flat1 = tr.g; if(flat1 > .01 || tr.b > .01){ bend += 2.2*vec2(trackAt(root-vec2(q0,0.)).g-trackAt(root+vec2(q0,0.)).g,trackAt(root-vec2(0.,q0)).g-trackAt(root+vec2(0.,q0)).g)+(vec2(h1,rn(root*5.3))-.5)*2.*flat1; tall *= 1.-.45*tr.r*.5; }
        float lie = 1.-.84*flat1;
        float gust = sin(uTime*1.7+root.x*.6+root.y*.4)*.5+sin(uTime*3.1+root.x*1.7)*.25;
        vec3 transformed = vec3(root.x,uBase+g.r-.012,root.y)+vec3(0.,position.y*tall*lie,0.); vec2 side = M*vec2(position.x,position.z);
        transformed.xz += (side*(1.+far*.05)+(bend+vec2(.25,.15)*gust*.35)*position.y*position.y*tall*(1.+.6*flat1))*on;
        vec3 soil = textureLod(tLawn,vec2(root.x,root.y)*.4,5.).rgb; float big = sin(root.x*.21)*sin(root.y*.17+1.);
        vTint = soil*mix(vec3(.60,.73,.42),vec3(.88,.88,.52),clamp(h1*.6+big*.3+cover.y*.7*(1.-uYear.x),0.,1.))*mix(.62,2.05,position.y);
        // No two blades are the same green, and some are dry.
        { float a = rn(root*17.3), b = rn(root*23.9); vTint *= mix(vec3(.82,.90,.80),vec3(1.20,1.10,.86),a); vTint = mix(vTint,soil.g*vec3(1.7,1.5,.8)*mix(.6,1.3,position.y),step(.93-.25*cover.y*(1.-uYear.x),b)*.55); }
        { float f = rn(root*11.7+2.); if(f > 1.-uYear.y*(.02+.2*cover.y)) vTint = mix(vTint,f > 1.-uYear.y*(.008+.06*cover.y) ? vec3(.62,.05,.03) : rn(root*5.1) > .5 ? vec3(.85,.66,.05) : vec3(.85,.85,.78),smoothstep(.55,.85,position.y)); }`);
      s.fragmentShader = 'varying vec3 vTint;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = vTint;').replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;');
    };
    const near = q.grass.dense; this.squares = new Squares(scene, 'grass', grows);
    this.squares.ring(patch(near.tufts, q.phone ? 0.0085 : 0.0065, q.phone), m, 0, near.reach); // past the feet a blade is a few pixels high: one triangle does
    this.squares.ring(patch(q.grass.tufts, 0.014, true), m, near.reach, this.reach);
  }

  update(dt: number, camera: THREE.Camera, look: THREE.Vector3) { this.time.value += dt; this.squares.update(camera, look); }
}

/** Tufts of bent blades spread over one square metre. blade: root x, z and the way it bends; `plain`: of one triangle each. */
function patch(tufts: number, width: number, plain: boolean): THREE.BufferGeometry {
  let seed = 77;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pos: number[] = [], blade: number[] = [], idx: number[] = [];
  for (let t = 0; t < tufts; t++) {
    const cx = next() - 0.5, cz = next() - 0.5;
    for (let b = 0; b < BLADES; b++) {
      const a = next() * Math.PI * 2, x = cx + (next() - 0.5) * 0.36, z = cz + (next() - 0.5) * 0.36, k = 0.3 + next() * 0.8, c = Math.cos(a), s = Math.sin(a), n = pos.length / 3;
      for (const [side, y, w] of plain ? [[-1, 0, 1.3], [1, 0, 1.3], [0, 1, 0]] : [[-1, 0, 1], [1, 0, 1], [-1, 0.55, 0.7], [1, 0.55, 0.7], [0, 1, 0]]) {
        pos.push(-s * side * w * width, y, c * side * w * width);
        blade.push(x, z, c * k, s * k);
      }
      if (plain) idx.push(n, n + 1, n + 2); else idx.push(n, n + 1, n + 3, n, n + 3, n + 2, n + 2, n + 3, n + 4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('blade', new THREE.Float32BufferAttribute(blade, 4));
  g.setIndex(idx);
  return g;
}
