// People in the streets. They walk along the pavements, jump aside for a fast car, and somebody who was knocked over gets up again and runs.
// All of them are made-up people from White City (MakeHuman), never a real person.
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { XY } from '../world/geom.ts';
import type { World } from '../world/query.ts';
import type { RoadGraph } from '../world/roadgraph.ts';
import type { Car } from './car.ts';
import { type Brawl, type Foe, fresh } from './brawl.ts';
import { BRAWL, CROWD } from './config.ts';
import { Umbrellas, outfitOf } from '../render/clothes.ts';
import { Figure } from './figure.ts';
import { lane } from './traffic.ts';

interface Walker extends Foe { /** Metres to the player. */ seen: number; /** Has an umbrella; the others run for shelter. */ brolly: boolean; way: XY[]; next: number; pace: number; speed: number; vx: number; vz: number }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Crowd {
  readonly walkers: Walker[] = [];
  /** Everybody's place, x and z, after the player's: cars stop for them. */
  readonly places: number[] = [0, 0];
  private readonly ways: XY[][] = [];
  private readonly files: GLTF[] = [];
  private readonly used = new Map<GLTF, number>();
  private readonly spare: Figure[] = [];
  /** How hard it rains, 0 to 1. */
  rain = 0;
  brawl: Brawl | null = null;
  private umbrellas: Umbrellas | null = null;
  private readonly hand = new THREE.Vector3();
  private readonly eye = new THREE.Vector3();
  private made = 0;
  private tick = 0;

  /** Metres up to which somebody is drawn in the finest shape. */
  private readonly close: number;
  /** °C in the street. */
  warm = 22;

  constructor(private readonly scene: THREE.Scene, private readonly world: World, private readonly most: number, private readonly shadows: boolean, private readonly there: (x: number, y: number) => boolean, private readonly blocked: (x: number, y: number, z: number, dx: number, dz: number, far: number) => boolean) { this.close = shadows ? 11 : 0; }

  open(graph: RoadGraph, files: GLTF[]) {
    this.files.push(...files); this.umbrellas = new Umbrellas(this.scene, this.most);
    for (const e of graph.edges) if (e.drive && !e.ring && e.len > 25 && e.kind !== 'service' && !e.kind.startsWith('trunk')) for (const side of [1, -1]) this.ways.push(lane(e.pts, side < 0, e.w / 2 + 1.1));
  }

  /** More people, who arrive while the others walk already. */
  add(file: GLTF) { this.files.push(file); }

  /** A body from the pool. */
  hire(): Figure | null {
    const old = this.spare.pop();
    if (old) { old.model.visible = true; old.level(1); Object.assign(old.life, { mood: 'calm', target: null, dry: 0 }); return old; }
    if (!this.files.length || this.made > this.most + 8) return null;
    const n = this.made++, file = this.files.reduce((a, b) => ((this.used.get(b) ?? 0) < (this.used.get(a) ?? 0) ? b : a)), copy = this.used.get(file) ?? 0, f = new Figure(file, outfitOf(n), false, this.shadows, n + 1, copy); this.used.set(file, copy + 1); f.level(1);
    this.scene.add(f.model);
    return f;
  }
  dismiss(f: Figure) { f.acting.stop(); f.model.visible = false; this.spare.unshift(f); }

  /** Somebody was thrown out of a car: lies there, gets up and runs away. */
  fallen(who: Figure, at: THREE.Vector3, heading: number, from: THREE.Vector3) {
    who.hold(null); who.acting.fall(Math.random() < 0.5, 0.9, true);
    this.walkers.push({ who, seen: 99, brolly: false, way: [], next: 0, x: at.x, y: at.y, z: at.z, h: heading, pace: 1.3, speed: 0, mode: 'down', t: 0, fromX: from.x, fromZ: from.z, vx: Math.sin(heading) * 2, vz: Math.cos(heading) * 2 });
  }

  update(dt: number, at: THREE.Vector3, look: THREE.Vector3, cars: readonly Car[]) {
    this.umbrellas?.begin();
    this.places.length = 2; this.places[0] = at.x; this.places[1] = at.z; this.eye.set(at.x, at.y + 1.6, at.z);
    for (let i = this.walkers.length - 1; i >= 0; i--) {
      const w = this.walkers[i], d = Math.hypot(w.x - at.x, w.z - at.z);
      if (d > CROWD.far + 12 || !this.there(w.x, -w.z)) { this.dismiss(w.who); this.walkers.splice(i, 1); continue; }
      w.seen = d; w.who.seen(d, this.close); this.live(w, dt, cars); this.places.push(w.x, w.z);
    }
    this.umbrellas?.end();
    // In the rain half of them stay at home.
    if (++this.tick % 15 || this.walkers.length >= this.most * (1 - 0.5 * this.rain) || !this.ways.length) return;
    for (let n = 0; n < 30; n++) {
      const way = this.ways[Math.floor(Math.random() * this.ways.length)], i = Math.floor(Math.random() * (way.length - 2)), [x, z] = way[i], dx = x - at.x, dz = z - at.z, d = Math.hypot(dx, dz), seen = dx * look.x + dz * look.z > d * 0.3;
      if (d > CROWD.far || d < (seen ? CROWD.far * 0.7 : CROWD.near) || !this.there(x, -z)) continue;
      const y = this.world.ground(x, 200, z, 300);
      if (y === null || Math.abs(y - (this.world.ground(way[i + 1][0], 200, way[i + 1][1], 300) ?? 0)) > 0.8 || this.blocked(x, y + 0.9, z, 1, 0, 0.6) || this.blocked(x, y + 0.9, z, -1, 0, 0.6)) continue;
      const who = this.hire();
      if (who) this.walkers.push({ who, seen: 99, brolly: Math.random() < 0.6, way, next: i + 1, x, y, z, h: Math.atan2(way[i + 1][0] - x, way[i + 1][1] - z), pace: 1.15 + Math.random() * 0.45, speed: 1.2, mode: 'walk', t: Math.random() * 3, fromX: 0, fromZ: 0, vx: 0, vz: 0 });
      return;
    }
  }

  private live(w: Walker, dt: number, cars: readonly Car[]) {
    const m = w.who.model, life = w.who.life; w.t += dt;
    // Who comes near is looked at; fear and pain show in the face.
    life.target = w.mode === 'walk' && w.seen < 7 && w.t % 9 < 4.5 ? this.eye : null; life.mood = w.who.acting.now?.kind === 'react' || w.who.acting.floored ? 'hurt' : w.mode === 'run' || w.mode === 'cower' ? 'scared' : w.seen < 4 && w.brolly ? 'glad' : 'calm';
    life.sweat = THREE.MathUtils.smoothstep(this.warm, 27, 36) * 0.8; life.dry = this.rain > 0.12 && w.brolly ? 1 : 0;
    const act = w.who.acting, off = this.brawl?.apart(w); if (off) this.step(w, off.x, off.z);
    if (!act.floored) for (const c of cars) {
      const v = c.velocity, fast = Math.hypot(v.x, v.z), dx = w.x - c.position.x, dz = w.z - c.position.z;
      if (fast < 2 || Math.abs(dx) > 14 || Math.abs(dz) > 14) continue;
      const ahead = (dx * v.x + dz * v.z) / fast, off = (dx * v.z - dz * v.x) / fast, bb = c.shape.bb;
      if (ahead > -bb[5] && ahead < bb[5] + 0.3 && Math.abs(off) < bb[3] + 0.25) { w.mode = 'down'; w.t = 0; act.fall(v.x * Math.sin(w.h) + v.z * Math.cos(w.h) > 0, 0.6 + Math.random()); w.vx = v.x * 0.6 + Math.sign(off) * (v.z / fast) * 2; w.vz = v.z * 0.6 - Math.sign(off) * (v.x / fast) * 2; w.fromX = c.position.x; w.fromZ = c.position.z; break; }
      if (ahead > 0 && ahead < Math.max(CROWD.scare, fast * 0.9) && Math.abs(off) < bb[3] + 1.3 && fast > 5 && !act.now) { w.mode = 'run'; w.t = 0; const s = Math.sign(off) || 1; w.fromX = w.x - (s * v.z * 3) / fast; w.fromZ = w.z + (s * v.x * 3) / fast; }
    }
    if (act.now) {
      // A blow, a knock or a fall carries the body; somebody hit by a car slides on for a bit.
      const g = act.gone, slow = Math.exp(-dt * 3.5); w.who.walk(dt, 0);
      const s = Math.sin(w.h), c = Math.cos(w.h); this.step(w, g.x * c + g.z * s + w.vx * dt, g.z * c - g.x * s + w.vz * dt); w.vx *= slow; w.vz *= slow; w.h += g.turn; w.speed = 0;
      m.position.set(w.x, w.y, w.z); m.rotation.set(0, w.h, 0, 'XYZ');
      if (!act.now && w.mode === 'down') { w.mode = 'run'; w.t = 0; }
      return;
    }
    let to: number, pace = w.mode === 'run' ? BRAWL.flee[w.who.woman ? 1 : 0] : this.rain > 0.3 && !w.brolly ? 2.6 + w.pace : w.pace, back = false;
    act.low = w.mode === 'cower'; if (w.mode === 'cower') act.guard = 0.5;
    const does = w.mode === 'fight' ? this.brawl?.think(w, dt) ?? null : null;
    if (w.mode === 'fight' && !does) { w.mode = 'walk'; w.mind = fresh(); this.join(w); }
    if (does) { to = does.to; pace = does.speed; back = does.back; }
    else if (w.mode === 'cower') { to = Math.atan2(w.fromX - w.x, w.fromZ - w.z); pace = 0; if (w.t > 4) { w.mode = 'run'; w.t = 0; } }
    else if (w.mode === 'down') { to = w.h; w.mode = 'run'; w.t = 0; }
    else if (w.mode === 'run') { to = Math.atan2(w.x - w.fromX, w.z - w.fromZ); if (w.t > (w.way.length && !w.mind ? 1.6 : 7)) { w.mode = 'walk'; if (!w.way.length) this.join(w); } }
    else {
      const [nx, nz] = w.way[w.next] ?? [w.x, w.z]; to = Math.atan2(nx - w.x, nz - w.z);
      if (Math.hypot(nx - w.x, nz - w.z) < 1.2 && ++w.next >= w.way.length) { w.way = [...w.way].reverse(); w.next = 1; this.join(w); }
    }
    w.h += wrap(to - w.h) * Math.min(1, dt * 6); w.speed += ((back ? -pace : pace) - w.speed) * Math.min(1, dt * (w.mode === 'run' ? 1.6 : 4));
    const s = Math.sin(w.h), c = Math.cos(w.h);
    // Something in the way: turn back. Checked a few times a second.
    if (Math.floor(w.t * 3) !== Math.floor((w.t - dt) * 3) && this.blocked(w.x, w.y + 0.9, w.z, s, c, 0.9)) { if (w.mode === 'fight') w.speed = 0; else if (w.mode === 'run') { w.fromX = w.x + s; w.fromZ = w.z + c; } else { w.way = [...w.way].reverse(); w.next = Math.max(1, w.way.length - w.next); } }
    this.step(w, s * w.speed * dt, c * w.speed * dt); w.who.walk(dt, Math.abs(w.speed), w.speed < 0); const lean = w.who.lean; lean.update(dt, Math.abs(w.speed), w.h); m.position.set(w.x, w.y, w.z); m.rotation.set(lean.x, w.h, -lean.z, 'YXZ');
    if (this.rain > 0.12 && w.brolly && w.mode === 'walk' && this.umbrellas) {
      // The right hand holds it in front of the shoulder.
      const b = w.who.bones; b[7].rotation.set(-0.62, 0, -0.12); b[8].rotation.set(-1.72, 0, 0.1); m.updateMatrixWorld(true); this.umbrellas.held(this.hand.setFromMatrixPosition(b[9].matrixWorld), w.h, 0.1);
    }
  }

  private step(w: Walker, dx: number, dz: number) {
    const y = this.world.ground(w.x + dx, w.y + 1, w.z + dz, 3);
    if (y === null || y - w.y > 0.6) return;
    w.x += dx; w.z += dz; w.y += (y - w.y) * 0.35;
  }

  /** Walk on along the nearest other way. */
  private join(w: Walker) {
    let best: XY[] | null = null, least = 14, from = 0;
    for (const way of this.ways) if (way !== w.way && Math.hypot(way[0][0] - w.x, way[0][1] - w.z) < 200) for (let i = 0; i < way.length - 3; i += 3) { const d = Math.hypot(way[i][0] - w.x, way[i][1] - w.z) + Math.random() * 6; if (d < least) { least = d; best = way; from = i; } }
    if (best) { w.way = best; w.next = from + 1; }
  }
}
