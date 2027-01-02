// What of the mall is not a room surface: its panes, its signs and the glass front with the doors that open by themselves.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MALL } from '../world/mall/site.ts';
import { SIGNS } from '../world/mall/signs.ts';
import { INDOOR } from './light.ts';
import { atlas } from './mallsigns.ts';

/** The glass front as it stands in the town: half its length, height, its posts from the middle of the doors, and how far each leaf slides. */
const FRONT = { half: 2.48, high: 2.73, posts: [-2.45, -1.9, -0.9, 0.86, 1.85, 2.4], head: 2.18, slide: 0.84 };

export class MallView {
  readonly group = new THREE.Group();
  private readonly leaves = [new THREE.Group(), new THREE.Group()];
  private readonly letters: THREE.MeshBasicMaterial;
  private turn = 0;

  constructor(private readonly scene: THREE.Scene, glass: Float32Array, sky: THREE.Texture | null, shadows: boolean, phone: boolean) {
    const pane = new THREE.MeshStandardMaterial({ color: 0x9db0b2, roughness: 0.04, transparent: true, opacity: 0.1, depthWrite: false, envMap: sky, envMapIntensity: 0.8, side: THREE.DoubleSide }), frame = new THREE.MeshStandardMaterial({ color: 0x3b3f42, roughness: 0.42, metalness: 0.55 });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(glass, 3)); g.computeVertexNormals(); const all = new THREE.Mesh(g, pane); all.renderOrder = 3; this.group.add(all);
    const { map, at } = atlas(phone), pos: number[] = [], uv: number[] = [], idx: number[] = [], [ox, oy] = MALL.middle;
    SIGNS.forEach((s, i) => {
      // Letters run to the right of whoever looks at them.
      const l = Math.hypot(s.nu, s.nv), nx = s.nu / l, ny = s.nv / l, rx = -ny, ry = nx, t = s.lean ?? 0, c = Math.cos(t), e = Math.sin(t), q = at[i];
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const out = 0.012 - e * b * (s.h / 2); pos.push(ox + s.u + rx * a * (s.w / 2) + nx * out, MALL.floor + s.z + b * c * (s.h / 2), -(oy + s.v + ry * a * (s.w / 2) + ny * out)); uv.push(a < 0 ? q[0] : q[2], b < 0 ? q[1] : q[3]); }
      const n = i * 4; idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    });
    const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); w.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); w.setIndex(idx);
    this.letters = new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.04, side: THREE.FrontSide }); const words = new THREE.Mesh(w, this.letters); words.renderOrder = 2; this.group.add(words);

    const d = MALL.door, street = new THREE.Group(), box = (x0: number, x1: number, y0: number, y1: number, z = 0, deep = 0.08) => { const b = new THREE.BoxGeometry(x1 - x0, y1 - y0, deep); b.translate((x0 + x1) / 2, (y0 + y1) / 2, z); return b; };
    const put = (list: THREE.BufferGeometry[], m: THREE.Material, to: THREE.Object3D) => { const mesh = new THREE.Mesh(mergeGeometries(list), m); for (const b of list) b.dispose(); mesh.castShadow = shadows && m === frame; if (m === pane) mesh.renderOrder = 3; to.add(mesh); }, F = FRONT, [, , a, b] = F.posts;
    put([...F.posts.map((x) => box(x - 0.035, x + 0.035, 0, F.high)), box(-F.half, F.half, F.high - 0.08, F.high), box(-F.half, F.half, F.head, F.head + 0.09, 0, 0.13), box(-F.half, a, 0, 0.09), box(b, F.half, 0, 0.09)], frame, street);
    put([box(-F.half, a, 0.09, F.head, 0, 0.01), box(b, F.half, 0.09, F.head, 0, 0.01), box(-F.half, F.half, F.head + 0.09, F.high - 0.08, 0, 0.01)], pane, street);
    const mid = (a + b) / 2; this.leaves.forEach((leaf, i) => { const [x0, x1] = i ? [mid + 0.003, b] : [a, mid - 0.003], hand = i ? x0 + 0.09 : x1 - 0.09; put([box(x0, x0 + 0.05, 0.02, F.head, -0.07, 0.04), box(x1 - 0.05, x1, 0.02, F.head, -0.07, 0.04), box(x0, x1, 0.02, 0.1, -0.07, 0.04), box(x0, x1, F.head - 0.07, F.head, -0.07, 0.04), box(hand - 0.014, hand + 0.014, 0.8, 1.3, -0.03, 0.03)], frame, leaf); put([box(x0, x1, 0.1, F.head - 0.07, -0.07, 0.008)], pane, leaf); street.add(leaf); });
    street.position.set(d.x, MALL.floor - 0.01, -d.y); street.rotation.y = Math.atan2(d.nx, -d.ny); this.group.add(street); this.group.name = 'mall'; this.group.visible = false; scene.add(this.group);
  }

  /** The doors of the street slide apart when somebody comes near. */
  update(dt: number, open: boolean) {
    this.turn = THREE.MathUtils.clamp(this.turn + (open ? dt : -dt) / 0.8, 0, 1); const k = this.turn * this.turn * (3 - 2 * this.turn); this.leaves[0].position.x = -k * FRONT.slide; this.leaves[1].position.x = k * FRONT.slide;
    const c = this.letters.color.copy(INDOOR.day); c.multiplyScalar(0.55).addScalar(0.35 + 0.1 * INDOOR.lamps);
  }
  get open() { return this.turn; }
  dispose() { this.scene.remove(this.group); this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); this.letters.map?.dispose(); }
}
