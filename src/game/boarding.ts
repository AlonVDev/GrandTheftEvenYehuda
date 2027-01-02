// Getting in and out of cars, step by step as in White City's src/getin.js: to the door, hand on the handle, door open, sit down, door shut.
// A car with a driver in it is stolen: from the left the driver is dragged out, from the right kicked out. Nobody is hurt for long, and nobody is a real person.
import * as THREE from 'three';
import type { Physics } from '../world/physics.ts';
import type { World } from '../world/query.ts';
import type { Car } from './car.ts';
import type { Figure } from './figure.ts';
import { DRAGGED, IN, KICK, KICKED, type Move, OUT, at, pose, reach, sit, wrist } from './moves.ts';
import type { Person } from './person.ts';
import { type Rim, rimAt } from './wheelman.ts';

type Stage = 'walk' | 'open' | 'grab' | 'step' | 'in' | 'kick' | 'slide' | 'leave' | 'out';
interface Thrown { who: Figure; car: Car; move: Move; side: number; t: number }
/** What the seat and the door of one side of a car measure, in the car's own frame. */
interface Side { side: number; wide: number; seatX: number; seatZ: number; feet: number; handle: THREE.Vector3; rear: number; middle: number }

/** From the crown of the head to the soles, and how far below the roof the head stays. */
const TALL = 1.8, UNDER = 0.08, PACE = 1.15;
const lerp = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep, P = new THREE.Vector3(), Q = new THREE.Vector3(), F = new THREE.Vector3(), pole = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
const ways = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], from = new THREE.Matrix4(), to = new THREE.Matrix4(), held = new THREE.Quaternion();
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Boarding {
  private stage: Stage | null = null;
  private car: Car | null = null;
  private side = 1;
  private t = 0;
  private all = 0;
  private victim: Figure | null = null;
  private thrown: Thrown[] = [];
  private shut = 9;
  private tapped = 9;
  private readonly tap = new THREE.Vector3();
  private readonly start = new THREE.Vector3();
  private turned = 0;

  /** `seated` puts the player in the car; `fallen` takes over somebody who lies on the road. */
  constructor(private readonly me: Person, private readonly world: World, private readonly physics: Physics, private readonly seated: (car: Car) => void, private readonly free: () => void, private readonly fallen: (who: Figure, at: THREE.Vector3, heading: number, from: THREE.Vector3) => void) {}

  get busy() { return this.stage !== null; }

  /** Reach out for a part of a car that is opened or shut from outside. */
  touch(at: THREE.Vector3) { this.tapped = 0; this.tap.copy(at); }

  /** Go to the car and get in. */
  enter(car: Car) {
    if (this.stage) return;
    const at = this.me.position, x = P.copy(at).sub(car.position).applyQuaternion(q.copy(car.turn).invert()).x, first = x >= 0 ? 1 : -1;
    if (!this.clear(car, first) && !this.clear(car, -first)) { this.evict(car); this.sat(car); return; }
    this.side = this.clear(car, first) ? first : -first;
    this.car = car; car.wait = true; this.go('walk'); this.all = 0; this.victim = null;
    this.me.setPresent(false);
  }

  /** Get out of the car; false when it is too fast or there is no room, and the old quick way is needed. */
  leave(car: Car): boolean {
    if (this.stage || Math.abs(car.speed) > 3 || !this.clear(car, 1) || car.up.y < 0.8) return false;
    this.car = car; this.side = 1; car.wait = true; car.driven = false; car.door('FL', true, 3); this.go('leave');
    return true;
  }

  /** Stop whatever is going on, because the player is taken somewhere else. */
  cancel() {
    if (!this.stage) return;
    const c = this.car!; this.stage = null; c.wait = false; c.door('FL', false); c.door('FR', false);
    if (this.victim) { this.fall(this.victim, c, this.side); this.victim = null; }
  }

  private go(s: Stage) { this.stage = s; this.t = 0; }

  private measures(c: Car, side: number): Side {
    const s = c.shape, door = c.doorway(side), eye = s.eye, wide = Math.min(s.bb[3], Math.abs(s.wheels.fl[0]) + 0.17), z = eye[2] + 0.09;
    const rear = door ? door.min.z : z - 0.55, front = c.hinge(side)?.z ?? z + 0.55;
    return { side, wide, seatX: Math.abs(eye[0]), seatZ: z, feet: Math.min(eye[1] + 0.22, s.bb[4] - UNDER) - TALL, rear, middle: (rear + front) / 2, handle: new THREE.Vector3(side * wide, Math.min(s.bb[4] * 0.6, eye[1] * 0.72), rear + 0.13) };
  }

  private out(c: Car, x: number, y: number, z: number, o: THREE.Vector3) { return o.set(x, y, z).applyQuaternion(c.turn).add(c.position); }
  private ground(c: Car, x: number, z: number) { const g = this.world.ground(x, c.position.y + 1.4, z, 4); return g !== null && Math.abs(g - c.position.y) < 1.2 ? g : c.position.y; }

  private clear(c: Car, side: number): boolean {
    const m = this.measures(c, side), { R, world } = this.physics;
    this.out(c, side * (m.wide + 0.5), 0, m.seatZ + 0.1, P);
    return !world.intersectionWithShape({ x: P.x, y: this.ground(c, P.x, P.z) + 1.05, z: P.z }, { x: 0, y: 0, z: 0, w: 1 }, new R.Capsule(0.5, 0.22), undefined, undefined, undefined, c.rigid);
  }

  /** A point of the door, moving with it. */
  private onDoor(c: Car, m: Side, x: number, y: number, z: number, o: THREE.Vector3) {
    const h = c.hinge(m.side);
    if (h) { q.setFromAxisAngle(UP, h.angle * c.opened(m.side)); o.set(x - h.x, 0, z - h.z).applyQuaternion(q); return this.out(c, h.x + o.x, y, h.z + o.z, o); }
    return this.out(c, x, y, z, o);
  }
  private handle(c: Car, m: Side, o: THREE.Vector3) { return this.onDoor(c, m, m.handle.x, m.handle.y, m.handle.z, o); }
  private edge(c: Car, m: Side, o: THREE.Vector3) { return this.onDoor(c, m, m.handle.x - m.side * 0.05, m.handle.y + 0.1, m.rear + 0.05, o); }
  private pull(c: Car, m: Side, o: THREE.Vector3) { return this.onDoor(c, m, m.handle.x - m.side * 0.22, m.handle.y + 0.04, m.middle, o); }

  /** Put a body where a move has it. */
  private place(who: Figure, c: Car, m: Side, S: Move, t: number, over = 0) {
    const x = at(S, 'x', t), side = x <= 1 ? m.seatX + (m.wide - m.seatX) * x : m.wide + x - 1, e = at(S, 'e', t);
    this.out(c, m.side * side + over, 0, m.seatZ + at(S, 'z', t), P);
    // Over a kerb beside the car the body sinks or rises on its way across, not in one picture: the ground is the mean of a strip.
    let g = 0; for (let i = -2; i <= 2; i++) { const s = i * 0.1, w = c.heading; g += this.ground(c, P.x + Math.cos(w) * s, P.z - Math.sin(w) * s) / 5; }
    who.still(); who.hold(null);
    who.model.position.set(P.x, lerp(P.y + m.feet, g, e) + at(S, 'u', t), P.z);
    who.model.rotation.set(0, c.heading + m.side * at(S, 'a', t), 0);
    pose(who.bones, S, t, m.side); who.model.updateMatrixWorld(true);
    if (S.ox) { this.foot(who, c, m, S, t, m.side > 0, 'o'); this.foot(who, c, m, S, t, m.side < 0, 'i'); }
  }

  private foot(who: Figure, c: Car, m: Side, S: Move, t: number, left: boolean, k: 'o' | 'i') {
    const loose = at(S, k === 'o' ? 'wo' : 'wi', t), i = left ? 10 : 13;
    if (loose > 0.99) return;
    const x = at(S, k + 'x', t), side = x <= 1 ? m.seatX + (m.wide - m.seatX) * x : m.wide + x - 1;
    this.out(c, m.side * side, 0, m.seatZ + at(S, k + 'z', t), F);
    const g = this.ground(c, F.x, F.z) + 0.09, floor = c.position.y + 0.3;
    F.y = lerp(g, Math.max(g + 0.05, floor), at(S, k + 'f', t)) + at(S, k + 'l', t);
    const h = who.model.rotation.y; reach(who.bones, i, F, pole.set(Math.sin(h), 0.55, Math.cos(h)), 1 - loose);
  }

  private hand(who: Figure, left: boolean, goal: THREE.Vector3, much: number) {
    const h = who.model.rotation.y, s = left ? 1 : -1;
    reach(who.bones, left ? 4 : 7, goal, pole.set(Math.cos(h) * s * 0.55 - Math.sin(h) * 0.35, -0.9, -Math.sin(h) * s * 0.55 - Math.cos(h) * 0.35), much);
  }

  /** Walk a short way with real steps, looking to `face`. Returns what is left of the way. */
  private walk(dt: number, x: number, z: number, speed: number, face: number | null) {
    const p = this.me.position, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), v = d < 0.015 ? 0 : Math.min(speed, (d / Math.max(dt, 1e-3)) * 0.35);
    if (v) { p.x += (dx / d) * v * dt; p.z += (dz / d) * v * dt; }
    // Down a kerb in a step, not in one picture.
    p.y += (this.ground(this.car!, p.x, p.z) - p.y) * (1 - Math.exp(-dt * 10));
    this.me.heading += wrap((face ?? Math.atan2(dx, dz)) - this.me.heading) * Math.min(1, dt * 11);
    this.me.figure.walk(dt, v); this.me.model.position.copy(p); this.me.model.rotation.set(0, this.me.heading, 0); this.me.model.updateMatrixWorld(true);
    return d - v * dt;
  }

  /** Once a frame, after the cars were put in their places. */
  update(dt: number, riding: Car | null) {
    for (const a of [...this.thrown]) {
      a.t += dt; const end = a.move.t[a.move.t.length - 1];
      this.place(a.who, a.car, this.measures(a.car, a.side), a.move, Math.min(a.t, end));
      if (a.t >= end) { this.thrown.splice(this.thrown.indexOf(a), 1); this.fallen(a.who, a.who.model.position, a.who.model.rotation.y, a.car.position); }
    }
    if (this.stage) { this.me.model.visible = true; this.play(dt * PACE); if (this.stage) { this.me.position.copy(this.me.model.position); this.me.heading = this.me.model.rotation.y; } return; }
    if (!riding && this.tapped < 0.6) {
      const k = Math.sin((this.tapped / 0.6) * Math.PI), p = this.me.position; this.tapped += dt;
      this.me.heading += wrap(Math.atan2(this.tap.x - p.x, this.tap.z - p.z) - this.me.heading) * Math.min(1, dt * 12);
      this.me.model.updateMatrixWorld(true); this.hand(this.me.figure, false, this.tap, k);
    }
    if (riding) { this.me.model.visible = true; this.sitting(this.me.figure, riding, this.shut < 1 ? smooth(this.shut, 0, 0.2) * (1 - smooth(this.shut, 0.6, 0.9)) : 0); this.shut += dt; if (this.shut > 0.25 && this.shut < 0.6) riding.door('FL', false, 2.6); }
  }

  /** Somebody at the wheel; `door` 0..1 is how much the left hand reaches for the open door. */
  sitting(who: Figure, c: Car, door = 0) {
    const m = this.measures(c, 1), w = c.hands, own = who === this.me.figure && c.seen, b = who.bones, rim = c.dressed.full?.rim;
    if (!c.hinge(1)) door = 0; // nothing to pull shut
    who.still(); who.hold(rim ? 'rod' : null); this.out(c, m.seatX, m.feet, m.seatZ + 0.3 * w.reach, who.model.position); who.model.quaternion.copy(c.turn);
    // Out of one's own eyes the camera looks round, not the shoulders.
    const seat = { look: THREE.MathUtils.clamp(w.angle * 0.2, -0.45, 0.45), behind: own ? 0 : w.behind, lean: w.reach + w.bow, sway: w.sway };
    sit(b, seat); who.model.updateMatrixWorld(true);
    // The heels stay on the floor; the right foot goes from the gas to the brake and presses.
    pole.set(0, 1, 0.35).applyQuaternion(c.turn);
    const over = lerp(-0.045, 0.07, w.brake), press = Math.max(w.gas * (1 - w.brake), w.brake);
    reach(b, 10, this.out(c, m.seatX + 0.14, m.feet + 0.72, m.seatZ + 0.68, F), pole, 1);
    reach(b, 13, this.out(c, m.seatX - 0.12 + over, m.feet + 0.72 + 0.012 * press, m.seatZ + 0.69 + 0.035 * press, F), pole, 1);
    b[12].rotation.x -= 0.12; b[15].rotation.x += lerp(-0.22, 0.2, press); b[12].updateMatrixWorld(true); b[15].updateMatrixWorld(true);
    if (!rim || !who.holds) return;
    // Short arms or a far wheel: the back leaves the seat a little. From one picture to the next, so nothing jerks.
    let far = -1;
    for (const l of [0, 1] as const) far = Math.max(far, this.holdRim(who, c, rim, l, l ? w.lever : door));
    w.reach = THREE.MathUtils.clamp(w.reach + THREE.MathUtils.clamp((far + 0.004) * 0.5, -0.008, 0.03), 0, 0.5);
    if (w.lever > 0) {
      // Between the seats; where the car has only one, beside it. A guess: the files don't say where the lever is.
      const s = rim.middle, mid = Math.abs(s.x) < 0.1 ? -0.27 : s.x - Math.min(0.36, Math.abs(s.x) - 0.03), pull = w.pull;
      this.hand(who, false, this.out(c, mid, s.y - 0.3 + 0.07 * pull, s.z - 0.2 - 0.1 * pull, Q), smooth(w.lever, 0, 1));
    }
    if (door > 0.02) this.hand(who, true, this.pull(c, m, Q), door);
  }

  /** One hand on the rim, or on its way to another place of it. Returns how much too far that is for the arm: over 0 too far. */
  private holdRim(who: Figure, c: Car, rim: Rim, l: 0 | 1, away: number): number {
    const b = who.bones, i = l ? 7 : 4, h = who.holds![l], { place, off } = c.hands.at(l), [r, high] = rimAt(rim, place), rest = l ? Math.PI : 0;
    // The hand goes round with the rim, but the wrist gives way.
    const a = rest + (place - rest) * 0.72, R = P.copy(rim.left).multiplyScalar(Math.cos(a)).addScaledVector(rim.up, Math.sin(a)), T = F.crossVectors(rim.out, R).multiplyScalar(l ? 1 : -1);
    // Palm from outside and from the driver's side, fingers over it and round the back, thumb along the rim upwards.
    ways[1].copy(R).multiplyScalar(-0.72).addScaledVector(rim.out, -0.69); ways[0].copy(R).multiplyScalar(0.69).addScaledVector(rim.out, -0.72).addScaledVector(T, 0.22); ways[2].copy(T).addScaledVector(ways[0], -T.dot(ways[0])).normalize();
    ways[0].addScaledVector(ways[1], -ways[0].dot(ways[1])).normalize(); ways[2].crossVectors(ways[0], ways[1]).multiplyScalar(l ? 1 : -1);
    from.makeBasis(h.fingers, h.palm, h.thumb).transpose(); to.makeBasis(ways[0], ways[1], ways[2]).multiply(from); held.setFromRotationMatrix(to);
    // The bone of the hand is at the wrist.
    Q.copy(rim.middle).addScaledVector(rim.left, Math.cos(place) * (r - 0.014)).addScaledVector(rim.up, Math.sin(place) * (r - 0.014)).addScaledVector(rim.out, high + off).sub(pole.copy(h.rod).applyQuaternion(held));
    this.out(c, Q.x, Q.y, Q.z, Q); held.premultiply(c.turn);
    const A = P.setFromMatrixPosition(b[i].matrixWorld), long = b[i + 1].position.length() + b[i + 2].position.length(), far = A.distanceTo(Q) - long * 0.95, s = l ? -1 : 1;
    if (away > 0.98) return -1;
    reach(b, i, Q, pole.set(s * 0.6, -0.85, -0.25).applyQuaternion(c.turn), 1);
    wrist(b, i, held);
    return far;
  }

  private play(dt: number) {
    const c = this.car!, me = this.me, m = this.measures(c, this.side), sd = this.side, left = sd > 0, name = left ? 'FL' : 'FR', across = c.heading - (sd * Math.PI) / 2;
    this.t += dt; this.all += dt;
    if (this.all > 14 && this.stage !== 'out') { this.cancel(); this.free(); return; }
    if (this.stage === 'walk') {
      const p = Q.copy(me.position).sub(c.position).applyQuaternion(q.copy(c.turn).invert()), beside = p.x * sd;
      // Round the corner of the car, not through it.
      if (beside < m.wide + 0.2) { const end = p.z > m.seatZ ? c.shape.bb[5] + 0.45 : c.shape.bb[2] - 0.45, off = p.z > c.shape.bb[5] + 0.2 || p.z < c.shape.bb[2] - 0.2; this.out(c, off ? sd * (m.wide + 0.55) : p.x, 0, end, P); this.walk(dt, P.x, P.z, 3.6, null); }
      else { this.out(c, sd * (m.wide + 0.5), 0, m.rear - 0.02, P); const d = this.walk(dt, P.x, P.z, 3.2, null); if (d < 0.5) this.hand(me.figure, left, this.handle(c, m, Q), 0.6 * smooth(0.5 - d, 0, 0.4)); if (d < 0.12 && Math.abs(c.speed) < 0.6) this.go('open'); }
      if (this.t > 5) { this.cancel(); this.free(); }
      return;
    }
    if (this.stage === 'open') {
      const k = smooth(this.t, 0.26, 0.72);
      this.out(c, sd * (m.wide + lerp(0.5, 0.62, k)), 0, m.rear + lerp(-0.02, -0.2, k), P);
      this.walk(dt, P.x, P.z, 1.3, across + sd * lerp(0.12, 0.42, k));
      this.hand(me.figure, left, k < 0.75 ? this.handle(c, m, Q) : this.edge(c, m, Q), 1);
      if (this.t > 0.24) c.door(name, true, 2.1);
      if (this.t > 0.74) { this.go('step'); if (c.driver && left) { this.victim = c.driver; c.driver = null; c.pilot = null; this.go('grab'); } }
      return;
    }
    if (this.stage === 'grab') {
      const a = smooth(this.t, 0, 0.26), b = smooth(this.t, 0.36, 1), who = this.victim;
      this.out(c, m.wide + lerp(lerp(0.45, 0.34, a), 0.72, b), 0, m.seatZ + lerp(0.1 * a, -0.55, b), P);
      this.walk(dt, P.x, P.z, 2.4, c.heading - lerp(Math.PI / 2 - 0.12, 2.15, b));
      if (who) { this.place(who, c, m, DRAGGED, Math.min(0.1, this.t * 0.3)); if (this.t > 0.34) { this.fall(who, c, 1, DRAGGED, 0.1); this.victim = null; } }
      const held = who ?? this.thrown[this.thrown.length - 1]?.who;
      if (held && this.t < 0.95) { me.figure.bones[1].rotateX(0.05 + 0.5 * a * (1 - b)); me.model.updateMatrixWorld(true); this.hand(me.figure, true, Q.setFromMatrixPosition(held.bones[1].matrixWorld), a); this.hand(me.figure, false, Q.setFromMatrixPosition(held.bones[4].matrixWorld), a); }
      if (this.t > 1.2) this.go('step');
      return;
    }
    if (this.stage === 'step') {
      this.out(c, sd * (m.wide + 0.36), 0, m.seatZ + 0.24, P);
      const d = this.walk(dt, P.x, P.z, 1.9, c.heading - sd * 0.62); this.hand(me.figure, left, this.edge(c, m, Q), 1);
      if (d < 0.05 || this.t > 0.75) { this.go('in'); this.start.copy(me.position); this.turned = me.heading; }
      return;
    }
    if (this.stage === 'in') {
      const end = IN.t[5];
      this.place(me.figure, c, m, IN, Math.min(this.t, end)); this.soften(1 - smooth(this.t, 0, 0.22));
      this.hand(me.figure, left, this.edge(c, m, Q), at(IN, 'ho', this.t));
      if (this.t < end) return;
      if (left) { this.sat(c); return; }
      if (c.driver) { this.victim = c.driver; c.driver = null; c.pilot = null; this.go('kick'); } else { c.door('FR', false); this.go('slide'); }
      return;
    }
    if (this.stage === 'kick') {
      this.place(me.figure, c, m, KICK, Math.min(0.9, this.t));
      if (this.victim) { this.place(this.victim, c, this.measures(c, 1), KICKED, 0); if (this.t > 0.44) { c.door('FL', true, 6); this.fall(this.victim, c, 1, KICKED); this.victim = null; } }
      if (this.t > 0.9) { c.door('FR', false); this.go('slide'); }
      return;
    }
    if (this.stage === 'slide') {
      const k = smooth(this.t, 0, 0.55);
      this.place(me.figure, c, this.measures(c, 1), IN, 9, -2 * m.seatX * (1 - k)); me.model.position.y += Math.sin(k * Math.PI) * 0.07;
      if (this.t > 0.58) this.sat(c);
      return;
    }
    if (this.stage === 'leave') { this.sitting(me.figure, c, smooth(this.t, 0, 0.2)); if (this.t > 0.32) { this.go('out'); this.start.copy(me.model.position); this.tilt.copy(me.model.quaternion); me.figure.bones.forEach((b, i) => (this.sat0[i] ??= new THREE.Quaternion()).copy(b.quaternion)); } return; }
    const end = OUT.t[OUT.t.length - 1];
    this.place(me.figure, c, m, OUT, Math.min(this.t, end));
    // The body gets up from the way it sat, with no jerk: a car on a slope had it tilted.
    const k = 1 - smooth(this.t, 0, 0.3), way = me.model.rotation.y;
    if (k > 0) { me.model.position.lerp(this.start, k); me.model.quaternion.slerp(this.tilt, k); me.figure.bones.forEach((b, i) => b.quaternion.slerp(this.sat0[i], k)); me.model.updateMatrixWorld(true); }
    this.hand(me.figure, true, this.edge(c, m, Q), at(OUT, 'ho', this.t));
    me.position.copy(me.model.position); me.heading = way;
    if (this.t >= end) { this.stage = null; c.wait = false; c.door('FL', false, 1.6); this.free(); }
  }

  /** How the bones lay when the driver began to get up. */
  private readonly sat0: THREE.Quaternion[] = [];
  private readonly tilt = new THREE.Quaternion();
  /** The first moment of a move starts from where the body stood. */
  private soften(k: number) {
    const o = this.me.model, p = this.me.position;
    if (k > 0) { o.position.lerp(this.start, k); o.rotation.y += wrap(this.turned - o.rotation.y) * k; o.updateMatrixWorld(true); }
    p.copy(o.position);
  }

  private fall(who: Figure, car: Car, side: number, move = DRAGGED, t = 0) { this.thrown.push({ who, car, move, side, t }); }
  /** No room for a scene: the driver is simply outside. */
  private evict(c: Car) { const d = c.driver; c.pilot = null; if (!d) return; c.driver = null; this.fall(d, c, 1); }
  private sat(c: Car) { this.evict(c); c.hands.rest(); this.stage = null; c.wait = false; this.shut = 0; this.me.setPresent(false); this.seated(c); }
}
