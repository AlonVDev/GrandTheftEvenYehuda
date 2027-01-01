// What keeps the renderer from doing the same work twice in a picture.
import * as THREE from 'three';

const KINDS = new WeakMap<THREE.Material, Map<string, THREE.Material>>();
/** The same material for another kind of shape. One material that is drawn for two kinds in turn (single and many, with and without colours) has its
 * shader looked up again at every change. The answer is the material itself in all it says, now and later; only the renderer keeps it apart. */
export function useOf<T extends THREE.Material>(m: T, kind: string): T {
  const all = KINDS.get(m) ?? new Map<string, THREE.Material>(); KINDS.set(m, all);
  let one = all.get(kind); if (!one) all.set(kind, (one = Object.create(m) as T));
  return one as T;
}

const SHADES = new Set<THREE.Object3D>();
/** A shape that only throws a shadow: it is not there when the picture itself is drawn. */
export function onlyShade(o: THREE.Mesh) { o.visible = false; o.castShadow = true; SHADES.add(o); const gone = () => SHADES.delete(o); o.addEventListener('removed', gone); o.geometry.addEventListener('dispose', gone); }
/** Once, at the start. */
export function shadeFirst(renderer: THREE.WebGLRenderer) {
  const map = renderer.shadowMap, draw = map.render;
  map.render = (...a: Parameters<typeof draw>) => { for (const o of SHADES) o.visible = !o.userData.none; draw.apply(map, a); for (const o of SHADES) o.visible = false; };
}
