// Dust, smoke and sparks: soft points drawn in one call.
import * as THREE from 'three';

const MOST = 160;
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

  constructor(scene: THREE.Scene) {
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
    const R = () => Math.random() - 0.5;
    for (let i = 0; i < 4 + much * 12; i++) this.one(p.x, p.y, p.z, R() * 9, 1 + Math.random() * 4, R() * 9, 0xffc46b, 1, 0.25 + Math.random() * 0.35, 0.07, 0, 9);
    for (let i = 0; i < 2 + much * 7; i++) this.one(p.x + R(), p.y, p.z + R(), R() * 2.4, 0.4 + Math.random(), R() * 2.4, 0xb9b0a2, 0.35, 0.8 + Math.random() * 0.8, 0.5, 1.6, 0);
  }
  /** A wall comes down: a cloud of dust along the hole. */
  dust(x: number, y: number, z: number, wide: number) {
    const R = () => Math.random() - 0.5;
    for (let i = 0; i < 16; i++) this.one(x + R() * 2 * wide, y + R() * 0.7, z + R() * 2 * wide, R() * 2.6, 0.5 + Math.random() * 1.3, R() * 2.6, 0xc4bbab, 0.42, 1.1 + Math.random() * 1.3, 0.6, 1.9, 0);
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
