// What makes the streets alive: people, traffic, getting in and out, and everything that breaks. Puts these pieces together and moves them on.
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Broken } from '../render/broken.ts';
import { Flares } from '../render/glow.ts';
import { Puffs } from '../render/puffs.ts';
import type { Town } from '../render/town.ts';
import type { Tracks } from '../render/tracks.ts';
import type { Physics } from '../world/physics.ts';
import type { World } from '../world/query.ts';
import type { RoadGraph } from '../world/roadgraph.ts';
import { Brawl } from './brawl.ts';
import { Boarding } from './boarding.ts';
import type { Car } from './car.ts';
import { Crowd } from './crowd.ts';
import { Debris } from './debris.ts';
import { Felling } from './felling.ts';
import type { Garage } from './garage.ts';
import type { Person } from './person.ts';
import { Smash } from './smash.ts';
import { Street } from './street.ts';
import { Traffic } from './traffic.ts';
import { Trails } from './trails.ts';
import { Walls } from './walls.ts';

export interface Parts {
  scene: THREE.Scene; physics: Physics; world: World; me: Person; garage: Garage; town: Town;
  /** How many people and driven cars this device can show, how far the town reaches, and whether people throw shadows. */
  crowd: number; traffic: number; reach: number; shadows: boolean; phone: boolean;
  /** Whether the town stands at a place (data frame). */
  there: (x: number, y: number) => boolean;
  seated: (car: Car) => void; free: () => void;
  /** Prints on soft ground, and how many grains may fly. */
  tracks: Tracks; grains: number;
}

/** Below these shares of its health a car smokes, and smokes black. */
const SMOKES = 0.45, BLACK = 0.15;
/** Seconds a broken hydrant sprays. */
const JET = 45;

export class Life {
  readonly boarding: Boarding;
  readonly crowd: Crowd;
  readonly brawl: Brawl;
  readonly debris: Debris;
  traffic: Traffic | null = null;
  readonly street: Street;
  readonly walls: Walls;
  readonly smash: Smash;
  readonly felling: Felling;
  readonly trails: Trails;
  private readonly puffs: Puffs;
  /** Fire and sparks, for the lamps to draw their light. */
  readonly flares = new Flares();
  private smoked = 0;
  /** Broken hydrants, and seconds since. */
  private jets: { x: number; y: number; z: number; t: number }[] = [];
  private wet = 0;
  private readonly still = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly dir = { x: 0, y: 0, z: 0 };

  constructor(private readonly p: Parts) {
    const { scene, physics, world, me, garage } = p;
    this.puffs = new Puffs(scene, this.flares); this.debris = new Debris(physics, scene); 
    const broken = new Broken(), town = p.town;
    this.street = new Street(scene, town.field, physics, this.debris, broken, (k) => town.group(k), (...a) => town.sag(...a), !p.phone, { dust: (...a) => this.puffs.dust(...a), glass: (q) => this.puffs.glass(q), sparks: (q, many) => { for (let i = 0; i < many; i++) this.puffs.sparks(q, this.still); }, water: (x, y, z) => this.jets.push({ x, y, z, t: 0 }) });
    const dust = (x: number, y: number, z: number, wide: number) => this.puffs.dust(x, y, z, wide);
    this.walls = new Walls(town, physics, world, broken, this.debris, p.phone, dust);
    this.smash = new Smash(town, physics, world, broken, this.debris, p.phone, dust);
    this.felling = new Felling(town, physics, world, this.debris, broken, scene, dust, (...a) => this.puffs.leaves(...a));
    this.trails = new Trails(scene, world, p.tracks, this.puffs, p.grains);
    town.onDrop = (k) => { broken.drop(k); this.street.drop(k); this.walls.drop(k); this.smash.drop(k); };
    this.crowd = new Crowd(scene, world, p.crowd, p.shadows, p.there, (x, y, z, dx, dz, far) => { this.dir.x = dx; this.dir.z = dz; return physics.ray(this.tmp.set(x, y, z), this.dir, far, me.rigid) !== null; });
    this.brawl = new Brawl(me, physics, this.puffs); this.brawl.foes = this.crowd.walkers; this.brawl.onThing = (...a) => this.struck(...a); this.crowd.brawl = this.brawl;
    this.boarding = new Boarding(me, world, physics, p.seated, p.free, (who, at, heading, from) => this.crowd.fallen(who, at, heading, from));
    garage.crew = { board: (c) => { c.driver ??= this.crowd.hire(); }, empty: (c) => { if (c.driver) this.crowd.dismiss(c.driver); c.driver = null; } };
    garage.onReal = (c) => this.know(c);
    this.know(garage.current);
  }

  /** The drivers and the walkers have come. */
  open(graph: RoadGraph, people: GLTF[]) {
    this.crowd.open(graph, people);
    this.traffic = new Traffic(graph, this.p.garage, this.p.world, this.p.traffic, this.p.reach, this.p.there, this.crowd.places);
  }

  private know(c: Car) {
    c.onCrash = ({ car, at, lost, other, dir }) => {
      // What stopped it and is no other car gives a little too.
      if (!other && dir) {
        const cost = this.smash.bump({ mass: car.spec.mass, foot: car.position.y }, at, -dir.x, -dir.z, lost);
        if (cost !== null) car.ease(dir, lost * (1 - cost));
        else if (!this.walls.bump(car, at, lost) && !this.street.bump(at, -dir.x, -dir.z, lost)) this.smash.crater(car, at, -dir.x, -dir.z, lost);
      }
      this.puffs.crash(at, Math.min(1, lost / 14)); this.traffic?.startled(car, lost);
    };
    c.onBreak = (what, at) => { if (what === 'glass') this.puffs.glass(at); else { this.puffs.boom(at); } };
    c.onLoose = (part, car) => {
      const v = car.velocity, size = part.userData.size as THREE.Vector3, round = !!part.userData.round, away = this.tmp.copy(part.position).sub(car.position).setY(0).normalize();
      // A wheel rolls on, the way the car went; the rest tumbles.
      const push = new THREE.Vector3(v.x * (round ? 0.95 : 0.6) + away.x * 2, round ? 3 : 2.4, v.z * (round ? 0.95 : 0.6) + away.z * 2), spin = round ? new THREE.Vector3(v.z, 0, -v.x).divideScalar(size.y / 2) : new THREE.Vector3(Math.random() * 5, 2, Math.random() * 5);
      this.debris.add(part, size, new THREE.Vector3(), Math.max(1, Math.min(18, size.x * size.y * size.z * 60)), push, spin);
    };
  }

  /** What the player's fist or foot does to a thing: a car, whatever stands about, a fence, a lamp, a tree or a house. */
  private struck(at: THREE.Vector3, dx: number, dz: number, much: number, foot: boolean) {
    const P = this.puffs, low = this.p.me.position.y, tell = (c: number) => P.chips(at, dx, dz, c, much);
    for (const c of this.p.garage.live) if (dented(c, at, dx, dz, much)) return;
    if (this.smash.bump({ mass: 1200, foot: low }, at, dx, dz, (foot ? 2.4 : 1.6) + much * 2.4, BY_HAND) !== null) return;
    const fence = this.walls.punch(at, dx, dz, much, () => this.smash.dint(at, dx, dz, much));
    if (fence === 'hedge') P.leaves(at.x, at.y, at.z, 0.4); else if (fence) tell(fence === 'wall' ? 0xd6cdbb : 0x8a8a86);
    else if (this.street.bump(at, dx, dz, 0.4 + much, 0.35, BY_HAND)) tell(0x8a8a86); else if (this.felling.shake(at)) tell(0x6b5238);
    else if (this.smash.fist(at, dx, dz, much, low)) tell(0xd6cdbb);
  }

  /** Before each step of the world. */
  step(dt: number) { for (const c of this.p.garage.live) if (!c.asleep) { this.walls.check(c, dt); this.street.check(c, dt); this.felling.check(c, dt); } }

  /** Once a frame, after the cars were put in their places. `riding` is the car the player sits in. */
  update(dt: number, at: THREE.Vector3, look: THREE.Vector3, riding: Car | null, wet = 0, inside = false) {
    const cars = this.p.garage.live;
    for (const c of cars) if (c.driver && c.dressed.full) { this.boarding.sitting(c.driver, c); c.driver.life.sit(dt); }
    this.boarding.update(dt, riding);
    this.crowd.update(dt, at, look, cars); this.traffic?.update(at, look);
    this.debris.update(dt); this.street.update(dt); this.felling.update(dt); this.trails.update(dt, at, cars, this.p.me, wet, inside); this.puffs.update(dt);
    this.wet += dt;
    if (this.jets.length && this.wet > 0.03) { this.wet = 0; this.jets = this.jets.filter((j) => j.t < JET); for (const j of this.jets) { j.t += 0.03; if (Math.hypot(j.x - at.x, j.z - at.z) < 70) this.puffs.water(j.x, j.y, j.z, Math.min(1, (JET - j.t) / 7)); } }
    if ((this.smoked += dt) > 0.11) {
      this.smoked = 0;
      for (const c of cars) {
        if (c.position.distanceTo(at) > 70) continue;
        if (c.wreck.fire) for (let i = 0; i < 4; i++) this.puffs.flame(this.tmp.set((Math.random() - 0.5) * c.shape.bb[3] * 1.3, c.shape.bb[4] * 0.55, c.shape.bb[5] * (0.45 + Math.random() * 0.45)).applyQuaternion(c.turn).add(c.position));
        // What is left of the axle scrapes over the road.
        if (Math.abs(c.speed) > 2.5 && !c.aloft) { c.wreck.wheels.forEach((w, k) => { if (w === 'off') this.puffs.sparks(this.tmp.set(...c.shape.wheels[(['fl', 'fr', 'rl', 'rr'] as const)[k]]).setY(0.05).applyQuaternion(c.turn).add(c.position), c.velocity); }); for (const b of c.wreck.hanging.keys()) this.puffs.sparks(this.tmp.set(0.5, 0.05, c.shape.bb[b === 'bumperF' ? 5 : 2]).applyQuaternion(c.turn).add(c.position), c.velocity); }
      }
      for (const c of cars) if (c.health < SMOKES && c.position.distanceTo(at) < 70) this.puffs.smoke(this.tmp.set(0, c.shape.bb[4] * 0.62, c.shape.bb[5] * 0.7).applyQuaternion(c.turn).add(c.position), c.health < BLACK);
    }
  }
}

/** Kilograms of the heaviest thing a fist or a foot breaks or knocks over: pots, chairs, bins. */
const BY_HAND = 25;
/** A fist or a foot at a place in the world against a car: a faint dent, three at most in one spot. Says whether the car stands there. */
function dented(c: Car, at: THREE.Vector3, dx: number, dz: number, much: number): boolean {
  const inv = c.turn.clone().invert(), p = at.clone().sub(c.position).applyQuaternion(inv), b = c.shape.bb, air = 0.2;
  if (p.x < b[0] - air || p.x > b[3] + air || p.z < b[2] - air || p.z > b[5] + air || p.y < b[1] - air || p.y > b[4] + air) return false;
  if (c.hits.filter((h) => h.at.distanceTo(p) < 0.25).length < 3) c.hurt(p, new THREE.Vector3(dx, 0, dz).applyQuaternion(inv), 0.2 + much * 0.6, 0.3, null, true, true); return true;
}
