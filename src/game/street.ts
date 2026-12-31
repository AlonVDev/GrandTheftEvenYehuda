// What a car runs into beside the road: lamps, signs, bins, benches. What is fixed in the ground stays there and bends where it was hit; only
// what stands loose flies. Garden walls and fences are in walls.ts, trees in felling.ts, everything else in smash.ts.
import * as THREE from 'three';
import { Broken, type Piece, loosen, pick, shape } from '../render/broken.ts';
import { type Bend, type Knock, type Soup, bow, split, turned } from '../render/crumple.ts';
import type { PropField, Taken } from '../render/propfield.ts';
import type { Physics } from '../world/physics.ts';
import type { Car } from './car.ts';
import type { Debris } from './debris.ts';

/** Half its width and its height in metres, kilograms, metres per second at which it gives way, share of the speed it costs the car, and what it does: a pole folds, a post leans from its foot and takes its wires along, a box is crushed and leans, a loose thing flies. */
type Loose = [number, number, number, number, number, 'pole' | 'post' | 'box' | 'loose'];
const LAMP: Loose = [0.14, 6, 110, 5, 0.22, 'pole'], SIGN: Loose = [0.06, 2.3, 14, 1.5, 0.05, 'pole'], BIN: Loose = [0.3, 0.95, 18, 1.5, 0.06, 'box'], BENCH: Loose = [0.65, 0.8, 55, 2.5, 0.14, 'box'], POST: Loose = [0.16, 8, 380, 8.5, 0.5, 'post'];
export const LOOSE_THINGS: Record<string, Loose> = {
  lamp_green: LAMP, lamp_modern: LAMP, lamp_median: LAMP, traffic_light: [0.1, 3.4, 60, 4, 0.14, 'pole'], sign_pole: SIGN, crossing_pole: SIGN,
  sail_mast: [0.09, 3, 60, 5, 0.16, 'post'], pole_wood: POST, pole_wood_twisted: POST, pole_concrete: POST, pole_concrete_twisted: POST, pole_steel: POST, pole_steel_twisted: POST,
  bin_walk: BIN, park_bin: BIN, bin_240: [0.3, 1, 18, 1, 0.04, 'loose'], trash_bag: [0.3, 0.5, 6, 0.8, 0.01, 'loose'], bench_wood: BENCH, bench_green: BENCH, hydrant: [0.15, 0.7, 40, 4, 0.14, 'box'], hoop_rail: [0.4, 0.9, 20, 3, 0.09, 'box'],
};
/** What hangs on a pole and goes with it, and the board with a street's name. */
const ON_POLE = { sign_yield: 1, sign_stop: 1, sign_round: 1, crossing_sign: 1 }, NAMES = new Set(['names']);
/** Half the length and width of the solid part of long things, metres. */
const LONG: Record<string, [number, number]> = { bench_wood: [0.92, 0.3], bench_green: [0.87, 0.28], hoop_rail: [1.02, 0.07] };
/** Radians from which a leaning post lies: cars pass over it. */
const DOWN = 0.75;
/** Steel rails beside the road: they are pushed in and hold. */
const RAILS = { guard_rail: 1 };
/** Seconds a bend takes, and how far it swings past its end. */
const TAKES = 0.32, SWING = 0.09, SETTLED = 1.1;

/** Something that bends now, or did: its shape before the last blow, and the blow. `flat`: cars drive over it. */
interface Bent { name: string; tile: string; x: number; y: number; z: number; pieces: Piece[]; soups: Soup[]; meshes: THREE.Mesh[]; knock: Knock; bend: Bend; t: number; leant: number; flat: boolean }

export class Street {
  private readonly at = new THREE.Vector3();
  private readonly inv = new THREE.Quaternion();
  private bent: Bent[] = [];
  constructor(private readonly scene: THREE.Scene, private readonly field: PropField, private readonly physics: Physics, private readonly debris: Debris, private readonly broken: Broken, private readonly group: (key: string) => THREE.Group | null, private readonly sag: (x: number, y: number, z: number, dx: number, dy: number, dz: number) => void, private readonly shadows: boolean) {}

  /** Things that were bent and still stand. */
  get count() { return this.bent.length; }

  drop(key: string) { this.bent = this.bent.filter((b) => { if (b.tile !== key) return true; for (const m of b.meshes) { m.removeFromParent(); m.geometry.dispose(); } return false; }); }

  /** Before a step of the world: whatever this car is about to hit hard enough gives way. */
  check(c: Car, dt: number) {
    const v = c.velocity, fast = Math.hypot(v.x, v.z);
    if (fast < 0.8) return;
    const reach = fast * dt * 2 + 0.12;
    this.inv.copy(c.turn).invert();
    this.field.near(LOOSE_THINGS, c.position.x, c.position.z, c.shape.bb[5] + 1.5, (name, list, i) => {
      if (!this.meets(c, name, list[i], list[i + 1], list[i + 2], reach, fast)) return;
      const it = this.field.take(name, list, i);
      if (!it) return;
      if (LONG[name]) this.clear(it, LONG[name]);
      this.give(c, name, this.bend(name, it), it.x, it.y, it.z, fast);
    });
    for (const b of this.bent) if (!b.flat && LOOSE_THINGS[b.name] && this.meets(c, b.name, b.x, b.y, b.z, reach, fast)) this.give(c, b.name, b, b.x, b.y, b.z, fast);
  }

  private meets(c: Car, name: string, px: number, py: number, pz: number, reach: number, fast: number): boolean {
    const [half, , , from] = LOOSE_THINGS[name], bb = c.shape.bb, { x, y, z } = this.at.set(px, py, pz).sub(c.position).applyQuaternion(this.inv);
    if (fast < from || x < bb[0] - half - reach || x > bb[3] + half + reach || z < bb[2] - half - reach || z > bb[5] + half + reach || Math.abs(y) > 1.2) return false;
    // Only what lies ahead of the way it moves.
    return (px - c.position.x) * c.velocity.x + (pz - c.position.z) * c.velocity.z >= 0;
  }

  /** It gives way: folded down, crushed, or sent flying with a dent in it. */
  private give(c: Car, name: string, b: Bent, x: number, y: number, z: number, fast: number) {
    const [half, high, mass, from, cost, how] = LOOSE_THINGS[name], v = c.velocity, dx = v.x / fast, dz = v.z / fast, level = Math.min(high * 0.6, 0.55), over = fast - from;
    const post = how === 'post', tip = post ? Math.min(1.42, 0.06 + over * 0.075) : 0;
    if (!post || b.leant + tip > DOWN) this.physics.fell(x, z);
    const knock = { x: x - dx * half, y: y + level, z: z - dz * half, dx, dz };
    if (post) {
      b.flat = b.leant + tip > DOWN; const was = b.leant, now = was + tip;
      this.start(b, knock, { foot: y, lean: tip, kink: 0, crush: 0.02, round: 0.2 });
      this.sag(x, y + high, z, dx * high * (Math.sin(now) - Math.sin(was)), high * (Math.cos(now) - Math.cos(was)), dz * high * (Math.sin(now) - Math.sin(was)));
    } else if (how === 'loose') { this.fly(b, knock, half, high, mass, v, fast); }
    else {
      b.flat = true;
      const lean = how === 'pole' ? Math.min(1.05, 0.12 + over * 0.055) : Math.min(1.25, 0.3 + over * 0.09);
      this.start(b, knock, { foot: y, lean: Math.max(0, lean - b.leant), kink: how === 'pole' ? Math.min(1.46 - lean, 0.5 + over * 0.06) : 0, crush: how === 'pole' ? 0.04 : Math.min(0.24, 0.07 + over * 0.014), round: how === 'pole' ? 0.2 : 0.42 });
    }
    c.struck(this.at.set(x, c.position.y + level, z), cost, Math.max(0.16, half * 2));
  }

  /** The solid part of a long thing is gone. */
  private clear(it: Taken, [half, wide]: [number, number]) {
    const e = it.matrix.elements, l = Math.hypot(e[0], e[2]) || 1, dx = e[0] / l, dz = e[2] / l;
    this.physics.cut(it.tile, (x, _, z) => { const p = x - it.x, q = z - it.z; return Math.abs(p * dx + q * dz) < half && Math.abs(q * dx - p * dz) < wide; }, it.y + 0.2);
  }

  /** A car hit something and stopped: a pole that held leans a little, a steel rail is pushed in. Says whether it was one of these. */
  bump(at: THREE.Vector3, dx: number, dz: number, lost: number): boolean {
    // The wires hold the top of a power pole.
    const bend = (y: number, name: string): Bend => LOOSE_THINGS[name] === POST ? { foot: y, lean: 0, kink: 0, crush: 0.03, round: 0.2 } : ({ foot: y, lean: Math.min(0.2, lost * 0.018), kink: Math.min(0.3, lost * 0.035), crush: 0.03, round: 0.2 });
    let done = false;
    this.field.near(LOOSE_THINGS, at.x, at.z, 0.6, (name, list, i) => {
      if (done || Math.abs(list[i + 1] - at.y) > 2) return;
      done = true; const it = this.field.take(name, list, i); if (it) this.start(this.bend(name, it), { x: at.x, y: at.y, z: at.z, dx, dz }, bend(it.y, name));
    });
    for (const b of this.bent) if (!done && !b.flat && b.t >= SETTLED && LOOSE_THINGS[b.name] && Math.hypot(b.x - at.x, b.z - at.z) < 0.6) { done = true; this.start(b, { x: at.x, y: at.y, z: at.z, dx, dz }, bend(b.y, b.name)); }
    if (done || lost < 2) return done;
    const push = { foot: 0, lean: 0, kink: 0, crush: Math.min(0.4, 0.05 + lost * 0.03), round: 0.6 + lost * 0.05 };
    const rail = (x: number, z: number) => Math.hypot(x - at.x, z - at.z) < 2.3;
    this.field.near(RAILS, at.x, at.z, 2.3, (name, list, i) => { if (!rail(list[i], list[i + 2]) || Math.abs(list[i + 1] - at.y) > 1.6) return; const it = this.field.take(name, list, i); if (it) { done = true; this.start(this.bend(name, it), { x: at.x, y: at.y, z: at.z, dx, dz }, { ...push, foot: it.y }); } });
    for (const b of this.bent) if (!done && b.name === 'guard_rail' && b.t >= SETTLED && rail(b.x, b.z)) { done = true; this.start(b, { x: at.x, y: at.y, z: at.z, dx, dz }, { ...push, foot: b.y }); }
    return done;
  }

  private bend(name: string, it: Taken): Bent {
    const pieces = loosen(it, this.shadows), group = this.group(it.tile);
    if (LOOSE_THINGS[name] === SIGN) {
      this.field.near(ON_POLE, it.x, it.z, 0.2, (n, l, i) => { const t = this.field.take(n, l, i); if (t && t.y > -999) pieces.push(...loosen(t, this.shadows)); });
      const on = (p: number[]) => Math.hypot(p[0] - it.x, p[2] - it.z) < 0.9 && Math.abs(p[1] - it.y) < 4;
      if (group) pieces.push(...pick(group, NAMES, (a, b, c) => on(a) && on(b) && on(c)));
    }
    return { name, tile: it.tile, x: it.x, y: it.y, z: it.z, pieces, soups: [], meshes: [], knock: { x: 0, y: 0, z: 0, dx: 0, dz: 0 }, bend: { foot: 0, lean: 0, kink: 0, crush: 0, round: 1 }, t: SETTLED, leant: 0, flat: false };
  }

  /** From how it stands now to how the blow leaves it. */
  private start(b: Bent, knock: Knock, bend: Bend) {
    if (this.bent.includes(b)) { if (b.meshes.length) this.settle(b); this.broken.remove(b.tile, b.pieces); } else this.bent.push(b);
    b.knock = knock; b.bend = bend; b.t = 0; b.leant += bend.lean;
    b.soups = b.pieces.map((p) => split(p.soup, 0.14, (_, y) => Math.abs(y - knock.y) < 0.55));
    b.meshes = b.soups.map((s, i) => { const m = new THREE.Mesh(shape([s]), b.pieces[i].material); m.castShadow = b.pieces[i].shadow; m.receiveShadow = true; m.frustumCulled = false; this.scene.add(m); return m; });
  }

  private settle(b: Bent) {
    b.meshes.forEach((m, i) => { const a = m.geometry.attributes; b.pieces[i].soup = { ...b.soups[i], pos: Array.from(a.position.array), nrm: Array.from(a.normal.array) }; m.removeFromParent(); m.geometry.dispose(); });
    b.meshes = []; b.t = SETTLED; const g = this.group(b.tile); if (g) this.broken.add(b.tile, g, b.pieces);
  }

  /** A loose thing: dented, then a body of its own. */
  private fly(b: Bent, k: Knock, half: number, high: number, mass: number, v: THREE.Vector3, fast: number) {
    const out = new THREE.Group(); out.userData.own = true;
    for (const p of b.pieces) {
      const s = split(p.soup, 0.2), pos: number[] = [], nrm: number[] = [];
      bow(s, k, { foot: b.y, lean: 0, kink: 0, crush: Math.min(0.16, fast * 0.012), round: 0.34 }, 1, pos); turned(s, pos, nrm);
      for (let i = 0; i < pos.length; i += 3) { pos[i] -= b.x; pos[i + 1] -= b.y; pos[i + 2] -= b.z; }
      const m = new THREE.Mesh(shape([{ ...s, pos, nrm }]), p.material); m.castShadow = m.receiveShadow = true; out.add(m);
    }
    out.position.set(b.x, b.y, b.z);
    this.debris.add(out, new THREE.Vector3(half * 2, high, half * 1.4), new THREE.Vector3(0, high / 2, 0), mass, new THREE.Vector3(v.x * 0.75, 0.6 + fast * 0.09, v.z * 0.75), new THREE.Vector3(v.z, 0, -v.x).multiplyScalar(0.5));
  }

  /** Once a frame: whatever bends goes on bending, swings a little and stays. */
  update(dt: number) {
    for (const b of this.bent) {
      if (!b.meshes.length) continue;
      b.t += dt;
      const k = Math.min(1, b.t / TAKES), share = 1 - (1 - k) ** 2 + (b.t > TAKES ? Math.sin((b.t - TAKES) * 21) * SWING * Math.exp(-(b.t - TAKES) * 5) : 0);
      const last = b.t >= SETTLED;
      b.meshes.forEach((m, i) => { const { position: p, normal: n } = m.geometry.attributes; bow(b.soups[i], b.knock, b.bend, last ? 1 : share, p.array); turned(b.soups[i], p.array, n.array); p.needsUpdate = n.needsUpdate = true; });
      if (last) this.settle(b);
    }
  }
}
