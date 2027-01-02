// The front of a shop one can walk into: posts, panes one sees through, and a door that slides aside.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ShopRoom } from '../world/shop/layout.ts';
import { LIFT, STOOP, stoopSteps } from '../world/shop/room.ts';

const POST = 0.05, DEEP = 0.07, DOOR = { wide: 1.04, high: 2.12, slide: 0.98 };
let frame: THREE.MeshStandardMaterial | null = null, pane: THREE.MeshStandardMaterial | null = null, stone: THREE.MeshStandardMaterial | null = null;

export class ShopFront {
  readonly group = new THREE.Group();
  private readonly door = new THREE.Group();
  private turn = 0;

  /** `rise`: how high the door stands over the pavement. */
  constructor(private readonly scene: THREE.Scene, s: ShopRoom, sky: THREE.Texture | null, shadows: boolean, rise: number) {
    frame ??= new THREE.MeshStandardMaterial({ color: 0x2b2e31, roughness: 0.42, metalness: 0.55 });
    pane ??= new THREE.MeshStandardMaterial({ color: 0x9db0b2, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, envMap: sky, envMapIntensity: 1.1, side: THREE.DoubleSide });
    // x along the front like u, z out into the street.
    const box = (x0: number, x1: number, y0: number, y1: number, z = 0, d = DEEP) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, d); g.translate((x0 + x1) / 2, (y0 + y1) / 2, z); return g; };
    const bars: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [], h = s.h, w = DOOR.wide / 2;
    bars.push(box(s.f0, s.f1, h - POST, h), box(s.f0, -w, 0, 0.1), box(w, s.f1, 0, 0.1), box(s.f0, s.f1, DOOR.high, DOOR.high + POST));
    for (const [a, b] of [[s.f0, -w], [w, s.f1]] as const) { if (b - a < 0.12) { bars.push(box(a, b, 0, h)); continue; } const n = Math.max(1, Math.round((b - a) / 1.3)); for (let i = 0; i <= n; i++) { const x = a + ((b - a - POST) * i) / n; bars.push(box(x, x + POST, 0, h)); } glass.push(box(a, b, 0.1, h - POST, 0, 0.008)); }
    glass.push(box(-w, w, DOOR.high + POST, h - POST, 0, 0.008));
    const leaf = [box(-w, -w + 0.06, 0.02, DOOR.high, -0.06, 0.035), box(w - 0.06, w, 0.02, DOOR.high, -0.06, 0.035), box(-w, w, 0.02, 0.1, -0.06, 0.035), box(-w, w, DOOR.high - 0.07, DOOR.high, -0.06, 0.035), box(w - 0.16, w - 0.135, 0.85, 1.25, -0.02, 0.025)];
    const put = (list: THREE.BufferGeometry[], m: THREE.Material, to: THREE.Object3D) => { const mesh = new THREE.Mesh(mergeGeometries(list), m); mesh.castShadow = shadows && m === frame; mesh.receiveShadow = true; to.add(mesh); for (const g of list) g.dispose(); return mesh; };
    put(bars, frame, this.group); put(glass, pane, this.group).renderOrder = 3; put(leaf, frame, this.door); put([box(-w, w, 0.1, DOOR.high, -0.06, 0.008)], pane, this.door).renderOrder = 3; this.group.add(this.door);
    const n = stoopSteps(rise); if (n) { stone ??= new THREE.MeshStandardMaterial({ color: 0xa39d92, roughness: 0.9 }); put(Array.from({ length: n }, (_, i) => box(-STOOP.half, STOOP.half, -rise - 0.1, (-rise * i) / n - 0.005, 0.05 + (STOOP.tread * (i + 1)) / 2, STOOP.tread * (i + 1))), stone, this.group); }
    this.group.position.set(s.x - s.nx * 0.05, s.base + LIFT, -s.y + s.ny * 0.05); this.group.rotation.y = Math.atan2(s.nx, -s.ny); this.group.name = 'shop front'; scene.add(this.group);
  }

  /** Slide the door; 0 is shut, 1 open. */
  update(dt: number, open: boolean) { this.turn = THREE.MathUtils.clamp(this.turn + (open ? dt : -dt) / 0.7, 0, 1); const k = this.turn * this.turn * (3 - 2 * this.turn); this.door.position.x = k * DOOR.slide; return this.turn; }
  dispose() { this.scene.remove(this.group); this.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); }
}
