// Turns a car file into few draw calls: parts of one material are joined, four wheels share one shape.
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { bake } from './assets.ts';
import { type Dash, handheld, lining, panel } from './dash.ts';
import { measureRim, type Rim } from '../game/wheelman.ts';
import type { Tyre } from '../game/wreck.ts';
import { Dents } from './dent.ts';
import { BITS, type Bit, Bits, bitsOf, type Held } from './carbits.ts';
import { findSeams } from './seams.ts';
import { ARCH, clearWheels, smooth, wells } from './carfit.ts';
import { type Extras, PARTS, STEER, WHOLE, partsOf } from './carparts.ts';
import { backing, mirrors, missing, pressed, seals } from './cardepth.ts';
import { type Wipers, wipers } from './wipers.ts';
import type { Glasses } from './rearview.ts';
import { merge, reflectors, standIn, surf, tint, tyreRound } from './carshapes.ts';
import { drawRim } from './rims.ts';
import { Remake, type Sizes } from './remake.ts';
import { CHANNEL, DAY, Surfaces } from './carlook.ts';
import { INDOOR } from './light.ts';
import { lit } from './lit.ts';

export interface CarShape {
  wheels: Record<'fl' | 'fr' | 'rl' | 'rr', [number, number, number]>;
  tireR: number; bb: [number, number, number, number, number, number]; eye: [number, number, number]; /** Middle of the steering wheel. */ steer?: [number, number, number];
}

/** Grilles through whose bars the paint of the body shows in the file. */
const OPEN_BARS = /^body_txT_NissanMicr/;
/** What can open or come off; the numbers are the order of the triangles in every joined shape. */
export type CarPart = 'boot2' | 'fuel' | 'box' | 'RR' | 'RL' | 'boot' | 'hood' | 'FR' | 'FL';
/** What moves most often comes last: only the parts from the first one that is open are drawn on their own. */
/** From White City's files: first triangle point and count of each part of a shape, and where parts turn: place, axis, angle when open. */
interface Piece { g: THREE.BufferGeometry; part: Uint8Array; bit: Uint8Array }
interface Joined { mesh: THREE.Mesh; from: number[] }

/** The sizes of a car that is drawn a little smaller or larger than its file. */
export function grown(s: CarShape, by: number): CarShape {
  const all = <T extends number[]>(v: T) => v.map((n) => n * by) as T;
  return { wheels: { fl: all(s.wheels.fl), fr: all(s.wheels.fr), rl: all(s.wheels.rl), rr: all(s.wheels.rr) }, tireR: s.tireR * by, bb: all(s.bb), eye: all(s.eye), ...(s.steer && { steer: all(s.steer) }) };
}

const WHITE = [1, 1, 1], WHEELS = ['fl', 'fr', 'rl', 'rr'] as const, ONE = new THREE.Vector3(1, 1, 1), NONE = new THREE.Vector3(1e-4, 1e-4, 1e-4);
/** The most that motion.steer gets to (drive.ts): drawn as the most that the arches leave room for. */
const STEERS = 0.655;

export class CarModel {
  readonly group = new THREE.Group();
  readonly shape: CarShape;
  readonly look: Surfaces;
  private readonly wheel: THREE.InstancedMesh[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly spin = new THREE.Quaternion();
  private readonly turn = new THREE.Quaternion();
  private readonly at = new THREE.Vector3();
  private readonly size: THREE.Vector3;
  private readonly glass: THREE.MeshStandardMaterial;
  /** Null on a car without a windscreen to wipe, or with a broken one. */
  readonly wipers: Wipers | null;
  private readonly bits: Bits;
  /** Half the width of a tyre, in radii. */
  private readonly half: number;
  private readonly grips: THREE.InstancedMesh[] = [];
  private readonly hung = new Map<Bit, THREE.Object3D>();
  /** What shows where a bumper was. */
  private readonly bared = new Map<Bit, THREE.Mesh>();
  private readonly tyres: Tyre[] = ['whole', 'whole', 'whole', 'whole'];
  private readonly joined: Joined[] = [];
  private readonly pivot = new Map<CarPart | 'steer', THREE.Group>();
  private readonly inside = new THREE.Group();
  private readonly lost = new Set<CarPart>();
  private readonly dents = new Dents();
  private readonly file: Extras;
  private readonly make: Remake | undefined;
  /** Its door mirrors, for rearview.ts. */
  readonly mirrors: Glasses;
  /** The steering wheel's rim, for hands; where a file has no wheel, the place where one would be. */
  readonly rim: Rim;
  /** The first part that is drawn on its own. */
  private apart = WHOLE;
  private readonly boxes = new Map<CarPart, THREE.Box3>();
  private readonly axis = new THREE.Vector3();
  /** The glass over the instruments and the screen. */
  private readonly panel = panel();
  private phone: THREE.Group | null = null;
  private screened = false;
  private static readonly X = new THREE.Vector3(1, 0, 0);
  private static readonly Z = new THREE.Vector3(0, 0, 1);
  private static readonly Y = new THREE.Vector3(0, 1, 0);

  constructor(gltf: GLTF, color: THREE.ColorRepresentation, detail: 'full' | 'far', envMap: THREE.Texture, private readonly scale = 1, /** Another car, made out of this file. */ made?: { base: string; sizes: Sizes; rim: string }, /** Side windows stand in a slot between two lips of rubber, and the wheel wells are rounder; strong phones save these triangles. */ slots = true) {
    const file = gltf.parser.json as { extras?: Extras; asset?: { extras?: Extras } };
    const make = made && new Remake(made.base, made.sizes), read = (file.extras ?? file.asset?.extras)!; this.make = make; this.file = make ? make.frame(read) : read;
    // The Cybertruck's file has no steering wheel, the real one has: a rounded box of a rim with a bar across, our own shape.
    const own = detail === 'full' && !this.file.steer; if (own) { const e = this.file.eye; this.file.steer = [e[0], e[1] - 0.4, e[2] + 0.42]; this.file.steerAxis = [0, 0.36, -0.933]; }
    this.shape = grown(this.file, scale);
    this.group.scale.setScalar(scale);
    // Wheels are stored with a radius of one.
    this.size = new THREE.Vector3().setScalar(this.shape.tireR / scale);
    gltf.scene.updateMatrixWorld(true);
    const ring: number[] = [], grips: THREE.BufferGeometry[] = [], { rimR = 1, tireR, tireW = 0.2 } = this.file, bald = rimR < tireR * 0.95 && !gltf.scene.getObjectByName('wheel_tyreRubber') ? rimR / tireR : 0; let half = 0;
    const look = this.look = new Surfaces(envMap), { paint, solid, lens, lamps } = look, glass = this.glass = look.glass;
    this.setPaint(new THREE.Color(color).getHex());
    let plated = false;
    let bars: Piece | null = null; const flatPlates: Piece[] = [], groups = new Map<THREE.Material, Piece[]>(), wheels = new Map<THREE.Material, THREE.BufferGeometry[]>();
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const far = o.name.startsWith('far_'), name = o.name.replace(/^far_/, ''), src = mesh.material as THREE.MeshStandardMaterial;
      if (detail === 'full' ? far : !far && gltf.scene.getObjectByName('far_' + name)) return;
      if (made && name.startsWith('wheel_') && !/ubber/.test(name)) return; // it gets rims of its own
      const textured = !!src.map;
      if (src.name === 'txcab' && !src.userData.lined) { src.userData.lined = true; if (src.map) src.map.anisotropy = 8; lining(src, lit, detail === 'full'); }
      if (src.name === 'scr') this.screened = true;
      // What the file calls each surface says what it is, whatever part of the car it is on.
      const kind = src.name, cab = /^(int|steer)_/.test(name) || /interior/i.test(kind), lamp = name.startsWith('body_lampx') ? 0 : kind === 'brk' ? CHANNEL.brake : kind.startsWith('lampR') ? CHANNEL.tail : kind.startsWith('lampF') ? CHANNEL.bowl : -1;
      const mat = kind === 'scr' ? this.panel : kind.startsWith('paint') || name.startsWith('body_paint') ? look.painted(src.map) : name.startsWith('glass_win') ? glass : kind.startsWith('lens') && name.startsWith('glass_') ? lens : lamp >= 0 ? lamps : textured ? src : /ubber/.test(name) && name.startsWith('wheel_') ? look.tyre : solid;
      if (mat === src && !src.userData.lined) look.file(src);
      const g = bake(mesh, gltf.scene), n = g.getAttribute('position').count, own = g.getAttribute('color'), paints = mat === paint || kind.startsWith('paint'), c = paints || textured ? WHITE : lamp === CHANNEL.brake ? [0.42, 0.004, 0.008] : lamp === CHANNEL.bowl ? [0.8, 0.82, 0.84] : src.color.toArray();
      if (make && !name.startsWith('wheel_')) make.shape(g);
      if (name.startsWith('steer_')) {
        // White City's trucks keep their wheel at the middle of the file and hang it in its place when they are drawn.
        g.computeBoundingBox(); const s = this.file.steer, mid = g.boundingBox!.getCenter(this.at);
        if (s && mid.distanceTo(this.axis.set(...s)) > 0.5) g.translate(s[0], s[1], s[2]);
        for (const v of g.getAttribute('position').array) ring.push(v * scale);
      }
      if (mat === lens) { const red = kind.startsWith('lensR'), over = name.startsWith('glass_x'); tint(g, red ? c : [0.05, 0.055, 0.06], red ? (over ? 0.34 : 0.7) : over ? 0.08 : 0.13); }
      else tint(g, c, 1, paints ? undefined : own);
      if (mat === lamps) { const uv = g.getAttribute('uv'), k = new Float32Array(n); for (let i = 0; i < n; i++) k[i] = lamp || Math.floor(uv.getX(i) * 16); if (!lamp && k.includes(CHANNEL.left)) look.turn.value.z = 0; g.setAttribute('kind', new THREE.BufferAttribute(k, 1)); }
      if (cab) g.deleteAttribute('ao'); // the ceiling belongs to the cabin, not to the closed-in underside of the roof
      surf(g, lamp === CHANNEL.bowl ? 0.12 : lamp >= 0 ? 0.22 : cab ? Math.max(0.6, src.roughness) : src.roughness, lamp === CHANNEL.bowl ? 1 : lamp >= 0 ? 0 : cab ? 0.05 : src.metalness, name.startsWith('body_') && !cab);
      if (lamp === 0) reflectors(g);
      const picture = textured && (mat as THREE.MeshStandardMaterial).map; if (!picture && mat !== this.panel) g.deleteAttribute('uv'); if (mat === src || mat === this.panel) g.deleteAttribute('color');
      if (kind === 'skin') smooth(g);
      if (name.startsWith('body_caliper')) { grips.push(g); return; }
      if (bald && name.startsWith('wheel_')) g.scale(bald, bald, bald);
      if (name.startsWith('wheel_')) { g.computeBoundingBox(); half = Math.max(half, g.boundingBox!.max.x, -g.boundingBox!.min.x); }
      if (name.startsWith('wheel_')) wheels.set(mat, [...(wheels.get(mat) ?? []), g]); else { const q = { g, part: partsOf(o.name, g, this.file), bit: bitsOf(o.name, g, this.file.parts?.[o.name] ?? [], mat === glass, this.file) }; groups.set(mat, [...(groups.get(mat) ?? []), q]); if (kind === 'plate' && mat === solid) flatPlates.push(q); if (OPEN_BARS.test(name)) bars = q; plated ||= kind === 'plate'; }
    });
    if (bars) groups.set(solid, [...(groups.get(solid) ?? []), backing(bars, groups.get(paint) ?? [], detail === 'full')]);
    if (flatPlates.length) { const body = [...groups.values()].flat().filter((q) => !flatPlates.includes(q)); groups.set(solid, groups.get(solid)!.map((q) => (flatPlates.includes(q) ? pressed(q, body) : q))); }
    if (own || this.file.ownWheel) { this.file.ownWheel = true; const g = standIn(this.file.steer!, this.file.steerAxis!); for (const v of g.getAttribute('position').array) ring.push(v * scale); surf(g, 0.5, 0); groups.set(solid, [...(groups.get(solid) ?? []), { g, part: partsOf('steer_own', g, this.file), bit: new Uint8Array(g.index!.count / 3) }]); }
    const e = this.shape.eye; this.rim = measureRim(ring, this.shape.steer ?? [e[0], e[1] - 0.42, e[2] + 0.5], this.file.steerAxis ?? [0, 0.408, -0.913]);
    if (made) half = drawRim(made.rim, wheels.get(look.tyre)!, half, (g) => wheels.set(solid, [g]));
    const at = (mat: THREE.Material) => groups.get(mat) ?? [], all = [...groups.values()].flat(), found = mirrors(all, this.shape.eye.map((v) => v / scale), this.file.bb[3]), deep = [...found.frames, ...(plated ? [] : missing(all, this.file.bb[4])), ...[seals(at(glass), this.axis.set(0, this.shape.eye[1] / scale - 0.25, 0), detail === 'full' && slots)].filter((q) => !!q)]; if (deep.length) groups.set(solid, [...at(solid), ...deep]); if (found.glass.length) groups.set(look.rear, found.glass);
    this.mirrors = { at: found.at.map((m) => m && ([m[0].multiplyScalar(scale), m[1]] as const)), show: (t) => look.behind(t) };
    // Trucks: the file has the rim only.
    if (bald) { const g = tyreRound(bald * 0.97, tireW / 2 / tireR); half = Math.max(half, tireW / 2 / tireR); wheels.set(look.tyre, [g]); }
    // Nothing of the body where a wheel goes.
    const W = this.file.wheels, middles = WHEELS.map((k) => W[k]), solids: THREE.BufferGeometry[] = []; for (const [mat, list] of groups) if (mat !== glass && mat !== lens) for (const q of list) solids.push(q.g);
    clearWheels(solids, middles, this.file.tireR, half * this.size.x);
    { const mirror = [BITS.indexOf('mirFL') + 1, BITS.indexOf('mirFR') + 1], panels = [...groups.values()].flat().map(({ g, part, bit }) => ({ points: g.getAttribute('position').array, index: g.index!.array, part, skip: (t: number) => mirror.includes(bit[t]) })); for (const { g, bit } of [...groups.values()].flat()) { const s = g.getAttribute('surf'); if (s) bit.forEach((b, t) => { if (mirror.includes(b)) for (let i = 0; i < 3; i++) s.setW(g.index!.getX(t * 3 + i), 0); }); } look.seams.start(findSeams(panels, this.file.bb, (detail === 'full' ? 0.012 : 0.02) * Math.max(1, this.file.bb[5] / 2.7))); }
    { const g = wells(solids, middles, this.file.tireR, half * this.size.x, detail !== 'full' ? 14 : slots ? 28 : 16), n = g.index!.count / 3; groups.set(solid, [...at(solid), { g, part: new Uint8Array(n), bit: new Uint8Array(n) }]); }
    const held: Held[] = [];
    for (const [mat, list] of groups) {
      const mesh = new THREE.Mesh(merge(list.map((q) => q.g)), mat), { from, bits } = sorted(mesh.geometry, list);
      this.joined.push({ mesh, from }); if (bits.some((b) => b > 0)) held.push({ mesh, bits });
      // The cabin, lamps and trim lie inside the shadow of the body.
      mesh.castShadow = mat === paint || mat === solid || mat === look.painted(null) || mat.name === 'skin' || mat.name.startsWith('paint'); mesh.receiveShadow = mat !== glass;
      if (mat === glass) mesh.renderOrder = 1; if (mat === lens) mesh.renderOrder = 2;
      this.group.add(mesh);
    }
    for (const [mat, list] of wheels) {
      const mesh = new THREE.InstancedMesh(merge(list), mat, 4);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
      this.wheel.push(mesh); this.group.add(mesh);
    }
    this.bits = new Bits(held); this.half = half;
    this.wipers = wipers(groups.get(glass) ?? [], solid); if (this.wipers) this.group.add(this.wipers.mesh);
    // The brakes sit on the axle: they turn with the front wheels but don't roll. One shape for all four.
    for (const g of grips) {
      const w = W.fl, idx = g.index!, p = g.getAttribute('position'), mine: number[] = []; for (let t = 0; t < idx.count; t += 3) { const i = idx.getX(t); if (p.getX(i) > 0 && Math.abs(p.getZ(i) - w[2]) < this.file.tireR) mine.push(i, idx.getX(t + 1), idx.getX(t + 2)); }
      if (!mine.length) continue;
      g.setIndex(mine); g.translate(-w[0], -w[1], -w[2]);
      const mesh = new THREE.InstancedMesh(g, solid, 4); mesh.receiveShadow = true; mesh.frustumCulled = false; this.grips.push(mesh); this.group.add(mesh);
    }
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
    const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide }), metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.8, side: THREE.DoubleSide, envMap: this.look.paint.envMap });
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      const [part, kind] = o.name.split('_'), g = bake(o as THREE.Mesh, gltf.scene); this.make?.shape(g);
      const m = new THREE.Mesh(g, kind === 'paint' ? this.look.paint : kind === 'met' ? metal : cloth), h = this.file.hinge?.[part];
      if (kind === 'paint') { tint(g, WHITE); surf(g, 0.35, 0); }
      m.receiveShadow = true; m.userData.part = part;
      if (h) { m.position.set(-h[0], -h[1], -h[2]); this.hang(PARTS.indexOf(part as CarPart))?.add(m); } else this.inside.add(m);
    });
    this.group.add(this.inside);
  }

  /** Its memory back. The pictures stay with their file. */
  dispose() { this.start(null); this.group.removeFromParent(); this.group.traverse((o) => { const m = o as THREE.InstancedMesh; m.geometry?.dispose(); if (m.isInstancedMesh) m.dispose(); }); this.look.dispose(); }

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

  /** Which lamps are out: front left, front right, rear left, rear right. */
  dark(out: readonly boolean[]) { this.look.out.value.fromArray(out.map(Number)); }
  craze(bit: Bit) { this.bits.craze(bit); }
  /** A mirror, pane or bumper comes off: an object of its own in the world, or null when the car has none. Hanging, it stays with the car, one end on the road. */
  snap(bit: Bit, hang = false): THREE.Object3D | null {
    let look = this.hung.get(bit) ?? null, size = look?.userData.size as THREE.Vector3 | undefined;
    if (!look) {
      const t = this.bits.take(bit); if (!t) return null;
      look = t.look; size = t.size; look.userData.size = size; if (bit === 'bumperF' || bit === 'bumperR') this.bare(bit);
      if (hang) { const to = this.dents.count % 2 ? 1 : -1; look.rotation.z = to * Math.min(0.3, (t.middle.y - 0.2) / (size.x / 2)); look.position.y -= size.x / 2 * Math.sin(Math.abs(look.rotation.z)) * 0.55; look.rotation.y = to * 0.07; this.hung.set(bit, look); this.group.add(look); return look; }
      this.group.add(look);
    } else if (hang) return look;
    this.hung.delete(bit); look.updateWorldMatrix(true, false); look.matrixWorld.decompose(look.position, look.quaternion, look.scale); look.removeFromParent();
    look.userData.size = size!.clone().multiplyScalar(this.scale); return look;
  }

  /** Behind a bumper: a steel beam in front of the dark. Our own shape, seen only on a wreck. */
  private bare(bit: Bit) {
    let m = this.bared.get(bit);
    if (!m) {
      const bb = this.file.bb, to = bit === 'bumperF' ? 1 : -1, end = to > 0 ? bb[5] : bb[2], w = Math.min(-bb[0], bb[3]) * 2, y = bb[1] + (bb[4] - bb[1]) * 0.3;
      const beam = new THREE.BoxGeometry(w * 0.66, 0.1, 0.05).translate(0, y, end - to * 0.2), back = new THREE.BoxGeometry(w * 0.8, (bb[4] - bb[1]) * 0.27, 0.02).translate(0, y, end - to * 0.36), feet = [-1, 1].map((k) => new THREE.BoxGeometry(0.07, 0.09, 0.18).translate(k * w * 0.25, y, end - to * 0.28));
      const list = [beam, back, ...feet].map((g, i) => { g.deleteAttribute('uv'); tint(g, i === 1 ? [0.006, 0.006, 0.007] : [0.2, 0.2, 0.21]); surf(g, i === 1 ? 0.9 : 0.45, i === 1 ? 0 : 0.7); return g; });
      m = new THREE.Mesh(merge(list), this.look.solid); m.receiveShadow = true; this.bared.set(bit, m);
    }
    this.group.add(m);
  }

  /** A tyre goes flat, an axle bends, or the wheel comes off: then it is given back as an object of its own. */
  wheelOff(i: number, how: Tyre): THREE.Object3D | null {
    const was = this.tyres[i]; this.tyres[i] = how; if (how !== 'off' || was === 'off') return null;
    const g = new THREE.Group(), at = new THREE.Matrix4(); this.group.updateMatrixWorld(true);
    for (const w of this.wheel) { w.getMatrixAt(i, at); const m = new THREE.Mesh(w.geometry, w.material); m.castShadow = true; m.receiveShadow = true; g.add(m); }
    at.premultiply(this.group.matrixWorld).decompose(g.position, g.quaternion, g.scale);
    const r = this.shape.tireR; g.userData.size = new THREE.Vector3(this.half * r * 2, r * 2, r * 2); g.userData.round = true; return g;
  }

  /** As new. */
  mend() { this.dents.mend(); this.bits.mend(); this.tyres.fill('whole'); for (const m of [...this.hung.values(), ...this.bared.values()]) m.removeFromParent(); this.hung.clear(); this.lost.clear(); this.look.out.value.set(0, 0, 0, 0); this.clear(false); for (const p of PARTS) if (p !== 'steer') this.setOpen(p, 0); this.split(WHOLE); this.inside.visible = false; }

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
  clear(on: boolean) { this.glass.depthWrite = !on; this.glass.opacity = on ? 0.05 : 0.55; }

  /** drop: how far the wheel hangs below its place in the file; steer and roll in radians. */
  setWheel(i: number, key: keyof CarShape['wheels'], drop: number, steer: number, roll: number) {
    const [x, y, z] = this.shape.wheels[key], left = x > 0;
    const how = this.tyres[i], flat = how === 'flat' || how === 'bent', lean = how === 'bent' ? 0.2 : flat ? 0.03 : 0;
    // A bent axle: the wheel leans in at the top and points outwards.
    this.turn.setFromAxisAngle(CarModel.Y, steer * ARCH.steer / STEERS + (left ? 0 : Math.PI) + (how === 'bent' ? (left ? 0.16 : -0.16) : 0));
    if (lean) this.turn.multiply(this.spin.setFromAxisAngle(CarModel.Z, lean));
    this.at.set(x, y - Math.max(drop, -ARCH.up * this.scale), z).divideScalar(this.scale);
    for (const g of this.grips) { g.setMatrixAt(i, this.m.compose(this.at, this.turn, how === 'off' ? NONE : ONE)); g.instanceMatrix.needsUpdate = true; }
    this.spin.setFromAxisAngle(CarModel.X, left ? roll : -roll);
    this.m.compose(this.at, this.turn.multiply(this.spin), how === 'off' ? NONE : this.size);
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

  setPaint(color: number) { this.look.setPaint(color); }
  mirror(street: THREE.Texture) { this.look.mirror(street); }
  /** Somebody drives it: daytime lamps, or the real ones in the dark. A parked car has none on. */
  run(on: boolean) { const g = this.look.glow.value, dark = Math.min(1, INDOOR.lamps); g.x = on ? DAY + dark * 1.5 : 0; g.y = on ? 0.06 + dark * 1.1 : 0; }
  setTurn(side: number) { const t = this.look.turn.value; t.x = side > 0 ? 1 : 0; t.y = side < 0 ? 1 : 0; }
  setLamps(brake: boolean, reverse: boolean) { this.look.glow.value.z = brake ? 2.4 : 0; this.look.glow.value.w = reverse ? 1 : 0; }
}


/** Puts the triangles in the order of their part, and says where each begins and the last one ends. */
function sorted(g: THREE.BufferGeometry, lists: Piece[]): { from: number[]; bits: Uint8Array } {
  const idx = g.index!, was = idx.array.slice(), count = new Array<number>(PARTS.length + 2).fill(0), from: number[] = [0], bits = new Uint8Array(idx.count / 3);
  for (const l of lists) for (const p of l.part) count[p]++;
  for (let k = 0; k <= PARTS.length; k++) from.push(from[k] + count[k] * 3);
  const next = [...from], out = idx.clone();
  let t = 0;
  for (const l of lists) for (let q = 0; q < l.part.length; q++) { const p = l.part[q]; bits[next[p] / 3] = l.bit[q]; for (let i = 0; i < 3; i++) out.array[next[p]++] = was[t * 3 + i]; t++; }
  g.setIndex(out);
  return { from, bits };
}
