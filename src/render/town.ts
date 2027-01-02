// Puts built tiles on screen: one mesh per surface and tile, repeated objects through PropField, and
// the landmark with its own model. The distant copy of the town is in far.ts.
import * as THREE from 'three';
import { onlyShade } from './uses.ts';
import { MIRROR_LAYER } from './mirror.ts';
import type { BuiltFar } from '../world/build/far.ts';
import type { BuiltTile } from '../world/build/tile.ts';
import type { Packed, Surface } from '../world/build/mesh.ts';
import type { WorldIndex } from '../world/schema.gen.ts';
import type { Border } from './border.ts';
import { type Assets, bake } from './assets.ts';
import { type Level, PropField } from './propfield.ts';
import type { Quality } from './quality.ts';
import { bars, boards, frondPicture, shopRoom, shutterRibs, slats } from './drawn.ts';
import { FarTown, Loaded } from './far.ts';
import { HEDGE_BAY } from '../world/build/fence.ts';
import { hedgeLevels } from './hedge.ts';
import { Furniture } from './furniture.ts';
import { TONE } from './glow.ts';
import { loadExtras } from './extras.ts';
import { FENCE_PANELS } from './fencepanels.ts';
import { Flags } from './flags.ts';
import { LAMPPOSTS } from './lampposts.ts';
import { plates, signs, streetNames } from './signs.ts';
import { stopPictures } from './busstop.ts';
import { Surfaces, shopLight } from './surfaces.ts';
import { type TreeCards, type Year, growTrees, photographTrees } from './trees.ts';

/** Surfaces that lie on the ground and throw no shadow. */
const FLAT = new Set<Surface>(['ground', 'asphalt', 'paving', 'path', 'mark', 'crack']);
/** Thin parts whose shadows cost phones more than they show. */
const SMALL = new Set<Surface>(['glass', 'shop', 'paint', 'shutter', 'hedge', 'plaster', 'stone', 'wood', 'brick']);
/** What cars mirror: the large, still parts. */
const MIRRORED = new Set<Surface>(['ground', 'asphalt', 'paving', 'path', 'plaster', 'stone', 'glass', 'roof', 'brick']);
/** Of these the shadow of a whole tile is one sheet when draws are joined. */
const SHEETED = new Set<Surface>(['glass', 'shop', 'shutter', 'plaster', 'stone']);
const ON_WALLS = /^(kit_|door_|ac_unit)/, FENCES = /^ey_fen3_/, FLOOR = /^(manhole|drain)/;
/** Kinds that stand in rows are drawn by kind; everything else together in one call. */
/** Metres of wire that move when a power pole does. */
const SPAN = 24;
const ROWS = /^(ey_fen3_|guard_rail|hoop_rail|lamp_|palm_|ey_cypress|bus_stop|solar_heater)/;

/** Seen from higher up, wires are only black scratches over the streets. */
const WIRES = 90;
/** Metres from which road cracks and street-name boards are drawn. */
const CRACKS = 40, NAMES = 60, PLATES = 25;

interface View { group: THREE.Group; goods?: THREE.Mesh; cracks?: THREE.Object3D; names?: THREE.Object3D; plates?: THREE.Object3D; wires?: THREE.LineSegments; /** Height of its ground, metres. */ low: number; own: { dispose(): void }[]; bays: Float32Array; things: Float32Array; /** Boards that are lamps: x, y, z, how much they shine and their colour, seven numbers each. */ glows: number[]; panes: Float32Array; x0: number; y0: number }

/** A strong lamp is turned to the pavement: the middle of its light lies some metres before the wall. */
const ahead = (lit: number) => 0.6 + 2.6 * Math.min(1, lit);
/** The light of a board: white, unless it is yellow, pink or red; then a pale shade of that. */
const light = (c: string) => { const k = new THREE.Color(c), { r, g, b } = k; if (b > r * 0.8 && g > r * 0.9) return TONE.white.toArray(); return k.multiplyScalar(1 / Math.max(r, g, b, 0.01)).lerp(TONE.white, 0.4).toArray(); };

export class Town {
  readonly field: PropField;
  readonly surfaces: Surfaces;
  private readonly tiles = new Map<string, View>();
  private readonly together = new Map<string, THREE.Material>();
  private shapes = new Map<string, Level[][]>();
  private furniture: Furniture | null = null;
  /** The Karaso centre, once landmark() is done. */
  centre = new THREE.Object3D();
  cards!: TreeCards;
  private year!: Year;
  readonly loaded: Loaded;
  private readonly wire = new THREE.LineBasicMaterial({ color: 0x24211d, transparent: true, opacity: 0.75 });

  private readonly flags = new Flags();
  constructor(private readonly scene: THREE.Scene, private readonly assets: Assets, private readonly q: Quality, private readonly index: WorldIndex, private readonly border: Border) {
    this.field = new PropField(scene, q.shadow.radius * 1.62, q.joined);
    this.surfaces = new Surfaces(assets, !q.phone);
    this.loaded = new Loaded(index);
  }

  /** Load every model the tiles refer to. */
  async models(renderer: THREE.WebGLRenderer, day: number): Promise<void> {
    const [walls, street] = await Promise.all([this.assets.model(`props/walls${this.q.suffix}.glb`), this.assets.model(`props/street${this.q.suffix}.glb`)]), trees = growTrees(this.assets, this.q, this.index.treeKinds);
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
    const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
    const palm = new THREE.MeshStandardMaterial({ map: frondPicture(this.q.phone), vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, alphaTest: 0.4 });
    const bush = new THREE.MeshStandardMaterial({ color: 0x4c5a34, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    const trunk = new THREE.MeshStandardMaterial({ map: this.assets.tex.bark_c, color: 0xd9c8ae, vertexColors: true, roughness: 0.95 });
    const own: Record<string, THREE.Material> = { palm_crown: palm, palm_trunk: trunk, ey_cypress: bush, ey_cypress2: bush };
    for (const [scene, base] of [[walls.scene, paint], [street.scene, metal]] as const) this.define(scene, base, own);
    // Made in code, nothing to download: two kinds of lamp, and mats and pickets for garden walls.
    const made = (list: Record<string, [THREE.BufferGeometry, THREE.BufferGeometry]>, material: THREE.Material, reach: number, shadow: boolean) => { for (const [name, [near, far]] of Object.entries(list)) this.field.define(name, [{ geometry: near, material, to: reach * (this.q.joined ? 0.3 : 0.25), shadow }, { geometry: far, material, to: reach, shadow }].slice(this.q.phone ? 1 : 0).map((l) => [l])); };
    made(LAMPPOSTS, metal, this.q.props, true); made(FENCE_PANELS, paint, this.q.kits * 1.3, !this.q.phone);
    this.year = trees.year; trees.year.dress(day);
    for (const [kind, levels] of trees.levels) this.field.define('tree_' + kind, levels);
    this.field.define('hedge_leaves', hedgeLevels(trees.leaf, this.q, HEDGE_BAY));
    this.shapes = trees.levels;
    this.cards = photographTrees(renderer, this.scene, trees.levels, this.q.treePicture, this.loaded, this.border);
    this.cards.material.uniforms.from.value = this.q.treeFar;
  }

  /** Another day of the year: the trees that change get other crowns, and their pictures are taken again. The light must be that of the morning. */
  onDay(day: number) { const kinds = this.year.dress(day); for (const k of kinds) this.field.redefine('tree_' + k, this.shapes.get(k)!); this.cards.retake(kinds); }

  /** The distant copy of the whole town. Call after models(). */
  far(built: BuiltFar, picture: THREE.Texture): FarTown { return new FarTown(this.scene, built, this.index, this.loaded, picture, this.cards, this.shapes, this.q.town); }

  /** Plants, poles, wall parts and road cracks. The game runs without them until they are here. */
  extras(): Promise<void> { return loadExtras(this.assets, this.field, this.q, this.surfaces.material.crack); }

  private define(scene: THREE.Group, base: THREE.Material, own: Record<string, THREE.Material>) {
    const models = new Map<string, [number, THREE.Mesh][]>();
    scene.traverse((o) => { const m = o as THREE.Mesh, k = o.name.match(/^(.*)~(\d)$/); if (m.isMesh && k) models.set(k[1], [...(models.get(k[1]) ?? []), [Number(k[2]), m]]); });
    for (const [name, list] of models) {
      const wall = ON_WALLS.test(name), fence = FENCES.test(name), reach = FLOOR.test(name) ? this.q.kits * 0.6 : wall ? this.q.kits : fence ? this.q.kits * 1.3 : this.q.props;
      // Joined draws: two versions are enough where nobody sees the third.
      const two = wall || fence || /^(solar_heater|lamp_|hoop_)/.test(name);
      const share = /^palm/.test(name) ? [0.16, 0.8, 1] : [0.16, 0.42, 1], all = list.sort((a, b) => a[0] - b[0]), used = this.q.phone && /^door_/.test(name) ? all.slice(-1) : this.q.joined && two && all.length > 2 ? all.filter((_, i) => i !== 1) : all;
      const few = ROWS.test(name) ? undefined : wall ? 'kits' : 'street', shared = own[name] ?? (few ? this.few(few, base) : base);
      const extra = name === 'bus_stop' ? stopPictures(this.q.phone) : null;
      this.field.define(name, used.map(([l, mesh], i): Level[] => {
        const g = bake(mesh);
        if (!g.hasAttribute('color')) g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(g.getAttribute('position').count * 3).fill(255), 3, true));
        const to = i === used.length - 1 ? reach : reach * (this.q.joined && two ? 0.3 : share[l]);
        return [{ geometry: g, material: shared, to, shadow: !wall && !FLOOR.test(name) && !(fence && this.q.phone) }, ...(extra ? [{ ...extra, to, shadow: false }] : [])];
      }), few);
    }
  }

  /** Models drawn together have a material of their own: switching one between both ways of drawing costs time in every frame. */
  private few(family: string, base: THREE.Material): THREE.Material {
    let m = this.together.get(family);
    if (!m) this.together.set(family, (m = base.clone()));
    return m;
  }

  async landmark(): Promise<{ pos: Float32Array; idx: Uint32Array }> {
    const mark = this.index.landmarks[0], t = this.assets.tex, [g, furniture] = await Promise.all([this.assets.model(`landmarks/karaso${this.q.suffix}.glb`), Furniture.load(this.scene, this.assets)]);
    this.furniture = furniture;
    const plain = (roughness: number, more: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness, side: THREE.DoubleSide, ...more });
    const room = shopRoom(this.q.phone);
    const looks: Record<string, THREE.MeshStandardMaterial> = {
      metal: plain(0.45, { metalness: 0.3 }), paint: plain(0.75), slab: plain(0.75), wood: plain(0.65), slat: slats(), bars: plain(0.6, { map: bars(), transparent: true, depthWrite: false }), boards: plain(0.65, { map: boards() }), shutter: plain(0.5, { map: shutterRibs(), metalness: 0.25 }), shop: plain(0.6, { map: room, emissiveMap: room, emissive: 0xffffff, emissiveIntensity: 0.4, envMapIntensity: 0.4 }),
      glass: plain(0.05, { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4, color: 0x36424a, transparent: true, opacity: 0.5, envMapIntensity: 1.3, depthWrite: false }), rooms: plain(0.4, { map: t.rooms, emissiveMap: t.rooms, emissive: 0xffffff }),
    };
    shopLight(looks.rooms);
    g.scene.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const kind = m.name.split('~')[0]; m.visible = kind !== 'ramp'; m.material = looks[kind] ?? looks.paint; m.castShadow = kind !== 'glass' && kind !== 'rooms' && kind !== 'bars' && !(this.q.phone && /^(metal|paint)/.test(m.name)); m.receiveShadow = true; });
    g.scene.position.set(mark.at[0], mark.at[2], -mark.at[1]);
    g.scene.updateMatrixWorld(true);
    this.scene.add(g.scene); this.centre = g.scene;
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
    const group = new THREE.Group(), own: { dispose(): void }[] = [], half = t.size / 2;
    for (const [surface, p] of t.meshes) {
      if (!p.idx.length) continue;
      const mesh = new THREE.Mesh(geometry(p), this.surfaces.material[surface]);
      // panes throw a shadow too, or the sun would shine out through the windows on the far side of a house
      mesh.castShadow = !FLAT.has(surface) && !(this.q.phone && SMALL.has(surface)) && !(this.q.joined && SHEETED.has(surface)); mesh.receiveShadow = true; mesh.name = surface; if (MIRRORED.has(surface)) mesh.layers.enable(MIRROR_LAYER);
      mesh.matrixAutoUpdate = false;
      group.add(mesh); own.push(mesh.geometry);
    }
    if (this.q.phone || this.q.joined) { const s = sheets(t.shade); group.add(s); own.push(s.geometry); }
    for (const lamp of [false, true]) { const sign = signs(t.shops, this.q.phone, lamp); if (sign) { group.add(sign); own.push(...parts(sign)); } }
    if (t.goods) { const g = new THREE.Mesh(geometry(t.goods), this.surfaces.material.paint); g.geometry.computeBoundingBox(); g.castShadow = !this.q.phone; g.receiveShadow = true; g.name = 'goods'; group.add(g); own.push(g.geometry); }
    const names = streetNames(t.names, this.q.phone);
    if (names) { group.add(names); own.push(...parts(names)); }
    const numbers = plates(t.plates, this.q.phone);
    if (numbers) { group.add(numbers); own.push(...parts(numbers)); }
    const cloth = this.flags.mesh(t.flags);
    if (cloth) { group.add(cloth); own.push(cloth.geometry); }
    let wires: THREE.LineSegments | undefined;
    if (t.wires.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(t.wires, 3));
      wires = new THREE.LineSegments(g, this.wire); group.add(wires); own.push(g);
    }
    group.name = t.key; group.position.y = 0; group.userData.centre = [t.x0 + half, t.y0 + half];
    this.surfaces.setCover(t.x0, t.y0, t.cover.n, t.cover.rgba);
    for (const [name, list] of t.items) { this.field.add(t.key, name, list); if (this.q.phone && name === 'bush') this.field.add(t.key, 'coat_any', list); }
    this.tiles.set(t.key, { group, cracks: group.getObjectByName('crack'), goods: group.getObjectByName('goods') as THREE.Mesh | undefined, names: names ?? undefined, plates: numbers ?? undefined, wires, low: t.solid[0]?.pos[1] ?? 0, own, bays: t.bays, things: t.things, glows: t.shops.flatMap((s) => (s.lit ? [s.x + s.nx * ahead(s.lit), s.z, -(s.y + s.ny * ahead(s.lit)), s.lit, ...light(s.bg || s.fg)] : [])), panes: t.panes, x0: t.x0, y0: t.y0 });
    this.scene.add(group);
    this.loaded.set(t.x0, t.y0, true);
  }

  /** For the maps: nothing that stands outside the border. */
  onlyInside(on: boolean) { this.field.only(on ? this.inside : null); this.cards.material.uniforms.inside.value = on ? 1 : 0; }
  private readonly inside = (x: number, z: number) => this.border.outside(x, z) < 0;

  drop(key: string) {
    const v = this.tiles.get(key);
    if (!v) return;
    this.onDrop(key); this.scene.remove(v.group); v.own.forEach((g) => g.dispose()); this.tiles.delete(key); this.field.remove(key); this.loaded.set(v.x0, v.y0, false);
  }

  /** The top of a power pole moved: the wires that hang on it go along, less and less towards the next pole. */
  sag(x: number, y: number, z: number, dx: number, dy: number, dz: number) {
    for (const t of this.tiles.values()) {
      const at = t.wires?.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
      if (!at) continue;
      const p = at.array; let any = false;
      for (let i = 0; i < p.length; i += 3) {
        const d = Math.hypot(p[i] - x, p[i + 2] - z);
        if (d > SPAN || Math.abs(p[i + 1] - y) > 4) continue;
        const k = (1 - d / SPAN) ** 2; p[i] += dx * k; p[i + 1] += dy * k; p[i + 2] += dz * k; any = true;
      }
      if (any) at.needsUpdate = true;
    }
  }

  /** Told when a tile is taken down: what was broken in it goes too. */
  onDrop: (key: string) => void = () => {};
  /** The built tiles, for what breaks in them. */
  *stretches(): Generator<{ key: string; bays: Float32Array; things: Float32Array; group: THREE.Group; x0: number; y0: number }> { for (const [key, v] of this.tiles) yield { key, bays: v.bays, things: v.things, group: v.group, x0: v.x0, y0: v.y0 }; }
  /** What the lit boards of the shops shine on is for the lamps to draw. */
  *glows(): Generator<number[]> { for (const v of this.tiles.values()) if (v.glows.length) yield v.glows; }
  /** The windows near the ground, for the same. */
  *windows(): Generator<Float32Array> { for (const v of this.tiles.values()) if (v.panes.length) yield v.panes; }
  get size() { return this.index.size; }
  group(key: string) { return this.tiles.get(key)?.group ?? null; }
  get masonry() { return this.surfaces.material.plaster; }

  /** Everything of the built tiles that covers the ground, for the grass. */
  grounds(): THREE.Mesh[] { return [...this.tiles.values()].flatMap((v) => v.group.children.filter((o): o is THREE.Mesh => (o as THREE.Mesh).isMesh && !!o.name)); }

  update(camera: THREE.PerspectiveCamera, look: THREE.Vector3, dt: number) {
    this.field.update(camera, look);
    // From the next tile on cracks are thinner than a pixel and names too small to read.
    const { x, y, z } = camera.position, size = this.index.size;
    for (const t of this.tiles.values()) {
      const away = Math.hypot(Math.max(t.x0 - x, 0, x - t.x0 - size), Math.max(t.y0 + z, 0, -z - t.y0 - size), Math.max(0, y - t.low - 20));
      if (t.wires) t.wires.visible = y - t.low < WIRES;
      if (t.cracks) t.cracks.visible = away < CRACKS;
      if (t.names) t.names.visible = away < NAMES;
      if (t.plates) t.plates.visible = away < PLATES;
      if (t.goods) t.goods.visible = t.goods.geometry.boundingBox!.distanceToPoint(camera.position) < this.q.props;
    }
    this.flags.update(dt);
    this.furniture?.update(dt, camera);
  }
}

/** What a mesh with a picture of its own leaves on the graphics card. */
function parts(mesh: THREE.Mesh): { dispose(): void }[] {
  const m = mesh.material as THREE.MeshStandardMaterial;
  return [mesh.geometry, m, ...(m.map ? [m.map] : [])];
}

/** The walls of a tile as they are drawn into the shadow map, and nowhere else. */
function sheets(p: BuiltTile['shade']): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); g.setIndex(new THREE.BufferAttribute(p.idx, 1)); g.computeBoundingSphere();
  const mesh = new THREE.InstancedMesh(g, SHEET, 1);
  mesh.setMatrixAt(0, new THREE.Matrix4()); mesh.boundingSphere = g.boundingSphere; onlyShade(mesh);
  return mesh;
}
const SHEET = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });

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
