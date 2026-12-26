// Puts built tiles on screen: one mesh per surface and tile, repeated objects through PropField, distant trees as
// pictures, and the landmark with its own model.
import * as THREE from 'three';
import type { BuiltTile } from '../world/build/tile.ts';
import { ITEM, type Packed, type Surface } from '../world/build/mesh.ts';
import type { WorldIndex } from '../world/schema.gen.ts';
import { type Assets, bake } from './assets.ts';
import { type Level, PropField } from './propfield.ts';
import type { Quality } from './quality.ts';
import { bars, boards, frondPicture, shutterRibs, slats } from './drawn.ts';
import { Furniture } from './furniture.ts';
import { signs } from './signs.ts';
import { stopPictures } from './busstop.ts';
import { Surfaces } from './surfaces.ts';
import { type TreeCards, cardMesh, loadTrees, photographTrees } from './trees.ts';

/** Surfaces that lie on the ground and throw no shadow. */
const FLAT = new Set<Surface>(['ground', 'asphalt', 'paving', 'path', 'mark', 'glass', 'shop']);
/** Thin parts whose shadows cost phones more than they show. */
const SMALL = new Set<Surface>(['paint', 'shutter', 'hedge']);
const ON_WALLS = /^(kit_|door_|ac_unit)/, FENCES = /^ey_fen3_/, FLOOR = /^(manhole|drain)/;

interface View { group: THREE.Group; own: THREE.BufferGeometry[]; trees: { kind: string; list: Float32Array }[] }

export class Town {
  readonly field: PropField;
  readonly surfaces: Surfaces;
  private readonly tiles = new Map<string, View>();
  private shapes = new Map<string, Level[][]>();
  private furniture: Furniture | null = null;
  private cards: TreeCards | null = null;
  private cardMesh: THREE.InstancedMesh | null = null;
  private readonly wire = new THREE.LineBasicMaterial({ color: 0x24211d, transparent: true, opacity: 0.75 });

  constructor(private readonly scene: THREE.Scene, private readonly assets: Assets, private readonly q: Quality, private readonly index: WorldIndex) {
    this.field = new PropField(scene);
    this.surfaces = new Surfaces(assets, index.x0, index.y0, index.x1, index.y1);
    this.surround();
  }

  /** Load every model the tiles refer to. */
  async models(renderer: THREE.WebGLRenderer): Promise<void> {
    const [walls, street, trees] = await Promise.all([this.assets.model(`props/walls${this.q.suffix}.glb`), this.assets.model(`props/street${this.q.suffix}.glb`), loadTrees(this.assets, this.q, this.index.treeKinds)]);
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
    const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
    const palm = new THREE.MeshStandardMaterial({ map: frondPicture(this.q.phone), vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, alphaTest: 0.4 });
    const bush = new THREE.MeshStandardMaterial({ color: 0x4c5a34, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    const trunk = new THREE.MeshStandardMaterial({ map: this.assets.tex.bark_c, color: 0xd9c8ae, vertexColors: true, roughness: 0.95 });
    const own: Record<string, THREE.Material> = { palm_crown: palm, palm_trunk: trunk, ey_cypress: bush, ey_cypress2: bush };
    for (const [scene, base] of [[walls.scene, paint], [street.scene, metal]] as const) this.define(scene, base, own);
    for (const [kind, levels] of trees.levels) this.field.define('tree_' + kind, levels);
    this.shapes = trees.levels;
    this.cards = photographTrees(renderer, this.scene, trees.levels, this.q.treePicture);
    this.cards.material.uniforms.from.value = this.q.treeFar;
  }

  private define(scene: THREE.Group, base: THREE.Material, own: Record<string, THREE.Material>) {
    const models = new Map<string, [number, THREE.Mesh][]>();
    scene.traverse((o) => { const m = o as THREE.Mesh, k = o.name.match(/^(.*)~(\d)$/); if (m.isMesh && k) models.set(k[1], [...(models.get(k[1]) ?? []), [Number(k[2]), m]]); });
    for (const [name, list] of models) {
      const wall = ON_WALLS.test(name), fence = FENCES.test(name), reach = FLOOR.test(name) ? this.q.kits * 0.6 : wall ? this.q.kits : fence ? this.q.kits * 1.3 : this.q.props;
      const share = [0.16, 0.42, 1], used = list.sort((a, b) => a[0] - b[0]);
      const extra = name === 'bus_stop' ? stopPictures(this.q.phone) : null;
      this.field.define(name, used.map(([l, mesh], i): Level[] => {
        const g = bake(mesh);
        if (!g.hasAttribute('color')) g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(g.getAttribute('position').count * 3).fill(255), 3, true));
        const to = i === used.length - 1 ? reach : reach * share[l];
        return [{ geometry: g, material: own[name] ?? base, to, shadow: !wall && !FLOOR.test(name) && !(fence && this.q.phone) }, ...(extra ? [{ ...extra, to, shadow: false }] : [])];
      }));
    }
  }

  async landmark(): Promise<{ pos: Float32Array; idx: Uint32Array }> {
    const mark = this.index.landmarks[0], t = this.assets.tex, [g, furniture] = await Promise.all([this.assets.model(`landmarks/karaso${this.q.suffix}.glb`), Furniture.load(this.scene, this.assets)]);
    this.furniture = furniture;
    const plain = (roughness: number, more: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness, side: THREE.DoubleSide, ...more });
    const looks: Record<string, THREE.MeshStandardMaterial> = {
      metal: plain(0.45, { metalness: 0.3 }), paint: plain(0.75), slab: plain(0.75), wood: plain(0.65), slat: slats(), bars: plain(0.6, { map: bars(), transparent: true, depthWrite: false }), boards: plain(0.65, { map: boards() }), shutter: plain(0.5, { map: shutterRibs(), metalness: 0.25 }), shop: plain(0.4),
      glass: plain(0.05, { color: 0x36424a, transparent: true, opacity: 0.5, envMapIntensity: 1.3, depthWrite: false }), rooms: plain(0.4, { map: t.rooms, emissiveMap: t.rooms, emissive: 0xffffff, emissiveIntensity: 0.45 }),
    };
    g.scene.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const kind = m.name.split('~')[0]; m.material = looks[kind]; m.castShadow = kind !== 'glass' && kind !== 'rooms' && kind !== 'bars' && !(this.q.phone && /^(metal|paint)/.test(m.name)); m.receiveShadow = true; });
    g.scene.position.set(mark.at[0], mark.at[2], -mark.at[1]);
    g.scene.updateMatrixWorld(true);
    this.scene.add(g.scene);
    // Solid copy: everything but the thin decoration.
    const pos: number[] = [], idx: number[] = [], v = new THREE.Vector3();
    g.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || /^(rooms|metal)/.test(m.name)) return;
      const p = m.geometry.getAttribute('position'), base = pos.length / 3;
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); pos.push(v.x, v.y, v.z); }
      for (const k of m.geometry.index!.array) idx.push(base + k);
    });
    this.pit(mark, pos, idx);
    return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
  }

  /** Floor and side walls of the sunken courtyard, which the model leaves open. */
  private pit(mark: WorldIndex['landmarks'][0], pos: number[], idx: number[]) {
    const ring = mark.pit.map(([x, y]) => new THREE.Vector2(x, y)), low = mark.pitFloor, top = mark.street + 0.02, p: number[] = [], k: number[] = [];
    const quad = (a: THREE.Vector2, b: THREE.Vector2) => { const n = p.length / 3; for (const [v, h] of [[a, low], [b, low], [b, top], [a, top]] as const) p.push(v.x, h, -v.y); k.push(n, n + 1, n + 2, n, n + 2, n + 3); };
    ring.forEach((a, i) => quad(a, ring[(i + 1) % ring.length]));
    const base = p.length / 3;
    for (const v of ring) p.push(v.x, low, -v.y);
    for (const f of THREE.ShapeUtils.triangulateShape(ring, [])) k.push(...f.map((i) => base + i));
    const flat = new THREE.BufferGeometry(); flat.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); flat.setIndex(k);
    const g = flat.toNonIndexed(); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xcfc6b4, roughness: 0.85, side: THREE.DoubleSide }));
    mesh.receiveShadow = true; this.scene.add(mesh);
    const at = pos.length / 3; for (const v of p) pos.push(v); for (const i of k) idx.push(at + i);
  }

  add(t: BuiltTile) {
    const group = new THREE.Group(), own: THREE.BufferGeometry[] = [], half = t.size / 2;
    for (const [surface, p] of t.meshes) {
      if (!p.idx.length) continue;
      const mesh = new THREE.Mesh(geometry(p), this.surfaces.material[surface]);
      mesh.castShadow = !FLAT.has(surface) && !(this.q.phone && SMALL.has(surface)); mesh.receiveShadow = true; mesh.name = surface;
      mesh.matrixAutoUpdate = false;
      group.add(mesh); own.push(mesh.geometry);
    }
    const sign = signs(t.shops, this.q.phone);
    if (sign) { group.add(sign); own.push(sign.geometry); }
    if (t.wires.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(t.wires, 3));
      group.add(new THREE.LineSegments(g, this.wire)); own.push(g);
    }
    group.name = t.key; group.position.y = 0; group.userData.centre = [t.x0 + half, t.y0 + half];
    this.surfaces.setCover(t.x0, t.y0, t.cover.n, t.cover.rgba);
    for (const [name, list] of t.items) this.field.add(t.key, name, list);
    this.tiles.set(t.key, { group, own, trees: t.items.filter(([n]) => n.startsWith('tree_')).map(([n, list]) => ({ kind: n.slice(5), list })) });
    this.scene.add(group);
    this.plantCards();
  }

  drop(key: string) {
    const v = this.tiles.get(key);
    if (!v) return;
    this.scene.remove(v.group); v.own.forEach((g) => g.dispose()); this.tiles.delete(key); this.field.remove(key); this.plantCards();
  }

  /** Everything of the built tiles that covers the ground, for the grass. */
  grounds(): THREE.Mesh[] { return [...this.tiles.values()].flatMap((v) => v.group.children.filter((o): o is THREE.Mesh => (o as THREE.Mesh).isMesh && !!o.name)); }

  /** The simplest shapes of all trees, for the shadow map of the whole area. */
  treeShapes(into: THREE.Group) {
    for (const o of [...into.children]) { into.remove(o); (o as THREE.InstancedMesh).dispose(); }
    const lists = new Map<string, Float32Array[]>(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (const v of this.tiles.values()) for (const t of v.trees) lists.set(t.kind, [...(lists.get(t.kind) ?? []), t.list]);
    for (const [kind, all] of lists) for (const part of this.shapes.get(kind)!.at(-1)!) {
      const count = all.reduce((k, l) => k + l.length / ITEM, 0), mesh = new THREE.InstancedMesh(part.geometry, part.material, count);
      let n = 0;
      for (const l of all) for (let i = 0; i < l.length; i += ITEM) mesh.setMatrixAt(n++, m.compose(p.set(l[i], l[i + 1], l[i + 2]), q.setFromAxisAngle(up, l[i + 3]), s.set(l[i + 4], l[i + 5], l[i + 6])));
      mesh.castShadow = true; mesh.frustumCulled = false; into.add(mesh);
    }
  }

  update(camera: THREE.PerspectiveCamera, look: THREE.Vector3, dt: number) { this.field.update(camera, look); this.furniture?.update(dt, camera.position); }

  private plantCards() {
    if (!this.cards) return;
    if (this.cardMesh) { this.scene.remove(this.cardMesh); this.cardMesh.geometry.dispose(); this.cardMesh.dispose(); }
    const list = [...this.tiles.values()].flatMap((v) => v.trees.flatMap(({ kind, list: l }) => Array.from({ length: l.length / ITEM }, (_, i) => {
      const o = i * ITEM;
      return { kind, x: l[o], y: l[o + 1], z: l[o + 2], w: l[o + 4], h: l[o + 5], tone: 0.88 + ((l[o] * 7.3) % 1) * 0.24 };
    })));
    this.cardMesh = list.length ? cardMesh(this.cards, list) : null;
    if (this.cardMesh) this.scene.add(this.cardMesh);
  }

  /** Plain land under and around the part of the town that exists, so the world doesn't end in the sky. */
  private surround() {
    const { x0, y0, x1, y1 } = this.index, g = new THREE.RingGeometry(1, 3200, 48, 1).rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x8c9476, roughness: 1 }));
    mesh.position.set((x0 + x1) / 2, this.index.landmarks[0].street - 9, -(y0 + y1) / 2);
    this.scene.add(mesh);
  }
}

function geometry(p: Packed): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(p.nrm, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(p.col, 4, true));
  if (p.uv) g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2));
  g.setIndex(new THREE.BufferAttribute(p.idx, 1));
  g.computeBoundingSphere();
  return g;
}
