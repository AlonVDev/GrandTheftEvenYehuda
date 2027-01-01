// Draws the faces of a car that is made out of another one before the car itself is built, one end at a time, so that no picture has to wait for all of it.
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type * as THREE from 'three';
import { bake } from './assets.ts';
import type { CarShape } from './carmodel.ts';
import { type Extras, partsOf } from './carparts.ts';
import { type Faces, type Style, deepOf, end, floorOf, hidden } from './face.ts';
import type { Skin } from './facefield.ts';
import { Remake, type Sizes } from './remake.ts';

const pause = () => new Promise<void>((go) => setTimeout(go, 20));

export async function prepare(gltf: GLTF, made: { base: string; sizes: Sizes; style: Style }, detail: 'full' | 'far'): Promise<Faces> {
  const file = gltf.parser.json as { extras?: Extras; asset?: { extras?: Extras } }, read = (file.extras ?? file.asset?.extras)!, out: Faces = { sheets: [], fields: [], corners: [] };
  if (made.style.lamp === 'own') return out;
  const make = new Remake(made.base, made.sizes), s: CarShape = make.frame(read), skins: Skin[] = [];
  await pause(); gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.Mesh, far = o.name.startsWith('far_'), name = o.name.replace(/^far_/, '');
    if (!mesh.isMesh || !/^(body|glass)_/.test(name) || name.startsWith('body_caliper') || hidden(name, (mesh.material as THREE.Material).name, made.style)) return;
    if (detail === 'full' ? far : !far && gltf.scene.getObjectByName('far_' + name)) return;
    const g = bake(mesh, gltf.scene); make.shape(g); skins.push({ g, part: partsOf(o.name, g, read), glass: name.startsWith('glass_win') });
  });
  const deep = deepOf(s);
  for (const to of [1, -1] as const) { await pause(); const one = end(to, skins, made.style, s.bb, floorOf(s), false, deep); out.sheets.push(...one.sheets); out.fields.push(...one.fields); out.corners.push(...one.corners); }
  await pause();
  return out;
}
