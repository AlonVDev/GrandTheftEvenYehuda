// Fights in the street, cartoon style and without blood: who hits whom, what it does to them, and what they do about it.
// The people are made up. Nobody is hurt for good: whoever goes down gets up again, and runs away or hits back.
import * as THREE from 'three';
import type { Puffs } from '../render/puffs.ts';
import type { Physics } from '../world/physics.ts';
import { clip } from './clips.ts';
import { BRAWL } from './config.ts';
import type { Figure } from './figure.ts';
import type { Person } from './person.ts';

/** How one is caught up in a fight: how shaken, 0 to 100, whether one hits back, seconds to the next blow, and how often one went down. */
export interface Mind { shaken: number; brave: boolean; wait: number; more: number; falls: number; seen: object | null; last: string }
export interface Fighter { who: Figure; x: number; y: number; z: number; h: number; mind?: Mind }
export interface Foe extends Fighter { mode: 'walk' | 'run' | 'down' | 'fight' | 'cower'; t: number; fromX: number; fromZ: number }
interface Kind { /** How much it shakes the other one. */ hurt: number; at: 'head' | 'chest' | 'belly' | 'side' | 'leg'; way?: 'side' | 'up'; hard?: 1; /** Chance to knock somebody down at once. */ floor?: number }

const B = (hurt: number, at: Kind['at'], more: Partial<Kind> = {}): Kind => ({ hurt, at, ...more });
export const BLOWS: Record<string, Kind> = {
  jab1: B(11, 'head'), jab2: B(11, 'head'), jab3: B(11, 'head'), cross1: B(19, 'head'), cross2: B(19, 'head'), cross3: B(19, 'head'),
  hookL: B(25, 'head', { way: 'side' }), hookR: B(25, 'head', { way: 'side' }), hookL2: B(25, 'head', { way: 'side' }), upR: B(32, 'head', { way: 'up', floor: 0.12 }), upL: B(30, 'head', { way: 'up', floor: 0.1 }), over: B(40, 'head', { hard: 1, floor: 0.3 }),
  bodyR: B(16, 'belly'), bodyL: B(16, 'side', { way: 'side' }), bodyL2: B(16, 'belly'), kneeR: B(28, 'belly', { hard: 1 }),
  teep: B(26, 'chest', { hard: 1, floor: 0.1 }), frontL: B(26, 'chest', { hard: 1 }), side: B(36, 'chest', { hard: 1, floor: 0.3 }), roundM: B(28, 'side', { way: 'side', hard: 1 }), roundL: B(28, 'side', { way: 'side', hard: 1 }),
  upR2: B(32, 'head', { way: 'up', floor: 0.12 }), bodyR2: B(17, 'belly'), elbR: B(30, 'head', { way: 'side', hard: 1, floor: 0.1 }), elbL: B(30, 'head', { way: 'side', hard: 1, floor: 0.1 }), push: B(10, 'chest', { hard: 1, floor: 0.3 }), kneeL: B(27, 'belly', { hard: 1 }),
  frontH: B(38, 'head', { way: 'up', hard: 1, floor: 0.3 }), roundH: B(42, 'head', { way: 'side', hard: 1, floor: 0.35 }), sideL: B(34, 'chest', { hard: 1, floor: 0.25 }), back: B(44, 'chest', { hard: 1, floor: 0.45 }), kstep: B(34, 'chest', { hard: 1, floor: 0.25 }), sweep: B(16, 'leg', { way: 'side', floor: 0.8 }),
  lowR: B(16, 'leg', { way: 'side' }), lowL: B(16, 'leg', { way: 'side' }), flyk: B(60, 'head', { hard: 1, floor: 0.9 }),
};
const SETS = { over: ['over'], jab: ['jab1', 'jab2', 'jab3'], cross: ['cross1', 'cross2', 'cross3'], hook: ['hookL', 'hookR', 'hookL2'], up: ['upR', 'upL', 'upR2'], body: ['bodyR', 'bodyL', 'bodyL2', 'bodyR2'], low: ['lowR', 'lowL', 'sweep'], round: ['roundM', 'roundL', 'roundH'], push: ['teep', 'frontL', 'side', 'sideL', 'frontH', 'kstep', 'back'], near: ['elbR', 'elbL', 'kneeR', 'kneeL', 'push'] };
type Set = keyof typeof SETS;
/** Blows that follow each other as people who box throw them: short ones first, then the heavy one. */
const CHAINS: Set[][] = [['jab', 'cross', 'hook', 'up'], ['jab', 'jab', 'cross', 'low'], ['jab', 'body', 'hook', 'cross'], ['cross', 'hook', 'round'], ['jab', 'cross', 'body', 'push'], ['cross', 'near', 'hook'], ['hook', 'body', 'up'], ['jab', 'round', 'cross'], ['body', 'body', 'near', 'over'], ['low', 'cross', 'hook', 'round'], ['jab', 'cross', 'near', 'push'], ['up', 'hook', 'over']];
/** The name without the sign that it is done with the other hand or foot. */
const plain = (n: string) => n.replace('~', ''), DODGES = ['slipL', 'slipR', 'duck', 'hopB', 'parry'];
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), pick = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)], within = (a: number, b: number) => a + Math.random() * (b - a);

/** Which way a body gives in. `front`: hit from the front; `left`: how much the blow comes from its right and pushes it to its left, -1 to 1. */
export function giveIn(k: Kind, front: boolean, left: number): string {
  if (k.at === 'leg') return 'hLeg';
  if (!front) return 'hFwd';
  if (k.at === 'head') return k.way === 'up' ? 'hUp' : k.way === 'side' || Math.abs(left) > 0.7 ? (left > 0 ? 'hHeadR' : 'hHeadL') : k.hard ? 'hBack' : 'hHead';
  return k.at === 'chest' ? 'hBack' : k.at === 'side' ? 'hRib' : 'hBody';
}

/** The one of these blows whose reach fits the distance best, and not the same again. */
export function fitting(names: readonly string[], d: number, last: string, chance = Math.random): string {
  let best = names[0], least = Infinity;
  for (const n of names) { // A quarter of a metre is made up for by a step.
    const s = Math.max(0, Math.abs(d - (clip(n).at![2] + 0.1)) - 0.25) * 1.6 + chance() * 0.35 + (n === last ? 1 : 0); if (s < least) { least = s; best = n; } }
  return best;
}

interface Blow { by: Fighter; on: Fighter | null; name: string; kind: Kind; yaw: number; landed: boolean }

export class Brawl {
  /** The player as one of the fighters. */
  readonly me: Fighter;
  /** What one hears: 0 for a blow through the air, up to 1 for the hardest. And how hard the view is shaken. */
  onSound: (much: number, metres: number) => void = () => {};
  onJolt: (much: number) => void = () => {};
  /** The player hit something that is no person: where, which way, and how hard, 0 to 1. */
  onThing: (at: THREE.Vector3, dx: number, dz: number, much: number, foot: boolean) => void = () => {};
  foes: readonly Foe[] = [];
  private readonly blows: Blow[] = [];
  private asked: { kick: boolean; t: number } | null = null;
  private chain: Set[] = [];
  private since = 9;
  private last = '';
  private readonly p = new THREE.Vector3();
  private readonly v = new THREE.Vector3();

  private readonly person: Person;
  private readonly physics: Physics;
  private readonly puffs: Puffs;

  constructor(person: Person, physics: Physics, puffs: Puffs) {
    this.person = person; this.physics = physics; this.puffs = puffs;
    this.me = { who: person.figure, get x() { return person.position.x; }, get y() { return person.position.y; }, get z() { return person.position.z; }, get h() { return person.heading; }, set h(a) { person.heading = a; }, mind: { shaken: 0, brave: true, wait: 0, more: 0, falls: 0, seen: null, last: '' } };
  }

  /** Whom the player hit at last. */
  private front: Fighter | null = null;

  /** The player wants to hit or kick; it is remembered for a moment if a blow is still under way. */
  press(kick: boolean) { this.asked = { kick, t: 0.4 }; }

  /** Once a frame, before anybody is drawn. `way`: where the player looks or goes, radians. */
  update(dt: number, way: number) {
    const m = this.me, a = m.who.acting, n = a.now; this.since += dt; m.mind!.shaken = Math.max(0, m.mind!.shaken - dt * 9);
    if (this.person.busy || this.person.flying) { this.asked = null; this.blows.length = 0; return; }
    if (this.asked) {
      const free = !n || (n.kind === 'hit' && n.t > n.c.c! + 0.1) || (n.kind === 'dodge' && n.t > 0.16) || (n.kind === 'react' && n.t > n.c.T * 0.55);
      if ((this.asked.t -= dt) <= 0) this.asked = null; else if (free) { const { kick } = this.asked; this.asked = null; this.begin(kick, way); }
    }
    // A blow is aimed with the fist, so the body ends up beside the line: afterwards one faces the other one again, and the fists sink when he is gone.
    const f = this.front; if (f && !n) { const d = Math.hypot(f.x - m.x, f.z - m.z); if (d > 3.5 || f.who.acting.floored || (f as Foe).mode === 'run') { this.front = null; a.guard = Math.min(a.guard, BRAWL.idle); } else if (this.person.speed < 0.3) m.h += wrap(Math.atan2(f.x - m.x, f.z - m.z) - m.h) * Math.min(1, dt * 8); }
    for (let i = this.blows.length - 1; i >= 0; i--) {
      const b = this.blows[i], now = b.by.who.acting.now;
      if (!now || now.c.name !== b.name || b.landed) { this.blows.splice(i, 1); continue; }
      if (b.on && now.t < now.c.c!) b.yaw = this.towards(b.by, b.on, b.name);
      b.by.h += wrap(b.yaw - b.by.h) * Math.min(1, dt * 20);
      // The blow is led to where the other one's head, chest or leg really is.
      if (b.on) { const o = b.on.who.bones[b.kind.at === 'head' ? 3 : b.kind.at === 'leg' ? 11 : b.kind.at === 'chest' ? 2 : 1]; this.p.setFromMatrixPosition(o.matrixWorld); this.p.y += b.kind.at === 'head' ? 0.1 : 0; b.by.who.acting.aim = (b.by.who.acting.aim ?? new THREE.Vector3()).copy(this.p); }
      if (now.t >= now.c.c!) { b.landed = true; this.land(b); }
    }
  }

  /** Two bodies never stand in each other: whoever comes too near is pushed back. Called for each walker who is moved. */
  apart(f: Foe): { x: number; z: number } | null {
    const m = this.me, x = f.x - m.x, z = f.z - m.z, d = Math.hypot(x, z), least = f.mode === 'fight' || f.who.acting.now ? BRAWL.apart : 0.5;
    if (d >= least || d < 1e-3 || Math.abs(f.y - m.y) > 1.2 || f.who.acting.floored || m.who.acting.floored || this.person.busy || this.person.flying) return null;
    const k = (least - d) / d * 0.35; return { x: x * k, z: z * k };
  }

  private towards(by: Fighter, on: Fighter, name: string) { const at = clip(name).at!; return Math.atan2(on.x - by.x, on.z - by.z) - Math.atan2(at[0], at[2]); }

  private begin(kick: boolean, way: number) {
    const m = this.me, speed = this.person.speed, fast = speed > 4.2, on = this.target(way, fast ? 3.6 : 2.7), d = on ? Math.hypot(on.x - m.x, on.z - m.z) : 1.1, low = m.who.acting.down > 0.5;
    let names: readonly string[];
    if (fast) names = kick ? ['flyk'] : ['over'];
    else if (low) names = kick ? SETS.low : ['upR', 'upL', 'bodyR'];
    else if (kick) names = [...SETS.round, ...SETS.low, ...SETS.push];
    else if (on && d > 1.75) names = SETS.push;
    else { if (this.since > 1.3 || !this.chain.length) this.chain = [...pick(CHAINS)]; names = SETS[this.chain.shift()!]; }
    // Some lead with the left, some with the right, and now and then one changes over.
    const act = m.who.acting; if (Math.random() < (act.guard > 0 ? 0.12 : 0.4)) act.other = !act.other;
    this.since = 0; act.low = false; this.strike(m, on, (this.last = fitting(names, d, this.last)), way, fast ? 1.3 : 0.7);
  }

  /** Somebody in front within reach, those straight ahead first. Nobody hits somebody who is down. */
  private target(way: number, reach: number): Foe | null {
    let best: Foe | null = null, least = Infinity; const m = this.me;
    for (const f of this.foes) {
      const d = Math.hypot(f.x - m.x, f.z - m.z); if (d > reach || Math.abs(f.y - m.y) > 1 || f.who.acting.floored) continue;
      const off = Math.abs(wrap(Math.atan2(f.x - m.x, f.z - m.z) - way)); if (off > (d < 1.1 ? 2 : 1.1)) continue;
      const s = d + off * 0.8 - (f.mode === 'fight' ? 0.7 : 0); if (s < least) { least = s; best = f; }
    }
    return best;
  }

  private strike(by: Fighter, on: Fighter | null, base: string, way: number, most: number) {
    const name = by.who.acting.other ? `${base}~` : base, c = clip(name), kind = BLOWS[base], d = on ? Math.hypot(on.x - by.x, on.z - by.z) : 0;
    by.who.acting.play(name, 'hit', { far: on ? THREE.MathUtils.clamp(d - Math.max(BRAWL.apart, c.at![2] + 0.14), -0.3, most) : by === this.me ? this.stepUp(c.at!, way, most > 1 ? 0.5 : 0) : 0 }); by.who.acting.loose.drop(kind.hard ? 0.7 : 0.4); by.who.acting.guard = on ? BRAWL.guard : BRAWL.idle; if (by === this.me) this.front = on;
    this.blows.push({ by, on, name, kind, yaw: on ? this.towards(by, on, name) : way, landed: false });
    this.onSound(0, this.far(by));
  }

  private far(f: Fighter) { return f === this.me ? 0 : Math.hypot(f.x - this.me.x, f.z - this.me.z); }

  private land({ by, on, name, kind }: Blow) {
    const reach = clip(name).at![2] + 0.55, mine = by === this.me;
    if (!on || Math.hypot(on.x - by.x, on.z - by.z) > reach || on.who.acting.floored) { if (mine) this.wall(name, kind); return; }
    const a = on.who.acting, d = Math.hypot(on.x - by.x, on.z - by.z) || 1, x = (on.x - by.x) / d, z = (on.z - by.z) / d, now = a.now;
    // Under it, or out of its way.
    if (kind.at === 'head' && (a.down > 0.5 || (now?.kind === 'dodge' && plain(now.c.name) !== 'block' && now.t > 0.04 && now.t < 0.42))) { this.onSound(0, this.far(on)); return; }
    const s = Math.sin(on.h), c = Math.cos(on.h), ahead = x * s + z * c, left = x * c - z * s, mind = (on.mind ??= fresh()), strong = by.who.woman ? 0.8 : 1;
    const held = now?.kind === 'dodge' && plain(now.c.name) === 'block' && ahead < 0;
    mind.shaken += kind.hurt * strong * (held ? 0.3 : on === this.me ? 0.6 : 1);
    this.p.setFromMatrixPosition(on.who.bones[kind.at === 'head' ? 3 : kind.at === 'leg' ? 11 : 1].matrixWorld); this.p.x -= x * 0.13; this.p.z -= z * 0.13; if (kind.at === 'head') this.p.y += 0.08;
    this.puffs.thud(this.p, kind.hard || kind.way === 'up' ? 1 : 0.4); this.onSound((held ? 0.3 : 0.45) + kind.hurt / 110, this.far(on));
    if (mine || on === this.me) this.onJolt((on === this.me ? 0.6 : 0.3) + (kind.hard ? 0.4 : 0));
    const power = (kind.hard ? 3.4 : 2) * strong; a.knock(left * power, ahead * power); a.guard = 2.5;
    const flip = Math.random() < 0.5 ? '~' : '', gives = giveIn(kind, ahead < 0.35, left + (kind.way === 'side' ? (clip(name).limb![1] === 'R' ? 1 : -1) : 0));
    if (held) a.play(`blockhit${flip}`, 'dodge');
    else if (mind.shaken >= 100 || Math.random() < (kind.floor ?? 0) * (on === this.me ? 0.4 : 1)) { mind.shaken = 0; mind.falls++; a.fall(ahead > 0.1, on === this.me ? 0.5 : within(0.7, 1.6)); }
    else a.play(/[LR]$/.test(gives) ? gives : gives + flip, 'react', { pace: kind.hard ? 0.95 : 1.05 });
    if (on !== this.me) this.stir(on as Foe);
  }

  /** Whoever was hit, and whoever saw it. */
  private stir(f: Foe) {
    f.mode = f.mind!.brave && f.mind!.falls < 2 ? 'fight' : 'run'; if (f.mode === 'run') f.who.acting.guard = 0; f.t = 0; f.fromX = this.me.x; f.fromZ = this.me.z; f.mind!.wait = Math.max(f.mind!.wait, within(0.3, 0.9));
    for (const o of this.foes) if (o !== f && o.mode === 'walk' && !o.who.acting.now && Math.hypot(o.x - f.x, o.z - f.z) < BRAWL.seen) { o.mode = Math.random() < 0.3 ? 'cower' : 'run'; o.t = 0; o.fromX = f.x; o.fromZ = f.z; }
  }

  /** Metres to go or to hold back so that the fist ends on the wall in front, and not in it or short of it; `free`: with nothing there. */
  private stepUp(at: [number, number, number], way: number, free: number): number {
    const m = this.me, d = this.physics.ray(this.p.set(m.x, m.y + Math.min(1.5, at[1]), m.z), this.v.set(Math.sin(way), 0, Math.cos(way)), at[2] + 0.75, this.person.rigid);
    return d === null ? free : THREE.MathUtils.clamp(d - at[2] - 0.04, -0.45, 0.6);
  }

  /** A blow that meets no person may still meet a wall or a car. */
  private wall(name: string, kind: Kind) {
    const m = this.me, c = clip(name), s = Math.sin(m.h), k = Math.cos(m.h), h = Math.min(1.5, c.at![1]), far = this.physics.ray(this.p.set(m.x, m.y + h, m.z), this.v.set(s, 0, k), c.at![2] + 0.15, this.person.rigid);
    if (far === null) return;
    this.puffs.thud(this.p.addScaledVector(this.v, far - 0.05), 0.4); this.onThing(this.p.addScaledVector(this.v, 0.05), s, k, Math.min(1, kind.hurt / 45), c.limb![0] !== 'h' && c.limb![0] !== 'f'); m.who.acting.knock(0, -1.6); this.onSound(kind.hard ? 0.7 : 0.45, 0); this.onJolt(kind.hard ? 0.5 : 0.25);
  }

  /** What somebody who fights back does now: how fast and which way to go. Null when they have had enough. */
  think(f: Foe, dt: number): { to: number; speed: number; back: boolean } | null {
    const m = this.me, mind = f.mind!, d = Math.hypot(m.x - f.x, m.z - f.z), to = Math.atan2(m.x - f.x, m.z - f.z), a = f.who.acting, mine = m.who.acting; f.t += dt;
    mind.shaken = Math.max(0, mind.shaken - dt * 6); mind.wait -= dt;
    if (d > BRAWL.leave || this.person.busy || this.person.flying || Math.abs(m.y - f.y) > 3 || m.mind!.falls > 1) { m.mind!.falls = 0; return null; }
    if (d > 2.4) return { to, speed: f.who.woman ? 3 : 3.4, back: false };
    a.guard = 2;
    // They see it coming, sometimes.
    const blow = this.blows.find((b) => b.on === f && !b.landed);
    if (blow && mind.seen !== blow) { mind.seen = blow; const r = Math.random(); if (r < 0.2) a.play('block', 'dodge', { wait: 0.3 }); else if (r < 0.4) a.play(pick(DODGES) + pick(['', '~']), 'dodge'); if (a.now) return { to, speed: 0, back: false }; }
    if (mine.floored) { mind.wait = Math.max(mind.wait, 1); return { to, speed: d < 1.5 ? 0.9 : 0, back: true }; }
    if (mind.wait <= 0 && d < 1.9 && this.blows.filter((b) => b.by !== m).length < 2) {
      mind.more = mind.more > 0 ? mind.more - 1 : Math.random() < 0.5 ? pick([1, 2]) : 0; mind.wait = mind.more ? within(0.55, 0.75) : within(1.1, 2.4);
      if (!mind.more && Math.random() < 0.3) a.other = !a.other;
      this.strike(f, m, mind.last = fitting(d < 1.45 ? [...SETS.jab, ...SETS.cross, ...SETS.hook, ...SETS.body, ...SETS.low, ...SETS.up, ...SETS.near] : [...SETS.push, ...SETS.cross, ...SETS.round], d, mind.last), to, 0.6); return { to, speed: 0, back: false };
    }
    return d > 1.5 ? { to, speed: 1.3, back: false } : d < 0.85 ? { to, speed: 0.9, back: true } : { to, speed: 0, back: false };
  }
}

/** About one in three hits back. */
export const fresh = (): Mind => ({ shaken: 0, brave: Math.random() < BRAWL.brave, wait: 0.6, more: 0, falls: 0, seen: null, last: '' });
