// Walking into houses: the front door opens for somebody who comes up to it, and the rooms behind it are built when he is near.
import type * as Rapier from '@dimforge/rapier3d';
import * as THREE from 'three';
import { Patch, leaf } from '../render/doorway.ts';
import { LIGHT } from '../render/light.ts';
import { LIT } from '../render/lit.ts';
import type { RoomView, Rooms } from '../render/rooms.ts';
import type { Town } from '../render/town.ts';
import type { Physics } from '../world/physics.ts';
import { type BuiltHome, type Home, pointInRing } from '../world/query.ts';

/** Metres at which the rooms are built, the door can be reached, opens for who walks into it and shuts behind who has left, how close is too close to shut it, and where the rooms are forgotten; seconds the door takes; how far it opens. */
export const DOOR = { build: 15, reach: 3, open: 1.4, shut: 6, body: 0.75, forget: 30, time: 0.55, wide: 1.75, high: 2.1, width: 1.0 };

interface Entry { key: string; h: Home; shut: Rapier.Collider; ring: [number, number][] }
interface Live extends Entry { view: RoomView; built: BuiltHome; walls: Rapier.Collider; hang: ReturnType<typeof leaf> | null; item: { l: Float32Array; i: number; y: number } | null; patch: Patch; /** For the branches of trees: LIT.uHouse and uHouseSize. */ house: THREE.Vector4; size: THREE.Vector4; stand: Rapier.Collider | null; /** Room enough behind the door to walk round its leaf; in a narrow hall one pushes past it. */ wide: boolean; turn: number; open: boolean; /** Shut by hand. */ held: boolean }

const HANDLE = new THREE.Vector3();

export class Homes {
  private readonly entries = new Map<string, Entry[]>();
  private live: Live | null = null;
  private asked: Entry | null = null;
  private wait = 0;
  private looked = 0;
  /** The house the player is in. */
  within: Home | null = null;
  /** The front door that can be reached from here, and whether it stands open. */
  door: { at: THREE.Vector3; open: boolean } | null = null;
  /** The player came in, or went out. */
  onStep: (inside: boolean) => void = () => {};
  constructor(private readonly physics: Physics, private readonly town: Town, private readonly rooms: Rooms, private readonly scene: THREE.Scene, private readonly build: (h: Home) => Promise<BuiltHome | null>) {}

  add(key: string, homes: Home[]) {
    const { R, world } = this.physics;
    this.entries.set(key, homes.map((h) => {
      const turn = Math.atan2(h.nx, -h.ny) / 2;
      const shut = world.createCollider(R.ColliderDesc.cuboid(DOOR.width / 2, DOOR.high / 2, 0.06).setTranslation(h.x, h.base + DOOR.high / 2, -h.y).setRotation({ x: 0, y: Math.sin(turn), z: 0, w: Math.cos(turn) }));
      return { key, h, shut, ring: h.ring };
    }));
  }
  drop(key: string) { if (this.live?.key === key) this.forget(true); if (this.asked?.key === key) this.asked = null; for (const e of this.entries.get(key) ?? []) this.physics.world.removeCollider(e.shut, false); this.entries.delete(key); }

  get state() { return { ready: this.live?.h.id ?? null, turn: this.live?.turn ?? 0, rooms: this.live?.built.rooms ?? [] }; }
  /** For tests: the houses that can be entered now. */
  *all(): Generator<Home> { for (const l of this.entries.values()) for (const e of l) yield e.h; }

  update(dt: number, at: THREE.Vector3, eye: THREE.Vector3, walking: boolean) {
    if ((this.wait -= dt) < 0) { this.wait = 0.25; this.search(at, walking); }
    const v = this.live, inside = !!v && walking && at.y > v.h.base - 0.6 && at.y < v.h.top + 1 && pointInRing(at.x, -at.z, v.ring);
    if (inside !== !!this.within) { this.within = inside ? v!.h : null; this.onStep(inside); }
    this.door = null; if (!v) return;
    const away = Math.hypot(at.x - v.h.x, at.z + v.h.y), level = Math.abs(at.y - v.h.base) < 2.2;
    // Shut by hand it stays shut until he has stepped back from it.
    if (v.held && away > DOOR.open + 0.4) v.held = false;
    v.open = walking && (level || inside) && away < (v.open ? inside ? Infinity : DOOR.shut : v.held ? 0 : DOOR.open);
    this.door = walking && level && away < DOOR.reach && this.free(v, away) ? { at: HANDLE.set(v.h.x, v.h.base + 1.05, -v.h.y), open: v.open } : null;
    const turn = THREE.MathUtils.clamp(v.turn + (v.open ? dt : -dt) / DOOR.time, 0, 1);
    if (turn !== v.turn) this.swing(v, turn);
    v.view.group.visible = inside || turn > 0;
    if (!v.view.group.visible) { LIT.uHouseSize.value.x = 0; return; }
    LIT.uHouse.value.copy(v.house); LIT.uHouseSize.value.copy(v.size);
    if ((this.looked -= dt) < 0) { this.looked = 1; sunny(this.physics, v.view); }
    this.rooms.update(v.view, eye, inside ? at : null);
  }

  /** Nobody shuts a door on himself. */
  private free(v: Live, away: number) { return !v.open || away > DOOR.body; }
  /** Open or shut the door one stands at. */
  toggle() { const v = this.live; if (!v || !this.door) return; v.held = v.open; v.open = !v.open; }

  private search(at: THREE.Vector3, walking: boolean) {
    const v = this.live;
    if (v && !this.within && Math.hypot(at.x - v.h.x, at.z + v.h.y) > DOOR.forget) this.forget(false);
    if (!walking || this.within || this.asked || (this.live?.turn ?? 0) > 0) return;
    let best: Entry | null = null, near = DOOR.build;
    for (const l of this.entries.values()) for (const e of l) { const d = Math.hypot(at.x - e.h.x, at.z + e.h.y); if (d < near && Math.abs(at.y - e.h.base) < 6) { near = d; best = e; } }
    if (!best || best.h.id === this.live?.h.id) return;
    const e = (this.asked = best);
    void this.build(e.h).then((b) => { if (this.asked !== e) return; this.asked = null; if (b) this.ready(e, b); });
  }

  private ready(e: Entry, built: BuiltHome) {
    this.forget(false);
    const { h } = e, group = this.town.group(e.key); if (!group) return;
    let item: Live['item'] = null, hang: Live['hang'] = null;
    this.town.field.near({ [h.leaf]: 1 }, h.x, -h.y, 0.35, (name, l, i) => { if (hang || Math.abs(l[i + 1] - h.base) > 0.5) return; const y = l[i + 1], t = this.town.field.take(name, l, i); this.town.field.move(l, i, y); if (t) { item = { l, i, y }; hang = leaf(t); } });
    this.live = { ...e, ...outline(h), built, view: this.rooms.add(built), walls: this.physics.mesh(built.solid.pos, built.solid.idx), hang, item, stand: null, wide: false, turn: 0, open: false, held: false, patch: new Patch(group, h.x, h.base, -h.y, h.nx, -h.ny, DOOR.width, DOOR.high) };
    this.looked = 0;
    this.live.wide = this.physics.ray({ x: h.x - h.nx * 0.4, y: h.base + 1.2, z: -h.y + h.ny * 0.4 }, { x: -h.nx, y: 0, z: h.ny }, 2.2) === null;
  }

  /** Turn the door: at its first move the leaf of the street gives way to one on a hinge, and the wall behind it opens. */
  private swing(v: Live, turn: number) {
    const { world, R } = this.physics;
    if (v.turn === 0) { if (v.item) this.town.field.move(v.item.l, v.item.i, -9999); if (v.hang) this.scene.add(v.hang.pivot); v.patch.open(true); }
    v.turn = turn;
    const k = turn * turn * (3 - 2 * turn); if (v.hang) v.hang.pivot.children[0].rotation.y = k * DOOR.wide;
    v.shut.setEnabled(turn < 0.45);
    if (turn > 0.95 && !v.stand && v.hang && v.wide) {
      const p = v.hang.pivot.position, way = new THREE.Euler().setFromQuaternion(v.hang.pivot.quaternion, 'YXZ').y + DOOR.wide, l = DOOR.width / 2;
      v.stand = world.createCollider(R.ColliderDesc.cuboid(l - 0.1, DOOR.high / 2, 0.03).setTranslation(p.x + Math.cos(way) * (l + 0.1), v.h.base + DOOR.high / 2, p.z - Math.sin(way) * (l + 0.1)).setRotation({ x: 0, y: Math.sin(way / 2), z: 0, w: Math.cos(way / 2) }));
    } else if (turn < 0.95 && v.stand) { world.removeCollider(v.stand, false); v.stand = null; }
    if (turn === 0) this.closed(v);
  }
  private closed(v: Live) { if (v.item) this.town.field.move(v.item.l, v.item.i, v.item.y); v.hang?.pivot.removeFromParent(); v.patch.open(false); }

  private forget(gone: boolean) {
    const v = this.live; if (!v) return;
    this.live = null; LIT.uHouseSize.value.x = 0;
    if (v.stand) this.physics.world.removeCollider(v.stand, false);
    if (v.turn > 0 && !gone) this.closed(v); else v.hang?.pivot.removeFromParent();
    v.shut.setEnabled(true); v.hang?.dispose(); v.view.dispose(); this.physics.world.removeCollider(v.walls, false);
    if (this.within) { this.within = null; this.onStep(false); }
  }
}

/** Which windows the sun reaches: not those behind another house. */
export function sunny(physics: Physics, view: RoomView) {
  const w = view.suns, d = LIGHT.toSun, from = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < w.length / 9; i++) {
    const o = i * 9;
    if (!w[o + 3] && !w[o + 4]) { from.x = w[o]; from.y = w[o + 1] + 4.5; from.z = w[o + 2]; view.open[i] = d.y > 0.05 && physics.ray(from, d, 60) === null ? 1 : 0; continue; }
    if (w[o + 3] * d.x + w[o + 4] * d.z > -0.03) { view.open[i] = 0; continue; }
    from.x = w[o] - w[o + 3] * 0.6; from.y = w[o + 1]; from.z = w[o + 2] - w[o + 4] * 0.6;
    view.open[i] = physics.ray(from, d, 60) === null ? 1 : 0;
  }
}

/** The box round a house, turned like its front door. */
export function outline(h: Home): { house: THREE.Vector4; size: THREE.Vector4 } {
  const ax = h.nx, az = -h.ny; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
  for (const [x, y] of h.ring) { const a = x * ax - y * az, b = -x * az - y * ax; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
  const a = (a0 + a1) / 2, b = (b0 + b1) / 2;
  return { house: new THREE.Vector4(a * ax - b * az, a * az + b * ax, ax, az), size: new THREE.Vector4((a1 - a0) / 2, (b1 - b0) / 2, h.base, h.top) };
}
