// Loose stones, clods and coarse grains on bare earth and sand round the eye. They lie where the ground is open, and are trodden in where somebody passed.
import * as THREE from 'three';
import type { GroundMap } from './grass.ts';
import { lit } from './lit.ts';
import { Squares, type Grows } from './squares.ts';
import { COVER_SIZE, type Surfaces } from './surfaces.ts';
import { TRACK, TRACK_HEAD } from './tracks.ts';

export class Grains {
  readonly squares: Squares;
  constructor(scene: THREE.Scene, much: { reach: number; stones: number }, map: GroundMap, surfaces: Surfaces, soil: THREE.Texture, base: number, grows: Grows) {
    const m = new THREE.MeshLambertMaterial();
    m.onBeforeCompile = (s) => {
      lit(s);
      Object.assign(s.uniforms, TRACK, { tMap: { value: map.target.texture }, uArea: { value: map.area }, tCover: { value: surfaces.cover }, tSoil: { value: soil }, uBase: { value: base }, uReach: { value: much.reach } });
      s.vertexShader = `attribute vec2 cell; attribute vec4 stone; uniform vec4 uWet; uniform sampler2D tMap, tCover, tSoil; uniform vec4 uArea; uniform float uBase, uReach; varying vec3 vTint; ${TRACK_HEAD}
        float rn(vec2 p){ p = fract(p*vec2(.1031,.1030)+.137); p += dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }\n` + s.vertexShader
        .replace('#include <beginnormal_vertex>', 'float h2; vec3 objectNormal; { float t = rn(cell+.7)*6.2831853; vec2 r = cell+mat2(cos(t),sin(t),-sin(t),cos(t))*stone.xy; h2 = rn(r*13.1+4.); mat2 T = mat2(cos(h2*40.),sin(h2*40.),-sin(h2*40.),cos(h2*40.)); objectNormal = normal; objectNormal.xz = T*objectNormal.xz; }')
        .replace('#include <begin_vertex>', `
        float turn = rn(cell+.7)*6.2831853, c0 = cos(turn), s0 = sin(turn); mat2 M = mat2(c0,s0,-s0,c0); vec2 root = cell+M*stone.xy, uvm = (vec2(root.x,-root.y)-uArea.xy)/uArea.zw, e = vec2(.16/uArea.z,0.); float h1 = rn(root*7.3);
        vec2 g = textureLod(tMap,uvm,0.).rg; float clear = min(g.g,min(min(textureLod(tMap,uvm+e,0.).g,textureLod(tMap,uvm-e,0.).g),min(textureLod(tMap,uvm+e.yx,0.).g,textureLod(tMap,uvm-e.yx,0.).g)));
        vec4 cover = textureLod(tCover,vec2(root.x,-root.y)/${COVER_SIZE}.,0.); vec3 tr = trackAt(root);
        // They lie in drifts, more where nobody walks; on sand they are finer.
        float drift = .5+.5*sin(root.x*1.3+1.7*sin(root.y*.9))*sin(root.y*1.1+sin(root.x*.7)), on = step(.5,clear)*step(h1,(cover.z+cover.w*.8+cover.y*.3)*mix(.45,1.15,drift))*step(distance(root,cameraPosition.xz),uReach*(.45+.55*h2));
        float size = stone.z*on*mix(1.,.55,cover.w)*(1.-.8*max(tr.r,0.)+.5*tr.b); mat2 T = mat2(cos(h2*40.),sin(h2*40.),-sin(h2*40.),cos(h2*40.)); vec3 q = position; q.xz = T*q.xz;
        vec3 transformed = vec3(root.x,uBase+g.r+.002-.012*tr.r,root.y)+q*size;
        vec3 earth = textureLod(tSoil,root*.3333,5.).rgb*vec3(.98,.78,.62), sand = vec3(.43,.34,.22);
        vTint = mix(earth,sand,cover.w/max(cover.z+cover.w,.01)*step(cover.z,cover.w))*mix(.62,1.15,h2); vTint = mix(vTint,vec3(.27,.235,.19),step(.88,stone.w)*.7)*mix(1.,.6,uWet.x);`);
      s.fragmentShader = 'varying vec3 vTint;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = vTint;');
    };
    this.squares = new Squares(scene, 'grains', grows); this.squares.ring(stones(much.stones), m, 0, much.reach);
  }
  update(camera: THREE.Camera, look: THREE.Vector3) { this.squares.update(camera, look); }
}

/** Stones strewn over one square metre, many small and few large; the underside is never seen. stone: place x, z, size, a number of its own. */
function stones(count: number): THREE.BufferGeometry {
  let seed = 41; const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pos: number[] = [], own: number[] = [], idx: number[] = [];
  for (let i = 0; i < count; i++) {
    const n = pos.length / 3, a = next() * 6.28, size = 0.005 + 0.011 * next() + 0.03 * next() ** 7, x = next() - 0.5, z = next() - 0.5, k = next();
    for (let j = 0; j < 4; j++) { const r = 0.8 + next() * 0.4, b = a + (j / 4) * 6.28 + (next() - 0.5) * 0.6; pos.push(Math.cos(b) * r, -0.3, Math.sin(b) * r); }
    for (let j = 0; j < 3; j++) { const r = 0.45 + next() * 0.3, b = a + (j / 3) * 6.28 + (next() - 0.5) * 0.5; pos.push(Math.cos(b) * r, 0.35 + next() * 0.3, Math.sin(b) * r); }
    for (let j = 0; j < 7; j++) own.push(x, z, size, k);
    // Four sides below, three above, and a flat crooked top.
    for (const [p, q, r] of [[1, 0, 4], [2, 1, 5], [5, 1, 4], [3, 2, 5], [6, 3, 5], [0, 3, 6], [4, 0, 6], [6, 5, 4]]) idx.push(n + p, n + q, n + r);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((v, i) => v / Math.hypot(...pos.slice(i - (i % 3), i - (i % 3) + 3))), 3)); g.setAttribute('stone', new THREE.Float32BufferAttribute(own, 4)); g.setIndex(idx);
  return g;
}
