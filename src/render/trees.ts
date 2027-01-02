// Trees: modelled ones near the camera, and beyond them flat pictures of the same trees, photographed here at the start
// under the game's own sun.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Assets } from './assets.ts';
import { barkMaterial } from './bark.ts';
import { type Border, MISTY } from './border.ts';
import type { Loaded } from './far.ts';
import type { Level } from './propfield.ts';
import type { Quality } from './quality.ts';
import { changing, crownAt } from '../game/climate.ts';
import { LIGHT } from './light.ts';
import { MOVING, SWAY, lit } from './lit.ts';
import { FAR, MID, NEAR, type Soup, grow, leaves, wood } from './treegrow.ts';
import { kindOf } from './treekinds.ts';

/** Leaf colour per kind, measured against street photos for White City. */
const LEAF: Record<string, string> = { ficus: '#656947', olive: '#817b4b', jacaranda: '#636744', citrus: '#5d634b', eucalyptus: '#6b6e4e', pine: '#5f6347', plum: '#5c3c4c', bare: '#6a7046', autumn: '#6c7440', stonepine: '#59613f', carob: '#4f5a3a', mulberry: '#656b42', poinciana: '#656d42', cassia: '#6a7244', lemon: '#646745', pomegranate: '#676a42' };
/** The same kinds when their leaves have turned, and their blossom. */
const TURNED: Record<string, string> = { plum: '#7a3a30', jacaranda: '#8c8038', bare: '#8a6a2c', autumn: '#96702a', mulberry: '#94862e', poinciana: '#8c8038', cassia: '#8f8538', pomegranate: '#a5852c' }, BLOSSOM: Record<string, string> = { plum: '#c9a3ad', jacaranda: '#7a68b4', poinciana: '#b8391c', cassia: '#c9a51e' }, TWIG = '#d2ccc6';
/** What hangs in the crown: its colour, and how much longer than wide it is. */
const FRUIT: Record<string, { color: string; long: number }> = { citrus: { color: '#f08a1c', long: 1 }, lemon: { color: '#ecd02e', long: 1.35 } };
const LEAF_GAIN = 8.7, BARK_GAIN = 1;
export const VIEWS = 8;
/** Metres over which a tree's picture fades in behind its model. */
const FADE = 6;

export interface TreeCards { material: THREE.ShaderMaterial; /** Per kind: half width and height of the picture in metres. */ size: Record<string, [number, number]>; row: Record<string, number>; /** Take the pictures of some kinds again, under the light of the morning. */ retake: (kinds: string[]) => void }

/** Sunlight that comes through a leaf from behind. */
export const THROUGH_LEAVES = `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        { float back = max(dot(-normal, directionalLights[0].direction), 0.); reflectedLight.directDiffuse += back*.32*directionalLights[0].color*diffuseColor.rgb*vec3(1.06,1.15,.72)*RECIPROCAL_PI; }
        #endif`;

/** Crowns lean and their leaves shake; the shadow does the same. */
const LEAF_SWAY = `#include <begin_vertex>
#ifdef USE_INSTANCING
  transformed += sway(position, instanceMatrix[3].xyz, max(position.y,0.)); transformed += outside(transformed, instanceMatrix);
#endif`;
export function leafShadow(leaf: THREE.MeshStandardMaterial): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ map: leaf.map, alphaTest: leaf.alphaTest, side: leaf.side });
  m.onBeforeCompile = (s) => { lit(s); s.vertexShader = SWAY + s.vertexShader.replace('#include <begin_vertex>', LEAF_SWAY); };
  m.customProgramCacheKey = () => 'leaf shadow';
  return m;
}

export function leafMaterial(a: Assets): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: a.tex.leaves, normalMap: a.q.phone ? null : a.tex.leaves_n, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.78, envMapIntensity: 0.85 });
  a.tex.leaves.wrapS = a.tex.leaves.wrapT = THREE.ClampToEdgeWrapping;
  m.alphaToCoverage = !a.q.phone;
  m.onBeforeCompile = (s) => {
    lit(s);
    s.vertexShader = 'varying vec3 vSprig;\n' + SWAY + s.vertexShader.replace('#include <begin_vertex>', LEAF_SWAY.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSprig = position;'));
    s.fragmentShader = 'varying vec3 vSprig;\n' + s.fragmentShader
      // Mute the scanned green, then let the tree's own colour decide.
      .replace('#include <map_fragment>', `#include <map_fragment>
        { float l = dot(diffuseColor.rgb, vec3(.3,.6,.1)); diffuseColor.rgb = mix(diffuseColor.rgb, l*vec3(.79,1.04,1.06), .8)*1.5;
          // No two sprigs are the same green: young yellow ones, old dark ones, and here and there a dry one.
          vec3 k = vSprig*1.7; float a = sin(k.x+1.3*sin(k.y*1.3+k.z))*sin(k.y*1.1+1.7*sin(k.z*.9))*sin(k.z*1.2+k.x*.7), b = sin(vSprig.x*7.1+vSprig.z*3.3)*sin(vSprig.y*6.3+vSprig.x*2.1);
          diffuseColor.rgb *= mix(vec3(.72,.78,.84),vec3(1.34,1.24,1.2),clamp(.5+.62*a+.34*b,0.,1.)); }`)
      // A leaf is lit the same from both sides, because its normal stands for the whole clump.
      .replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.specularColor *= .3; material.specularColorBlended *= .3; material.specularF90 = .12;`)
      .replace('#include <lights_fragment_end>', THROUGH_LEAVES);
  };
  m.customProgramCacheKey = () => 'leaf';
  MOVING.set(m, leafShadow(m));
  return m;
}

/** Every kind in as many levels as this device shows. Nothing is downloaded: the trees grow here (treegrow.ts). */
export function growTrees(a: Assets, q: Quality, kinds: string[]): { levels: Map<string, Level[][]>; leaf: THREE.MeshStandardMaterial; year: Year } {
  const leaf = leafMaterial(a), bark = barkMaterial(a), fruit = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
  const details = ([[NEAR, q.treeNear], [MID, q.treeMid], [FAR, q.treeFar]] as const).filter(([, d]) => d), levels = new Map<string, Level[][]>();
  kinds.forEach((name, seed) => {
    const kind = kindOf(name), tree = grow(kind, seed + 1), tint = new THREE.Color(LEAF[name]).multiplyScalar(LEAF_GAIN), rind = new THREE.Color(kind.bark).multiplyScalar(BARK_GAIN), hangs = FRUIT[name];
    levels.set(name, details.map(([d, to], i): Level[] => {
      const crown = solid(leaves(tree, d)), parts: Level[] = [{ geometry: solid(wood(tree, d)), material: bark, to, shadow: true, tint: rind }, { geometry: crown, material: leaf, to, shadow: true, tint }];
      if (hangs) parts.push({ geometry: fruits(crown, a.q.phone ? 8 : [46, 36, 22][i], !a.q.phone && i === 0, hangs.long), material: fruit, to, shadow: false, tint: new THREE.Color(hangs.color) });
      return parts;
    }));
  });
  return { levels, leaf, year: new Year(levels, leaf, bark) };
}

function solid(s: Soup): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), nor = new Int8Array((s.nor.length / 3) * 4); for (let i = 0; i < s.nor.length / 3; i++) for (let k = 0; k < 3; k++) nor[i * 4 + k] = s.nor[i * 3 + k] * 127;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(s.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(s.uv), 2));
  if (s.col.length) g.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(s.col, (v) => Math.min(255, v * 200)), 3, true));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(s.idx), 1)); return g;
}

/** The crowns that change over the year: the full ones they came with, and those of the day, made of the same leaves. */
export class Year {
  private readonly full = new Map<string, Level[][]>();
  constructor(private readonly levels: Map<string, Level[][]>, private readonly leaf: THREE.Material, private readonly bark: THREE.Material) { for (const k of changing) if (levels.has(k)) this.full.set(k, levels.get(k)!); }

  /** Dress the changing kinds for this day of the year: fewer leaves and twigs where they hung, turned leaves, blossom. Returns the kinds. */
  dress(day: number): string[] {
    for (const [kind, full] of this.full) {
      const c = crownAt(kind, day);
      // What an earlier day made is no longer needed.
      for (const l of this.levels.get(kind)!) for (const p of l) if (p.geometry.userData.ofDay) p.geometry.dispose();
      this.levels.set(kind, full.map((parts, i) => parts.flatMap((p): Level[] => {
        if (p.material !== this.leaf) return [p];
        const out: Level[] = [], green = new THREE.Color(LEAF[kind]), turned = new THREE.Color(TURNED[kind]), blossom = BLOSSOM[kind], full1 = c.blossom * 0.85;
        if (c.leaves > 0.04) out.push({ ...p, geometry: some(p.geometry, 0, c.leaves * (1 - full1 * 0.35)), tint: green.lerp(turned, c.turned).multiplyScalar(LEAF_GAIN) });
        if (blossom && full1 > 0.04) out.push({ ...p, geometry: some(p.geometry, 1, full1), tint: new THREE.Color(blossom).multiplyScalar(LEAF_GAIN) });
        if (c.leaves + full1 < 0.75) { const g = twigs(p.geometry, [1500, 620, 260][i], [0.009, 0.016, 0.03][i]); g.userData.ofDay = true; out.push({ geometry: g, material: this.bark, to: p.to, shadow: true, tint: new THREE.Color(TWIG) }); }
        return out;
      })));
    }
    return [...this.full.keys()];
  }
}

/** A share of the sprigs of a crown, always the same ones; `from` 1 counts from the other end, so that blossom and leaves take different ones. */
function some(g: THREE.BufferGeometry, from: 0 | 1, share: number): THREE.BufferGeometry {
  if (share >= 0.99) return g;
  const index = g.index!, p = g.getAttribute('position'), keep: number[] = [];
  // Sprigs are cards: triangles of one card share corners and lie side by side in the list.
  for (let i = 0; i < index.count; i += 6) {
    const a = index.getX(i), h = Math.abs(Math.sin(p.getX(a) * 91.7 + p.getY(a) * 47.3 + p.getZ(a) * 23.9) * 4375.85) % 1;
    if (from ? h > 1 - share : h < share) for (let k = i; k < Math.min(i + 6, index.count); k++) keep.push(index.getX(k));
  }
  const out = g.clone(); out.setIndex(keep); out.userData = { ofDay: true }; return out;
}

/** Thin twigs where the leaves of a crown were: from a little inside it outwards and up, each two crossed blades. */
function twigs(leaves: THREE.BufferGeometry, count: number, thick: number): THREE.BufferGeometry {
  const p = leaves.getAttribute('position'), step = Math.floor(p.count / count), mid = new THREE.Vector3(), tip = new THREE.Vector3(), foot = new THREE.Vector3(), way = new THREE.Vector3(), side = new THREE.Vector3(), pos: number[] = [], nor: number[] = [], uv: number[] = [];
  leaves.computeBoundingBox(); leaves.boundingBox!.getCenter(mid); mid.y = leaves.boundingBox!.min.y;
  for (let i = 0; i < count; i++) {
    tip.fromBufferAttribute(p, i * step + (i * 7) % step); foot.copy(tip).lerp(mid, 0.1 + 0.14 * ((i * 0.618) % 1));
    // Every twig leans its own way, and most of them upwards.
    tip.x += 0.7 * ((i * 0.755) % 1) - 0.35; tip.z += 0.7 * ((i * 0.57) % 1) - 0.35; tip.y += 0.35 * ((i * 0.38) % 1);
    way.subVectors(tip, foot).normalize();
    for (const a of [0, 1]) {
      side.set(a, 0, 1 - a).cross(way).normalize().multiplyScalar(thick);
      const n = new THREE.Vector3().crossVectors(side, way).normalize();
      for (const f of [1, -1]) { pos.push(foot.x - side.x * f, foot.y - side.y * f, foot.z - side.z * f, foot.x + side.x * f, foot.y + side.y * f, foot.z + side.z * f, tip.x, tip.y, tip.z); for (let k = 0; k < 3; k++) nor.push(-n.x * f, -n.y * f, -n.z * f); uv.push(0, 0, 0.1, 0, 0.05, 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return mergeVertices(g);
}

/** Fruit spread over the outside of a crown: at leaf corners, a little inward. */
function fruits(leaves: THREE.BufferGeometry, count: number, round: boolean, long: number): THREE.BufferGeometry {
  const p = leaves.getAttribute('position'), step = Math.floor(p.count / count), mid = new THREE.Vector3(), at = new THREE.Vector3(), parts: THREE.BufferGeometry[] = [];
  leaves.computeBoundingBox(); leaves.boundingBox!.getCenter(mid);
  for (let i = 0; i < count; i++) { at.fromBufferAttribute(p, i * step + (i * 7) % step).lerp(mid, 0.06); parts.push(new THREE.IcosahedronGeometry(0.055, round ? 1 : 0).scale(1, long, 1).translate(at.x, at.y, at.z)); }
  return mergeVertices(mergeGeometries(parts));
}

/** Photograph the simplest model of every kind from eight sides into one picture. */
export function photographTrees(renderer: THREE.WebGLRenderer, scene: THREE.Scene, levels: Map<string, Level[][]>, CELL: number, loaded: Loaded, border: Border): TreeCards {
  const kinds = [...levels.keys()], target = new THREE.WebGLRenderTarget(VIEWS * CELL, kinds.length * CELL, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 });
  const studio = new THREE.Scene(), sun = new THREE.DirectionalLight(new THREE.Color(LIGHT.sun), LIGHT.sunPower * 0.72), camera = new THREE.OrthographicCamera(-1, 1, 1, 0, 0.1, 60);
  const size: TreeCards['size'] = {}, row: TreeCards['row'] = {}; studio.add(sun);
  const retake = (some: string[]) => {
  const old = renderer.getRenderTarget(), auto = renderer.autoClear, shadows = renderer.shadowMap.enabled;
  studio.environment = scene.environment; studio.environmentIntensity = LIGHT.skyPower * 0.85; sun.position.copy(LIGHT.toSun);
  renderer.shadowMap.enabled = false;
  renderer.setClearColor(0, 0); renderer.autoClear = false;
  for (const kind of some) {
    const j = kinds.indexOf(kind); target.scissor.set(0, j * CELL, VIEWS * CELL, CELL); target.scissorTest = true; renderer.setRenderTarget(target); renderer.clear();
    const group = new THREE.Group(), box = new THREE.Box3(), last = levels.get(kind)!.at(-1)!;
    for (const p of last) {
      const m = (p.material as THREE.MeshStandardMaterial).clone(); m.alphaToCoverage = false;
      m.onBeforeCompile = p.material.onBeforeCompile; m.customProgramCacheKey = p.material.customProgramCacheKey;
      // The kind's colour goes in as it does in the town, per placed object: the leaf shader mutes the picture before it.
      const mesh = new THREE.InstancedMesh(p.geometry, m, 1); mesh.setMatrixAt(0, new THREE.Matrix4()); mesh.setColorAt(0, p.tint ?? new THREE.Color(1, 1, 1)); group.add(mesh);
      p.geometry.computeBoundingBox(); box.union(p.geometry.boundingBox!);
    }
    studio.add(group);
    const half = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z), h = box.max.y;
    size[kind] = [half, h]; row[kind] = j;
    camera.left = -half; camera.right = half; camera.top = h; camera.bottom = 0; camera.updateProjectionMatrix();
    for (let i = 0; i < VIEWS; i++) {
      const a = (i / VIEWS) * Math.PI * 2;
      camera.position.set(Math.sin(a) * 30, 0, Math.cos(a) * 30); camera.lookAt(0, 0, 0);
      target.viewport.set(i * CELL, j * CELL, CELL, CELL); target.scissor.copy(target.viewport); target.scissorTest = true;
      renderer.setRenderTarget(target); renderer.render(studio, camera);
    }
    studio.remove(group); for (const m of group.children as THREE.InstancedMesh[]) { (m.material as THREE.Material).dispose(); m.dispose(); }
  }
  renderer.setRenderTarget(old); renderer.autoClear = auto; renderer.shadowMap.enabled = shadows; renderer.setClearColor(0, 1);
  };
  retake(kinds);
  target.texture.anisotropy = 4;
  const fog = scene.fog as THREE.Fog;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...border.uniforms, inside: { value: 0 }, map: { value: target.texture }, tint: LIGHT.tint, rows: { value: kinds.length }, from: { value: 0 }, tLoaded: { value: loaded.texture }, uArea: { value: loaded.area }, fogColor: { value: fog.color }, fogNear: LIGHT.haze.from, fogFar: LIGHT.haze.to },
    // Each instance is an upright card that turns to the camera and shows the photograph taken from that side.
    vertexShader: MISTY + /* glsl */ `
      uniform float inside; attribute vec4 place; attribute vec4 look; varying vec2 vUv; varying vec4 vTone; varying float vDist, vIn; uniform float rows, from; uniform sampler2D tLoaded; uniform vec4 uArea;
      void main(){
        vec2 to = cameraPosition.xz-place.xz; float a = atan(to.x,to.y); float v = mod(floor(a/6.2831853*${VIEWS}.+.5),${VIEWS}.);
        vec2 side = normalize(vec2(to.y,-to.x)); vec3 p = place.xyz+vec3(side.x,0.,side.y)*position.x*look.x;
        // Seen from high up the card leans back round its crown, or it would be a thin streak; the trunk shrinks under it.
        float up = atan(cameraPosition.y-place.y-look.y*.6,length(to)), lean = up*smoothstep(.3,.8,up), h = (position.y-.6)*look.y*(position.y < .6 ? mix(1.,.45,sin(lean)) : 1.);
        p.y += .6*look.y+h*cos(lean); p.xz -= normalize(to)*h*sin(lean);
        vUv = vec2((v+clamp(position.x*.5+.5,.01,.99))/${VIEWS}., (place.w+clamp(position.y,.004,.99))/rows); vTone = vec4(vec3(look.z),1.);
        vec4 mv = viewMatrix*vec4(p,1.); vDist = -mv.z; gl_Position = projectionMatrix*mv;
        bool model = textureLod(tLoaded,(vec2(place.x,-place.z)-uArea.xy)*uArea.zw,0.).r > .5;
        vIn = model ? (distance(cameraPosition,place.xyz)-from+${FADE + 2}.)/${FADE}. : 1.; if(vIn <= 0. || (inside > .5 && outside(place.xz) > 0.)) gl_Position = vec4(2.,2.,2.,1.); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map; uniform vec3 fogColor, tint; uniform float fogNear, fogFar; varying vec2 vUv; varying vec4 vTone; varying float vDist, vIn;
      void main(){ vec4 c = texture2D(map,vUv); if(c.a < .38 || vIn < fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))) discard; c.rgb = c.rgb/c.a*vTone.rgb*tint;
        gl_FragColor = vec4(mix(c.rgb,fogColor,smoothstep(fogNear,fogFar,vDist)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return { material, size, row, retake };
}

/** The tree pictures of one block in one draw call: x, y, z, kind row; half width, height, tone. Those nearer than `from` in a loaded tile are left to the models. */
export function cardMesh(cards: TreeCards, trees: { kind: string; x: number; y: number; z: number; w: number; h: number; tone: number }[]): THREE.InstancedMesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const place = new Float32Array(trees.length * 4), look = new Float32Array(trees.length * 4);
  trees.forEach((t, i) => { const s = cards.size[t.kind]; place.set([t.x, t.y, t.z, cards.row[t.kind]], i * 4); look.set([s[0] * t.w, s[1] * t.h, t.tone, 0], i * 4); });
  g.setAttribute('place', new THREE.InstancedBufferAttribute(place, 4));
  g.setAttribute('look', new THREE.InstancedBufferAttribute(look, 4));
  const m = new THREE.InstancedMesh(g, cards.material, trees.length);
  const box = new THREE.Box3();
  for (const t of trees) { box.expandByPoint(new THREE.Vector3(t.x - 6, t.y, t.z - 6)); box.expandByPoint(new THREE.Vector3(t.x + 6, t.y + 24, t.z + 6)); }
  m.boundingBox = box; m.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  return m;
}
