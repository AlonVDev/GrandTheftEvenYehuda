// Everything that stands or hangs loosely round the Karaso centre: chairs, parasols, plants, strings of lights, flags.
// Each piece is stored once; the copies are put together into one mesh per material at the start.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type Assets, bake } from './assets.ts';
import { numbers, picture } from './drawn.ts';
import type { Quality } from './quality.ts';
import { lit } from './lit.ts';

type Look = 'metal' | 'leaf' | 'shell' | 'weave' | 'bulb' | 'led';
interface Places { pieces: Record<string, { look: Look; at: number[][] }>; flags: number[][] }

/** Metres the shadow of the highest flag reaches from its foot, with the sun where src/render/sky.ts has it. */
const SHADOW = 15;

export class Furniture {
  private readonly wave = { value: 0 };
  private readonly group = new THREE.Group();
  private readonly centre = new THREE.Vector3();
  /** Everything here with the longest shadow it throws. */
  private readonly reach = new THREE.Box3();
  private readonly frustum = new THREE.Frustum();
  private readonly matrix = new THREE.Matrix4();
  private readonly throwers: THREE.Object3D[];

  static async load(scene: THREE.Scene, a: Assets): Promise<Furniture> {
    const [model, places] = await Promise.all([a.model(`landmarks/furniture${a.q.suffix}.glb`), a.json<Places>(`landmarks/furniture${a.q.suffix}.json`)]);
    return new Furniture(scene, model.scene, places, a.q);
  }

  private constructor(scene: THREE.Scene, model: THREE.Group, places: Places, private readonly q: Quality) {
    const looks = materials(), parts = new Map<Look, THREE.BufferGeometry[]>();
    for (const [name, { look, at }] of Object.entries(places.pieces)) {
      const mesh = model.getObjectByName(name);
      if (mesh) parts.set(look, [...(parts.get(look) ?? []), copies(bake(mesh as THREE.Mesh), at, look)]);
    }
    for (const [look, list] of parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), looks[look]);
      mesh.name = 'furniture'; mesh.castShadow = !q.phone && look !== 'bulb' && look !== 'led'; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
      if (look === 'metal') { mesh.geometry.computeBoundingSphere(); this.centre.copy(mesh.geometry.boundingSphere!.center); }
    }
    this.flags(this.group, places.flags);
    this.throwers = this.group.children.filter((m) => m.castShadow);
    this.reach.setFromObject(this.group).expandByScalar(SHADOW);
    scene.add(this.group);
  }

  update(dt: number, camera: THREE.PerspectiveCamera) {
    this.wave.value += dt; this.group.visible = camera.position.distanceTo(this.centre) < this.q.furniture;
    if (!this.group.visible) return;
    // Behind the camera there is no need to draw it for its shadow either.
    const seen = this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsBox(this.reach);
    for (const m of this.throwers) m.castShadow = seen;
  }

  /** Cloths that hang from their pole side and wave more toward the free end. */
  private flags(into: THREE.Group, at: number[][]) {
    const cloth = new THREE.PlaneGeometry(1.05, 0.75, 20, 5).translate(0.525, 0, 0), material = new THREE.MeshStandardMaterial({ map: israel(), side: THREE.DoubleSide, roughness: 0.85 });
    material.onBeforeCompile = (s) => {
      lit(s);
      s.uniforms.uTime = this.wave;
      s.vertexShader = `uniform float uTime;
        float wave(float x, float y, float p){ return smoothstep(0.,.55,x)*(.075*sin(x*4.6-uTime*4.6+p+y*.9)+.03*sin(x*9.7-uTime*6.1+p*1.7-y*2.1)); }
        ` + s.vertexShader
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          float phase = modelMatrix[3].x*.7+modelMatrix[3].z*.3; objectNormal = normalize(vec3(-(wave(position.x+.02,position.y,phase)-wave(position.x-.02,position.y,phase))/.04,0.,1.));`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += wave(position.x,position.y,phase); transformed.y -= position.x*position.x*.09;');
    };
    for (const [x, y, h, turn] of at) {
      const m = new THREE.Mesh(cloth, material);
      m.position.set(x, h, -y); m.rotation.y = turn; m.castShadow = m.receiveShadow = true; into.add(m);
    }
  }
}

function materials(): Record<Look, THREE.Material> {
  const base = { vertexColors: true, side: THREE.DoubleSide };
  return {
    metal: new THREE.MeshStandardMaterial({ ...base, roughness: 0.5, metalness: 0.2 }),
    leaf: new THREE.MeshStandardMaterial({ ...base, roughness: 0.65 }),
    shell: new THREE.MeshStandardMaterial({ ...base, map: holes(), alphaTest: 0.42, roughness: 0.5 }),
    weave: new THREE.MeshStandardMaterial({ ...base, map: rattan(), roughness: 0.7 }),
    bulb: new THREE.MeshStandardMaterial({ ...base, color: 0xfff1cf, emissive: 0xffc56a, emissiveIntensity: 0.4, roughness: 0.3 }),
    led: new THREE.MeshStandardMaterial({ ...base, emissive: 0xfff0d6, emissiveIntensity: 1.6, roughness: 0.4 }),
  };
}

/** One geometry with a copy at every place. A place is x, y, height, nine numbers of its turn and size, and a colour. */
function copies(g: THREE.BufferGeometry, places: number[][], look: Look): THREE.BufferGeometry {
  const P = g.getAttribute('position'), N = g.getAttribute('normal'), C = g.getAttribute('color'), U = look === 'shell' || look === 'weave' ? g.getAttribute('uv') : null, I = g.index!.array, n = P.count, all = places.length;
  const pos = new Float32Array(n * all * 3), nrm = new Int8Array(n * all * 4), col = new Uint8Array(n * all * 4), uv = U ? new Float32Array(n * all * 2) : null, idx = new Uint32Array(I.length * all), v = new THREE.Vector3();
  places.forEach((q, k) => {
    const m = q.slice(3, 12), turn = (x: number, y: number, z: number) => v.set(m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z);
    for (let i = 0; i < n; i++) {
      const o = k * n + i;
      turn(P.getX(i), P.getY(i), P.getZ(i)); pos.set([v.x + q[0], v.y + q[2], v.z - q[1]], o * 3);
      turn(N.getX(i), N.getY(i), N.getZ(i)).normalize().multiplyScalar(127); nrm.set([v.x, v.y, v.z, 0], o * 4);
      col.set([0, 1, 2].map((c) => Math.min(255, (C ? C.getComponent(i, c) : 1) * q[12 + c] * 255)), o * 4); col[o * 4 + 3] = 255;
      if (uv && U) uv.set([U.getX(i), U.getY(i)], o * 2);
    }
    for (let i = 0; i < I.length; i++) idx[k * I.length + i] = I[i] + k * n;
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true)); out.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  if (uv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

/** Moulded chair back with small slanted holes. */
const holes = () => picture(256, 256, (c) => {
  c.fillStyle = '#fff'; c.fillRect(0, 0, 256, 256); c.globalCompositeOperation = 'destination-out';
  for (let j = 0; j < 20; j++) for (let i = 0; i < 11; i++) { c.beginPath(); c.ellipse(8 + i * 22 + (j % 2) * 10, 16 + j * 11.8, 5.4, 2.9, j % 2 ? 0.45 : -0.45, 0, 7); c.fill(); }
});

/** Woven cane: brown strands crossing over a pale ground. */
const rattan = () => picture(256, 256, (c) => {
  const next = numbers(3), browns = ['#5c4334', '#54392c', '#6b4a35', '#7c573a'];
  c.fillStyle = '#efe9dc'; c.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 14; j++) for (let i = 0; i < 16; i++) {
    c.save(); c.translate(8 + i * 16, 9 + j * 18.3); c.rotate((i + j) % 2 ? 0.6 : -0.6);
    c.fillStyle = browns[Math.floor(next() * 4)]; c.fillRect(-9, -4, 18, 8); c.fillStyle = 'rgba(255,230,200,.22)'; c.fillRect(-9, -4, 18, 2); c.restore();
  }
});

/** The flag of Israel in its real proportions. */
const israel = () => picture(352, 256, (c) => {
  c.fillStyle = '#fbfbf8'; c.fillRect(0, 0, 352, 256); c.fillStyle = c.strokeStyle = '#1c4b9c';
  c.fillRect(0, 24, 352, 40); c.fillRect(0, 192, 352, 40); c.lineWidth = 8;
  for (const turn of [0, Math.PI]) {
    c.beginPath();
    for (let k = 0; k < 3; k++) { const a = turn - Math.PI / 2 + (k * Math.PI * 2) / 3; c.lineTo(176 + Math.cos(a) * 42, 128 + Math.sin(a) * 42); }
    c.closePath(); c.stroke();
  }
});
