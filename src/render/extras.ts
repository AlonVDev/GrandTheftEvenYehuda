// What is loaded once the game has started: garden plants, power poles, small parts on house walls and the cracks in the road.
import * as THREE from 'three';
import { PLANT_ROWS } from '../world/build/plants.ts';
import { type Assets, bake } from './assets.ts';
import type { Level, PropField } from './propfield.ts';
import type { Quality } from './quality.ts';
import { THROUGH_LEAVES } from './trees.ts';
import { SWAY, lit } from './lit.ts';

/** Cells of the plant picture side by side. */
const CELLS = 4;
/** Share of its reach at which a model changes to the next simpler one. */
const PLANT_STEPS = [0.14, 0.42, 1], PHONE_PLANT_STEPS = [0, 0.2, 1], JOINED_PLANT_STEPS = [0.2, 0.2, 1], POLE_STEPS = [0.2, 0.6, 1], JOINED_POLE_STEPS = [0.35, 0.35, 1], PART_STEPS = [0.2, 0.5, 1];

/** Flower beds lie so low that their shadow stays under their own leaves. */
const FLAT_BEDS = /^plant_bed/;

export async function loadExtras(assets: Assets, field: PropField, q: Quality, crack: THREE.MeshStandardMaterial) {
  const [{ scene }, park, picture, cracks] = await Promise.all([assets.late(`props/extra${q.suffix}.glb`), assets.late(`props/park${q.suffix}.glb`), assets.latePicture('plants'), assets.latePicture('cracks')]);
  crack.map = cracks; crack.visible = true; crack.needsUpdate = true;
  const rows = rowTexture(), leaf = plantMaterial(picture, rows, q.phone, false), any = plantMaterial(picture, rows, q.phone, true), body = bodyMaterial(picture, rows), solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  playground(field, q, versions(park.scene), solid);
  for (const [name, list] of versions(scene)) {
    const kind = name.split('_')[0], all = list.sort((a, b) => a[0] - b[0]);
    // One version is enough for the few metres phones show wall parts.
    const pole = q.joined && kind === 'pole' && all.length > 2;
    const used = pole ? [all[0], all[2]] : (q.phone || q.joined) && kind === 'part' ? all.slice(0, 1) : all;
    const reach = kind === 'coat' ? q.plants.coat : kind === 'part' ? q.kits * 0.5 : kind === 'plant' ? q.plants.models : q.props;
    const steps = kind === 'coat' ? [q.plants.dense / q.plants.coat, 1] : pole ? JOINED_POLE_STEPS : kind === 'pole' ? POLE_STEPS : kind === 'part' ? PART_STEPS : q.phone ? PHONE_PLANT_STEPS : q.joined && kind === 'plant' ? JOINED_PLANT_STEPS : PLANT_STEPS;
    field.define(name, used.map(([l, mesh], i): Level[] => [{
      geometry: bake(mesh), material: kind === 'bush' ? body : name === 'coat_any' ? any : kind === 'coat' || kind === 'plant' ? leaf : solid,
      to: i === used.length - 1 ? reach : reach * steps[l], shadow: kind === 'pole' || (!q.phone && (kind === 'bush' || kind === 'plant') && !(q.joined && FLAT_BEDS.test(name))),
    }]), kind === 'bush' || name === 'coat_any' ? undefined : kind === 'coat' || kind === 'plant' ? 'plants' : 'parts');
  }
}

/** Models named like name~0, name~1: how detailed each version is, with its mesh. */
function versions(scene: THREE.Object3D) {
  const models = new Map<string, [number, THREE.Mesh][]>();
  scene.traverse((o) => { const m = o as THREE.Mesh, k = o.name.match(/^(.*)~(\d)$/); if (m.isMesh && k) models.set(k[1], [...(models.get(k[1]) ?? []), [Number(k[2]), m]]); });
  return models;
}

/** Metres at which the equipment of parks and courts is out of sight; the tower and goals are seen from farther away than a drinking fountain. */
const PLAY_REACH: Record<string, number> = { water: 900, goal: 230, sail: 210, play: 190, swing: 150, bball: 150, rope: 140, volley: 130, tennis: 120, seesaw: 110, carousel: 110, dog: 110, sandbox: 100, spring: 90, reeds: 90, drink: 70, mast: 45, tombstone: 170, trash: 70, bin: 100, pylon: 900, solar: 260, kit: 70 };
const PLAY_STEPS = [0.2, 0.5, 1];
function playground(field: PropField, q: Quality, models: ReturnType<typeof versions>, material: THREE.Material) {
  for (const [name, list] of models) {
    const all = list.sort((a, b) => a[0] - b[0]), reach = PLAY_REACH[name.split('_')[0]] * (q.phone ? 0.7 : 1);
    field.define(name, all.map(([l, mesh], i): Level[] => [{ geometry: bake(mesh), material, to: i === all.length - 1 ? reach : reach * PLAY_STEPS[l], shadow: !q.phone && !/^(mast|reeds|sandbox)/.test(name) }]), 'park');
  }
}

/** Per row: leaf colour and leaf cell, flower colour and open share, corners of the flower in the picture. */
function rowTexture(): THREE.DataTexture {
  const data = new Float32Array(PLANT_ROWS.length * 12);
  PLANT_ROWS.forEach((r, i) => {
    const [c, x0, y0, x1, y1] = r.head ?? [0, 0, 0, 0, 0], cx = c % CELLS, cy = Math.floor(c / CELLS);
    data.set([...r.leaf, r.cell, ...r.flower, r.share, (cx + x0) / CELLS, 1 - (cy + y0) / CELLS, (cx + x1) / CELLS, 1 - (cy + y1) / CELLS], i * 12);
  });
  const t = new THREE.DataTexture(data, 3, PLANT_ROWS.length, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
}

const ROW = /* glsl */ `
varying vec4 vLeaf, vFlower;
uniform sampler2D tRow, tPlant;
// Real garden leaves are darker and far less green than a scan in full light.
vec3 leafy(vec3 c){ float l = dot(c,vec3(.3,.6,.1)); return mix(c, l*vec3(.86,1.12,.60), .48)*.56; }
`;
const READ_ROW = /* glsl */ `
int row = 0;
#ifdef USE_INSTANCING_COLOR
row = int(instanceColor.r+.5);
#endif
#ifdef USE_BATCHING_COLOR
row = int(getBatchingColor(getIndirectIndex(gl_DrawID)).r+.5);
#endif
vLeaf = texelFetch(tRow, ivec2(0,row), 0); vFlower = texelFetch(tRow, ivec2(1,row), 0); vColor = vec4(1.);
`;
/** Stored colours are square roots of a sixth, because flowers go above one. */
const TONE = 'color.rgb*color.rgb*6.';

/** The solid leafy body inside every bush: the leaves of its kind laid on from three sides, with dots of its flowers. */
function bodyMaterial(picture: THREE.Texture, rows: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.8 });
  m.onBeforeCompile = (s) => {
    lit(s);
    s.uniforms.tRow = { value: rows }; s.uniforms.tPlant = { value: picture };
    const more = 'varying vec3 vPlace, vFace, vTone; varying float vUp;\n';
    s.vertexShader = ROW + more + s.vertexShader.replace('#include <color_vertex>', READ_ROW + `vTone = ${TONE};`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vUp = position.y; vPlace = (modelMatrix*instanceMatrix*vec4(position,1.)).xyz; vFace = mat3(instanceMatrix)*normal;`);
    s.fragmentShader = ROW + more + `vec4 leaves(vec2 p){ p = abs(fract(p)*2.-1.); return texture2D(tPlant, vec2((mod(vLeaf.w,4.)+.33+.36*p.x)*.25, 1.-(floor(vLeaf.w/4.)+.32+.44*p.y)*.25)); }\n` + s.fragmentShader.replace('#include <color_fragment>', /* glsl */ `{
      vec3 b = pow(abs(normalize(vFace)), vec3(4.)); b /= b.x+b.y+b.z; vec3 q = vPlace*2.1;
      vec4 t1 = leaves(q.zy)*b.x+leaves(q.xz+.37)*b.y+leaves(q.xy+.71)*b.z, t2 = leaves(q.yz*.71+.19)*b.x+leaves(q.zx*.71+.6)*b.y+leaves(q.yx*.71+.4)*b.z;
      vec4 t = mix(t2*vec4(.35,.35,.35,1.), t1, smoothstep(.35,.6,t1.a));
      vec3 c = leafy(mix(vec3(.020,.034,.012), t.rgb, smoothstep(.2,.6,t.a))*vLeaf.rgb);
      vec2 f = b.y>.5?vPlace.xz:b.x>b.z?vPlace.zy:vPlace.xy; float group = .55+.45*sin(f.x*4.1+vPlace.y*3.)*sin(f.y*3.7+1.); f *= 10.5;
      vec2 fi = floor(f), ff = fract(f)-.5; float h = fract(sin(dot(fi,vec2(12.99,78.23)))*43758.5), g = fract(h*91.7), d = length((ff-(vec2(h,g)-.5)*.5)*vec2(1.,.75+.5*g));
      float open = step(fract(h*37.3), vFlower.w*.62*group*smoothstep(-.35,.25,vUp));
      c = mix(c, min(vFlower.rgb,vec3(.95))*.60*(.8+.4*g), open*(1.-smoothstep(.24+.18*g,.34+.2*g,d)));
      diffuseColor.rgb = c*vTone; }`);
  };
  m.customProgramCacheKey = () => 'bush';
  return m;
}

const PLANT_SWAY = `
#ifdef USE_INSTANCING
transformed += sway(position, instanceMatrix[3].xyz, clamp(position.y,0.,3.)*1.6); transformed += outside(transformed, instanceMatrix);
#endif
#ifdef USE_BATCHING
transformed += sway(position, batchingMatrix[3].xyz, clamp(position.y,0.,3.)*1.6); transformed += outside(transformed, batchingMatrix);
#endif`;

/** Leaf shoots and flowers from the plant picture (`any`: one shape for all kinds, which finds its leaves through the row); thick leaves, stems and pots carry their own colour. */
function plantMaterial(picture: THREE.Texture, rows: THREE.Texture, phone: boolean, any: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: picture, vertexColors: true, roughness: 0.76, envMapIntensity: 0.8, side: THREE.DoubleSide, alphaTest: 0.45 });
  m.alphaToCoverage = !phone;
  m.onBeforeCompile = (s) => {
    lit(s);
    s.uniforms.tRow = { value: rows }; s.uniforms.tPlant = { value: picture };
    const more = 'varying vec3 vTone; varying float vPetal, vSkin;\n';
    s.vertexShader = ROW + more + s.vertexShader.replace('#include <color_vertex>', READ_ROW + /* glsl */ `
      vTone = ${TONE}; float petal = color.a*2.; vPetal = step(.5,petal); vSkin = step(.75,uv.x)*step(uv.y,.25);
      ${any ? `vSkin = 0.; vec4 r = texelFetch(tRow, ivec2(2,row), 0); vMapUv = petal > .5 ? mix(r.xy,r.zw,uv) : vec2((mod(vLeaf.w,4.)+uv.x)*.25, 1.-(floor(vLeaf.w*.25)+uv.y)*.25);` : ''}`)
      // Flowers whose turn has not come are folded away.
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif(petal > .5 && fract(petal) > vFlower.w) transformed = vec3(0.,-.4,0.);\n' + PLANT_SWAY);
    s.vertexShader = SWAY + s.vertexShader;
    s.fragmentShader = ROW + more + s.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `{
        vec4 t = texture2D(tPlant, vMapUv); vec3 c = t.rgb*vLeaf.rgb; if(vSkin < .5) c = leafy(c);
        // Green stalks in a flower picture stay green.
        float stalk = smoothstep(.02,.10,(t.g-max(t.r,t.b))/max(t.g,.001)); vec3 f = min(t.rgb*mix(vFlower.rgb,vec3(1.),stalk), vec3(.95))*.86;
        diffuseColor.rgb = mix(c,f,vPetal)*vTone; diffuseColor.a = vSkin > .5 ? 1. : t.a; }`)
      .replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = vSkin > .5 && !gl_FrontFacing ? -1.0 : 1.0;')
      .replace('#include <lights_fragment_end>', THROUGH_LEAVES);
  };
  m.customProgramCacheKey = () => 'plant' + any;
  return m;
}
