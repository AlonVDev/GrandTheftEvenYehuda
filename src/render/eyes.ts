// Seeing your own body: out of your own eyes the body is drawn too, only the head and neck are left out, or you would look
// into them. Shadows are drawn without this, so the shadow on the ground keeps its head.
import * as THREE from 'three';
import { lit } from './lit.ts';

/** 1 while the player looks out of his own eyes. */
export const EYES = { value: 0 };
const HEAD = /^(head|eL|eR)$/;
/** From this share of the head's bone on, skin belongs to the neck. */
const NECK = '.04';

export function ownBody(model: THREE.Object3D) {
  const done = new Set<THREE.Material>();
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const g = m.geometry, bones = m.skeleton.bones.map((b) => HEAD.test(b.name)), index = g.getAttribute('skinIndex'), weight = g.getAttribute('skinWeight'), n = index.count, share = new Float32Array(n);
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) if (bones[index.getComponent(i, k)]) share[i] += weight.getComponent(i, k);
    g.setAttribute('headShare', new THREE.BufferAttribute(share, 1));
    for (const mat of [m.material].flat()) {
      if (done.has(mat)) continue; done.add(mat);
      // The person's own shader first.
      const before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
      mat.onBeforeCompile = (s, r) => {
        before.call(mat, s, r); lit(s); s.uniforms.uEyes = EYES;
        s.vertexShader = 'attribute float headShare; varying float vHead;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvHead = headShare;');
        s.fragmentShader = 'uniform float uEyes; varying float vHead;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif(uEyes > .5 && (vHead > ${NECK} || dot(vViewPosition,vViewPosition) < .014)) discard;`);
      };
      mat.customProgramCacheKey = () => 'own body ' + key;
    }
  });
}
