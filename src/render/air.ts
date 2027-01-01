// What moves in the air: the wind itself, leaves that fall from the trees and lie on the ground for a while, and birds over the roofs.
import * as THREE from 'three';
import { LIT, lit } from './lit.ts';
import type { PropField } from './propfield.ts';
import type { Quality } from './quality.ts';

/** Seconds a leaf lies before it is swept away; metres round the player in which trees drop leaves. */
const LIES = 14, NEAR = 26, FLOCK = 9;
const TONES = ['#8a7a34', '#a8842f', '#77703a', '#6b7a3a', '#94602c', '#b59a4a'].map((c) => new THREE.Color(c));

export class Air {
  private readonly leaves: THREE.InstancedMesh;
  private readonly birds: THREE.InstancedMesh;
  /** Per leaf: x, y, z, ground, age on the ground, turn, speed of fall, phase. Ground below -9000: not in use. */
  private readonly leaf: Float32Array;
  private readonly trees: number[] = [];
  private wait = 0;
  private drop = 0;
  private time = 0;
  /** How fast leaves fall, 1 as in autumn, and how hard the wind blows, 1 as on a fair day. */
  falls = 1;
  blows = 1;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly middle = new THREE.Vector3(Infinity, 0, 0);

  /** `size`: half width and height of a tree of each kind. `ground`: height of the ground below a point. */
  constructor(scene: THREE.Scene, private readonly q0: Quality, private readonly field: PropField, private readonly size: Record<string, [number, number]>, private readonly ground: (x: number, y: number, z: number) => number | null) {
    const g = new THREE.BufferGeometry(), n = q0.leaves;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, -1, 0.42, 0.1, 0, 0, 0, 1, -0.42, 0.1, 0]), 3)); g.setIndex([0, 2, 1, 0, 3, 2]); g.computeVertexNormals();
    this.leaves = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), n);
    this.leaves.name = 'falling leaves'; this.leaves.frustumCulled = false; this.leaves.receiveShadow = true; this.leaves.count = 0; this.leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < n; i++) this.leaves.setColorAt(i, TONES[i % TONES.length]);
    this.leaf = new Float32Array(n * 8); for (let i = 0; i < n; i++) this.leaf[i * 8 + 3] = -9999;
    const b = new THREE.BufferGeometry(), wing = 0.42;
    // A body and two wings; the wings are bent up and down in the shader.
    b.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0.2, 0.05, 0, 0, 0, 0, -0.24, -0.05, 0, 0, 0.03, 0, 0.09, wing, 0, -0.05, 0.03, 0, -0.08, -0.03, 0, 0.09, -wing, 0, -0.05, -0.03, 0, -0.08]), 3));
    b.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 7, 9, 8]); b.computeVertexNormals();
    const feather = new THREE.MeshLambertMaterial({ color: 0x2b2a2c, side: THREE.DoubleSide });
    feather.onBeforeCompile = (s) => {
      lit(s);
      s.vertexShader = 'uniform vec4 uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        { float k = float(gl_InstanceID), beat = sin(uWind.x*(9.+mod(k,3.))+k*1.7)*smoothstep(-.4,.3,sin(uWind.x*.6+k)); transformed.y += abs(position.x)*(.15+.75*beat); }`);
    };
    feather.customProgramCacheKey = () => 'bird';
    this.birds = new THREE.InstancedMesh(b, feather, FLOCK * q0.flocks); this.birds.name = 'birds'; this.birds.frustumCulled = false; this.birds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.leaves, this.birds);
  }

  update(dt: number, at: THREE.Vector3, sunHeight: number) {
    this.time += dt;
    const w = LIT.uWind.value; w.x += dt * (0.6 + 0.4 * this.blows); w.y = (0.75 + 0.45 * Math.sin(w.x * 0.11) + 0.3 * Math.sin(w.x * 0.037 + 1)) * this.blows;
    this.fall(dt, at, w);
    this.fly(dt, at, sunHeight);
  }

  private fall(dt: number, at: THREE.Vector3, w: THREE.Vector4) {
    if ((this.wait -= dt) < 0) {
      this.wait = 1.5; this.trees.length = 0;
      const names: Record<string, string> = {}; for (const k in this.size) if (!/palm|cypress/.test(k)) names['tree_' + k] = k;
      this.field.near(names, at.x, at.z, NEAR, (name, l, i) => { const [r, h] = this.size[names[name]]; if (this.trees.length < 160) this.trees.push(l[i], l[i + 1], l[i + 2], r * l[i + 4], h * l[i + 5]); });
    }
    const L = this.leaf, count = this.trees.length / 5; let n = 0;
    this.drop += dt * Math.min(count, 8) * 0.7 * w.y * this.falls;
    for (let i = 0; i < this.q0.leaves; i++) {
      const k = i * 8;
      if (L[k + 3] < -9000) {
        if (this.drop < 1 || !count) continue;
        this.drop--;
        const t = Math.floor(Math.random() * count) * 5, a = Math.random() * 6.283, r = this.trees[t + 3] * Math.sqrt(Math.random()) * 0.8, x = this.trees[t] + Math.cos(a) * r, z = this.trees[t + 2] + Math.sin(a) * r, y = this.trees[t + 1] + this.trees[t + 4] * (0.45 + 0.25 * Math.random()), low = this.ground(x, y, z);
        if (low === null) continue;
        L.set([x, y, z, low + 0.012, 0, a, 0.7 + Math.random() * 0.6, Math.random() * 6.283], k);
      }
      const down = L[k + 1] <= L[k + 3], f = L[k + 7];
      if (down) { L[k + 1] = L[k + 3]; if ((L[k + 4] += dt) > LIES || Math.hypot(L[k] - at.x, L[k + 2] - at.z) > NEAR * 2.5) { L[k + 3] = -9999; continue; } this.e.set(0.12 * Math.sin(f * 7), L[k + 5], 0.12 * Math.cos(f * 5)); }
      else {
        // It rocks from side to side while it sinks, and the wind carries it.
        const t = this.time * (1.6 + 0.4 * Math.sin(f)) + f, away = 0.5 * w.y; L[k] += (Math.cos(t) * 0.55 + w.z * away) * dt; L[k + 2] += (Math.sin(t * 0.8 + f) * 0.55 + w.w * away) * dt; L[k + 1] -= L[k + 6] * (0.7 + 0.5 * Math.abs(Math.sin(t))) * dt; L[k + 5] += dt * 1.3 * Math.sin(f * 3);
        this.e.set(0.9 * Math.sin(t), L[k + 5], 0.9 * Math.cos(t * 0.8 + f));
      }
      const wide = (0.045 + 0.02 * Math.sin(f * 11)) * Math.min(1, (LIES - L[k + 4]) * 0.7);
      this.leaves.setMatrixAt(n++, this.m.compose(this.p.set(L[k], L[k + 1], L[k + 2]), this.q.setFromEuler(this.e), this.s.setScalar(Math.max(wide, 0.001))));
    }
    if (this.drop > 4) this.drop = 4;
    this.leaves.count = n; this.leaves.visible = n > 0; this.leaves.instanceMatrix.needsUpdate = true;
  }

  /** Flocks draw wide rounds over the roofs; at night they sleep. */
  private fly(dt: number, at: THREE.Vector3, sunHeight: number) {
    this.birds.visible = sunHeight > -2 && this.birds.count > 0;
    if (!this.birds.visible) return;
    if (this.middle.distanceTo(at) > 260) this.middle.copy(at); else this.middle.lerp(at, Math.min(1, dt * 0.03));
    for (let i = 0; i < this.birds.count; i++) {
      const f = Math.floor(i / FLOCK), k = i % FLOCK, wide = 55 + f * 34, a = this.time * (f % 2 ? -8.5 : 9.5) / wide + f * 2.4, way = f % 2 ? -1 : 1, row = Math.ceil(k / 2) * (k % 2 ? 1 : -1);
      const lag = Math.abs(row) * 1.5 + Math.sin(k * 5.1) * 0.7, b = a - (way * lag) / wide, r = wide + row * 1.7 + Math.sin(this.time * 0.7 + k * 2.1) * 0.6;
      this.p.set(this.middle.x + Math.cos(b) * r + f * 25, this.middle.y + 24 + f * 9 + Math.sin(this.time * 0.5 + k * 1.3) * 0.8 + Math.sin(a * 2) * 3, this.middle.z + Math.sin(b) * r * 0.8);
      this.e.set(0, Math.atan2(-Math.sin(b) * way, Math.cos(b) * 0.8 * way), -way * 0.25);
      this.birds.setMatrixAt(i, this.m.compose(this.p, this.q.setFromEuler(this.e), this.s.setScalar(1)));
    }
    this.birds.instanceMatrix.needsUpdate = true;
  }
}
