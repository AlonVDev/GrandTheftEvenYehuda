// The distant copy of the town on screen: houses in blocks, one sheet of land with a picture of the ground, all trees as
// pictures. What belongs to a loaded tile is left out, so nothing is ever drawn twice.
import * as THREE from 'three';
import { BODY, type BuiltFar, FAR_TREE, type FarMesh } from '../world/build/far.ts';
import type { WorldIndex } from '../world/schema.gen.ts';
import type { Level } from './propfield.ts';
import type { Quality } from './quality.ts';
import { LIGHT } from './light.ts';
import { type TreeCards, cardMesh } from './trees.ts';
import { HOMES, lit } from './lit.ts';

/** Objects on this layer are drawn only into the still shadow map. */
export const SHADOW_LAYER = 2;

/** Which tiles are loaded, one texel per tile, for the tree pictures' shader too. */
export class Loaded {
  readonly texture: THREE.DataTexture;
  /** South west corner in metres, and one over the size of the whole area. */
  readonly area: THREE.Vector4;
  private readonly wide: number;
  changed = true;

  constructor(private readonly index: WorldIndex) {
    const { x0, y0, x1, y1, size } = index, w = (this.wide = (x1 - x0) / size), h = (y1 - y0) / size;
    this.texture = new THREE.DataTexture(new Uint8Array(w * h), w, h, THREE.RedFormat);
    this.texture.unpackAlignment = 1; this.texture.needsUpdate = true;
    this.area = new THREE.Vector4(x0, y0, 1 / (x1 - x0), 1 / (y1 - y0));
  }

  set(x0: number, y0: number, on: boolean) {
    const { size } = this.index;
    (this.texture.image.data as Uint8Array)[((y0 - this.index.y0) / size) * this.wide + (x0 - this.index.x0) / size] = on ? 255 : 0;
    this.texture.needsUpdate = this.changed = true;
  }

  /** Is the tile in this column and row loaded? */
  has(i: number, j: number) {
    const x = i - this.index.x0 / this.index.size, y = j - this.index.y0 / this.index.size;
    return x >= 0 && x < this.wide && y >= 0 && (this.texture.image.data as Uint8Array)[y * this.wide + x] > 0;
  }
}

/** How far the camera moves (metres) or turns (radians) before the choice of what to draw is made again. */
const STEP = 12, TURN = 0.2;

interface Block { mesh: THREE.Mesh; from: FarMesh; index: THREE.BufferAttribute; /** What is in the index now, one letter per range. */ shown: string }

export class FarTown {
  private readonly shapes: { kind: string; list: Float32Array }[] = [];
  private readonly shade = new THREE.Group();
  private readonly blocks: Block[] = [];
  private readonly trees: THREE.InstancedMesh[] = [];
  private readonly last = new THREE.Vector3(Infinity, 0, 0);
  private readonly lastLook = new THREE.Vector3();

  constructor(private readonly scene: THREE.Scene, far: BuiltFar, private readonly index: WorldIndex, private readonly loaded: Loaded, picture: THREE.Texture, cards: TreeCards, private readonly levels: Map<string, Level[][]>, private readonly reach: Quality['town']) {
    const walls = houseMaterial(), ground = landMaterial(picture), solid = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    for (const h of far.houses) {
      const g = geometry(h), s = new THREE.BufferGeometry(), bodies: number[] = [];
      g.setAttribute('color', new THREE.BufferAttribute(h.col, 4, true));
      for (let i = 0; i < h.ranges.length; i += 5) if (h.ranges[i + 2] === BODY) for (let k = h.ranges[i + 3]; k < h.ranges[i + 4]; k++) bodies.push(h.idx[k]);
      s.setAttribute('position', g.getAttribute('position')); s.setIndex(new THREE.BufferAttribute(new Uint32Array(bodies), 1)); s.boundingSphere = g.boundingSphere;
      const shadow = new THREE.Mesh(s, solid);
      shadow.castShadow = true; shadow.layers.set(SHADOW_LAYER); this.shade.add(shadow);
      this.block(g, walls, h, 'far houses');
    }
    const { x0, y0, x1, y1 } = index;
    for (const l of far.land) {
      const g = geometry(l), uv = new Float32Array((l.pos.length / 3) * 2);
      for (let i = 0; i < uv.length / 2; i++) { uv[i * 2] = (l.pos[i * 3] - x0) / (x1 - x0); uv[i * 2 + 1] = (-l.pos[i * 3 + 2] - y0) / (y1 - y0); }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      this.block(g, ground, l, 'far land');
    }
    this.scene.add(this.shade);
    for (const list of far.trees) {
      const trees = [], byKind = new Map<number, number[]>();
      for (let i = 0; i < list.length; i += FAR_TREE) {
        const [x, y, z, k, w, h] = list.subarray(i, i + FAR_TREE);
        trees.push({ kind: index.treeKinds[k], x, y, z, w, h, tone: 0.88 + ((Math.abs(x) * 7.3) % 1) * 0.24 });
        let l = byKind.get(k); if (!l) byKind.set(k, (l = []));
        l.push(x, y, z, w, h);
      }
      const mesh = cardMesh(cards, trees); mesh.name = 'far trees'; this.scene.add(mesh); this.trees.push(mesh);
      for (const [k, l] of byKind) this.shapes.push({ kind: index.treeKinds[k], list: new Float32Array(l) });
    }
  }

  private block(g: THREE.BufferGeometry, material: THREE.Material, from: FarMesh, name: string) {
    const index = new THREE.BufferAttribute(new Uint32Array(from.idx.length), 1), mesh = new THREE.Mesh(g, material);
    index.setUsage(THREE.DynamicDrawUsage); g.setIndex(index);
    mesh.receiveShadow = true; mesh.name = name; mesh.visible = false; this.scene.add(mesh);
    this.blocks.push({ mesh, from, index, shown: '' });
  }

  /** Choose what to draw: no tile that is there in detail, and nothing too small or too deep in the haze to be seen. */
  update(view: THREE.PerspectiveCamera, look: THREE.Vector3) {
    const camera = view.position;
    if (!this.loaded.changed && camera.distanceToSquared(this.last) < STEP * STEP && look.angleTo(this.lastLook) < TURN) return;
    this.loaded.changed = false; this.last.copy(camera); this.lastLook.copy(look);
    // Half the angle the picture covers, as a cone round the look, with room for turning until the next choice.
    const s = this.index.size, half = Math.atan(Math.tan((view.fov * Math.PI) / 360) * Math.hypot(1, view.aspect)) + TURN * 1.3, steep = Math.abs(look.y) > 0.5;
    const to = [LIGHT.hazeTo * 1.05, this.reach.windows, this.reach.walls];
    for (const b of this.blocks) {
      const r = b.from.ranges;
      let shown = '';
      for (let i = 0; i < r.length; i += 5) {
        const x = r[i] * s, y = r[i + 1] * s, d = Math.hypot(Math.max(x - camera.x, 0, camera.x - x - s), Math.max(y + camera.z, 0, -camera.z - y - s));
        const mx = x + s / 2 - camera.x, mz = -y - s / 2 - camera.z, m = Math.hypot(mx, mz), ahead = steep || m < s * 1.5 || Math.acos((mx * look.x + mz * look.z) / (m * Math.hypot(look.x, look.z))) < half + Math.asin((s * 0.75) / m);
        shown += ahead && d < to[r[i + 2]] && !this.loaded.has(r[i], r[i + 1]) ? '1' : '0';
      }
      if (shown === b.shown) continue;
      b.shown = shown;
      const out = b.index.array as Uint32Array;
      let n = 0;
      for (let i = 0, k = 0; i < r.length; i += 5, k++) if (shown[k] === '1') { out.set(b.from.idx.subarray(r[i + 3], r[i + 4]), n); n += r[i + 4] - r[i + 3]; }
      b.mesh.visible = n > 0; b.mesh.geometry.setDrawRange(0, n);
      b.index.clearUpdateRanges(); b.index.addUpdateRange(0, n); b.index.needsUpdate = true;
    }
    for (const t of this.trees) t.visible = t.boundingSphere!.center.distanceTo(camera) - t.boundingSphere!.radius < to[0];
  }

  /** The blocks of one kind with their shapes, for the maps. */
  pieces(name: 'far houses' | 'far land') { return this.blocks.filter((b) => b.mesh.name === name).map((b) => ({ geometry: b.mesh.geometry, from: b.from })); }

  /** The simplest shapes of the trees round a point (Three.js frame), as throwers of still shadows. */
  castFrom(x: number, z: number, reach: number) {
    for (const o of [...this.shade.children]) if (o instanceof THREE.InstancedMesh) { this.shade.remove(o); o.dispose(); }
    const m = new THREE.Matrix4(), near = new Map<string, number[]>();
    for (const { kind, list } of this.shapes) for (let i = 0; i < list.length; i += 5) if (Math.abs(list[i] - x) < reach && Math.abs(list[i + 2] - z) < reach) {
      let l = near.get(kind); if (!l) near.set(kind, (l = []));
      l.push(list[i], list[i + 1], list[i + 2], list[i + 3], list[i + 4]);
    }
    for (const [kind, l] of near) for (const part of this.levels.get(kind)!.at(-1)!) {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, l.length / 5);
      for (let i = 0; i < l.length; i += 5) mesh.setMatrixAt(i / 5, m.makeScale(l[i + 3], l[i + 4], l[i + 3]).setPosition(l[i], l[i + 1], l[i + 2]));
      mesh.castShadow = true; mesh.frustumCulled = false; mesh.layers.set(SHADOW_LAYER); this.shade.add(mesh);
    }
  }
}

function houseMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  m.onBeforeCompile = (s) => {
    lit(s);
    s.vertexShader = 'varying float vPane;\n' + s.vertexShader
      // Windows lie a hair in front of their wall; far away that must grow, or the two would flicker.
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif(color.a > .5) transformed += (cameraPosition-position)*.0015;')
      // The colours are stored as square roots, so dark ones keep their steps.
      .replace('#include <color_vertex>', 'vColor = vec4(color.rgb*color.rgb,1.); vPane = color.a;');
    s.fragmentShader = HOMES + 'varying float vPane;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif(vPane > .5) totalEmissiveRadiance += homes(vPane*2.-1.);');
  };
  m.customProgramCacheKey = () => 'far-houses';
  return m;
}

function geometry(p: FarMesh): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(p.nrm, 4, true));
  g.computeBoundingSphere();
  return g;
}

/** The picture of the land was taken in the dry months: after the rains its straw and much of its earth are green. Rain darkens it. */
function landMaterial(map: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 1 });
  m.onBeforeCompile = (s) => {
    lit(s);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 c = diffuseColor.rgb; float l = dot(c,vec3(.35,.5,.15)), dry = smoothstep(.02,.16,(c.r-c.b)/max(c.r,.01)-.22)*smoothstep(-.02,.06,(c.r-c.g)/max(c.r,.01)+.05);
        c = mix(c,l*vec3(.70,1.10,.36),uYear.x*dry*.8); diffuseColor.rgb = c*mix(1.,.68,uWet.x); }`);
  };
  m.customProgramCacheKey = () => 'land';
  return m;
}
