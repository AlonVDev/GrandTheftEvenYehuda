// Shops one can walk into. The one shop near the player is real: the town's wall is opened there, its room is built, and somebody serves. All others keep their picture.
import * as THREE from 'three';
import facts from '../../data/facts/shoprooms.json';
import { Carved } from '../render/carve.ts';
import { LIT } from '../render/lit.ts';
import type { RoomView, Rooms } from '../render/rooms.ts';
import { ShopFront } from '../render/shopfront.ts';
import type { Town } from '../render/town.ts';
import type { Box } from '../world/cut.ts';
import type { Physics } from '../world/physics.ts';
import { type BuiltHome, type Home, pointInRing } from '../world/query.ts';
import { type Layout, type ShopRoom, layout } from '../world/shop/layout.ts';
import { LIFT, ceiling, placed, shopHome, stoop } from '../world/shop/room.ts';
import type { Crowd } from './crowd.ts';
import type { Figure } from './figure.ts';
import { outline, sunny } from './homes.ts';

/** Metres at which a shop is built, forgotten, opens its door, and lets one buy; how far somebody who serves notices a guest; how far a building may reach out of its tile. */
const SHOP = { build: 16, forget: 24, door: 2.3, pay: 1.25, greet: 4, wide: 45 };
const QUARTER = Math.PI / 2, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

interface Live { s: ShopRoom; h: Home; keys: string[]; plan: Layout; view: RoomView | null; built: BuiltHome; front: ShopFront | null; carved: Carved; undo: (() => void)[]; /** What is still to be done before it stands open. */ todo: (() => void)[]; walls: ReturnType<Physics['mesh']>[]; house: THREE.Vector4; size: THREE.Vector4; staff: { who: Figure; x: number; z: number; rest: number; h: number }[] }

export class Shops {
  readonly list = (facts as unknown as { shops: ShopRoom[] }).shops;
  private live: Live | null = null;
  private asked = -1;
  private wait = 0;
  private looked = 0;
  /** The shop the player is in. */
  within: ShopRoom | null = null;
  /** The shop in which he stands where one pays. */
  till: ShopRoom | null = null;
  onStep: (inside: boolean) => void = () => {};
  /** He has just come in. */
  onGuest: (s: ShopRoom) => void = () => {};

  constructor(private readonly physics: Physics, private readonly town: Town, private readonly rooms: Rooms, private readonly scene: THREE.Scene, private readonly crowd: () => Crowd | null, private readonly sky: THREE.Texture | null, private readonly shadows: boolean, private readonly build: (h: Home) => Promise<BuiltHome | null>) {}

  get ready() { return this.live && !this.live.todo.length ? this.live.s : null; }
  /** Where one pays in it, for tests: metres east and north. */
  get pay() { const v = this.live; return v && placed(v.s, ...v.plan.pay); }
  private key(x: number, y: number) { const s = this.town.size; return `t_${Math.floor(x / s)}_${Math.floor(y / s)}`; }
  /** A part of the town is going: a shop that stands in it goes first. */
  drop(key: string) { const v = this.live; if (v && v.keys.includes(key)) this.forget(); }
  /** The tiles the room stands in. */
  private keys(s: ShopRoom) { return [...new Set([[s.from, -1], [s.to, -1], [s.to, s.deep], [s.from, s.deep]].map(([u, v]) => this.key(...placed(s, u, v))))]; }

  /** `quiet`: a house is open, and only one room can be drawn at a time. */
  update(dt: number, at: THREE.Vector3, eye: THREE.Vector3, walking: boolean, quiet: boolean) {
    if ((this.wait -= dt) < 0) { this.wait = 0.25; this.search(at, quiet); }
    const v = this.live; if (v?.todo.length) { v.todo.shift()!(); return; }
    const inside = !!v && walking && at.y > v.s.base - 0.6 && at.y < v.s.base + 2.5 && pointInRing(at.x, -at.z, v.h.ring);
    if (inside !== !!this.within) { this.within = inside ? v!.s : null; this.onStep(inside); if (inside) this.onGuest(v!.s); }
    this.till = null; if (!v) return;
    const { s, view } = v; if (!view) return; v.front!.update(dt, Math.hypot(at.x - s.x, at.z + s.y) < SHOP.door && Math.abs(at.y - s.base) < 2);
    view.group.visible = !quiet; if (quiet) return;
    if (inside) { LIT.uHouse.value.copy(v.house); LIT.uHouseSize.value.copy(v.size); }
    if ((this.looked -= dt) < 0) { this.looked = 1; sunny(this.physics, view); }
    this.rooms.update(view, eye, inside ? at : null);
    const [px, py] = placed(s, ...v.plan.pay); if (inside && s.kind !== 'chabad' && Math.hypot(at.x - px, at.z + py) < SHOP.pay) this.till = s;
    this.serve(v, dt, at, inside);
  }

  /** Whoever serves turns to a guest, and else looks over the shop. */
  private serve(v: Live, dt: number, at: THREE.Vector3, inside: boolean) {
    const crowd = this.crowd();
    if (crowd && v.staff.length < Math.min(v.plan.staff.length, this.shadows ? 3 : 1)) {
      const who = crowd.hire(); if (who) { const [u, w, turn] = v.plan.staff[v.staff.length], [x, y] = placed(v.s, u, w), a = turn * QUARTER, du = Math.sin(a), dv = Math.cos(a), dx = -v.s.ny * du - v.s.nx * dv, dy = v.s.nx * du - v.s.ny * dv, rest = Math.atan2(dx, -dy); v.staff.push({ who, x, z: -y, rest, h: rest }); who.stand(rest); }
    }
    for (const p of v.staff) {
      const d = Math.hypot(at.x - p.x, at.z - p.z), to = inside && d < SHOP.greet ? p.rest + THREE.MathUtils.clamp(wrap(Math.atan2(at.x - p.x, at.z - p.z) - p.rest), -1.1, 1.1) : p.rest;
      p.h += wrap(to - p.h) * Math.min(1, dt * 4);
      // They look at who comes in, smile, and talk to whoever stands before them.
      const near = inside && d < SHOP.greet; p.who.life.target = near ? this.face.set(at.x, at.y + 1.6, at.z) : null; p.who.life.mood = near ? (d < 2.6 ? 'talk' : 'glad') : 'calm'; p.who.life.dry = 1; p.who.seen(d, this.shadows ? 11 : 0); p.who.walk(dt, 0); p.who.model.position.set(p.x, v.s.base + LIFT, p.z); p.who.model.rotation.set(0, p.h, 0, 'XYZ');
    }
  }

  private readonly face = new THREE.Vector3();

  private search(at: THREE.Vector3, quiet: boolean) {
    const v = this.live, away = (s: ShopRoom) => Math.hypot(at.x - s.x, at.z + s.y);
    if (this.within || this.asked >= 0 || quiet) return;
    if (v && away(v.s) > SHOP.forget) this.forget();
    let best = -1, near = SHOP.build; this.list.forEach((s, i) => { const d = away(s) + Math.abs(at.y - s.base) * 3; if (d < near && this.keys(s).every((k) => this.town.group(k))) { near = d; best = i; } });
    // The one that stands open stays until another is clearly nearer.
    if (best < 0 || this.list[best] === this.live?.s || (this.live && near > away(this.live.s) + Math.abs(at.y - this.live.s.base) * 3 - 1)) return;
    const i = (this.asked = best), h = shopHome(this.list[i], i);
    void this.build(h).then((b) => { this.asked = -1; if (b && this.keys(this.list[i]).every((k) => this.town.group(k))) this.open(this.list[i], h, b); });
  }

  private open(s: ShopRoom, h: Home, built: BuiltHome) {
    if (this.within) return;
    this.forget();
    const B = { x: s.x, z: -s.y, ux: -s.ny, uz: -s.nx, vx: -s.nx, vz: s.ny, y0: s.base + LIFT - 0.012 }, boxes: [Box, Box] = [
      { ...B, u0: s.f0, u1: s.f1, v0: -0.4, v1: 0.1, y1: s.base + LIFT + s.h }, { ...B, u0: s.from + 0.02, u1: s.to - 0.02, v0: 0.06, v1: s.deep - 0.02, y1: s.base + ceiling(s) + 0.2 }];
    // The building belongs to the tile its middle is in, which may be the next one.
    const around: string[] = []; for (const a of [-SHOP.wide, 0, SHOP.wide]) for (const b of [-SHOP.wide, 0, SHOP.wide]) { const k = this.key(s.x + a, s.y + b); if (!around.includes(k) && this.town.group(k)) around.push(k); }
    // One thing a frame, so that no frame takes long; the town opens only when all of it is there.
    const carved = new Carved(boxes), solid = boxes.map((b) => ({ ...b, y0: b.y0 + 0.02 })), undo: (() => void)[] = [], v: Live = { s, h, keys: around, plan: layout(s), built, carved, undo, ...outline(h), staff: [], todo: [], view: null, front: null, walls: [] }, rise = this.rise(s);
    this.live = v; v.todo = [...around.map((k) => () => carved.look(this.town.group(k)!)), () => carved.look(this.town.centre), () => { v.view = this.rooms.add(built); v.view.group.visible = false; }, () => { v.front = new ShopFront(this.scene, s, this.sky, this.shadows, rise); v.front.group.visible = false; }, () => { v.walls.push(this.physics.mesh(built.solid.pos, built.solid.idx)); const q = stoop(s, rise); if (q) v.walls.push(this.physics.mesh(q.pos, q.idx)); },
      ...[null, ...around].map((k) => () => { undo.push(this.physics.carve(k, solid)); }), () => { carved.open(true, this.scene); v.front!.group.visible = true; }];
    this.looked = 0;
  }

  /** How high the floor lies over the pavement before the door. */
  private rise(s: ShopRoom) {
    const { R, world } = this.physics, [x, y] = placed(s, 0, -0.9), top = s.base + 1, hit = world.castRay(new R.Ray({ x, y: top, z: -y }, { x: 0, y: -1, z: 0 }), 3, true, R.QueryFilterFlags.ONLY_FIXED);
    return hit ? s.base + LIFT - (top - hit.timeOfImpact) : 0;
  }

  private forget() {
    const v = this.live; if (!v) return;
    this.live = null; if (!v.todo.length) v.carved.open(false, this.scene); for (const f of v.undo) f();
    for (const w of v.walls) this.physics.world.removeCollider(w, false); v.view?.dispose(); v.front?.dispose(); for (const p of v.staff) this.crowd()?.dismiss(p.who);
    LIT.uHouseSize.value.x = 0; if (this.within) { this.within = null; this.onStep(false); }
  }
}
