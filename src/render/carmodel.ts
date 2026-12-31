// Turns a car file into few draw calls: parts of one material are joined, four wheels share one shape.
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bake } from './assets.ts';
import { type Dash, handheld, lining, panel } from './dash.ts';
import { measureRim, type Rim } from '../game/wheelman.ts';
import { Dents } from './dent.ts';
import { lit } from './lit.ts';

export interface CarShape {
  wheels: Record<'fl' | 'fr' | 'rl' | 'rr', [number, number, number]>;
  tireR: number; bb: [number, number, number, number, number, number]; eye: [number, number, number]; /** Middle of the steering wheel. */ steer?: [number, number, number];
}

/** What can open or come off; the numbers are the order of the triangles in every joined shape. */
export type CarPart = 'boot2' | 'fuel' | 'box' | 'RR' | 'RL' | 'boot' | 'hood' | 'FR' | 'FL';
/** What moves most often comes last: only the parts from the first one that is open are drawn on their own. */
const PARTS: (CarPart | 'steer')[] = ['boot2', 'fuel', 'box', 'RR', 'RL', 'boot', 'hood', 'FR', 'FL', 'steer'], WHOLE = PARTS.length, STEER = PARTS.indexOf('steer');
/** From White City's files: first triangle point and count of each part of a shape, and where parts turn: place, axis, angle when open. */
interface Extras extends CarShape { parts?: Record<string, [string, number, number][]>; hinge?: Record<string, number[]>; steerAxis?: [number, number, number]; ownWheel?: boolean }
interface Piece { g: THREE.BufferGeometry; part: Uint8Array }
interface Joined { mesh: THREE.Mesh; from: number[] }

/** The sizes of a car that is drawn a little smaller or larger than its file. */
export function grown(s: CarShape, by: number): CarShape {
  const all = <T extends number[]>(v: T) => v.map((n) => n * by) as T;
  return { wheels: { fl: all(s.wheels.fl), fr: all(s.wheels.fr), rl: all(s.wheels.rl), rr: all(s.wheels.rr) }, tireR: s.tireR * by, bb: all(s.bb), eye: all(s.eye), ...(s.steer && { steer: all(s.steer) }) };
}

/** How bright the day lights are: low enough that the glass still shows. */
const DAY = 0.3;
const WHITE = [1, 1, 1], CHANNEL = { day: 3, tail: 5, brake: 6, reverse: 7 };

/** A steering wheel for a file without one: flat above and below, 37 x 33 cm. */
function standIn(at: readonly number[], axis: readonly number[]): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(0.17, 0.014, 8, 48), p = g.getAttribute('position'), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const a = Math.atan2(v.y, v.x), k = (Math.abs(Math.cos(a)) ** 4 + Math.abs(Math.sin(a)) ** 4) ** -0.25; p.setXYZ(i, v.x * k, v.y * k * 0.88, v.z); }
  g.computeVertexNormals();
  const bar = new THREE.BoxGeometry(0.33, 0.045, 0.022).translate(0, -0.005, -0.012), hub = new THREE.CylinderGeometry(0.055, 0.06, 0.035, 24).rotateX(Math.PI / 2).translate(0, 0, -0.008), all = merge([g, bar, hub].map((q) => { q.deleteAttribute('uv'); tint(q, [0.022, 0.022, 0.024]); return q; }));
  return all.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v.set(0, 0, 1), new THREE.Vector3(...(axis as [number, number, number])).normalize())).translate(at[0], at[1], at[2]);
}

export class CarModel {
  readonly group = new THREE.Group();
  readonly shape: CarShape;
  private readonly paint: THREE.MeshPhysicalMaterial;
  private readonly wheel: THREE.InstancedMesh[] = [];
  private readonly glow: { value: THREE.Vector4 } = { value: new THREE.Vector4(DAY, 0.25, 0, 0) };
  private readonly m = new THREE.Matrix4();
  private readonly spin = new THREE.Quaternion();
  private readonly turn = new THREE.Quaternion();
  private readonly at = new THREE.Vector3();
  private readonly size: THREE.Vector3;
  private readonly glass: THREE.MeshStandardMaterial;
  private readonly joined: Joined[] = [];
  private readonly pivot = new Map<CarPart | 'steer', THREE.Group>();
  private readonly inside = new THREE.Group();
  private readonly lost = new Set<CarPart>();
  private readonly dents = new Dents();
  private readonly file: Extras;
  /** The steering wheel's rim, for hands; where a file has no wheel, the place where one would be. */
  readonly rim: Rim;
  /** The first part that is drawn on its own. */
  private apart = WHOLE;
  /** Everything that mirrors the street. */
  private readonly shiny: THREE.MeshStandardMaterial[] = [];
  private readonly boxes = new Map<CarPart, THREE.Box3>();
  private readonly axis = new THREE.Vector3();
  /** The glass over the instruments and the screen. */
  private readonly panel = panel();
  private phone: THREE.Group | null = null;
  private screened = false;
  private static readonly X = new THREE.Vector3(1, 0, 0);
  private static readonly Y = new THREE.Vector3(0, 1, 0);

  constructor(gltf: GLTF, color: THREE.ColorRepresentation, detail: 'full' | 'far', envMap: THREE.Texture, private readonly scale = 1) {
    const file = gltf.parser.json as { extras?: Extras; asset?: { extras?: Extras } };
    this.file = (file.extras ?? file.asset?.extras)!;
    // The Cybertruck's file has no steering wheel, the real one has: a rounded box of a rim with a bar across, our own shape.
    const own = detail === 'full' && !this.file.steer; if (own) { const e = this.file.eye; this.file.steer = [e[0], e[1] - 0.4, e[2] + 0.42]; this.file.steerAxis = [0, 0.36, -0.933]; }
    this.shape = grown(this.file, scale);
    this.group.scale.setScalar(scale);
    // Wheels are stored with a radius of one.
    this.size = new THREE.Vector3().setScalar(this.shape.tireR / scale);
    gltf.scene.updateMatrixWorld(true);
    const ring: number[] = [];
    const paint = this.paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.02, reflectivity: 0.6, vertexColors: true, envMap, envMapIntensity: 0.85, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
    // Plain parts (rubber, plastic, metal) differ only in colour: one material, colour in the points.
    const plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), bright = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.8, envMap, envMapIntensity: 0.85 });
    const glass = this.glass = new THREE.MeshStandardMaterial({ color: 0x0c1114, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.6, envMap, envMapIntensity: 2.2 });
    const lens = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.04, transparent: true, opacity: 0.35, envMap, depthWrite: false });
    this.shiny.push(paint, bright, glass, lens); this.setPaint(new THREE.Color(color).getHex());
    const groups = new Map<THREE.Material, Piece[]>(), wheels = new Map<THREE.Material, THREE.BufferGeometry[]>(), lamps = this.lampMaterial();
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const far = o.name.startsWith('far_'), name = o.name.replace(/^far_/, ''), src = mesh.material as THREE.MeshStandardMaterial;
      if (detail === 'full' ? far : !far && gltf.scene.getObjectByName('far_' + name)) return;
      const textured = !!src.map;
      // A picture that is the paint itself shines like paint.
      const skin = textured && src.name === 'skin';
      if (skin && !this.shiny.includes(src)) { src.envMap = envMap; this.shiny.push(src); }
      if (src.name === 'txcab' && !src.userData.lined) { src.userData.lined = true; if (src.map) src.map.anisotropy = 8; lining(src, lit, detail === 'full'); }
      if (src.name === 'scr') this.screened = true;
      const mat = src.name === 'scr' ? this.panel : name.startsWith('body_paint') ? paint : name === 'glass_win' ? glass : name.startsWith('glass_x') ? lens : name.startsWith('body_lampx') ? lamps : textured ? src : src.metalness > 0.5 ? bright : plain;
      const g = bake(mesh, gltf.scene), c = mat === paint || textured ? WHITE : src.color.toArray();
      if (name.startsWith('steer_')) {
        // White City's trucks keep their wheel at the middle of the file and hang it in its place when they are drawn.
        g.computeBoundingBox(); const s = this.file.steer, mid = g.boundingBox!.getCenter(this.at);
        if (s && mid.distanceTo(this.axis.set(...s)) > 0.5) g.translate(s[0], s[1], s[2]);
        for (const v of g.getAttribute('position').array) ring.push(v * scale);
      }
      if (mat !== lamps) tint(g, c);
      if (!textured && mat !== lamps) g.deleteAttribute('uv');
      if (textured) g.deleteAttribute('color');
      if (name.startsWith('wheel_')) wheels.set(mat, [...(wheels.get(mat) ?? []), g]); else groups.set(mat, [...(groups.get(mat) ?? []), { g, part: this.partsOf(o.name, g) }]);
    });
    if (own || this.file.ownWheel) { this.file.ownWheel = true; const g = standIn(this.file.steer!, this.file.steerAxis!); for (const v of g.getAttribute('position').array) ring.push(v * scale); groups.set(plain, [...(groups.get(plain) ?? []), { g, part: this.partsOf('steer_own', g) }]); }
    const e = this.shape.eye; this.rim = measureRim(ring, this.shape.steer ?? [e[0], e[1] - 0.42, e[2] + 0.5], this.file.steerAxis ?? [0, 0.408, -0.913]);
    for (const [mat, list] of groups) {
      const mesh = new THREE.Mesh(merge(list.map((q) => q.g)), mat);
      this.joined.push({ mesh, from: sorted(mesh.geometry, list.map((q) => q.part)) });
      // The cabin, lamps and trim lie inside the shadow of the body.
      mesh.castShadow = mat === paint || mat === plain || mat.name === 'skin'; mesh.receiveShadow = mat !== glass;
      if (mat === glass) mesh.renderOrder = 1; if (mat === lens) mesh.renderOrder = 2;
      this.group.add(mesh);
    }
    for (const [mat, list] of wheels) {
      const mesh = new THREE.InstancedMesh(merge(list), mat, 4);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
      this.wheel.push(mesh); this.group.add(mesh);
    }
  }

  /** Which part every triangle of a shape belongs to: 0 for the body, else its place in PARTS plus one. */
  private partsOf(name: string, g: THREE.BufferGeometry): Uint8Array {
    const out = new Uint8Array(g.index!.count / 3);
    if (name.startsWith('steer_')) return out.fill(STEER + 1);
    // A mirror goes with its door and so does the window in it.
    for (const [part, start, count] of this.file.parts?.[name] ?? []) { const k = PARTS.indexOf(part.replace(/^[mg]/, '') as CarPart); if (k >= 0 && k < STEER && this.file.hinge?.[PARTS[k]]) out.fill(k + 1, start / 3, (start + count) / 3); }
    return out;
  }

  /** The hinge of a part and what hangs on it, or null for a part this car does not have. */
  private hang(k: number): THREE.Group | null {
    const part = PARTS[k], h = part === 'steer' ? this.file.steer : this.file.hinge?.[part], known = this.pivot.get(part);
    if (known || !h) return known ?? null;
    const turn = new THREE.Group(); turn.position.set(h[0], h[1], h[2]); this.pivot.set(part, turn);
    for (const { mesh, from } of this.joined) {
      if (from[k + 2] === from[k + 1]) continue;
      const g = new THREE.BufferGeometry(), m = new THREE.Mesh(g, mesh.material);
      g.index = mesh.geometry.index; g.attributes = mesh.geometry.attributes; g.setDrawRange(from[k + 1], from[k + 2] - from[k + 1]); g.boundingSphere = mesh.geometry.boundingSphere;
      m.position.set(-h[0], -h[1], -h[2]); m.castShadow = mesh.castShadow; m.receiveShadow = mesh.receiveShadow; m.renderOrder = mesh.renderOrder; m.frustumCulled = false;
      turn.add(m);
    }
    return turn;
  }

  /** Once a frame: which parts stand open, whether somebody turns the wheel. The rest is drawn in one piece. */
  arrange(open: Iterable<CarPart>, steered: boolean, inside: boolean) {
    let first = steered ? STEER : WHOLE, lined = inside;
    for (const list of [open, this.lost]) for (const p of list) { first = Math.min(first, PARTS.indexOf(p)); lined = true; }
    this.split(first); this.inside.visible = lined;
  }

  /** The parts from number `first` on are shapes of their own, on their hinges. */
  private split(first: number) {
    if (first === this.apart) return;
    this.apart = first;
    for (let k = 0; k < WHOLE; k++) {
      const p = k < first ? this.pivot.get(PARTS[k]) : this.hang(k);
      if (p && k >= first && !this.lost.has(PARTS[k] as CarPart)) this.group.add(p); else p?.removeFromParent();
    }
    for (const { mesh, from } of this.joined) mesh.geometry.setDrawRange(0, first === WHOLE ? Infinity : from[first + 1]);
  }

  get opens() { return this.file.hinge?.FL !== undefined; }

  /** The sides of the doors, the seals and the engine bay, once their file has come. */
  line(gltf: GLTF) {
    if (this.inside.children.length) return;
    const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide }), metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.8, side: THREE.DoubleSide, envMap: this.paint.envMap });
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      const [part, kind] = o.name.split('_'), g = bake(o as THREE.Mesh, gltf.scene), m = new THREE.Mesh(g, kind === 'paint' ? this.paint : kind === 'met' ? metal : cloth), h = this.file.hinge?.[part];
      if (kind === 'paint') tint(g, WHITE);
      m.receiveShadow = true; m.userData.part = part;
      if (h) { m.position.set(-h[0], -h[1], -h[2]); this.hang(PARTS.indexOf(part as CarPart))?.add(m); } else this.inside.add(m);
    });
    this.group.add(this.inside);
  }

  /** v: 0 shut, 1 wide open. */
  setOpen(part: CarPart, v: number) {
    const h = this.file.hinge?.[part], p = this.pivot.get(part);
    if (h && p) p.quaternion.setFromAxisAngle(this.axis.set(h[3], h[4], h[5]).normalize(), h[6] * v);
  }

  /** `angle`: left is +, as the driver sees it. */
  setSteer(angle: number) { const a = this.file.steerAxis, p = this.pivot.get('steer'); if (a && p) p.quaternion.setFromAxisAngle(this.axis.set(...a), angle); }

  /** Metres, in the car's own frame. */
  dent(h: { at: THREE.Vector3; dir: THREE.Vector3; depth: number; width: number; seed: number }) {
    this.dents.hit(this.joined.filter((j) => j.mesh.material !== this.glass || h.depth > 0.05).map((j) => j.mesh.geometry), this.at.copy(h.at).divideScalar(this.scale), h.dir, h.depth / this.scale, h.width / this.scale, h.seed);
  }

  has(part: CarPart) { return !!this.file.hinge?.[part]; }

  /** Take a part off for good. It comes back as an object of its own, where it is in the world, or null when it is gone already. */
  tear(part: CarPart): THREE.Object3D | null {
    if (this.lost.has(part) || !this.file.hinge?.[part]) return null;
    this.split(Math.min(this.apart, PARTS.indexOf(part)));
    const p = this.pivot.get(part)!;
    this.lost.add(part); this.group.updateMatrixWorld(true);
    const out = p.clone(); p.matrixWorld.decompose(out.position, out.quaternion, out.scale); p.removeFromParent();
    // Around its own middle, so that it can fall and roll.
    const mid = new THREE.Box3(); for (const m of p.children as THREE.Mesh[]) { const g = m.geometry, r = g.drawRange, idx = g.index!, pos = g.getAttribute('position'); for (let i = r.start; i < Math.min(idx.count, r.start + r.count); i++) mid.expandByPoint(this.at.fromBufferAttribute(pos, idx.getX(i))); }
    const c = mid.getCenter(new THREE.Vector3()), size = mid.getSize(new THREE.Vector3()).multiplyScalar(this.scale), h = this.file.hinge[part];
    for (const m of out.children) m.position.set(-c.x, -c.y, -c.z);
    out.position.add(c.sub(this.at.set(h[0], h[1], h[2])).multiplyScalar(this.scale).applyQuaternion(out.quaternion));
    out.userData.size = size;
    return out;
  }

  /** The lamps in front go out, the windows craze. */
  smash(lamps: boolean, windows: boolean) { if (lamps) this.glow.value.x = 0; if (windows) { this.glass.color.set(0x9aa7ac); this.glass.roughness = 0.5; this.glass.opacity = 0.5; } }

  /** As new. */
  mend() { this.dents.mend(); this.lost.clear(); this.glow.value.x = DAY; this.glass.color.set(0x0c1114); this.glass.roughness = 0.04; this.clear(false); for (const p of PARTS) if (p !== 'steer') this.setOpen(p, 0); this.split(WHOLE); this.inside.visible = false; }

  /** The driver has turned the key, or null: the instruments go dark. */
  start(dash: Dash | null) {
    const m = this.panel; m.emissiveMap = dash?.picture ?? null; m.emissiveIntensity = dash ? 0.95 : 0; m.needsUpdate = true;
    if (dash && !this.screened && !this.phone) this.hold();
    if (this.phone) this.phone.visible = !!dash;
  }

  /** A phone in a holder on a dashboard without a screen: on the first thing in front of the wheel's inner side. */
  private hold() {
    const s = this.file.steer; if (!s) return;
    const side = s[0] > 0 ? -1 : 1, from = new THREE.Vector3(s[0] + side * 0.31, s[1] + 0.1, s[2] - 0.22), ray = new THREE.Raycaster(from, new THREE.Vector3(0, -0.12, 1).normalize(), 0, 1), g = this.phone = new THREE.Group();
    let far = 0.42; for (const { mesh } of this.joined) if (!mesh.material || !(mesh.material as THREE.Material).transparent) { const inv = mesh.matrix.clone(), was = mesh.matrixWorld.clone(); mesh.matrixWorld.copy(inv); const hit = ray.intersectObject(mesh, false)[0]; mesh.matrixWorld.copy(was); if (hit && hit.distance > 0.12) far = Math.min(far, hit.distance); }
    const black = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.4 }), body = new THREE.Mesh(new THREE.BoxGeometry(0.166, 0.11, 0.009), black), arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.07), black), face = new THREE.Mesh(handheld(), this.panel);
    body.position.z = 0.0055; arm.rotation.x = Math.PI / 2; arm.position.set(0, -0.02, 0.043); g.add(body, arm, face);
    g.position.copy(from).addScaledVector(ray.ray.direction, far - 0.07); g.rotation.set(0.12, side * -0.28, 0); this.group.add(g);
  }

  /** From the driver's seat the windows are clear; from outside they are dark. */
  clear(on: boolean) { this.glass.depthWrite = !on; this.glass.opacity = on ? 0.12 : this.glass.roughness > 0.1 ? 0.5 : 0.6; }

  /** drop: how far the wheel hangs below its place in the file; steer and roll in radians. */
  setWheel(i: number, key: keyof CarShape['wheels'], drop: number, steer: number, roll: number) {
    const [x, y, z] = this.shape.wheels[key], left = x > 0;
    this.turn.setFromAxisAngle(CarModel.Y, steer + (left ? 0 : Math.PI));
    this.spin.setFromAxisAngle(CarModel.X, left ? roll : -roll);
    this.m.compose(this.at.set(x, y - drop, z).divideScalar(this.scale), this.turn.multiply(this.spin), this.size);
    for (const w of this.wheel) { w.setMatrixAt(i, this.m); w.instanceMatrix.needsUpdate = true; }
  }

  /** Where a part hangs and how far it turns when it is wide open. */
  turnOf(part: CarPart): { x: number; z: number; angle: number } | null { const h = this.file.hinge?.[part]; return h && h[4] ? { x: h[0] * this.scale, z: h[2] * this.scale, angle: h[6] * Math.sign(h[4]) } : null; }

  /** Where the hinge of a part is, metres; null when this car has no such part, or has lost it. */
  hingeOf(part: CarPart): readonly number[] | null { return this.lost.has(part) ? null : this.file.hinge?.[part] ?? null; }

  /** The room a part takes up when shut, metres. */
  box(part: CarPart): THREE.Box3 {
    const known = this.boxes.get(part);
    if (known) return known;
    const out = new THREE.Box3(), k = PARTS.indexOf(part);
    for (const { mesh, from } of this.joined) { const idx = mesh.geometry.index!, pos = mesh.geometry.getAttribute('position'); for (let i = from[k + 1]; i < from[k + 2]; i++) out.expandByPoint(this.at.fromBufferAttribute(pos, idx.getX(i))); }
    out.min.multiplyScalar(this.scale); out.max.multiplyScalar(this.scale); this.boxes.set(part, out);
    return out;
  }

  place(at: THREE.Vector3, turn: THREE.Quaternion) { this.group.position.copy(at); this.group.quaternion.copy(turn); }
  get full() { return this; }

  /** White City's paint: most colours are metallic, the light ones are plain lacquer. */
  setPaint(color: number) {
    const p = this.paint, l = p.color.set(color).r * 0.3 + p.color.g * 0.6 + p.color.b * 0.1, metal = l < 0.6;
    p.metalness = metal ? 0.5 : 0.02; p.roughness = metal ? 0.3 : 0.28; p.envMapIntensity = metal ? 1.05 : 0.95;
  }
  /** Mirror this street from now on. */
  mirror(street: THREE.Texture) { for (const m of this.shiny) m.envMap = street; }
  setLamps(brake: boolean, reverse: boolean) { this.glow.value.z = brake ? 1 : 0; this.glow.value.w = reverse ? 1 : 0; }

  private lampMaterial(): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 });
    m.defines = { USE_UV: '' };
    m.onBeforeCompile = (s) => {
      lit(s);
      s.uniforms.glow = this.glow;
      s.fragmentShader = 'uniform vec4 glow;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float c = floor(vUv.x+.5); float on = c == ${CHANNEL.day}. ? glow.x : c == ${CHANNEL.tail}. ? glow.y : c == ${CHANNEL.brake}. ? glow.z : c == ${CHANNEL.reverse}. ? glow.w : 0.; totalEmissiveRadiance += diffuseColor.rgb*on*2.2; }`);
    };
    return m;
  }
}

function tint(g: THREE.BufferGeometry, [r, gr, b]: number[]) {
  const n = g.getAttribute('position').count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([r, gr, b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
}

/** Puts the triangles in the order of their part, and says where each begins and the last one ends. */
function sorted(g: THREE.BufferGeometry, lists: Uint8Array[]): number[] {
  const idx = g.index!, was = idx.array.slice(), count = new Array<number>(PARTS.length + 2).fill(0), from: number[] = [0];
  for (const l of lists) for (const p of l) count[p]++;
  for (let k = 0; k <= PARTS.length; k++) from.push(from[k] + count[k] * 3);
  const next = [...from], out = idx.clone();
  let t = 0;
  for (const l of lists) for (const p of l) { for (let i = 0; i < 3; i++) out.array[next[p]++] = was[t * 3 + i]; t++; }
  g.setIndex(out);
  return from;
}

/** Join geometries whose attribute types may differ: everything becomes plain floats first. */
function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (list.length === 1) return list[0];
  for (const g of list) for (const [k, a] of Object.entries(g.attributes)) {
    // Packed normals come four wide.
    const wide = k === 'normal' ? 3 : a.itemSize, f = new Float32Array(a.count * wide);
    for (let i = 0; i < a.count; i++) for (let j = 0; j < wide; j++) f[i * wide + j] = a.getComponent(i, j);
    g.setAttribute(k, new THREE.BufferAttribute(f, wide));
  }
  const out = mergeGeometries(list);
  if (!out) throw new Error('car parts do not fit together: ' + list.map((g) => Object.keys(g.attributes)).join(' | '));
  return out;
}
