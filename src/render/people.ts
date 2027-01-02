// Gives the materials of one person their shaders, and that person's face, breath, clothes and hair colour. Each person in the street has values of
// their own but shares the programs, the pictures and the shape with everybody made from the same file.
import * as THREE from 'three';
import { JACKET_COLOR, JACKET_HEAD, JACKET_POINT, JACKET_POINT_HEAD, type Outfit, jacket } from './clothes.ts';
import { lit } from './lit.ts';
import { BREATH, CLOTH_COLOR, CLOTH_END, CLOTH_ROUGH, EYE_PART, FACE, FRAGMENT_HEAD, HAIR_COLOR, HAIR_END, SKIN_COLOR, SKIN_END, SKIN_FUNCTIONS, SKIN_NORMAL, SKIN_ROUGH, SOAK, UNIT, VERTEX_HEAD, detail } from './skin.ts';

/** What tools/export/person.py wrote about a face into the file. */
export interface FaceFacts { eye: number[]; mouth: { y: number; z: number; wide: number }; iris: number[]; freckles: number; age: number; woman: boolean }
/** What can change about a person while the game runs. */
export interface Living {
  /** Lids shut, jaw open, smile, brows. */ readonly face: THREE.Vector4;
  /** Breath, sweat, out of the rain, shade of the hair. */ readonly body: THREE.Vector4;
  /** How far loose things hang behind, metres, in the body's own frame. */ readonly swing: THREE.Vector3;
}

const DYES: [number, number, number][] = [[1, 1, 1], [0.72, 0.8, 1.05], [1.08, 0.86, 0.78], [0.8, 0.95, 0.78], [0.62, 0.6, 0.62], [1.05, 0.98, 0.8], [0.9, 0.76, 0.92], [0.78, 0.92, 0.98]];
/** Pores, threads and the second shine: not on light phones. */
let rich = true;
export const richPeople = (on: boolean) => { rich = on; };

const put = (s: string, at: string, code: string) => { if (!s.includes(at)) throw new Error('three has no ' + at); return s.replace(at, code); };

/** `who` counts the people, `copy` how often somebody was made from this file already: the first one wears what the file says. */
export function dress(model: THREE.Object3D, facts: FaceFacts, who: number, copy: number, outfit: Outfit): Living {
  const live: Living = { face: new THREE.Vector4(), body: new THREE.Vector4(0, 0, 0, copy ? 0.75 + ((who * 37) % 50) / 100 : 1), swing: new THREE.Vector3() };
  const v = (x: number[]) => ({ value: new THREE.Vector3(...(x as [number, number, number])) }), dye = (k: number) => new THREE.Vector3(...DYES[copy ? (who * 5 + copy * 3 + k * 2) % DYES.length : 0]);
  const mine: Record<string, THREE.IUniform> = {
    uFace: { value: live.face }, uBody: { value: live.body }, uSwing: { value: live.swing }, uEye: v(facts.eye), uMouth: v([facts.mouth.y, facts.mouth.z, facts.mouth.wide]), uIris: v(facts.iris), uDye: { value: [dye(0), dye(1)] },
    uLook: { value: new THREE.Vector4(facts.freckles, 7 + who * 1.7, 0.35 + ((who * 29) % 40) / 100, rich ? 0.55 : 0) }, tFine: { value: detail() }, ...jacket(outfit, !!facts.woman),
  };
  const done = new Map<THREE.Material, THREE.Material>();
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh; if (!m.isSkinnedMesh) return;
    const from = m.material as THREE.MeshStandardMaterial; let mat = done.get(from) as THREE.MeshStandardMaterial | undefined;
    if (!mat) { mat = from.clone(); done.set(from, mat); teach(mat, mine, facts.woman ? 0.24 : 0.46); }
    m.material = mat;
  });
  return live;
}

function teach(mat: THREE.MeshStandardMaterial, mine: Record<string, THREE.IUniform>, lash: number) {
  const kind = mat.name, cut = kind === 'hair' || kind === 'opacity', skin = kind === 'head', cloth = kind === 'body';
  mat.envMapIntensity = skin ? 0.75 : 0.85; mat.roughness = 1; if (cloth) mat.normalScale.setScalar(1.35);
  if (cut) { mat.alphaTest = kind === 'hair' ? (rich ? 0.36 : 0.14) : lash; mat.alphaToCoverage = true; mat.transparent = false; mat.depthWrite = true; mat.side = THREE.DoubleSide; mat.roughness = 0.6; }
  // Real hair is never as loud as its colour on paper.
  if (kind === 'hair') { const c = mat.color, l = c.r * 0.3 + c.g * 0.6 + c.b * 0.1; c.setRGB(l + (c.r - l) * 0.6, l + (c.g - l) * 0.6, l + (c.b - l) * 0.6).multiplyScalar(0.72); }
  // A cloth is seen from both sides, a body only from outside.
  if (skin) mat.side = THREE.FrontSide;
  mat.onBeforeCompile = (s) => {
    lit(s); Object.assign(s.uniforms, mine);
    s.vertexShader = put(put(s.vertexShader, '#include <common>', `#include <common>\n${VERTEX_HEAD}${cloth || skin ? JACKET_POINT_HEAD : ''}${kind === 'hair' ? 'varying vec3 vHair;' : ''}`), '#include <begin_vertex>', `#include <begin_vertex>
      vec3 p = transformed*${UNIT}.; vAt = p; vLive = vec4(0.); ${cloth || skin ? `{ ${JACKET_POINT} }` : ''} ${skin || kind === 'opacity' ? (skin ? EYE_PART + 'if(vLive.w < .5){' + FACE + '}' : 'vec4 was = _live; ' + FACE) : ''}
      ${skin || cloth ? BREATH : ''} ${cloth || kind === 'hair' ? `p += uSwing*${kind === 'hair' ? '(.15+_live.w)' : '_live.w'};` : ''} transformed = p/${UNIT}.;`);
    // Hair: no side of its own, and the way it grows goes through the bones with it.
    if (kind === 'hair') s.vertexShader = put(s.vertexShader, '#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>\n{ vec3 way = _live.xyz;\n#ifdef USE_SKINNING\nway = vec4(skinMatrix*vec4(way,0.)).xyz;\n#endif\nvHair = normalMatrix*way; }`);
    let f = put(s.fragmentShader, '#include <common>', `#include <common>\n${kind === 'hair' ? 'varying vec3 vHair;' : ''}`);
    f = put(f, '#include <lights_pars_begin>', `#include <lights_pars_begin>\n${cut ? FRAGMENT_HEAD.replace('#define USE_PACKED_NORMALMAP', '') : FRAGMENT_HEAD}${SKIN_FUNCTIONS}${skin || cloth ? JACKET_HEAD : ''}`);
    if (rich) f = '#define FINE\n' + f;
    if (skin) {
      f = put(put(put(f, '#include <map_fragment>', `#include <map_fragment>\n${SKIN_COLOR}\n${JACKET_COLOR}`), '#include <roughnessmap_fragment>', SKIN_ROUGH + '\nif(coat > .5) roughnessFactor = .8;'), '#include <normal_fragment_maps>', SKIN_NORMAL);
      f = put(put(f, '#include <lights_physical_pars_fragment>', SOAK(THREE.ShaderChunk.lights_physical_pars_fragment)), '#include <lights_fragment_end>', SKIN_END);
    } else if (cloth) f = put(put(put(f, '#include <map_fragment>', CLOTH_COLOR + '\n' + JACKET_COLOR), '#include <roughnessmap_fragment>', CLOTH_ROUGH), '#include <lights_fragment_end>', CLOTH_END);
    else if (kind === 'hair') f = put(put(f, '#include <map_fragment>', HAIR_COLOR), '#include <lights_fragment_end>', HAIR_END);
    s.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => `person ${kind} ${rich}`; mat.needsUpdate = true;
}
