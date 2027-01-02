// The HaHadarim mall from inside. When the player comes near its door the town is opened there, the hall and the shops stand behind it, and one walks straight in.
import * as THREE from 'three';
import { Carved } from '../render/carve.ts';
import { LIT } from '../render/lit.ts';
import { MallView } from '../render/mallview.ts';
import type { RoomView, Rooms } from '../render/rooms.ts';
import type { Town } from '../render/town.ts';
import type { Box } from '../world/cut.ts';
import type { Physics } from '../world/physics.ts';
import { type BuiltHome, type Home, MALL, floorOf, mallHome } from '../world/query.ts';
import { type Layout, type ShopRoom, layout } from '../world/shop/layout.ts';
import { placed } from '../world/shop/room.ts';
import type { Crowd } from './crowd.ts';
import type { Figure } from './figure.ts';
import { sunny } from './homes.ts';

/** Metres from the door at which the mall is built and forgotten; its doors open; one may buy; those who serve are there and greet; how far the town is opened. */
const NEAR = { build: 34, forget: 50, door: 3.2, pay: 1.25, staff: 13, greet: 4, wide: 45 };
const F = MALL.floor, LOW = F - 0.012, QUARTER = Math.PI / 2, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Rooms inside the building, data frame: west, south, east, north, how high. */
const ROOMS: [number, number, number, number, number][] = [[985.85, 119.85, 1009.2, 141.35, F + 10], [988.8, 110.9, 1009, 119.9, F + 7], [974.2, 120.5, 985.9, 141.35, F + 3.4], [980.4, 141.3, 992.4, 148.9, F + 3.4], [1002, 138, 1011, 144.5, F + 3.4], [1007.2, 119.9, 1014.2, 137.3, F + 3.4], [974.4, 137.6, 980.6, 147.2, F + 3.4]];
const flat = (a: number, b: number, c: number, d: number, y0: number, y1: number): Box => ({ x: 0, z: 0, ux: 1, uz: 0, vx: 0, vz: -1, u0: a, u1: c, v0: b, v1: d, y0, y1 });
function boxes(): { town: Box[]; solid: Box[] } {
  const d = MALL.door, B = { x: d.x, z: -d.y, ux: -d.ny, uz: -d.nx, vx: -d.nx, vz: d.ny, u0: -2.52, u1: 2.52, y0: LOW }, solid = [{ ...B, v0: -0.4, v1: 0.3, y1: F + 2.74 }, { ...B, v0: 0.28, v1: 3.1, y1: F + 3.4 }, ...ROOMS.map(([a, b, c, e, y]) => flat(a, b, c, e, LOW, y))], [x, y] = MALL.middle;
  return { solid, town: [...solid, flat(x - 4.75, y - 4.75, x + 4.75, y + 4.75, F + 9.9, F + 14.6)] };
}

interface Server { shop: number; n: number; who: Figure; x: number; z: number; y: number; rest: number; h: number }
interface Live { built: BuiltHome; view: RoomView | null; look: MallView | null; parts: { meshes: THREE.Mesh[]; dispose(): void }[]; cubes: (THREE.Data3DTexture | null)[]; carved: Carved; undo: (() => void)[]; todo: (() => void)[]; walls: ReturnType<Physics['mesh']> | null; keys: string[]; staff: Server[] }

export class Mall {
  readonly shops = MALL.shops;
  private readonly plans: Layout[] = MALL.shops.map(layout);
  private live: Live | null = null;
  private asked = false;
  private looked = 0;
  private wait = 0;
  /** Whether the player is inside, in which shop, and in which shop he stands where one pays. */
  within = false;
  shop: ShopRoom | null = null;
  till: ShopRoom | null = null;
  onStep: (inside: boolean) => void = () => {};
  onGuest: (s: ShopRoom) => void = () => {};

  constructor(private readonly physics: Physics, private readonly town: Town, private readonly rooms: Rooms, private readonly scene: THREE.Scene, private readonly crowd: () => Crowd | null, private readonly sky: THREE.Texture | null, private readonly phone: boolean, private readonly build: (h: Home) => Promise<BuiltHome | null>) {}

  /** Whether the street cannot be seen from the eye: then the town outside needs no drawing. From the hall one sees it only between the dialysis centre and the barber's, through the doors. */
  deep(eye: THREE.Vector3, look: THREE.Vector3) {
    if (!this.within) return false; const u = eye.x - MALL.middle[0], v = -eye.z - MALL.middle[1], away = look.x * (-19.8 - u) - look.z * (18.3 - v) < -0.35 * Math.hypot(u + 19.8, v - 18.3); if (away) return true;
    if (u < -11.55 && v > 6.9) return false; const right = (a: number, b: number, c: number, d: number) => (c - a) * (v - b) - (d - b) * (u - a);
    return eye.y > F + 3 || right(-21.9, 16.95, -11.55, 10.66) > 0.5 || right(-17.7, 19.65, -10.66, 7.1) < -0.5;
  }
  get ready() { return !!this.live && !this.live.todo.length; }
  /** How far the street doors are open, and where one pays in a shop: for tests. */
  get door() { return this.live?.look?.open ?? 0; }
  pay(s: ShopRoom) { return placed(s, ...this.plans[this.shops.indexOf(s)].pay); }
  private key(x: number, y: number) { const s = this.town.size; return `t_${Math.floor(x / s)}_${Math.floor(y / s)}`; }
  drop(key: string) { if (this.live?.keys.includes(key)) this.forget(); }

  /** `quiet`: a house is open, and only one inside can be drawn at a time. */
  update(dt: number, at: THREE.Vector3, eye: THREE.Vector3, walking: boolean, quiet: boolean) {
    const d = MALL.door, away = Math.hypot(at.x - d.x, at.z + d.y);
    if ((this.wait -= dt) < 0) { this.wait = 0.25; if (this.live && !this.within && away > NEAR.forget) this.forget(); if (!this.live && !this.asked && away < NEAR.build && !quiet) this.ask(); }
    const v = this.live; if (!v) return; if (v.todo.length) { v.todo.shift()!(); return; }
    const x = at.x, y = -at.z, high = at.y - F, inward = (x - d.x) * -d.nx + (y - d.y) * -d.ny, along = Math.abs((x - d.x) * d.ny - (y - d.y) * d.nx), view = v.view!;
    this.within = walking && high > -0.6 && high < 10 && (ROOMS.some(([a, b, c, e]) => x > a && x < c && y > b && y < e) || (inward > 0 && inward < 3.2 && along < 2.6));
    const shop = this.within ? this.shops.find((s) => { const u = (x - s.x) * -s.ny + (y - s.y) * s.nx, w = -(x - s.x) * s.nx - (y - s.y) * s.ny, z = high - floorOf(s); return u > s.from && u < s.to && w > 0 && w < s.deep && z > -0.6 && z < 2.6; }) ?? null : null;
    if (shop !== this.shop) { if (!!shop !== !!this.shop) this.onStep(!!shop); this.shop = shop; if (shop) this.onGuest(shop); }
    this.till = null; view.group.visible = v.look!.group.visible = !quiet; v.look!.update(dt, away < NEAR.door && Math.abs(high) < 2); if (quiet) return;
    if (this.within) { LIT.uHouse.value.set(994.2, -129.9, 1, 0); LIT.uHouseSize.value.set(21, 20, F, F + 10.4); this.lit = true; } else if (this.lit) { LIT.uHouseSize.value.x = 0; this.lit = false; }
    if ((this.looked -= dt) < 0) { this.looked = 1; sunny(this.physics, view); }
    // The furniture of the shop one is in, or next to, throws shadows.
    // From further off no shop can be seen, only the way in; through the glass roof all can.
    let best = 0, near = Infinity; const seen = this.within || high > 9 || away < 18; this.shops.forEach((s, i) => { const r = Math.hypot(x - s.x, y - s.y) + (s === shop ? -50 : 0) + Math.abs(high - floorOf(s)) * 2; for (const m of v.parts[i].meshes) m.visible = seen; if (r < near) { near = r; best = i; } });
    view.cubes = v.cubes[best]; view.built = { ...v.built, blocks: v.built.mall!.shops[best].blocks };
    this.rooms.update(view, eye, this.within ? at : null);
    if (shop) { const [px, py] = this.pay(shop); if (Math.hypot(x - px, y - py) < NEAR.pay) this.till = shop; }
    this.serve(v, dt, at, high, shop);
  }
  private lit = false;

  /** In the shops near the player somebody serves, and turns to a guest. */
  private serve(v: Live, dt: number, at: THREE.Vector3, high: number, shop: ShopRoom | null) {
    const crowd = this.crowd(); if (!crowd) return; const most = this.phone ? 2 : 6, off = (i: number) => { const s = this.shops[i]; return Math.hypot(at.x - s.x, at.z + s.y) + Math.abs(high - floorOf(s)) * 3 - (s === shop ? 30 : 0); };
    for (let i = v.staff.length - 1; i >= 0; i--) if (off(v.staff[i].shop) > NEAR.staff + 2) { crowd.dismiss(v.staff[i].who); v.staff.splice(i, 1); }
    if (v.staff.length < most) {
      let i = -1, n = 0, near = NEAR.staff; this.plans.forEach((p, j) => { const d = off(j); if (d >= near) return; const k = p.staff.findIndex((_, a) => !v.staff.some((q) => q.shop === j && q.n === a)); if (k >= 0) { near = d; i = j; n = k; } });
      const who = i >= 0 ? crowd.hire() : null; if (who) { const s = this.shops[i], [u, w, turn] = this.plans[i].staff[n], [x, y] = placed(s, u, w), a = turn * QUARTER, du = Math.sin(a), dv = Math.cos(a), rest = Math.atan2(-s.ny * du - s.nx * dv, -(s.nx * du - s.ny * dv)); v.staff.push({ shop: i, n, who, x, y: s.base + 0.035, z: -y, rest, h: rest }); who.stand(rest); }
    }
    for (const p of v.staff) {
      const d = Math.hypot(at.x - p.x, at.z - p.z), near = this.shops[p.shop] === shop && d < NEAR.greet, to = near ? p.rest + THREE.MathUtils.clamp(wrap(Math.atan2(at.x - p.x, at.z - p.z) - p.rest), -1.1, 1.1) : p.rest; p.h += wrap(to - p.h) * Math.min(1, dt * 4);
      p.who.life.target = near ? this.face.set(at.x, at.y + 1.6, at.z) : null; p.who.life.mood = near ? (d < 2.6 ? 'talk' : 'glad') : 'calm'; p.who.life.dry = 1; p.who.seen(d, this.phone ? 0 : 11); p.who.walk(dt, 0); p.who.model.position.set(p.x, p.y, p.z); p.who.model.rotation.set(0, p.h, 0, 'XYZ');
    }
  }
  private readonly face = new THREE.Vector3();

  private around() { const d = MALL.door, out: string[] = []; for (const a of [-NEAR.wide, 0, NEAR.wide]) for (const b of [-NEAR.wide, 0, NEAR.wide]) { const k = this.key(d.x + a, d.y + b); if (!out.includes(k) && this.town.group(k)) out.push(k); } return out; }
  /** Every part of the town the mall reaches into has to be there. */
  private get complete() { const d = MALL.door, m = MALL.middle; return [[d.x, d.y], m, [1012, 112], [975, 112], [1012, 148]].every(([x, y]) => this.town.group(this.key(x, y))); }
  private ask() { if (!this.complete) return; this.asked = true; void this.build(mallHome()).then((b) => { this.asked = false; if (b && this.complete && !this.live) this.open(b); }); }

  private open(built: BuiltHome) {
    const { town: cut, solid } = boxes(), carved = new Carved(cut, false), hard = solid.map((b) => ({ ...b, y0: b.y0 + 0.02 })), keys = this.around(), parts = built.mall!, v: Live = { built, view: null, look: null, parts: [], cubes: [], carved, undo: [], todo: [], walls: null, keys, staff: [] }; this.live = v; this.looked = 0;
    // One thing a frame; the town opens only when all of it is there.
    v.todo = [...keys.map((k) => () => carved.look(this.town.group(k)!)), () => carved.look(this.town.centre), () => { v.view = this.rooms.add(built); }, ...parts.shops.map((s) => () => { const p = this.rooms.part(v.view!, s.inside, s.shadows); v.parts.push(p); v.cubes.push(this.rooms.cubes(s.blocks)); }),
      () => { v.look = new MallView(this.scene, parts.glass, this.sky, !this.phone, this.phone); }, () => { v.walls = this.physics.mesh(built.solid.pos, built.solid.idx); }, ...[null, ...keys].map((k) => () => { v.undo.push(this.physics.carve(k, hard)); }), () => { carved.open(true, this.scene); v.look!.group.visible = true; }];
  }

  private forget() {
    const v = this.live; if (!v) return; this.live = null; if (!v.todo.length) v.carved.open(false, this.scene); for (const f of v.undo) f();
    if (v.walls) this.physics.world.removeCollider(v.walls, false); for (const p of v.parts) p.dispose(); for (const c of v.cubes) c?.dispose(); if (v.view) { v.view.cubes = null; v.view.dispose(); } v.look?.dispose(); for (const p of v.staff) this.crowd()?.dismiss(p.who);
    if (this.lit) { LIT.uHouseSize.value.x = 0; this.lit = false; } if (this.shop) this.onStep(false); this.shop = this.till = null; this.within = false;
  }
}
