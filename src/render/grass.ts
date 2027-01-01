// Real blades of grass on the lawns round the camera. The same patch of one square metre is repeated; the shader puts
// every blade on the ground with a height map taken from the finished tiles, and hides those that don't stand on a lawn.
import * as THREE from 'three';
import type { Quality } from './quality.ts';
import { COVER_SIZE, type Surfaces } from './surfaces.ts';
import { lit } from './lit.ts';

const BLADES = 3, HEIGHT = 0.115;

/** Metres the map of the ground covers, and how far the player may move before it is drawn again. */
const MAP = 160, MOVE = 32;

/** The ground round the player seen from above: height over `base` and whether it lies open to the sky. */
export class GroundMap {
  readonly target: THREE.WebGLRenderTarget;
  readonly area = new THREE.Vector4(Infinity, 0, MAP, MAP);
  private readonly open: THREE.ShaderMaterial;
  private readonly shut: THREE.ShaderMaterial;
  private readonly camera = new THREE.OrthographicCamera(-MAP / 2, MAP / 2, MAP / 2, -MAP / 2, 1, 600);
  private readonly scene = new THREE.Scene();
  /** Set when a tile came or went. */
  stale = true;

  constructor(private readonly base: number, width: number) {
    this.target = new THREE.WebGLRenderTarget(width, width, { type: THREE.HalfFloatType, format: THREE.RGFormat });
    const make = (free: number) => new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { base: { value: base } }, vertexShader: 'varying float h; uniform float base; void main(){ vec4 w = modelMatrix*vec4(position,1.); h = w.y-base; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: `varying float h; void main(){ gl_FragColor = vec4(h,${free}.,0.,1.); }`,
    });
    this.open = make(1); this.shut = make(0); this.camera.up.set(0, 0, -1);
  }

  /** Draw the map again when the player (Three.js frame) left its middle or the tiles changed. */
  update(renderer: THREE.WebGLRenderer, x: number, z: number, meshes: () => THREE.Mesh[]) {
    if (!this.stale && Math.hypot(x - this.camera.position.x, z - this.camera.position.z) < MOVE) return;
    this.stale = false;
    this.area.x = x - MAP / 2; this.area.y = -z - MAP / 2;
    this.camera.position.set(x, this.base + 300, z); this.camera.lookAt(x, this.base, z);
    this.scene.clear();
    for (const m of meshes()) {
      const copy = new THREE.Mesh(m.geometry, m.name === 'ground' ? this.open : this.shut);
      copy.matrixAutoUpdate = false; copy.matrix.copy(m.matrixWorld); this.scene.add(copy);
    }
    renderer.setRenderTarget(this.target); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(null); renderer.setClearColor(0, 1);
  }
}

export class Grass {
  /** Fine, dense grass at the feet and wider blades, fewer of them, beyond it. */
  private readonly rings: { mesh: THREE.InstancedMesh; cell: THREE.InstancedBufferAttribute; from: number; to: number }[];
  private readonly time = { value: 0 };
  private readonly at = new THREE.Vector2(Infinity, 0);
  private readonly look = new THREE.Vector2();
  private readonly reach: number;

  constructor(scene: THREE.Scene, q: Quality, map: GroundMap, surfaces: Surfaces, lawn: THREE.Texture, base: number) {
    this.reach = q.grass.reach;
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      lit(s);
      Object.assign(s.uniforms, { tMap: { value: map.target.texture }, uArea: { value: map.area }, tCover: { value: surfaces.cover }, tLawn: { value: lawn }, uBase: { value: base }, uReach: { value: this.reach }, uTime: this.time });
      s.vertexShader = `attribute vec2 cell; attribute vec4 blade; uniform vec4 uYear; uniform sampler2D tMap, tCover, tLawn; uniform vec4 uArea; uniform float uBase, uReach, uTime; varying vec3 vTint;
        float rn(vec2 p){ p = fract(p*vec2(.1031,.1030)+.137); p += dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }\n` + s.vertexShader
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.,1.,0.);')
        .replace('#include <begin_vertex>', `
        float turn = rn(cell)*6.2831853, c0 = cos(turn), s0 = sin(turn); mat2 M = mat2(c0,s0,-s0,c0);
        vec2 root = cell+M*blade.xy, uvm = (vec2(root.x,-root.y)-uArea.xy)/uArea.zw; float h1 = rn(root*7.3), far = distance(root,cameraPosition.xz);
        vec4 e = vec4(.22,-.22,0.,0.)/uArea.z; vec2 g = textureLod(tMap,uvm,0.).rg;
        float clear = min(g.g,min(min(textureLod(tMap,uvm+e.xz,0.).g,textureLod(tMap,uvm+e.yz,0.).g),min(textureLod(tMap,uvm+e.zx*1.5,0.).g,textureLod(tMap,uvm+e.zy*1.5,0.).g)));
        vec4 cover = textureLod(tCover,vec2(root.x,-root.y)/${COVER_SIZE}.,0.); float on = step(.5,clear)*step(.35+h1*.35,cover.x+cover.y*(.35+.6*uYear.x))*step(far,uReach*(.55+.45*h1));
        float tall = ${HEIGHT}*(.55+.75*rn(root*3.1))*(1.-.35*cover.y+1.1*cover.y*uYear.x*uYear.x)*on; vec2 bend = M*blade.zw;
        float gust = sin(uTime*1.7+root.x*.6+root.y*.4)*.5+sin(uTime*3.1+root.x*1.7)*.25;
        vec3 transformed = vec3(root.x,uBase+g.r-.012,root.y)+vec3(0.,position.y*tall,0.); vec2 side = M*vec2(position.x,position.z);
        transformed.xz += (side*(1.+far*.05)+(bend+vec2(.25,.15)*gust*.35)*position.y*position.y*tall)*on;
        vec3 soil = textureLod(tLawn,vec2(root.x,root.y)*.4,5.).rgb; float big = sin(root.x*.21)*sin(root.y*.17+1.);
        vTint = soil*mix(vec3(.60,.73,.42),vec3(.88,.88,.52),clamp(h1*.6+big*.3+cover.y*.7*(1.-uYear.x),0.,1.))*mix(1.25,1.9,position.y);
        { float f = rn(root*11.7+2.); if(f > 1.-uYear.y*(.02+.2*cover.y)) vTint = mix(vTint,f > 1.-uYear.y*(.008+.06*cover.y) ? vec3(.62,.05,.03) : rn(root*5.1) > .5 ? vec3(.85,.66,.05) : vec3(.85,.85,.78),smoothstep(.55,.85,position.y)); }`);
      s.fragmentShader = 'varying vec3 vTint;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = vTint;').replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;');
    };
    const near = q.grass.dense;
    this.rings = [[near.tufts, 0.008, 0, near.reach], [q.grass.tufts, 0.014, near.reach, this.reach]].map(([tufts, width, from, to]) => {
      const g = patch(tufts, width), max = Math.ceil(Math.PI * (to + 1) ** 2), cell = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2), mesh = new THREE.InstancedMesh(g, m, max);
      cell.setUsage(THREE.DynamicDrawUsage); g.setAttribute('cell', cell);
      for (let i = 0; i < max; i++) mesh.setMatrixAt(i, IDENTITY);
      mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = 'grass'; scene.add(mesh);
      return { mesh, cell, from, to };
    });
  }

  update(dt: number, camera: THREE.Camera, look: THREE.Vector3) {
    this.time.value += dt;
    const x = Math.round(camera.position.x), z = Math.round(camera.position.z), l = Math.hypot(look.x, look.z) || 1, lx = look.x / l, lz = look.z / l;
    if (x === this.at.x && z === this.at.y && lx * this.look.x + lz * this.look.y > 0.995) return;
    this.at.set(x, z); this.look.set(lx, lz);
    // Squares behind the camera are left out; looking down shows the ones at its feet.
    const wide = Math.abs(look.y) > 0.6 ? -1 : 0.35;
    for (const { mesh, cell, from, to } of this.rings) {
      const r = Math.ceil(to), a = cell.array as Float32Array, max = mesh.instanceMatrix.count;
      let n = 0;
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
        const d = Math.hypot(i, j);
        if (d >= to || d < from || (d > 3 && i * lx + j * lz < d * wide) || n >= max) continue;
        a[n * 2] = x + i; a[n * 2 + 1] = z + j; n++;
      }
      mesh.count = n;
      cell.clearUpdateRanges(); cell.addUpdateRange(0, n * 2); cell.needsUpdate = true;
    }
  }
}

const IDENTITY = new THREE.Matrix4();

/** Tufts of bent blades spread over one square metre. blade: root x, z and the way it bends. */
function patch(tufts: number, width: number): THREE.BufferGeometry {
  let seed = 77;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pos: number[] = [], blade: number[] = [], idx: number[] = [];
  for (let t = 0; t < tufts; t++) {
    const cx = next() - 0.5, cz = next() - 0.5;
    for (let b = 0; b < BLADES; b++) {
      const a = next() * Math.PI * 2, x = cx + (next() - 0.5) * 0.2, z = cz + (next() - 0.5) * 0.2, k = 0.3 + next() * 0.8, c = Math.cos(a), s = Math.sin(a), n = pos.length / 3;
      for (const [side, y, w] of [[-1, 0, 1], [1, 0, 1], [-1, 0.55, 0.7], [1, 0.55, 0.7], [0, 1, 0]]) {
        pos.push(-s * side * w * width, y, c * side * w * width);
        blade.push(x, z, c * k, s * k);
      }
      idx.push(n, n + 1, n + 3, n, n + 3, n + 2, n + 2, n + 3, n + 4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('blade', new THREE.Float32BufferAttribute(blade, 4));
  g.setIndex(idx);
  return g;
}
