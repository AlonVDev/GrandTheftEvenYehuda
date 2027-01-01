// Lamps, signs and traffic lights that are hit hard: the pole is bent where it was hit and tears off above its foot. Then it is a heavy body like any other:
// it tips over, falls faster and faster, bounces on the road, and a lamp's head breaks there. As in White City (src/crashw.js), with a real body instead of an angle.
import type * as Rapier from '@dimforge/rapier3d';
import * as THREE from 'three';
import { type Broken, type Piece, shape } from '../render/broken.ts';
import { type Knock, type Soup, bow, lump, soup, split, turned } from '../render/crumple.ts';
import { copy, pieces } from '../render/shatter.ts';
import type { Physics } from '../world/physics.ts';
import { burst } from './burst.ts';
import { type Debris, LOOSE } from './debris.ts';

/** Metres above the foot where the metal tears; metres per second from which the foot is knocked away and the pole turns over in the air; seconds it lies there; metres at its foot that are not solid while it falls, or the car would sweep it away like a broom. */
const TEAR = 0.2, AWAY = 15, LIES = 80, CLEAR = 1.15;
/** Share of its height from which a lamp is its head. */
const HEAD = 0.84;
/** What is seen and heard where something breaks. */
export interface Show { sparks: (p: THREE.Vector3, many: number) => void; glass: (p: THREE.Vector3) => void; dust: (x: number, y: number, z: number, wide: number) => void }
interface Falling { body: Rapier.RigidBody; look: THREE.Group; head: { mesh: THREE.Mesh; piece: Piece }[]; top: THREE.Vector3; ground: number; was: number; vy: number; t: number; lamp: boolean; joint: Rapier.ImpulseJoint | null; wide: number }
export interface Stands { x: number; y: number; z: number; tile: string; pieces: Piece[] }

export class Topple {
  private falling: Falling[] = [];
  private ground: Rapier.RigidBody | null = null;
  private readonly v = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  constructor(private readonly scene: THREE.Scene, private readonly physics: Physics, private readonly debris: Debris, private readonly broken: Broken, private readonly group: (key: string) => THREE.Group | null, private readonly show: Show) {}

  /** The pole goes. `half`: how thick it is at most; `fast`: metres per second of what hit it; `lamp`: it has a head that breaks. */
  fell(b: Stands, k: Knock, half: number, mass: number, fast: number, lamp: boolean) {
    const look = new THREE.Group(), head: Falling['head'] = [], stump: Piece[] = [], all: number[] = [], kink = Math.min(0.55, 0.06 + fast * 0.022);
    for (const p of b.pieces) {
      const s = split(p.soup, 0.14, (_, y) => Math.abs(y - k.y) < 0.55 || y < b.y + 0.5), pos: number[] = [], nrm: number[] = [];
      bow(s, k, { foot: b.y, lean: 0, kink, crush: Math.min(half * 0.9, 0.05 + fast * 0.004), round: 0.22 }, 1, pos); turned(s, pos, nrm);
      const done = { ...s, pos, nrm }, foot = soup(s.tones), rest = soup(s.tones);
      for (let t = 0; t < pos.length / 9; t++) { const i = t * 9, x = (pos[i] + pos[i + 3] + pos[i + 6]) / 3 - b.x, y = (pos[i + 1] + pos[i + 4] + pos[i + 7]) / 3 - b.y, z = (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3 - b.z; copy(done, t, y < TEAR + 0.07 * Math.sin(Math.atan2(z, x) * 5) ? foot : rest); }
      if (foot.pos.length) stump.push({ ...p, soup: foot });
      for (let i = 0; i < rest.pos.length; i += 3) { rest.pos[i] -= b.x; rest.pos[i + 1] -= b.y; rest.pos[i + 2] -= b.z; }
      for (const o of pieces(rest)) for (const n of o.pos) all.push(n);
      if (rest.pos.length) this.hang(look, head, { ...p, soup: rest }, lamp);
    }
    let high = 0; for (let i = 1; i < all.length; i += 3) high = Math.max(high, all[i]); if (high < 0.5) return;
    if (lamp) this.part(look, head, high);
    // The torn end shows bare metal, on the stump and on the pole.
    const wide = this.thick(all, high), scrap = (y: number, seed: number) => { const s = lump(wide * 1.5, seed, [0.2, 0.2, 0.21]); for (let i = 1; i < s.pos.length; i += 3) s.pos[i] = y + s.pos[i] * 0.3; return s; }, grey = b.pieces[0].material;
    const cap = scrap(TEAR - 0.02, 3); for (let i = 0; i < cap.pos.length; i += 3) { cap.pos[i] += b.x; cap.pos[i + 1] += b.y; cap.pos[i + 2] += b.z; }
    if (b.pieces[0].soup.tones === 3 && !b.pieces[0].soup.uv.length) { stump.push({ soup: cap, material: grey, shadow: false }); look.add(new THREE.Mesh(shape([scrap(TEAR + 0.03, 7)]), grey)); }
    const g = this.group(b.tile); if (g) this.broken.add(b.tile, g, stump);
    this.physics.fell(b.x, b.z);
    look.userData.own = true; look.position.set(b.x, b.y, b.z); this.scene.add(look);
    const body = this.solid(b, all, high, wide, mass), thrown = fast > AWAY || !lamp, tip = 0.3 + fast * 0.03; let joint: Rapier.ImpulseJoint | null = null;
    if (thrown) {
      // Its foot goes with the car and its head stays behind: it turns over backwards and comes down behind the car or beside it.
      const spin = Math.min(5, fast * 0.17); body.setLinvel({ x: k.dx * fast * 0.62, y: 1.6 + fast * 0.1, z: k.dz * fast * 0.62 }, true); body.setAngvel({ x: -k.dz * spin, y: Math.random() - 0.5, z: k.dx * spin }, true);
    } else {
      body.setAngvel({ x: k.dz * tip, y: (Math.random() - 0.5) * 0.3, z: -k.dx * tip }, true);
      // Torn metal and the cable hold its foot.
      const { R, world } = this.physics; this.ground ??= world.createRigidBody(R.RigidBodyDesc.fixed());
      joint = world.createImpulseJoint(R.JointData.spherical({ x: b.x, y: b.y + TEAR, z: b.z }, { x: 0, y: TEAR, z: 0 }), this.ground, body, true);
    }
    this.debris.hold(look, body, new THREE.Vector3(), LIES);
    this.falling.push({ body, look, head, top: new THREE.Vector3(0, high, 0), ground: b.y, was: b.y + high, vy: 0, t: 0, lamp, joint, wide });
    this.show.sparks(this.v.set(k.x, k.y, k.z), lamp ? 8 : 4);
  }

  private hang(look: THREE.Group, head: Falling['head'], p: Piece, lamp: boolean) {
    const m = new THREE.Mesh(shape([p.soup]), p.material); m.castShadow = p.shadow; m.receiveShadow = true; m.frustumCulled = false; look.add(m); if (lamp) head.push({ mesh: m, piece: p });
  }
  /** Parts the head of a lamp from its pole, so that it can break by itself. */
  private part(look: THREE.Group, head: Falling['head'], high: number) {
    const from = [...head]; head.length = 0;
    for (const { mesh, piece } of from) {
      const s = piece.soup, top = soup(s.tones), low = soup(s.tones); for (let t = 0; t < s.pos.length / 9; t++) copy(s, t, (s.pos[t * 9 + 1] + s.pos[t * 9 + 4] + s.pos[t * 9 + 7]) / 3 > high * HEAD ? top : low);
      if (!top.pos.length) continue;
      mesh.removeFromParent(); mesh.geometry.dispose(); const none: Falling['head'] = []; if (low.pos.length) this.hang(look, none, { ...piece, soup: low }, false); this.hang(look, head, { ...piece, soup: top }, true);
    }
  }
  private thick(all: number[], high: number) { const r: number[] = []; for (let i = 0; i < all.length; i += 3) if (all[i + 1] > high * 0.15 && all[i + 1] < high * 0.6) r.push(Math.hypot(all[i], all[i + 2])); r.sort((a, b) => a - b); return Math.max(0.03, Math.min(0.2, r[Math.floor(r.length / 2)] ?? 0.05)); }

  /** A bar for the pole and a box for what it carries. */
  private solid(b: Stands, all: number[], high: number, wide: number, mass: number) {
    const { R, world } = this.physics, body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(b.x, b.y, b.z).setLinearDamping(0.05).setAngularDamping(0.15).setCcdEnabled(true)), box = new THREE.Box3(), p = new THREE.Vector3();
    for (let i = 0; i < all.length; i += 3) if (all[i + 1] > high * 0.8) box.expandByPoint(p.set(all[i], all[i + 1], all[i + 2]));
    const low = Math.min(CLEAR, high * 0.3), long = high * 0.82 - low, mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()), rough = <T extends Rapier.ColliderDesc>(c: T, m: number) => c.setMass(m).setFriction(0.7).setRestitution(0.08).setCollisionGroups(LOOSE);
    world.createCollider(rough(R.ColliderDesc.cylinder(long / 2, wide), mass * 0.7).setTranslation(0, low + long / 2, 0), body);
    world.createCollider(rough(R.ColliderDesc.cuboid(Math.max(0.03, size.x * 0.42), Math.max(0.03, size.y * 0.42), Math.max(0.03, size.z * 0.42)), mass * 0.3).setTranslation(mid.x, mid.y, mid.z), body);
    return body;
  }

  /** Once a frame: where a head comes down hard it breaks. */
  update(dt: number) {
    if (dt <= 0) return;
    this.falling = this.falling.filter((f) => {
      f.t += dt; if (!f.body.isValid() || f.t > 6) return false;
      const p = f.body.translation(), r = f.body.rotation(), top = this.v.copy(f.top).applyQuaternion(this.q.set(r.x, r.y, r.z, r.w)).add(p as THREE.Vector3), vy = (top.y - f.was) / dt, hard = f.vy < -2.2 && vy > f.vy * 0.5 && top.y < f.ground + 2.5; f.was = top.y; f.vy = vy;
      if (!hard) return true;
      this.show.dust(top.x, top.y, top.z, 0.5);
      // It lies: its foot is free and rests on the ground as well, and it soon comes to rest.
      const { R, world } = this.physics; if (f.joint) world.removeImpulseJoint(f.joint, true);
      world.createCollider(R.ColliderDesc.ball(f.wide).setTranslation(0, TEAR + f.wide, 0).setMass(4).setFriction(0.9).setRestitution(0).setCollisionGroups(LOOSE), f.body); f.body.setAngularDamping(1.2); f.body.setLinearDamping(0.5);
      if (!f.lamp) return false;
      this.show.sparks(top, 10); this.show.glass(top.clone());
      const at = top.clone(), loose: Piece[] = [];
      for (const { mesh, piece } of f.head) { const s = piece.soup, pos: number[] = [], nrm: number[] = []; for (let i = 0; i < s.pos.length; i += 3) { this.v.set(s.pos[i], s.pos[i + 1], s.pos[i + 2]).applyQuaternion(this.q).add(p as THREE.Vector3).toArray(pos, i); this.v.set(s.nrm[i], s.nrm[i + 1], s.nrm[i + 2]).applyQuaternion(this.q).toArray(nrm, i); } mesh.removeFromParent(); mesh.geometry.dispose(); const world: Soup = { ...s, pos, nrm }; for (const o of pieces(world)) loose.push({ ...piece, soup: o }); }
      for (const o of loose) for (let i = 1; i < o.soup.pos.length; i += 3) o.soup.pos[i] += 0.04;
      burst(this.debris, loose, at, 12, 0, 0, 3, 5); return false;
    });
  }
}
