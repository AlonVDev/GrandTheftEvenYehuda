// Dust, smoke and sparks: soft points drawn in one call.
import * as THREE from 'three';
import { type Flares, TONE } from './glow.ts';

const MOST = 420;
export class Puffs {
  private readonly points: THREE.Points;
  private readonly pos = new Float32Array(MOST * 3);
  private readonly look = new Float32Array(MOST * 4);
  private readonly size = new Float32Array(MOST);
  private readonly speed = new Float32Array(MOST * 3);
  /** Age, life, first size, growth, weight. */
  private readonly age = new Float32Array(MOST * 5);
  private next = 0;
  private alive = 0;

  /** `flares`: what burns or sparks also shines on the street. */
  constructor(scene: THREE.Scene, private readonly flares: Flares | null = null) {
    const g = new THREE.BufferGeometry(), c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = c.height = 64;
    const r = x.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.look, 4)); g.setAttribute('wide', new THREE.BufferAttribute(this.size, 1));
    const m = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true, size: 1 });
    m.onBeforeCompile = (s) => { s.vertexShader = 'attribute float wide;\n' + s.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = size*wide;'); };
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.points.visible = false; this.points.renderOrder = 3; scene.add(this.points);
  }

  private one(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: number, alpha: number, life: number, size: number, grow: number, weight: number) {
    const i = this.next; this.next = (this.next + 1) % MOST;
    this.pos.set([x, y, z], i * 3); this.speed.set([vx, vy, vz], i * 3); this.look.set([((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255, alpha], i * 4); this.age.set([0, life, size, grow, weight], i * 5); this.size[i] = size;
  }
  /** much: 0..1, how hard the hit was. */
  crash(p: THREE.Vector3, much: number) {
    this.flares?.add(p, TONE.spark, 0.1 + much * 0.35, 0.22);
    const R = () => Math.random() - 0.5;
    for (let i = 0; i < 4 + much * 12; i++) this.one(p.x, p.y, p.z, R() * 9, 1 + Math.random() * 4, R() * 9, 0xffc46b, 1, 0.25 + Math.random() * 0.35, 0.07, 0, 9);
    for (let i = 0; i < 2 + much * 7; i++) this.one(p.x + R(), p.y, p.z + R(), R() * 2.4, 0.4 + Math.random(), R() * 2.4, 0xb9b0a2, 0.35, 0.8 + Math.random() * 0.8, 0.5, 1.6, 0);
  }
  /** A blow lands: a breath of dust, and for a hard one the stars one sees in a cartoon. */
  thud(p: THREE.Vector3, much: number) {
    const R = () => Math.random() - 0.5;
    for (let i = 0; i < 3 + much * 3; i++) this.one(p.x, p.y, p.z, R() * 1.6, R() * 1.2 + 0.3, R() * 1.6, 0xe9e2d4, 0.3, 0.25 + Math.random() * 0.2, 0.12, 0.7, 0);
    if (much > 0.7) for (let i = 0; i < 7; i++) this.one(p.x, p.y, p.z, R() * 3.6, 0.6 + Math.random() * 1.6, R() * 3.6, 0xffdf6b, 1, 0.45 + Math.random() * 0.3, 0.05, 0, 3);
  }
  /** Crumbs of what was hit spring back from it, against the blow. */
  chips(p: THREE.Vector3, dx: number, dz: number, color: number, much: number) {
    const R = () => Math.random() - 0.5;
    for (let i = 0; i < 4 + much * 10; i++) this.one(p.x - dx * 0.05 + R() * 0.1, p.y + R() * 0.1, p.z - dz * 0.05 + R() * 0.1, -dx * Math.random() * 1.8 + R() * 1.6, Math.random() * 1.6, -dz * Math.random() * 1.8 + R() * 1.6, color, 1, 0.5 + Math.random() * 0.4, 0.018 + Math.random() * 0.03, 0, 9);
    for (let i = 0; i < 2 + much * 3; i++) this.one(p.x - dx * 0.1, p.y, p.z - dz * 0.1, -dx * 0.5 + R() * 0.7, 0.1 + Math.random() * 0.3, -dz * 0.5 + R() * 0.7, color, 0.3, 0.7 + Math.random() * 0.6, 0.16, 0.6, 0);
  }
  /** A wall comes down: a cloud of dust along the hole. */
  dust(x: number, y: number, z: number, wide: number) {
    const R = () => Math.random() - 0.5;
    for (let i = 0; i < 16; i++) this.one(x + R() * 2 * wide, y + R() * 0.7, z + R() * 2 * wide, R() * 2.6, 0.5 + Math.random() * 1.3, R() * 2.6, 0xc4bbab, 0.42, 1.1 + Math.random() * 1.3, 0.6, 1.9, 0);
  }
  /** Dust behind a wheel or a foot, in the colour of the ground. */
  earth(x: number, y: number, z: number, color: number, k: number) { const R = () => Math.random() - 0.5; this.one(x + R() * 0.2, y, z + R() * 0.2, R() * 0.9, 0.25 + Math.random() * 0.5 * k, R() * 0.9, color, 0.16 + 0.1 * k, 0.9 + Math.random() * 1.2, 0.25 + 0.3 * k, 0.9 + k, 0); }
  /** One moment of a jet out of a broken hydrant; `k`: how strong it still is. */
  water(x: number, y: number, z: number, k: number) { const R = () => Math.random() - 0.5; for (let i = 0; i < 3; i++) this.one(x + R() * 0.08, y + 0.1, z + R() * 0.08, R() * 1.5, (5.5 + Math.random() * 2) * k, R() * 1.5, 0xdcecf2, 0.5, 1.25 * Math.max(0.4, k), 0.1, 0.34, 9.8); }
  /** Torn leaves and twigs whirl up. */
  leaves(x: number, y: number, z: number, wide: number) { const R = () => Math.random() - 0.5; for (let i = 0; i < 14; i++) this.one(x + R() * wide, y + R() * 0.4, z + R() * wide, R() * 3.5, 1 + Math.random() * 2.4, R() * 3.5, [0x4f6b2c, 0x3d5524, 0x6f8440, 0x5a4a30][i & 3], 0.95, 0.9 + Math.random() * 0.8, 0.07, 0, 4.2); }
  /** A pane bursts into small cubes. */
  glass(p: THREE.Vector3) { const R = () => Math.random() - 0.5; for (let i = 0; i < 22; i++) this.one(p.x + R() * 0.7, p.y + R() * 0.4, p.z + R() * 0.7, R() * 5, 0.5 + Math.random() * 2.6, R() * 5, Math.random() < 0.3 ? 0xffffff : 0x9fc4c8, 0.9, 0.5 + Math.random() * 0.5, 0.035 + Math.random() * 0.03, 0, 9.8); }
  /** Fire: bright below, red and thin above. */
  flame(p: THREE.Vector3) { this.flares?.add(p, TONE.fire, 0.35 + Math.random() * 0.3, 0.3); const k = Math.random(); this.one(p.x, p.y, p.z, (Math.random() - 0.5) * 0.4, 1.3 + k * 1.2, (Math.random() - 0.5) * 0.4, k < 0.35 ? 0xffd873 : k < 0.75 ? 0xff8a1e : 0xe2420f, 0.75, 0.35 + Math.random() * 0.3, 0.42, -0.5, 0); }
  sparks(p: THREE.Vector3, v: THREE.Vector3) { this.flares?.add(p, TONE.spark, 0.08 + Math.random() * 0.14, 0.12); const R = () => Math.random() - 0.5; for (let i = 0; i < 3; i++) this.one(p.x, p.y, p.z, v.x * 0.35 + R() * 2.5, 0.8 + Math.random() * 1.8, v.z * 0.35 + R() * 2.5, 0xffc46b, 1, 0.25 + Math.random() * 0.25, 0.05, 0, 9); }
  /** The engine goes up, with a bang and no harm to anybody. */
  boom(p: THREE.Vector3) {
    this.flares?.add(p, TONE.fire, 2.4, 0.7);
    const R = () => Math.random() - 0.5;
    for (let i = 0; i < 16; i++) this.one(p.x + R(), p.y + R() * 0.5, p.z + R(), R() * 6, 1 + Math.random() * 4, R() * 6, Math.random() < 0.5 ? 0xffb03a : 0xff6a16, 0.95, 0.35 + Math.random() * 0.35, 0.9, 2, 0);
    for (let i = 0; i < 12; i++) this.one(p.x + R(), p.y + 0.4, p.z + R(), R() * 2.5, 1.5 + Math.random() * 2, R() * 2.5, 0x1d1c1b, 0.6, 1.6 + Math.random() * 1.4, 1, 1.8, 0);
  }
  smoke(p: THREE.Vector3, dark: boolean) { this.one(p.x + (Math.random() - 0.5) * 0.5, p.y, p.z + (Math.random() - 0.5) * 0.5, 0.2, 1.4 + Math.random() * 0.6, 0.1, dark ? 0x2b2b2b : 0xd5d5d5, dark ? 0.5 : 0.3, 1.6 + Math.random(), 0.35, 1.2, 0); }

  update(dt: number) {
    let any = 0;
    for (let i = 0; i < MOST; i++) {
      const a = i * 5, life = this.age[a + 1];
      if (!life) continue;
      const t = (this.age[a] += dt);
      if (t >= life) { this.age[a + 1] = 0; this.size[i] = 0; continue; }
      any++;
      for (let d = 0; d < 3; d++) this.pos[i * 3 + d] += this.speed[i * 3 + d] * dt;
      this.speed[i * 3 + 1] -= this.age[a + 4] * dt; this.size[i] = this.age[a + 2] + this.age[a + 3] * t;
      if (t > life * 0.5) this.look[i * 4 + 3] *= 1 - Math.min(1, (dt / life) * 3.2);
    }
    this.points.visible = any > 0;
    if (any || this.alive) for (const k of ['position', 'color', 'wide']) this.points.geometry.getAttribute(k).needsUpdate = true;
    this.alive = any;
  }
}
